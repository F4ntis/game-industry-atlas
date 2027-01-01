use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::{Read, Write};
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

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct LegacySavedImport {
    pub records: Vec<SavedRecord>,
    pub skipped_duplicates: usize,
    pub skipped_invalid: usize,
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SavedImportSummary {
    pub imported: usize,
    pub skipped_duplicates: usize,
    pub skipped_invalid: usize,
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

pub fn read_legacy_export_file(path: &Path) -> Result<LegacySavedImport, String> {
    let file = fs::File::open(path)
        .map_err(|_| "Could not open the selected saved-record export.".to_owned())?;
    let mut contents = Vec::with_capacity(8 * 1024);
    file.take(MAX_STORAGE_BYTES + 1)
        .read_to_end(&mut contents)
        .map_err(|_| "Could not read the selected saved-record export.".to_owned())?;

    parse_legacy_saved_export(&contents)
}

pub fn parse_legacy_saved_export(contents: &[u8]) -> Result<LegacySavedImport, String> {
    if contents.is_empty() {
        return Err("The selected saved-record export is empty.".to_owned());
    }
    if contents.len() as u64 > MAX_STORAGE_BYTES {
        return Err(
            "The selected saved-record export exceeds the 512 KiB safety limit.".to_owned(),
        );
    }

    let legacy_records: Vec<LegacySavedRecord> =
        serde_json::from_slice(contents).map_err(|_| {
            "The selected file is not a valid GAME INDUSTRY ATLAS saved-record JSON export."
                .to_owned()
        })?;

    if legacy_records.len() > MAX_SAVED_RECORDS {
        return Err(format!(
            "The export contains more than {MAX_SAVED_RECORDS} records and was not imported."
        ));
    }

    let mut import = LegacySavedImport::default();
    let mut seen = HashSet::with_capacity(legacy_records.len());

    for record in legacy_records {
        let kind = match record.kind.as_deref() {
            Some("games") => SavedRecordKind::Game,
            Some("developers") => SavedRecordKind::Developer,
            Some("publishers") => SavedRecordKind::Publisher,
            _ => {
                import.skipped_invalid += 1;
                continue;
            }
        };

        let Some(identifier) = record.identifier.as_deref() else {
            import.skipped_invalid += 1;
            continue;
        };
        let Ok(identifier) = normalize_identifier(identifier) else {
            import.skipped_invalid += 1;
            continue;
        };

        if !seen.insert((kind, identifier.clone())) {
            import.skipped_duplicates += 1;
            continue;
        }

        let label = normalize_label(record.label.as_deref().unwrap_or(""), &identifier);
        let saved_at_unix_seconds = record
            .saved_at
            .as_deref()
            .and_then(parse_legacy_utc_timestamp)
            .unwrap_or_else(current_unix_seconds);

        import.records.push(SavedRecord {
            kind,
            identifier,
            label,
            saved_at_unix_seconds,
        });
    }

    Ok(import)
}

pub fn merge_legacy_saved_records(
    existing: &[SavedRecord],
    import: LegacySavedImport,
) -> Result<(Vec<SavedRecord>, SavedImportSummary), String> {
    let mut merged = normalize_records(existing.to_vec());
    let mut seen = merged
        .iter()
        .map(|record| (record.kind, record.identifier.clone()))
        .collect::<HashSet<_>>();
    let mut summary = SavedImportSummary {
        skipped_duplicates: import.skipped_duplicates,
        skipped_invalid: import.skipped_invalid,
        ..SavedImportSummary::default()
    };

    for record in import.records {
        let identifier = normalize_identifier(&record.identifier)?;
        if !seen.insert((record.kind, identifier.clone())) {
            summary.skipped_duplicates += 1;
            continue;
        }
        if merged.len() >= MAX_SAVED_RECORDS {
            return Err(format!(
                "The import would exceed the {MAX_SAVED_RECORDS}-record limit. Remove existing records and retry; no changes were saved."
            ));
        }

        merged.push(SavedRecord {
            kind: record.kind,
            identifier,
            label: normalize_label(&record.label, &record.identifier),
            saved_at_unix_seconds: record.saved_at_unix_seconds.max(1),
        });
        summary.imported += 1;
    }

    Ok((merged, summary))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacySavedRecord {
    kind: Option<String>,
    identifier: Option<String>,
    label: Option<String>,
    saved_at: Option<String>,
}

fn parse_legacy_utc_timestamp(value: &str) -> Option<u64> {
    let bytes = value.as_bytes();
    if bytes.len() < 20
        || bytes.get(4) != Some(&b'-')
        || bytes.get(7) != Some(&b'-')
        || !matches!(bytes.get(10), Some(b'T'))
        || bytes.get(13) != Some(&b':')
        || bytes.get(16) != Some(&b':')
    {
        return None;
    }

    let year = parse_ascii_digits(&bytes[0..4])?;
    let month = parse_ascii_digits(&bytes[5..7])?;
    let day = parse_ascii_digits(&bytes[8..10])?;
    let hour = parse_ascii_digits(&bytes[11..13])?;
    let minute = parse_ascii_digits(&bytes[14..16])?;
    let second = parse_ascii_digits(&bytes[17..19])?;

    if !(1..=9999).contains(&year)
        || !(1..=12).contains(&month)
        || day == 0
        || day > days_in_month(year, month)
        || hour > 23
        || minute > 59
        || second > 59
    {
        return None;
    }

    let mut cursor = 19;
    if bytes.get(cursor) == Some(&b'.') {
        cursor += 1;
        let fraction_start = cursor;
        while bytes.get(cursor).is_some_and(u8::is_ascii_digit) {
            cursor += 1;
        }
        if cursor == fraction_start {
            return None;
        }
    }

    let timezone_offset = match bytes.get(cursor) {
        Some(b'Z') if cursor + 1 == bytes.len() => 0_i64,
        Some(sign @ (b'+' | b'-'))
            if cursor + 6 == bytes.len() && bytes.get(cursor + 3) == Some(&b':') =>
        {
            let offset_hours = parse_ascii_digits(&bytes[cursor + 1..cursor + 3])?;
            let offset_minutes = parse_ascii_digits(&bytes[cursor + 4..cursor + 6])?;
            if offset_hours > 23 || offset_minutes > 59 {
                return None;
            }
            let magnitude = i64::from(offset_hours * 3_600 + offset_minutes * 60);
            if *sign == b'+' { magnitude } else { -magnitude }
        }
        _ => return None,
    };

    let days = days_from_civil(year, month, day);
    let local_seconds = days
        .checked_mul(86_400)?
        .checked_add(i64::from(hour * 3_600 + minute * 60 + second))?;
    u64::try_from(local_seconds.checked_sub(timezone_offset)?).ok()
}

fn parse_ascii_digits(value: &[u8]) -> Option<u32> {
    if value.is_empty() || !value.iter().all(u8::is_ascii_digit) {
        return None;
    }
    std::str::from_utf8(value).ok()?.parse().ok()
}

fn days_in_month(year: u32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) => 29,
        2 => 28,
        _ => 0,
    }
}

fn days_from_civil(year: u32, month: u32, day: u32) -> i64 {
    let year = i64::from(year);
    let month = i64::from(month);
    let day = i64::from(day);
    let adjusted_year = year - if month <= 2 { 1 } else { 0 };
    let era = (if adjusted_year >= 0 {
        adjusted_year
    } else {
        adjusted_year - 399
    }) / 400;
    let year_of_era = adjusted_year - era * 400;
    let adjusted_month = month + if month > 2 { -3 } else { 9 };
    let day_of_year = (153 * adjusted_month + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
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

fn read_storage_contents<R: Read>(reader: R) -> Result<Vec<u8>, String> {
    let mut contents = Vec::with_capacity(8 * 1024);
    reader
        .take(MAX_STORAGE_BYTES + 1)
        .read_to_end(&mut contents)
        .map_err(|_| {
            "Could not read saved records. The existing file was left unchanged.".to_owned()
        })?;

    if contents.len() as u64 > MAX_STORAGE_BYTES {
        return Err(format!(
            "The saved-record file exceeds the {} KiB safety limit. It was left unchanged.",
            MAX_STORAGE_BYTES / 1024
        ));
    }

    Ok(contents)
}

fn load_from_path(path: &Path) -> Result<Vec<SavedRecord>, String> {
    let file = match fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(error) => {
            return Err(format!("Could not open saved records: {error}"));
        }
    };
    let metadata = file
        .metadata()
        .map_err(|error| format!("Could not inspect saved records: {error}"))?;
    if !metadata.is_file() {
        return Err(
            "The saved-record path is not a regular file. The existing data was left unchanged."
                .to_owned(),
        );
    }
    if metadata.len() > MAX_STORAGE_BYTES {
        return Err(format!(
            "The saved-record file exceeds the {} KiB safety limit. It was left unchanged.",
            MAX_STORAGE_BYTES / 1024
        ));
    }

    // The metadata check is only an early rejection. The reader cap also protects
    // against a file growing after metadata was inspected.
    let contents = read_storage_contents(file)?;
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
        MAX_SAVED_RECORDS, MAX_STORAGE_BYTES, SavedRecord, SavedRecordKind, load_from_path,
        normalize_records, read_storage_contents, save_to_path, toggle_record,
    };
    use std::fs;
    use std::io::{self, Read};
    use std::sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    };
    use std::time::{SystemTime, UNIX_EPOCH};

    struct EndlessReader {
        bytes_read: Arc<AtomicUsize>,
    }

    impl Read for EndlessReader {
        fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
            let count = buffer.len().min(8 * 1024);
            buffer[..count].fill(b' ');
            self.bytes_read.fetch_add(count, Ordering::SeqCst);
            Ok(count)
        }
    }

    #[test]
    fn bounded_storage_reader_stops_at_limit_plus_one_if_the_file_grows() {
        let bytes_read = Arc::new(AtomicUsize::new(0));
        let error = read_storage_contents(EndlessReader {
            bytes_read: Arc::clone(&bytes_read),
        })
        .expect_err("a stream larger than the storage limit must be rejected");

        assert!(error.contains("512 KiB"));
        assert_eq!(
            bytes_read.load(Ordering::SeqCst),
            MAX_STORAGE_BYTES as usize + 1,
            "the reader must not consume beyond the 512 KiB plus one-byte detection limit",
        );
    }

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
    fn parses_legacy_tauri_export_and_preserves_iso_dates() {
        use super::parse_legacy_saved_export;

        let bytes = br#"[
            {
                "kind": "games",
                "identifier": "game-001",
                "label": " Example Game ",
                "savedAt": "1970-01-01T00:00:10.000Z"
            },
            {
                "kind": "developers",
                "identifier": "studio-001",
                "label": "Example Studio",
                "savedAt": "1970-01-01T01:00:00+01:00"
            }
        ]"#;

        let imported = parse_legacy_saved_export(bytes).expect("legacy export should parse");
        assert_eq!(imported.records.len(), 2);
        assert_eq!(imported.records[0].saved_at_unix_seconds, 10);
        assert_eq!(imported.records[0].label, "Example Game");
        assert_eq!(imported.records[1].saved_at_unix_seconds, 0);
    }

    #[test]
    fn skips_invalid_and_duplicate_legacy_entries_without_losing_valid_records() {
        use super::parse_legacy_saved_export;

        let bytes = br#"[
            {"kind":"games","identifier":"game-001","label":"First","savedAt":null},
            {"kind":"games","identifier":"game-001","label":"Duplicate","savedAt":null},
            {"kind":"unknown","identifier":"bad","label":"Unsupported","savedAt":null},
            {"kind":"publishers","identifier":"bad\nidentifier","label":"Invalid","savedAt":null},
            {"kind":"developers","identifier":"studio-001","label":"Studio","savedAt":"not-a-date"}
        ]"#;

        let imported = parse_legacy_saved_export(bytes).expect("legacy array should parse");
        assert_eq!(imported.records.len(), 2);
        assert_eq!(imported.skipped_duplicates, 1);
        assert_eq!(imported.skipped_invalid, 2);
        assert!(
            imported
                .records
                .iter()
                .all(|record| record.saved_at_unix_seconds > 0)
        );
    }

    #[test]
    fn merges_legacy_records_without_overwriting_existing_entries() {
        use super::{LegacySavedImport, merge_legacy_saved_records};

        let existing = vec![sample(SavedRecordKind::Game, "game-001", "Original title")];
        let import = LegacySavedImport {
            records: vec![
                sample(SavedRecordKind::Game, "game-001", "Changed title"),
                sample(SavedRecordKind::Developer, "studio-001", "Example Studio"),
            ],
            skipped_duplicates: 1,
            skipped_invalid: 2,
        };

        let (merged, summary) =
            merge_legacy_saved_records(&existing, import).expect("merge should succeed");
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].label, "Original title");
        assert_eq!(merged[1].identifier, "studio-001");
        assert_eq!(summary.imported, 1);
        assert_eq!(summary.skipped_duplicates, 2);
        assert_eq!(summary.skipped_invalid, 2);
    }

    #[test]
    fn refuses_legacy_import_that_would_exceed_the_saved_record_limit() {
        use super::{LegacySavedImport, merge_legacy_saved_records};

        let existing = (0..MAX_SAVED_RECORDS)
            .map(|index| sample(SavedRecordKind::Game, &format!("game-{index}"), "Game"))
            .collect::<Vec<_>>();
        let import = LegacySavedImport {
            records: vec![sample(SavedRecordKind::Developer, "studio-001", "Studio")],
            ..LegacySavedImport::default()
        };

        let error = merge_legacy_saved_records(&existing, import)
            .expect_err("over-capacity import must fail atomically");
        assert!(error.contains("no changes were saved"));
        assert_eq!(existing.len(), MAX_SAVED_RECORDS);
    }

    #[test]
    fn rejects_invalid_and_oversized_legacy_json_files() {
        use super::{MAX_STORAGE_BYTES, parse_legacy_saved_export};

        assert!(parse_legacy_saved_export(b"not-json").is_err());
        assert!(parse_legacy_saved_export(&[]).is_err());
        assert!(parse_legacy_saved_export(&vec![b' '; MAX_STORAGE_BYTES as usize + 1]).is_err());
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
    fn refuses_empty_malformed_and_non_utf8_files_without_modifying_them() {
        let directory = tempfile::tempdir().expect("temporary directory");
        let path = directory.path().join("saved-records.json");

        for original in [Vec::new(), b"{not-json".to_vec(), vec![0xff, 0xfe, 0xfd]] {
            fs::write(&path, &original).expect("fixture should write");
            assert!(load_from_path(&path).is_err());
            assert_eq!(
                fs::read(&path).expect("original remains readable"),
                original,
                "invalid saved data must never be silently replaced or erased",
            );
        }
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
