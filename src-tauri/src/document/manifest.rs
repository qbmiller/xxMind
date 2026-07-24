use serde::{Deserialize, Serialize};
use std::time::{SystemTime, UNIX_EPOCH};

pub const CURRENT_FORMAT_VERSION: u32 = 1;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentManifest {
    pub format_version: u32,
    pub application_version: String,
    pub document_id: String,
    pub saved_at_unix_ms: u64,
}

impl DocumentManifest {
    pub fn new(document_id: impl Into<String>) -> Self {
        let saved_at_unix_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .try_into()
            .unwrap_or(u64::MAX);

        Self {
            format_version: CURRENT_FORMAT_VERSION,
            application_version: env!("CARGO_PKG_VERSION").to_owned(),
            document_id: document_id.into(),
            saved_at_unix_ms,
        }
    }
}
