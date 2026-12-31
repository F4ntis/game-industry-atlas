use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tempfile::NamedTempFile;

const SETTINGS_FILE: &str = "settings.toml";
const MAX_SETTINGS_BYTES: u64 = 16 * 1024;

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub backend_url: String,
}

impl AppConfig {
    pub fn load() -> Result<Self, String> {
        let path = settings_path().ok_or_else(|| {
            "The operating system did not provide an application config directory.".to_owned()
        })?;
        load_from_path(&path)
    }

    pub fn save(&self) -> Result<(), String> {
        let path = settings_path().ok_or_else(|| {
            "The operating system did not provide an application config directory.".to_owned()
        })?;
        save_to_path(&path, self)
    }
}

fn settings_path() -> Option<PathBuf> {
    ProjectDirs::from("com", "F4ntis", "GAME INDUSTRY ATLAS")
        .map(|directories| directories.config_dir().join(SETTINGS_FILE))
}

fn load_from_path(path: &Path) -> Result<AppConfig, String> {
    let file = match fs::File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            return Ok(AppConfig::default());
        }
        Err(_) => {
            return Err(
                "The local settings file could not be opened. The existing file was left unchanged."
                    .to_owned(),
            );
        }
    };

    let mut contents = Vec::with_capacity(1024);
    file.take(MAX_SETTINGS_BYTES + 1)
        .read_to_end(&mut contents)
        .map_err(|_| {
            "The local settings file could not be read. The existing file was left unchanged."
                .to_owned()
        })?;

    if contents.len() as u64 > MAX_SETTINGS_BYTES {
        return Err(
            "The local settings file exceeds the 16 KiB safety limit. The existing file was left unchanged."
                .to_owned(),
        );
    }

    let text = String::from_utf8(contents).map_err(|_| {
        "The local settings file is not valid UTF-8. The existing file was left unchanged."
            .to_owned()
    })?;
    toml::from_str(&text).map_err(|_| {
        "The local settings file contains invalid TOML. The existing file was left unchanged."
            .to_owned()
    })
}

fn save_to_path(path: &Path, config: &AppConfig) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "The application config path is invalid.".to_owned())?;

    fs::create_dir_all(parent)
        .map_err(|_| "Could not create the application settings directory.".to_owned())?;

    let contents = toml::to_string_pretty(config)
        .map_err(|_| "Could not serialize application settings.".to_owned())?;

    if contents.len() as u64 > MAX_SETTINGS_BYTES {
        return Err("The application settings exceed the 16 KiB safety limit.".to_owned());
    }

    let mut temporary = NamedTempFile::new_in(parent)
        .map_err(|_| "Could not create a temporary settings file.".to_owned())?;
    temporary.write_all(contents.as_bytes()).map_err(|_| {
        "Could not write the temporary settings file; the previous settings were retained."
            .to_owned()
    })?;
    temporary.as_file().sync_all().map_err(|_| {
        "Could not flush the temporary settings file; the previous settings were retained."
            .to_owned()
    })?;
    temporary.persist(path).map_err(|_| {
        "Could not atomically replace the settings file; the previous settings were retained."
            .to_owned()
    })?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{AppConfig, MAX_SETTINGS_BYTES, load_from_path, save_to_path};
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn config_defaults_to_an_unconfigured_backend() {
        let config = AppConfig::default();
        assert!(config.backend_url.is_empty());
    }

    #[test]
    fn config_serializes_only_the_backend_address() {
        let config = AppConfig {
            backend_url: "https://api.example.org".to_owned(),
        };

        let serialized = toml::to_string(&config).expect("config should serialize");
        assert!(serialized.contains("backend_url"));
        assert!(serialized.contains("https://api.example.org"));
        assert!(!serialized.to_ascii_lowercase().contains("api_key"));
    }

    #[test]
    fn missing_settings_file_is_a_first_run_not_an_error() {
        let directory = tempdir().expect("temporary directory");
        let path = directory.path().join("settings.toml");
        assert_eq!(
            load_from_path(&path).expect("missing config defaults"),
            AppConfig::default()
        );
    }

    #[test]
    fn settings_are_atomically_saved_and_existing_files_are_replaced() {
        let directory = tempdir().expect("temporary directory");
        let path = directory.path().join("settings.toml");
        let first = AppConfig {
            backend_url: "https://first.example.org".to_owned(),
        };
        let second = AppConfig {
            backend_url: "https://second.example.org".to_owned(),
        };

        save_to_path(&path, &first).expect("first config should save");
        assert_eq!(
            load_from_path(&path).expect("first config should load"),
            first
        );

        save_to_path(&path, &second).expect("existing config should be replaced");
        assert_eq!(
            load_from_path(&path).expect("second config should load"),
            second
        );
    }

    #[test]
    fn malformed_settings_are_reported_without_modifying_the_file() {
        let directory = tempdir().expect("temporary directory");
        let path = directory.path().join("settings.toml");
        let original = b"backend_url = [not valid TOML".to_vec();
        fs::write(&path, &original).expect("fixture should write");

        let error = load_from_path(&path).expect_err("malformed config must be reported");
        assert!(error.contains("invalid TOML"));
        assert_eq!(fs::read(&path).expect("original remains"), original);
    }

    #[test]
    fn oversized_settings_are_rejected_without_truncating_the_file() {
        let directory = tempdir().expect("temporary directory");
        let path = directory.path().join("settings.toml");
        let original = vec![b'x'; MAX_SETTINGS_BYTES as usize + 1];
        fs::write(&path, &original).expect("fixture should write");

        let error = load_from_path(&path).expect_err("oversized config must be rejected");
        assert!(error.contains("16 KiB"));
        assert_eq!(fs::read(&path).expect("original remains"), original);
    }
}
