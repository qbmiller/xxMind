use std::{
    fs::File,
    io::{Read, Write},
    path::{Component, Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tempfile::Builder;
use thiserror::Error;
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};

use super::{manifest::DocumentManifest, migrations::ensure_supported_manifest};

pub const MAX_ARCHIVE_ENTRIES: usize = 2_048;
pub const MAX_EXPANDED_BYTES: u64 = 512 * 1024 * 1024;
const MAX_SINGLE_ENTRY_BYTES: u64 = 128 * 1024 * 1024;
const MANIFEST_PATH: &str = "manifest.json";
const DOCUMENT_PATH: &str = "document.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AssetFile {
    pub path: String,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedDocumentArchive {
    pub manifest: DocumentManifest,
    pub document: Value,
    pub assets: Vec<AssetFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveDocumentRequest {
    pub path: String,
    pub document_id: String,
    pub document: Value,
    pub assets: Vec<AssetFile>,
}

#[derive(Debug, Error)]
pub enum DocumentArchiveError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("invalid xxMind archive: {0}")]
    InvalidArchive(String),
    #[error("missing required archive entry: {0}")]
    MissingEntry(String),
    #[error("duplicate archive entry: {0}")]
    DuplicateEntry(String),
    #[error("unsafe archive entry path: {0}")]
    UnsafeEntryPath(String),
    #[error("archive contains too many entries: {actual}, maximum is {maximum}")]
    TooManyEntries { actual: usize, maximum: usize },
    #[error("archive expands beyond the allowed size")]
    ExpandedSizeLimit,
    #[error("archive entry is too large: {0}")]
    EntrySizeLimit(String),
    #[error("unsupported xxMind format version: {0}")]
    UnsupportedFormatVersion(u32),
    #[error("invalid JSON in {path}: {message}")]
    InvalidJson { path: String, message: String },
    #[error("document path has no parent directory")]
    MissingParentDirectory,
    #[error("could not persist the completed document: {0}")]
    Persist(String),
}

#[tauri::command]
pub fn open_document(path: String) -> Result<OpenedDocumentArchive, String> {
    open_archive(Path::new(&path)).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn save_document(request: SaveDocumentRequest) -> Result<DocumentManifest, String> {
    save_archive(
        Path::new(&request.path),
        &request.document_id,
        &request.document,
        &request.assets,
    )
    .map_err(|error| error.to_string())
}

pub fn open_archive(path: &Path) -> Result<OpenedDocumentArchive, DocumentArchiveError> {
    let file = File::open(path)?;
    let mut archive = ZipArchive::new(file)
        .map_err(|error| DocumentArchiveError::InvalidArchive(error.to_string()))?;

    if archive.len() > MAX_ARCHIVE_ENTRIES {
        return Err(DocumentArchiveError::TooManyEntries {
            actual: archive.len(),
            maximum: MAX_ARCHIVE_ENTRIES,
        });
    }

    let mut manifest_bytes: Option<Vec<u8>> = None;
    let mut document_bytes: Option<Vec<u8>> = None;
    let mut assets = Vec::new();
    let mut expanded_bytes = 0_u64;

    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| DocumentArchiveError::InvalidArchive(error.to_string()))?;
        let raw_name = entry.name().to_owned();
        let enclosed_path = entry
            .enclosed_name()
            .ok_or_else(|| DocumentArchiveError::UnsafeEntryPath(raw_name.clone()))?;
        validate_relative_path(&enclosed_path, &raw_name)?;

        if entry.is_dir() {
            continue;
        }
        if entry.size() > MAX_SINGLE_ENTRY_BYTES {
            return Err(DocumentArchiveError::EntrySizeLimit(raw_name));
        }
        expanded_bytes = expanded_bytes
            .checked_add(entry.size())
            .ok_or(DocumentArchiveError::ExpandedSizeLimit)?;
        if expanded_bytes > MAX_EXPANDED_BYTES {
            return Err(DocumentArchiveError::ExpandedSizeLimit);
        }

        let mut bytes = Vec::with_capacity(entry.size() as usize);
        entry.read_to_end(&mut bytes)?;

        match raw_name.as_str() {
            MANIFEST_PATH => set_unique_entry(&mut manifest_bytes, bytes, MANIFEST_PATH)?,
            DOCUMENT_PATH => set_unique_entry(&mut document_bytes, bytes, DOCUMENT_PATH)?,
            name if name.starts_with("assets/") => assets.push(AssetFile {
                path: name.to_owned(),
                bytes,
            }),
            _ => {}
        }
    }

    let manifest = parse_json::<DocumentManifest>(
        MANIFEST_PATH,
        manifest_bytes
            .ok_or_else(|| DocumentArchiveError::MissingEntry(MANIFEST_PATH.to_owned()))?,
    )?;
    ensure_supported_manifest(&manifest)?;
    let document = parse_json::<Value>(
        DOCUMENT_PATH,
        document_bytes
            .ok_or_else(|| DocumentArchiveError::MissingEntry(DOCUMENT_PATH.to_owned()))?,
    )?;

    assets.sort_by(|left, right| left.path.cmp(&right.path));

    Ok(OpenedDocumentArchive {
        manifest,
        document,
        assets,
    })
}

pub fn save_archive(
    path: &Path,
    document_id: &str,
    document: &Value,
    assets: &[AssetFile],
) -> Result<DocumentManifest, DocumentArchiveError> {
    let parent = path
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or(DocumentArchiveError::MissingParentDirectory)?;
    std::fs::create_dir_all(parent)?;

    for asset in assets {
        let asset_path = PathBuf::from(&asset.path);
        validate_relative_path(&asset_path, &asset.path)?;
        if !asset.path.starts_with("assets/") {
            return Err(DocumentArchiveError::UnsafeEntryPath(asset.path.clone()));
        }
        if asset.bytes.len() as u64 > MAX_SINGLE_ENTRY_BYTES {
            return Err(DocumentArchiveError::EntrySizeLimit(asset.path.clone()));
        }
    }

    let manifest = DocumentManifest::new(document_id);
    let manifest_bytes = serde_json::to_vec_pretty(&manifest).map_err(|error| {
        DocumentArchiveError::InvalidJson {
            path: MANIFEST_PATH.to_owned(),
            message: error.to_string(),
        }
    })?;
    let document_bytes =
        serde_json::to_vec_pretty(document).map_err(|error| DocumentArchiveError::InvalidJson {
            path: DOCUMENT_PATH.to_owned(),
            message: error.to_string(),
        })?;

    let mut temporary = Builder::new()
        .prefix(".xxmind-")
        .suffix(".tmp")
        .tempfile_in(parent)?;
    {
        let mut writer = ZipWriter::new(temporary.as_file_mut());
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        write_entry(&mut writer, MANIFEST_PATH, &manifest_bytes, options)?;
        write_entry(&mut writer, DOCUMENT_PATH, &document_bytes, options)?;

        let mut sorted_assets = assets.to_vec();
        sorted_assets.sort_by(|left, right| left.path.cmp(&right.path));
        for asset in sorted_assets {
            write_entry(&mut writer, &asset.path, &asset.bytes, options)?;
        }

        writer
            .finish()
            .map_err(|error| DocumentArchiveError::InvalidArchive(error.to_string()))?;
    }
    temporary.as_file().sync_all()?;
    temporary
        .persist(path)
        .map_err(|error| DocumentArchiveError::Persist(error.error.to_string()))?;

    Ok(manifest)
}

fn write_entry(
    writer: &mut ZipWriter<&mut File>,
    path: &str,
    bytes: &[u8],
    options: SimpleFileOptions,
) -> Result<(), DocumentArchiveError> {
    writer
        .start_file(path, options)
        .map_err(|error| DocumentArchiveError::InvalidArchive(error.to_string()))?;
    writer.write_all(bytes)?;
    Ok(())
}

fn validate_relative_path(path: &Path, raw_name: &str) -> Result<(), DocumentArchiveError> {
    if path.is_absolute()
        || path.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err(DocumentArchiveError::UnsafeEntryPath(raw_name.to_owned()));
    }
    Ok(())
}

fn set_unique_entry(
    target: &mut Option<Vec<u8>>,
    bytes: Vec<u8>,
    path: &str,
) -> Result<(), DocumentArchiveError> {
    if target.is_some() {
        return Err(DocumentArchiveError::DuplicateEntry(path.to_owned()));
    }
    *target = Some(bytes);
    Ok(())
}

fn parse_json<T: for<'de> Deserialize<'de>>(
    path: &str,
    bytes: Vec<u8>,
) -> Result<T, DocumentArchiveError> {
    serde_json::from_slice(&bytes).map_err(|error| DocumentArchiveError::InvalidJson {
        path: path.to_owned(),
        message: error.to_string(),
    })
}
