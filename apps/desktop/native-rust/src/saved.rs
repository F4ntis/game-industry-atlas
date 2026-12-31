use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tempfile::NamedTempFile;

const STORAGE_FILE: &str = "saved-records.v1.json";
const STORAGE_VERSION: u32 = 1;
const MAX_SAVED_RECORDS: usize = 500;
const MAX_IDENTIFIER_LENGTH: usize = 200;
const MAX_LABEL_LENGTH: usize = 200;
const MAX_STORAGE_BYTES: u64 = 512 * 1024;

#[derive(Clone, Copy, Debug, Eq, Hash, PartialEq, Serialize, Deserialize)]
pub enum SavedRecordKind {
    #[serde(rename = "games")]
    Game,
    #[serde(rename = "developers")]
    Developer,
    #[serde(rename = "publishers")]
    Publisher,
}

impl SavedRecordKind {
    pub fn label(self) -> &'static str {
        match self {
            Self::Game => "GAME",
            Self::Developer => "DEVELOPER",
            Self::Publisher => "PUBLISHER",
        }
    }
}

#[derive(Clone, Debug, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedRecord {
    pub kind: SavedRecordKind,
    pub identifier: String,
    pub label: String,
    pub saved_at_unix_seconds: u64,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedRecordsFile {
    version: u32,
    records: Vec<SavedRecord>,
}

pub fn load_saved_records() -> Result<Vec<SavedRecord>, String> {
    let path = storage_path().ok_or_else(|| {
        "The operating system did not provide an application data directory.".to_owned()
    })?;
    load_from_path(&path)
}

pub fn save_saved_records(records: &[SavedRecord]) -> Result<(), String> {
    let path = storage_path().ok_or_else(|| {
        "The operating system did not provide an application data directory.".to_owned()
    })?;
    save_to_path(&path, records)
}

pub fn toggle_record(
    records: &[SavedRecord],
    kind: SavedRecordKind,
    identifier: &str,
    label: &str,
) -> Result<(Vec<SavedRecord>, bool), String> {
    let identifier = normalize_identifier(identifier)?;
    let label = normalize_label(label, &identifier);
    let mut updated = normalize_records(records.to_vec());

    if let Some(index) = updated
        .iter()
        .position(|record| record.kind == kind && record.identifier == identifier)
    {
        updated.remove(index);
        return Ok((updated, false));
    }

    if updated.len() >= MAX_SAVED_RECORDS {
        return Err(format!(
            "The saved-record limit of {MAX_SAVED_RECORDS} has been reached. Remove an existing record first."
        ));
    }

    updated.push(SavedRecord {
        kind,
        identifier,
        label,
        saved_at_unix_seconds: current_unix_seconds(),
    });

    Ok((updated, true))
}

fn storage_path() -> Option<PathBuf> {
    ProjectDirs::from("com", "F4ntis", "GAME INDUSTRY ATLAS")
        .map(|directories| directories.config_dir().join(STORAGE_FILE))
}

fn load_from_path(path: &Path) -> Result<Vec<SavedRecord>, String> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => {
            return Err(format!("Could not inspect saved records: {error}"));
        }
    };

    if metadata.len() > MAX_STORAGE_BYTES {
        return Err(format!(
            "The saved-record file exceeds the {} KiB safety limit. It was left unchanged.",
            MAX_STORAGE_BYTES / 1024
        ));
    }

    let contents =
        fs::read(path).map_err(|error| format!("Could not read saved records: {error}"))?;
    if contents.len() as u64 > MAX_STORAGE_BYTES {
        return Err(
            "The saved-record file exceeds the safety limit. It was left unchanged.".to_owned(),
        );
    }

    let stored: SavedRecordsFile = serde_json::from_slice(&contents)
        .map_err(|_| "The saved-record file is invalid JSON. It was left unchanged.".to_owned())?;

    if stored.version != STORAGE_VERSION {
        return Err(format!(
            "Saved-record format version {} is not supported by this build. The file was left unchanged.",
            stored.version
        ));
    }

    Ok(normalize_records(stored.records))
}

fn save_to_path(path: &Path, records: &[SavedRecord]) -> Result<(), String> {
    let normalized = normalize_records(records.to_vec());
    let payload = serde_json::to_vec_pretty(&SavedRecordsFile {
        version: STORAGE_VERSION,
        records: normalized,
    })
    .map_err(|error| format!("Could not serialize saved records: {error}"))?;

    if payload.len() as u64 > MAX_STORAGE_BYTES {
        return Err("The saved-record data exceeds the storage safety limit.".to_owned());
    }

    let parent = path
        .parent()
        .ok_or_else(|| "The saved-record path is invalid.".to_owned())?;
    fs::create_dir_all(parent)
        .map_err(|error| format!("Could not create the saved-record directory: {error}"))?;

    let mut temporary = NamedTempFile::new_in(parent)
        .map_err(|error| format!("Could not create a temporary saved-record file: {error}"))?;
    temporary
        .write_all(&payload)
        .map_err(|error| format!("Could not write saved records: {error}"))?;
    temporary
        .as_file()
        .sync_all()
        .map_err(|error| format!("Could not flush saved records to disk: {error}"))?;

    temporary.persist(path).map_err(|error| {
        format!(
            "Could not safely replace the saved-record file: {}",
            error.error
        )
    })?;

    Ok(())
}

fn normalize_records(records: Vec<SavedRecord>) -> Vec<SavedRecord> {
    let mut normalized = Vec::with_capacity(records.len().min(MAX_SAVED_RECORDS));
    let mut seen = HashSet::with_capacity(records.len().min(MAX_SAVED_RECORDS));

    for record in records {
        let Ok(identifier) = normalize_identifier(&record.identifier) else {
            continue;
        };
        if record.saved_at_unix_seconds == 0 {
            continue;
        }

        let key = (record.kind, identifier.clone());
        if !seen.insert(key) {
            continue;
        }

        normalized.push(SavedRecord {
            kind: record.kind,
            label: normalize_label(&record.label, &identifier),
            identifier,
            saved_at_unix_seconds: record.saved_at_unix_seconds,
        });

        if normalized.len() >= MAX_SAVED_RECORDS {
            break;
        }
    }

    normalized
}

fn normalize_identifier(value: &str) -> Result<String, String> {
    let identifier = value.trim();
    if identifier.is_empty()
        || identifier.chars().count() > MAX_IDENTIFIER_LENGTH
        || identifier.chars().any(char::is_control)
    {
        return Err("The record identifier is invalid.".to_owned());
    }

    Ok(identifier.to_owned())
}

fn normalize_label(value: &str, fallback: &str) -> String {
    let cleaned = value
        .chars()
        .filter(|character| !character.is_control())
        .collect::<String>();
    let normalized = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let label = normalized
        .chars()
        .take(MAX_LABEL_LENGTH)
        .collect::<String>();

    if label.is_empty() {
        fallback.chars().take(MAX_LABEL_LENGTH).collect()
    } else {
        label
    }
}

fn current_unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        .max(1)
}

#[cfg(test)]
mod tests {
    use super::{
        MAX_SAVED_RECORDS, SavedRecord, SavedRecordKind, load_from_path, normalize_records,
        save_to_path, toggle_record,
    };
    use std::fs;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn sample(kind: SavedRecordKind, identifier: &str, label: &str) -> SavedRecord {
        SavedRecord {
            kind,
            identifier: identifier.to_owned(),
            label: label.to_owned(),
            saved_at_unix_seconds: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs()
                .max(1),
        }
    }

    #[test]
    fn normalizes_invalid_entries_labels_and_duplicates() {
        let records = vec![
            sample(SavedRecordKind::Game, " game-001 ", "  Example\n Game  "),
            sample(SavedRecordKind::Game, "game-001", "Duplicate"),
            sample(SavedRecordKind::Developer, "game-001", "Example Studio"),
            sample(SavedRecordKind::Publisher, "bad\nidentifier", "Invalid"),
        ];

        let normalized = normalize_records(records);
        assert_eq!(normalized.len(), 2);
        assert_eq!(normalized[0].identifier, "game-001");
        assert_eq!(normalized[0].label, "Example Game");
        assert_eq!(normalized[1].kind, SavedRecordKind::Developer);
    }

    #[test]
    fn toggles_only_the_matching_kind_and_identifier() {
        let existing = sample(SavedRecordKind::Game, "same-id", "Example Game");
        let records = vec![existing];

        let (with_publisher, saved) = toggle_record(
            &records,
            SavedRecordKind::Publisher,
            "same-id",
            "Example Publisher",
        )
        .expect("publisher can share an identifier with a game");
        assert!(saved);
        assert_eq!(with_publisher.len(), 2);

        let (without_game, saved) = toggle_record(
            &with_publisher,
            SavedRecordKind::Game,
            "same-id",
            "Example Game",
        )
        .expect("existing record can be removed");
        assert!(!saved);
        assert_eq!(without_game.len(), 1);
        assert_eq!(without_game[0].kind, SavedRecordKind::Publisher);
    }

    #[test]
    fn enforces_the_five_hundred_record_limit() {
        let records = (0..MAX_SAVED_RECORDS)
            .map(|index| sample(SavedRecordKind::Game, &format!("game-{index}"), "Game"))
            .collect::<Vec<_>>();

        assert!(toggle_record(&records, SavedRecordKind::Game, "game-new", "New game",).is_err());
    }

    #[test]
    fn saves_and_reloads_the_versioned_file() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("saved-records.json");
        let records = vec![
            sample(SavedRecordKind::Game, "game-001", "Example Game"),
            sample(SavedRecordKind::Developer, "studio-001", "Example Studio"),
        ];

        save_to_path(&path, &records).expect("records should save");
        let updated_records = vec![records[1].clone()];
        save_to_path(&path, &updated_records).expect("existing file should be atomically replaced");

        let reloaded = load_from_path(&path).expect("records should load");
        assert_eq!(reloaded.len(), 1);
        assert_eq!(reloaded[0].kind, SavedRecordKind::Developer);
        assert_eq!(reloaded[0].identifier, "studio-001");
    }

    #[test]
    fn refuses_an_unknown_version_without_modifying_the_file() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("saved-records.json");
        let original = br#"{"version":99,"records":[]}"#.to_vec();
        fs::write(&path, &original).expect("fixture should write");

        assert!(load_from_path(&path).is_err());
        assert_eq!(
            fs::read(&path).expect("file should remain readable"),
            original
        );
    }

    #[test]
    fn refuses_oversized_saved_record_files() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("saved-records.json");
        let contents = vec![b'x'; 512 * 1024 + 1];
        fs::write(&path, contents).expect("fixture should write");

        assert!(load_from_path(&path).is_err());
    }
}
