use super::{
    archive::DocumentArchiveError,
    manifest::{DocumentManifest, CURRENT_FORMAT_VERSION},
};

pub fn ensure_supported_manifest(manifest: &DocumentManifest) -> Result<(), DocumentArchiveError> {
    if manifest.format_version > CURRENT_FORMAT_VERSION {
        return Err(DocumentArchiveError::UnsupportedFormatVersion(
            manifest.format_version,
        ));
    }
    if manifest.format_version == 0 {
        return Err(DocumentArchiveError::UnsupportedFormatVersion(0));
    }
    Ok(())
}
