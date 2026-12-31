use directories::ProjectDirs;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

const SETTINGS_FILE: &str = "settings.toml";

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    pub backend_url: String,
}

impl AppConfig {
    pub fn load() -> Self {
        let Some(path) = settings_path() else {
            return Self::default();
        };

        match fs::read_to_string(path) {
            Ok(contents) => toml::from_str(&contents).unwrap_or_default(),
            Err(_) => Self::default(),
        }
    }

    pub fn save(&self) -> Result<(), String> {
        let path = settings_path().ok_or_else(|| {
            "The operating system did not provide an application config directory.".to_owned()
        })?;

        let parent = path
            .parent()
            .ok_or_else(|| "The application config path is invalid.".to_owned())?;

        fs::create_dir_all(parent)
            .map_err(|error| format!("Could not create the settings directory: {error}"))?;

        let contents = toml::to_string_pretty(self)
            .map_err(|error| format!("Could not serialize application settings: {error}"))?;

        fs::write(&path, contents)
            .map_err(|error| format!("Could not save application settings: {error}"))
    }
}

fn settings_path() -> Option<PathBuf> {
    ProjectDirs::from("com", "F4ntis", "GAME INDUSTRY ATLAS")
        .map(|directories| directories.config_dir().join(SETTINGS_FILE))
}

#[cfg(test)]
mod tests {
    use super::AppConfig;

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
}
