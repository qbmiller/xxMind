use std::io::{Cursor, Write};

use serde_json::json;
use tempfile::tempdir;
use zip::{write::SimpleFileOptions, ZipWriter};

use super::archive::{
    open_archive, save_archive, AssetFile, DocumentArchiveError, MAX_ARCHIVE_ENTRIES,
};

#[test]
fn saves_and_opens_a_document_with_assets() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("roundtrip.xxmind");
    let document = json!({
        "schemaVersion": 1,
        "id": "doc-1",
        "title": "测试文档"
    });
    let assets = vec![AssetFile {
        path: "assets/image.png".into(),
        bytes: vec![137, 80, 78, 71],
    }];

    save_archive(&path, "doc-1", &document, &assets).unwrap();
    let opened = open_archive(&path).unwrap();

    assert_eq!(opened.manifest.format_version, 1);
    assert_eq!(opened.manifest.document_id, "doc-1");
    assert_eq!(opened.document, document);
    assert_eq!(opened.assets, assets);
}

#[test]
fn rejects_corrupted_archives() {
    let directory = tempdir().unwrap();
    let path = directory.path().join("corrupted.xxmind");
    std::fs::write(&path, b"not a zip archive").unwrap();

    assert!(matches!(
        open_archive(&path),
        Err(DocumentArchiveError::InvalidArchive(_))
    ));
}

#[test]
fn rejects_an_archive_without_document_json() {
    let bytes = archive_bytes(&[(
        "manifest.json",
        br#"{"formatVersion":1,"applicationVersion":"0.1.0","documentId":"doc-1","savedAtUnixMs":0}"#,
    )]);
    let directory = tempdir().unwrap();
    let path = directory.path().join("missing-document.xxmind");
    std::fs::write(&path, bytes).unwrap();

    assert!(matches!(
        open_archive(&path),
        Err(DocumentArchiveError::MissingEntry(entry)) if entry == "document.json"
    ));
}

#[test]
fn rejects_future_format_versions() {
    let bytes = archive_bytes(&[
        (
            "manifest.json",
            br#"{"formatVersion":99,"applicationVersion":"9.0.0","documentId":"doc-1","savedAtUnixMs":0}"#,
        ),
        ("document.json", br#"{"schemaVersion":1}"#),
    ]);
    let directory = tempdir().unwrap();
    let path = directory.path().join("future.xxmind");
    std::fs::write(&path, bytes).unwrap();

    assert!(matches!(
        open_archive(&path),
        Err(DocumentArchiveError::UnsupportedFormatVersion(99))
    ));
}

#[test]
fn rejects_path_traversal_entries() {
    let bytes = archive_bytes(&[
        (
            "manifest.json",
            br#"{"formatVersion":1,"applicationVersion":"0.1.0","documentId":"doc-1","savedAtUnixMs":0}"#,
        ),
        ("document.json", br#"{"schemaVersion":1}"#),
        ("../escape.txt", b"escape"),
    ]);
    let directory = tempdir().unwrap();
    let path = directory.path().join("unsafe.xxmind");
    std::fs::write(&path, bytes).unwrap();

    assert!(matches!(
        open_archive(&path),
        Err(DocumentArchiveError::UnsafeEntryPath(path)) if path == "../escape.txt"
    ));
}

#[test]
fn rejects_excessive_entry_counts() {
    let mut cursor = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut cursor);
        for index in 0..=MAX_ARCHIVE_ENTRIES {
            writer
                .start_file(format!("assets/{index}.txt"), SimpleFileOptions::default())
                .unwrap();
        }
        writer.finish().unwrap();
    }
    let directory = tempdir().unwrap();
    let path = directory.path().join("too-many.xxmind");
    std::fs::write(&path, cursor.into_inner()).unwrap();

    assert!(matches!(
        open_archive(&path),
        Err(DocumentArchiveError::TooManyEntries { .. })
    ));
}

fn archive_bytes(entries: &[(&str, &[u8])]) -> Vec<u8> {
    let mut cursor = Cursor::new(Vec::new());
    {
        let mut writer = ZipWriter::new(&mut cursor);
        for (name, bytes) in entries {
            writer
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            writer.write_all(bytes).unwrap();
        }
        writer.finish().unwrap();
    }
    cursor.into_inner()
}
