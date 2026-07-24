use std::{
    fs::File,
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use tauri::Manager;
use tempfile::Builder;
use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileFingerprint {
    pub byte_length: u64,
    pub modified_unix_ms: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryRecord {
    pub key: String,
    pub source_path: Option<String>,
    pub source_fingerprint: Option<FileFingerprint>,
    pub written_at_unix_ms: u64,
    pub document: Value,
}

#[derive(Debug, Error)]
pub enum RecoveryError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("invalid recovery key: {0}")]
    InvalidKey(String),
    #[error("invalid recovery record {path}: {message}")]
    InvalidRecord { path: String, message: String },
    #[error("could not persist recovery data: {0}")]
    Persist(String),
    #[error("could not resolve the application data directory: {0}")]
    AppData(String),
}

#[tauri::command]
pub fn fingerprint_document(path: String) -> Result<Option<FileFingerprint>, String> {
    fingerprint_file(Path::new(&path)).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn write_recovery(app: tauri::AppHandle, request: RecoveryRecord) -> Result<(), String> {
    let directory = recovery_directory(&app).map_err(|error| error.to_string())?;
    write_recovery_record(&directory, &request).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn list_recoveries(app: tauri::AppHandle) -> Result<Vec<RecoveryRecord>, String> {
    let directory = recovery_directory(&app).map_err(|error| error.to_string())?;
    list_recovery_records(&directory).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn remove_recovery(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let directory = recovery_directory(&app).map_err(|error| error.to_string())?;
    remove_recovery_record(&directory, &key).map_err(|error| error.to_string())
}

pub fn fingerprint_file(path: &Path) -> Result<Option<FileFingerprint>, RecoveryError> {
    let mut file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.into()),
    };
    let metadata = file.metadata()?;
    let modified_unix_ms = metadata
        .modified()
        .unwrap_or(SystemTime::UNIX_EPOCH)
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis()
        .try_into()
        .unwrap_or(u64::MAX);
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 64 * 1024];

    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }

    Ok(Some(FileFingerprint {
        byte_length: metadata.len(),
        modified_unix_ms,
        sha256: hex::encode(hasher.finalize()),
    }))
}

pub fn write_recovery_record(
    directory: &Path,
    record: &RecoveryRecord,
) -> Result<(), RecoveryError> {
    validate_key(&record.key)?;
    std::fs::create_dir_all(directory)?;
    let bytes =
        serde_json::to_vec_pretty(record).map_err(|error| RecoveryError::InvalidRecord {
            path: record.key.clone(),
            message: error.to_string(),
        })?;
    let destination = recovery_path(directory, &record.key);
    let mut temporary = Builder::new()
        .prefix(".recovery-")
        .suffix(".tmp")
        .tempfile_in(directory)?;
    temporary.write_all(&bytes)?;
    temporary.as_file().sync_all()?;
    temporary
        .persist(destination)
        .map_err(|error| RecoveryError::Persist(error.error.to_string()))?;
    Ok(())
}

pub fn list_recovery_records(directory: &Path) -> Result<Vec<RecoveryRecord>, RecoveryError> {
    let entries = match std::fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => return Err(error.into()),
    };
    let mut records = Vec::new();

    for entry in entries {
        let path = entry?.path();
        if path.extension().and_then(|value| value.to_str()) != Some("json") {
            continue;
        }
        let bytes = std::fs::read(&path)?;
        let record: RecoveryRecord =
            serde_json::from_slice(&bytes).map_err(|error| RecoveryError::InvalidRecord {
                path: path.display().to_string(),
                message: error.to_string(),
            })?;
        records.push(record);
    }

    records.sort_by(|left, right| right.written_at_unix_ms.cmp(&left.written_at_unix_ms));
    Ok(records)
}

pub fn remove_recovery_record(directory: &Path, key: &str) -> Result<(), RecoveryError> {
    validate_key(key)?;
    match std::fs::remove_file(recovery_path(directory, key)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

fn recovery_directory(app: &tauri::AppHandle) -> Result<PathBuf, RecoveryError> {
    app.path()
        .app_data_dir()
        .map(|directory| directory.join("recovery"))
        .map_err(|error| RecoveryError::AppData(error.to_string()))
}

fn recovery_path(directory: &Path, key: &str) -> PathBuf {
    directory.join(format!("{key}.json"))
}

fn validate_key(key: &str) -> Result<(), RecoveryError> {
    if key.is_empty()
        || !key
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_'))
    {
        return Err(RecoveryError::InvalidKey(key.to_owned()));
    }
    Ok(())
}

#[cfg(test)]
mod tests;
