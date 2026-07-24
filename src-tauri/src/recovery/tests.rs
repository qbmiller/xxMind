use serde_json::json;
use tempfile::tempdir;

use super::{
    fingerprint_file, list_recovery_records, remove_recovery_record, write_recovery_record,
    RecoveryRecord,
};

#[test]
fn writes_recovery_away_from_the_source_and_removes_it() {
    let directory = tempdir().unwrap();
    let source_path = directory.path().join("source.xxmind");
    let recovery_dir = directory.path().join("recovery");
    std::fs::write(&source_path, b"original source bytes").unwrap();
    let original = std::fs::read(&source_path).unwrap();

    write_recovery_record(
        &recovery_dir,
        &RecoveryRecord {
            key: "document-1".into(),
            source_path: Some(source_path.to_string_lossy().into_owned()),
            source_fingerprint: fingerprint_file(&source_path).unwrap(),
            written_at_unix_ms: 10,
            document: json!({"schemaVersion": 1, "id": "doc-1"}),
        },
    )
    .unwrap();

    assert_eq!(std::fs::read(&source_path).unwrap(), original);
    let recoveries = list_recovery_records(&recovery_dir).unwrap();
    assert_eq!(recoveries.len(), 1);
    assert_eq!(recoveries[0].key, "document-1");

    remove_recovery_record(&recovery_dir, "document-1").unwrap();
    assert!(list_recovery_records(&recovery_dir).unwrap().is_empty());
}

#[test]
fn detects_file_content_changes() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("source.xxmind");
    std::fs::write(&path, b"first").unwrap();
    let first = fingerprint_file(&path).unwrap().unwrap();

    std::fs::write(&path, b"second version").unwrap();
    let second = fingerprint_file(&path).unwrap().unwrap();

    assert_ne!(first, second);
}

#[test]
fn rejects_unsafe_recovery_keys() {
    let directory = tempdir().unwrap();
    let result = write_recovery_record(
        directory.path(),
        &RecoveryRecord {
            key: "../escape".into(),
            source_path: None,
            source_fingerprint: None,
            written_at_unix_ms: 10,
            document: json!({}),
        },
    );

    assert!(result.unwrap_err().to_string().contains("recovery key"));
}
