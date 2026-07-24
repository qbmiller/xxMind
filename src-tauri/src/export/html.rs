use serde::Deserialize;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use tempfile::Builder;
use thiserror::Error;
use uuid::Uuid;

const MAX_EXPORT_FILES: usize = 2_048;
const MAX_EXPORT_FILE_BYTES: usize = 128 * 1024 * 1024;
const MAX_EXPORT_TOTAL_BYTES: usize = 512 * 1024 * 1024;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HtmlExportFile {
    pub path: String,
    pub bytes: Vec<u8>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HtmlExportRequest {
    pub destination: String,
    pub replace: bool,
    pub files: Vec<HtmlExportFile>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileExportRequest {
    pub destination: String,
    pub replace: bool,
    pub bytes: Vec<u8>,
    #[serde(default)]
    pub sidecars: Vec<HtmlExportFile>,
}

#[derive(Debug, Error)]
pub enum HtmlExportError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("export destination has no parent directory")]
    MissingParentDirectory,
    #[error("export destination already exists")]
    DestinationExists,
    #[error("export destination type does not match the export format")]
    DestinationTypeMismatch,
    #[error("export contains no files")]
    EmptyExport,
    #[error("export contains too many files")]
    TooManyFiles,
    #[error("unsafe export path: {0}")]
    UnsafePath(String),
    #[error("duplicate export path: {0}")]
    DuplicatePath(String),
    #[error("export file is too large: {0}")]
    FileTooLarge(String),
    #[error("export exceeds the total size limit")]
    TotalSizeLimit,
    #[error("could not activate completed export: {0}")]
    Activate(String),
}

#[tauri::command]
pub fn write_html_export(request: HtmlExportRequest) -> Result<(), String> {
    write_html_export_folder(
        Path::new(&request.destination),
        request.replace,
        &request.files,
    )
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn write_export_file(request: FileExportRequest) -> Result<(), String> {
    write_export_bundle_atomic(
        Path::new(&request.destination),
        request.replace,
        &request.bytes,
        &request.sidecars,
    )
    .map_err(|error| error.to_string())
}

pub fn write_html_export_folder(
    destination: &Path,
    replace: bool,
    files: &[HtmlExportFile],
) -> Result<(), HtmlExportError> {
    validate_export_files(files)?;
    let parent = destination
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or(HtmlExportError::MissingParentDirectory)?;
    fs::create_dir_all(parent)?;
    if let Some(metadata) = export_path_metadata(destination)? {
        if metadata.file_type().is_symlink() || !metadata.is_dir() {
            return Err(HtmlExportError::DestinationTypeMismatch);
        }
        if !replace {
            return Err(HtmlExportError::DestinationExists);
        }
    }

    let temporary = Builder::new().prefix(".xxmind-html-").tempdir_in(parent)?;
    for export_file in files {
        let relative_path = PathBuf::from(&export_file.path);
        let output_path = temporary.path().join(relative_path);
        if let Some(output_parent) = output_path.parent() {
            fs::create_dir_all(output_parent)?;
        }
        let mut output = File::create(&output_path)?;
        output.write_all(&export_file.bytes)?;
        output.sync_all()?;
    }
    File::open(temporary.path())?.sync_all()?;
    let completed_path = temporary.keep();

    activate_completed_export(&completed_path, destination, replace)
}

pub fn write_export_file_atomic(
    destination: &Path,
    replace: bool,
    bytes: &[u8],
) -> Result<(), HtmlExportError> {
    write_export_bundle_atomic(destination, replace, bytes, &[])
}

pub fn write_export_bundle_atomic(
    destination: &Path,
    replace: bool,
    bytes: &[u8],
    sidecars: &[HtmlExportFile],
) -> Result<(), HtmlExportError> {
    if bytes.len() > MAX_EXPORT_FILE_BYTES {
        return Err(HtmlExportError::FileTooLarge(
            destination.to_string_lossy().to_string(),
        ));
    }
    if !sidecars.is_empty() {
        validate_export_files(sidecars)?;
        let total_sidecar_bytes = sidecars.iter().try_fold(0_usize, |total, file| {
            total
                .checked_add(file.bytes.len())
                .ok_or(HtmlExportError::TotalSizeLimit)
        })?;
        if total_sidecar_bytes
            .checked_add(bytes.len())
            .ok_or(HtmlExportError::TotalSizeLimit)?
            > MAX_EXPORT_TOTAL_BYTES
        {
            return Err(HtmlExportError::TotalSizeLimit);
        }
    }
    let parent = destination
        .parent()
        .filter(|parent| !parent.as_os_str().is_empty())
        .ok_or(HtmlExportError::MissingParentDirectory)?;
    fs::create_dir_all(parent)?;
    if let Some(metadata) = export_path_metadata(destination)? {
        if metadata.file_type().is_symlink() || !metadata.is_file() {
            return Err(HtmlExportError::DestinationTypeMismatch);
        }
        if !replace {
            return Err(HtmlExportError::DestinationExists);
        }
    }
    if !sidecars.is_empty() {
        return write_export_bundle_with_sidecars(destination, replace, bytes, sidecars, parent);
    }
    let temporary = Builder::new()
        .prefix(".xxmind-export-")
        .suffix(".tmp")
        .tempfile_in(parent)?;
    temporary.as_file().write_all(bytes)?;
    temporary.as_file().sync_all()?;
    if !destination.exists() {
        return match temporary.persist_noclobber(destination) {
            Ok(_) => Ok(()),
            Err(error) if error.error.kind() == std::io::ErrorKind::AlreadyExists => {
                Err(HtmlExportError::DestinationExists)
            }
            Err(error) => Err(HtmlExportError::Io(error.error)),
        };
    }
    let (_, temporary_path) = temporary
        .keep()
        .map_err(|error| HtmlExportError::Io(error.error))?;

    activate_completed_file(&temporary_path, destination, replace)
}

fn write_export_bundle_with_sidecars(
    destination: &Path,
    replace: bool,
    bytes: &[u8],
    sidecars: &[HtmlExportFile],
    parent: &Path,
) -> Result<(), HtmlExportError> {
    let sidecar_targets = sidecars
        .iter()
        .map(|file| parent.join(&file.path))
        .collect::<Vec<_>>();
    if sidecar_targets.iter().any(|target| target == destination) {
        return Err(HtmlExportError::DuplicatePath(
            destination.to_string_lossy().to_string(),
        ));
    }
    for target in &sidecar_targets {
        if let Some(metadata) = export_path_metadata(target)? {
            if metadata.file_type().is_symlink() || !metadata.is_file() {
                return Err(HtmlExportError::DestinationTypeMismatch);
            }
        }
        if let Some(target_parent) = target.parent() {
            if has_unsafe_ancestor(target_parent, parent)? {
                return Err(HtmlExportError::DestinationTypeMismatch);
            }
        }
    }
    if !replace && sidecar_targets.iter().any(|target| target.exists()) {
        return Err(HtmlExportError::DestinationExists);
    }

    let staged = Builder::new()
        .prefix(".xxmind-bundle-")
        .tempdir_in(parent)?;
    let staged_primary = staged.path().join("primary");
    write_synced_file(&staged_primary, bytes)?;
    let mut staged_sidecars = Vec::with_capacity(sidecars.len());
    for (index, file) in sidecars.iter().enumerate() {
        let path = staged.path().join(format!("sidecar-{index}"));
        write_synced_file(&path, &file.bytes)?;
        staged_sidecars.push(path);
    }
    File::open(staged.path())?.sync_all()?;

    let backup = Builder::new()
        .prefix(".xxmind-backup-")
        .tempdir_in(parent)?;
    let mut backups = Vec::new();
    let mut activated = Vec::new();
    let targets = sidecar_targets
        .iter()
        .cloned()
        .chain(std::iter::once(destination.to_path_buf()))
        .collect::<Vec<_>>();
    for (index, target) in targets.iter().enumerate() {
        if target.exists() {
            if !replace {
                return Err(HtmlExportError::DestinationExists);
            }
            let backup_path = backup.path().join(format!("file-{index}"));
            if let Err(error) = fs::rename(target, &backup_path) {
                if let Err(restore_error) = restore_backups(&backups) {
                    let _ = backup.keep();
                    return Err(HtmlExportError::Activate(format!(
                        "{error}; restoring the previous export also failed: {restore_error}"
                    )));
                }
                return Err(HtmlExportError::Io(error));
            }
            backups.push((target.clone(), backup_path));
        }
    }

    let activation_result = (|| {
        for (staged_path, target) in staged_sidecars.iter().zip(&sidecar_targets) {
            if let Some(target_parent) = target.parent() {
                fs::create_dir_all(target_parent)?;
            }
            if target.exists() {
                return Err(HtmlExportError::DestinationExists);
            }
            fs::rename(staged_path, target)?;
            activated.push(target.clone());
        }
        if destination.exists() {
            return Err(HtmlExportError::DestinationExists);
        }
        fs::rename(&staged_primary, destination)?;
        activated.push(destination.to_path_buf());
        Ok(())
    })();

    if let Err(error) = activation_result {
        for target in activated.iter().rev() {
            let _ = fs::remove_file(target);
        }
        if let Err(restore_error) = restore_backups(&backups) {
            let _ = backup.keep();
            return Err(HtmlExportError::Activate(format!(
                "{error}; restoring the previous export also failed: {restore_error}"
            )));
        }
        return Err(error);
    }
    Ok(())
}

fn restore_backups(backups: &[(PathBuf, PathBuf)]) -> Result<(), std::io::Error> {
    for (target, backup_path) in backups.iter().rev() {
        if let Some(target_parent) = target.parent() {
            fs::create_dir_all(target_parent)?;
        }
        fs::rename(backup_path, target)?;
    }
    Ok(())
}

fn export_path_metadata(path: &Path) -> Result<Option<fs::Metadata>, HtmlExportError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(HtmlExportError::Io(error)),
    }
}

fn has_unsafe_ancestor(path: &Path, boundary: &Path) -> Result<bool, HtmlExportError> {
    let mut current = path;
    loop {
        if current == boundary {
            return Ok(false);
        }
        if let Some(metadata) = export_path_metadata(current)? {
            if metadata.file_type().is_symlink() || !metadata.is_dir() {
                return Ok(true);
            }
        }
        current = current
            .parent()
            .ok_or(HtmlExportError::MissingParentDirectory)?;
    }
}

fn write_synced_file(path: &Path, bytes: &[u8]) -> Result<(), HtmlExportError> {
    let mut file = File::create(path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    Ok(())
}

fn activate_completed_file(
    completed_path: &Path,
    destination: &Path,
    replace: bool,
) -> Result<(), HtmlExportError> {
    if !destination.exists() {
        return fs::rename(completed_path, destination).map_err(HtmlExportError::Io);
    }
    if !destination.is_file() {
        let _ = fs::remove_file(completed_path);
        return Err(HtmlExportError::DestinationTypeMismatch);
    }
    if !replace {
        let _ = fs::remove_file(completed_path);
        return Err(HtmlExportError::DestinationExists);
    }
    let parent = destination
        .parent()
        .ok_or(HtmlExportError::MissingParentDirectory)?;
    let backup = parent.join(format!(".xxmind-file-backup-{}", Uuid::new_v4()));
    fs::rename(destination, &backup)?;
    match fs::rename(completed_path, destination) {
        Ok(()) => {
            let _ = fs::remove_file(backup);
            Ok(())
        }
        Err(error) => {
            let restore_result = fs::rename(&backup, destination);
            if let Err(restore_error) = restore_result {
                return Err(HtmlExportError::Activate(format!(
                    "{error}; restoring the previous export also failed: {restore_error}"
                )));
            }
            Err(HtmlExportError::Activate(error.to_string()))
        }
    }
}

fn validate_export_files(files: &[HtmlExportFile]) -> Result<(), HtmlExportError> {
    if files.is_empty() {
        return Err(HtmlExportError::EmptyExport);
    }
    if files.len() > MAX_EXPORT_FILES {
        return Err(HtmlExportError::TooManyFiles);
    }
    let mut paths = HashSet::new();
    let mut total_bytes = 0_usize;
    for export_file in files {
        let path = PathBuf::from(&export_file.path);
        if export_file.path.is_empty()
            || path.is_absolute()
            || path.components().any(|component| {
                matches!(
                    component,
                    Component::ParentDir | Component::RootDir | Component::Prefix(_)
                )
            })
        {
            return Err(HtmlExportError::UnsafePath(export_file.path.clone()));
        }
        if !paths.insert(path) {
            return Err(HtmlExportError::DuplicatePath(export_file.path.clone()));
        }
        if export_file.bytes.len() > MAX_EXPORT_FILE_BYTES {
            return Err(HtmlExportError::FileTooLarge(export_file.path.clone()));
        }
        total_bytes = total_bytes
            .checked_add(export_file.bytes.len())
            .ok_or(HtmlExportError::TotalSizeLimit)?;
        if total_bytes > MAX_EXPORT_TOTAL_BYTES {
            return Err(HtmlExportError::TotalSizeLimit);
        }
    }
    Ok(())
}

fn activate_completed_export(
    completed_path: &Path,
    destination: &Path,
    replace: bool,
) -> Result<(), HtmlExportError> {
    if !destination.exists() {
        return fs::rename(completed_path, destination).map_err(HtmlExportError::Io);
    }
    if !destination.is_dir() {
        return Err(HtmlExportError::DestinationTypeMismatch);
    }
    if !replace {
        return Err(HtmlExportError::DestinationExists);
    }

    let parent = destination
        .parent()
        .ok_or(HtmlExportError::MissingParentDirectory)?;
    let backup = parent.join(format!(".xxmind-html-backup-{}", Uuid::new_v4()));
    fs::rename(destination, &backup)?;
    match fs::rename(completed_path, destination) {
        Ok(()) => {
            let _ = fs::remove_dir_all(backup);
            Ok(())
        }
        Err(error) => {
            let restore_result = fs::rename(&backup, destination);
            if let Err(restore_error) = restore_result {
                return Err(HtmlExportError::Activate(format!(
                    "{error}; restoring the previous export also failed: {restore_error}"
                )));
            }
            Err(HtmlExportError::Activate(error.to_string()))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        activate_completed_file, write_export_bundle_atomic, write_export_file_atomic,
        write_html_export_folder, HtmlExportError, HtmlExportFile,
    };
    use std::fs;
    #[cfg(unix)]
    use std::os::unix::fs::symlink;

    fn file(path: &str, content: &str) -> HtmlExportFile {
        HtmlExportFile {
            path: path.to_owned(),
            bytes: content.as_bytes().to_vec(),
        }
    }

    #[test]
    fn writes_spaces_and_non_ascii_paths() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("发布 导图");

        write_html_export_folder(
            &destination,
            false,
            &[
                file("index.html", "viewer"),
                file("assets/流程 图.png", "image"),
            ],
        )
        .unwrap();

        assert_eq!(
            fs::read_to_string(destination.join("index.html")).unwrap(),
            "viewer"
        );
        assert_eq!(
            fs::read_to_string(destination.join("assets/流程 图.png")).unwrap(),
            "image"
        );
    }

    #[test]
    fn requires_confirmation_and_replaces_only_after_success() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("existing");
        fs::create_dir(&destination).unwrap();
        fs::write(destination.join("old.txt"), "old").unwrap();

        let error = write_html_export_folder(&destination, false, &[file("index.html", "new")])
            .unwrap_err();
        assert!(matches!(error, HtmlExportError::DestinationExists));
        assert_eq!(
            fs::read_to_string(destination.join("old.txt")).unwrap(),
            "old"
        );

        write_html_export_folder(&destination, true, &[file("index.html", "new")]).unwrap();
        assert!(!destination.join("old.txt").exists());
        assert_eq!(
            fs::read_to_string(destination.join("index.html")).unwrap(),
            "new"
        );
    }

    #[test]
    fn rejects_unsafe_paths_without_leaving_a_partial_export() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("unsafe");

        let error = write_html_export_folder(
            &destination,
            false,
            &[file("index.html", "ok"), file("../outside.txt", "bad")],
        )
        .unwrap_err();

        assert!(matches!(error, HtmlExportError::UnsafePath(_)));
        assert!(!destination.exists());
        assert!(!parent.path().join("outside.txt").exists());
    }

    #[test]
    fn writes_files_without_replacing_existing_content_implicitly() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("export.svg");
        fs::write(&destination, "old").unwrap();

        assert!(matches!(
            write_export_file_atomic(&destination, false, b"new"),
            Err(HtmlExportError::DestinationExists)
        ));
        assert_eq!(fs::read_to_string(&destination).unwrap(), "old");

        write_export_file_atomic(&destination, true, b"new").unwrap();
        assert_eq!(fs::read_to_string(&destination).unwrap(), "new");
    }

    #[test]
    fn refuses_a_file_that_appears_after_staging_without_confirmation() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("export.svg");
        let completed = parent.path().join("completed.tmp");
        fs::write(&completed, "new").unwrap();
        fs::write(&destination, "appeared").unwrap();

        assert!(matches!(
            activate_completed_file(&completed, &destination, false),
            Err(HtmlExportError::DestinationExists)
        ));
        assert_eq!(fs::read_to_string(&destination).unwrap(), "appeared");
        assert!(!completed.exists());
    }

    #[test]
    fn rejects_destination_type_mismatches() {
        let parent = tempfile::tempdir().unwrap();
        let folder_destination = parent.path().join("export.svg");
        fs::create_dir(&folder_destination).unwrap();
        assert!(matches!(
            write_export_file_atomic(&folder_destination, true, b"new"),
            Err(HtmlExportError::DestinationTypeMismatch)
        ));

        let file_destination = parent.path().join("html-export");
        fs::write(&file_destination, "not a folder").unwrap();
        assert!(matches!(
            write_html_export_folder(&file_destination, true, &[file("index.html", "new")]),
            Err(HtmlExportError::DestinationTypeMismatch)
        ));
    }

    #[test]
    fn writes_and_replaces_a_primary_file_with_sidecars_as_one_request() {
        let parent = tempfile::tempdir().unwrap();
        let destination = parent.path().join("map.md");
        let sidecars = [file("assets/image-id/图.png", "image-v1")];

        write_export_bundle_atomic(&destination, false, b"# v1", &sidecars).unwrap();
        assert_eq!(fs::read_to_string(&destination).unwrap(), "# v1");
        assert_eq!(
            fs::read_to_string(parent.path().join("assets/image-id/图.png")).unwrap(),
            "image-v1"
        );

        let replacement = [file("assets/image-id/图.png", "image-v2")];
        assert!(matches!(
            write_export_bundle_atomic(&destination, false, b"# v2", &replacement),
            Err(HtmlExportError::DestinationExists)
        ));
        assert_eq!(fs::read_to_string(&destination).unwrap(), "# v1");
        assert_eq!(
            fs::read_to_string(parent.path().join("assets/image-id/图.png")).unwrap(),
            "image-v1"
        );

        write_export_bundle_atomic(&destination, true, b"# v2", &replacement).unwrap();
        assert_eq!(fs::read_to_string(&destination).unwrap(), "# v2");
        assert_eq!(
            fs::read_to_string(parent.path().join("assets/image-id/图.png")).unwrap(),
            "image-v2"
        );
    }

    #[cfg(unix)]
    #[test]
    fn rejects_sidecar_paths_that_traverse_an_existing_symlink() {
        let parent = tempfile::tempdir().unwrap();
        let outside = tempfile::tempdir().unwrap();
        let destination = parent.path().join("map.md");
        symlink(outside.path(), parent.path().join("assets")).unwrap();

        assert!(matches!(
            write_export_bundle_atomic(
                &destination,
                false,
                b"# map",
                &[file("assets/image-id/image.png", "image")],
            ),
            Err(HtmlExportError::DestinationTypeMismatch)
        ));
        assert!(!outside.path().join("image-id/image.png").exists());
    }
}
