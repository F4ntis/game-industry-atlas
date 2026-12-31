use reqwest::blocking::Client;
use serde::Deserialize;
use std::time::Duration;
use url::Url;

const HEALTH_PATH: &str = "/api/desktop/health";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(12);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct HealthResponse {
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub application: String,
    #[serde(default)]
    pub database: DatabaseHealth,
    #[serde(default)]
    pub providers: ProviderHealth,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseHealth {
    #[serde(default)]
    pub status: String,
    pub postgres_version: Option<String>,
    pub postgis_version: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProviderHealth {
    #[serde(default)]
    pub gg_deals: ProviderStatus,
    #[serde(default)]
    pub sec_edgar: ProviderStatus,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
pub struct ProviderStatus {
    #[serde(default)]
    pub configured: bool,
}

pub fn normalize_backend_url(raw: &str) -> Result<String, String> {
    let candidate = raw.trim();
    if candidate.is_empty() {
        return Err("Enter the HTTPS address of your GIA backend.".to_owned());
    }

    let mut parsed = Url::parse(candidate)
        .map_err(|_| "Enter a valid backend URL, including https://.".to_owned())?;

    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("Only HTTPS backend addresses are supported.".to_owned());
    }

    if !parsed.username().is_empty() || parsed.password().is_some() {
        return Err("Do not put credentials in the backend address.".to_owned());
    }

    if parsed.query().is_some() || parsed.fragment().is_some() {
        return Err("The backend address cannot contain a query or fragment.".to_owned());
    }

    if parsed.path() != "/" && !parsed.path().is_empty() {
        return Err("Enter the backend origin only, without an API path.".to_owned());
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| "The backend address must contain a hostname.".to_owned())?
        .to_ascii_lowercase();

    if parsed.scheme() == "http" && !matches!(host.as_str(), "localhost" | "127.0.0.1" | "::1") {
        return Err(
            "Use HTTPS for remote backends. HTTP is allowed only for localhost.".to_owned(),
        );
    }

    parsed.set_path("");
    Ok(parsed.as_str().trim_end_matches('/').to_owned())
}

pub fn health_endpoint(raw_backend_url: &str) -> Result<Url, String> {
    let normalized = normalize_backend_url(raw_backend_url)?;
    let base =
        Url::parse(&normalized).map_err(|_| "The saved backend address is invalid.".to_owned())?;

    base.join(HEALTH_PATH)
        .map_err(|_| "Could not construct the backend health endpoint.".to_owned())
}

pub fn check_health(raw_backend_url: &str) -> Result<HealthResponse, String> {
    let endpoint = health_endpoint(raw_backend_url)?;
    let client = Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .user_agent("GAME-INDUSTRY-ATLAS-Desktop/0.1.0")
        .build()
        .map_err(|error| format!("Could not initialize the HTTPS client: {error}"))?;

    let response = client
        .get(endpoint)
        .header(reqwest::header::ACCEPT, "application/json")
        .send()
        .map_err(|error| {
            if error.is_timeout() {
                "The backend did not respond within 12 seconds.".to_owned()
            } else {
                "Could not reach the backend. Check its address, TLS certificate and availability."
                    .to_owned()
            }
        })?;

    let status_code = response.status();
    let payload = response
        .json::<HealthResponse>()
        .map_err(|_| "The backend returned an invalid health response.".to_owned())?;

    let expected_degraded_response =
        status_code.as_u16() == 503 && payload.status.eq_ignore_ascii_case("degraded");

    if !status_code.is_success() && !expected_degraded_response {
        return Err(format!(
            "The backend returned HTTP {}.",
            status_code.as_u16()
        ));
    }

    Ok(payload)
}

#[cfg(test)]
mod tests {
    use super::{HealthResponse, health_endpoint, normalize_backend_url};

    #[test]
    fn normalizes_a_remote_https_origin() {
        assert_eq!(
            normalize_backend_url("  https://api.example.org/  ").expect("valid URL"),
            "https://api.example.org"
        );
    }

    #[test]
    fn accepts_local_http_for_development() {
        assert_eq!(
            normalize_backend_url("http://localhost:3000").expect("local URL"),
            "http://localhost:3000"
        );
        assert_eq!(
            normalize_backend_url("http://127.0.0.1:3000").expect("loopback URL"),
            "http://127.0.0.1:3000"
        );
    }

    #[test]
    fn rejects_remote_http() {
        assert!(normalize_backend_url("http://api.example.org").is_err());
    }

    #[test]
    fn rejects_non_http_schemes() {
        assert!(normalize_backend_url("file:///C:/gia").is_err());
        assert!(normalize_backend_url("ftp://api.example.org").is_err());
    }

    #[test]
    fn rejects_embedded_credentials_and_url_suffixes() {
        assert!(normalize_backend_url("https://user:pass@example.org").is_err());
        assert!(normalize_backend_url("https://api.example.org?token=secret").is_err());
        assert!(normalize_backend_url("https://api.example.org/path").is_err());
    }

    #[test]
    fn builds_a_fixed_health_endpoint() {
        let endpoint =
            health_endpoint("https://api.example.org/").expect("health endpoint should be valid");
        assert_eq!(
            endpoint.as_str(),
            "https://api.example.org/api/desktop/health"
        );
    }

    #[test]
    fn parses_the_current_backend_health_contract() {
        let response: HealthResponse = serde_json::from_str(
            r#"{
                "status": "ok",
                "application": "game-industry-atlas",
                "database": {
                    "status": "connected",
                    "postgresVersion": "18",
                    "postgisVersion": "3.7"
                },
                "providers": {
                    "ggDeals": {"configured": true},
                    "secEdgar": {"configured": false}
                }
            }"#,
        )
        .expect("health response should parse");

        assert_eq!(response.database.status, "connected");
        assert_eq!(response.database.postgres_version.as_deref(), Some("18"));
        assert!(response.providers.gg_deals.configured);
        assert!(!response.providers.sec_edgar.configured);
    }
}
