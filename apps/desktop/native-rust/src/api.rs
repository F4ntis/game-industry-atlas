use futures_util::StreamExt;
use reqwest::{Client, StatusCode};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use std::time::Duration;
use url::Url;

const HEALTH_PATH: &str = "/api/desktop/health";
const CATALOGUE_PATH: &str = "/api/desktop/catalogue";
const PROFILE_PATH: &str = "/api/desktop/profile";
const REQUEST_TIMEOUT: Duration = Duration::from_secs(12);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_RESPONSE_BYTES: usize = 2 * 1024 * 1024;

#[derive(Clone)]
pub struct ApiClient {
    backend_url: String,
    http: Client,
}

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

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CataloguePage<T> {
    #[serde(default)]
    pub data: Vec<T>,
    #[serde(default)]
    pub pagination: Pagination,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Pagination {
    pub page: u32,
    pub page_size: u32,
    pub total: u64,
    pub total_pages: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OrganizationKind {
    Developer,
    Publisher,
}

impl OrganizationKind {
    fn as_query_value(self) -> &'static str {
        match self {
            Self::Developer => "developers",
            Self::Publisher => "publishers",
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationDirectoryItem {
    pub id: String,
    pub display_name: String,
    pub slug: Option<String>,
    pub unit_type: String,
    pub operating_status: String,
    pub legal_name: Option<String>,
    pub founded_on: Option<String>,
    #[serde(default)]
    pub roles: Vec<String>,
    pub city_name: Option<String>,
    pub country_code: Option<String>,
    pub country_name: Option<String>,
    pub last_verified_at: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileEnvelope<T> {
    pub data: T,
    pub kind: String,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileSource {
    pub source_name: String,
    pub evidence_url: String,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationPublicLocation {
    pub location_kind: String,
    pub city_name: Option<String>,
    pub country_name: Option<String>,
    pub country_code: Option<String>,
    pub coordinate_precision: String,
    pub is_primary: bool,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationGameCredit {
    pub game_id: String,
    pub game_title: String,
    pub game_slug: Option<String>,
    pub role: String,
    pub valid_from: Option<String>,
    pub valid_until: Option<String>,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationRelationship {
    pub organization_id: String,
    pub organization_name: String,
    pub organization_slug: Option<String>,
    pub relationship_type: String,
    pub direction: String,
    pub valid_from: Option<String>,
    pub valid_until: Option<String>,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationParent {
    pub id: String,
    pub name: String,
    pub slug: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OrganizationProfile {
    pub id: String,
    pub slug: Option<String>,
    pub display_name: String,
    pub unit_type: String,
    pub operating_status: String,
    pub founded_on: Option<String>,
    pub closed_on: Option<String>,
    pub description: Option<String>,
    pub website_url: Option<String>,
    pub legal_name: Option<String>,
    pub legal_entity_type: Option<String>,
    pub legal_entity_status: Option<String>,
    pub jurisdiction_country: Option<String>,
    pub parent_organization: Option<OrganizationParent>,
    #[serde(default)]
    pub roles: Vec<String>,
    pub last_verified_at: Option<String>,
    #[serde(default)]
    pub locations: Vec<OrganizationPublicLocation>,
    #[serde(default)]
    pub game_credits: Vec<OrganizationGameCredit>,
    #[serde(default)]
    pub relationships: Vec<OrganizationRelationship>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameReleaseProfileItem {
    pub platform_name: String,
    pub platform_family: String,
    pub country_name: Option<String>,
    pub release_date: Option<String>,
    pub date_precision: String,
    pub release_status: String,
    pub edition_name: Option<String>,
    pub version_label: Option<String>,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameCreditProfileItem {
    pub organization_id: String,
    pub organization_name: String,
    pub organization_slug: Option<String>,
    pub role: String,
    pub valid_from: Option<String>,
    pub valid_until: Option<String>,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameFranchiseProfileItem {
    pub franchise_id: String,
    pub franchise_name: String,
    pub franchise_slug: String,
    pub franchise_kind: String,
    pub relation_kind: String,
    pub sequence_order: Option<i32>,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameLineageProfileItem {
    pub relation_id: String,
    pub related_game_id: String,
    pub related_game_slug: Option<String>,
    pub related_game_title: String,
    pub relation_kind: String,
    pub direction: String,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameProfileAlias {
    pub alias: String,
    pub language_tag: Option<String>,
    pub alias_kind: String,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
pub struct GameProfileGenre {
    pub name: String,
    pub source: ProfileSource,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameProfile {
    pub id: String,
    pub slug: Option<String>,
    pub title: String,
    pub game_type: String,
    pub development_status: String,
    pub first_announced_on: Option<String>,
    pub announcement_date_precision: String,
    pub description: Option<String>,
    pub official_website_url: Option<String>,
    pub identity_verified_at: Option<String>,
    #[serde(default)]
    pub aliases: Vec<GameProfileAlias>,
    #[serde(default)]
    pub genres: Vec<GameProfileGenre>,
    #[serde(default)]
    pub developers_and_publishers: Vec<GameCreditProfileItem>,
    #[serde(default)]
    pub releases: Vec<GameReleaseProfileItem>,
    #[serde(default)]
    pub franchises: Vec<GameFranchiseProfileItem>,
    #[serde(default)]
    pub lineage: Vec<GameLineageProfileItem>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameDirectoryItem {
    pub id: String,
    pub title: String,
    pub slug: Option<String>,
    pub game_type: String,
    pub development_status: String,
    pub first_announced_on: Option<String>,
    #[serde(default)]
    pub developers: Vec<OrganizationCredit>,
    #[serde(default)]
    pub publishers: Vec<OrganizationCredit>,
    #[serde(default)]
    pub platforms: Vec<String>,
    pub first_release_date: Option<String>,
    pub next_release_date: Option<String>,
    pub last_verified_at: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
pub struct OrganizationCredit {
    pub id: String,
    pub name: String,
}

impl ApiClient {
    pub fn new(raw_backend_url: &str) -> Result<Self, String> {
        let backend_url = normalize_backend_url(raw_backend_url)?;
        let http = Client::builder()
            .connect_timeout(CONNECT_TIMEOUT)
            .timeout(REQUEST_TIMEOUT)
            .pool_idle_timeout(Duration::from_secs(90))
            .pool_max_idle_per_host(4)
            .tcp_keepalive(Some(Duration::from_secs(30)))
            .user_agent("GAME-INDUSTRY-ATLAS-Desktop/0.1.0")
            .build()
            .map_err(|error| format!("Could not initialize the HTTPS client: {error}"))?;

        Ok(Self { backend_url, http })
    }

    fn endpoint(&self, path: &str) -> Result<Url, String> {
        let base = Url::parse(&self.backend_url)
            .map_err(|_| "The saved backend address is invalid.".to_owned())?;

        base.join(path)
            .map_err(|_| "Could not construct the backend API endpoint.".to_owned())
    }

    async fn get_json<T: DeserializeOwned>(
        &self,
        endpoint: Url,
        allow_degraded: bool,
    ) -> Result<T, String> {
        let response = self
            .http
            .get(endpoint)
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .map_err(|error| {
                if error.is_timeout() {
                    "The backend did not respond within 12 seconds.".to_owned()
                } else {
                    "Could not reach the backend. Check its address, TLS certificate and availability."
                        .to_owned()
                }
            })?;

        let status = response.status();
        if response
            .content_length()
            .is_some_and(|length| length > MAX_RESPONSE_BYTES as u64)
        {
            return Err("The backend response exceeded the 2 MB safety limit.".to_owned());
        }

        let mut body = Vec::with_capacity(
            response
                .content_length()
                .unwrap_or(0)
                .min(MAX_RESPONSE_BYTES as u64) as usize,
        );
        let mut stream = response.bytes_stream();

        while let Some(chunk) = stream.next().await {
            let chunk = chunk.map_err(|_| "The backend response was interrupted.".to_owned())?;
            if body.len().saturating_add(chunk.len()) > MAX_RESPONSE_BYTES {
                return Err("The backend response exceeded the 2 MB safety limit.".to_owned());
            }
            body.extend_from_slice(&chunk);
        }

        let degraded_health_response = is_degraded_health_response(status, &body, allow_degraded);

        if !status.is_success() && !degraded_health_response {
            return Err(api_error_message(status, &body));
        }

        serde_json::from_slice(&body)
            .map_err(|_| "The backend returned an invalid JSON response.".to_owned())
    }

    pub async fn check_health(&self) -> Result<HealthResponse, String> {
        let endpoint = self.endpoint(HEALTH_PATH)?;
        self.get_json(endpoint, true).await
    }

    async fn fetch_profile<T: DeserializeOwned>(
        &self,
        kind: &str,
        identifier: &str,
    ) -> Result<T, String> {
        let normalized_identifier = valid_profile_identifier(identifier)?;

        let mut endpoint = self.endpoint(PROFILE_PATH)?;
        endpoint
            .query_pairs_mut()
            .append_pair("kind", kind)
            .append_pair("id", normalized_identifier);

        let response = self.get_json::<ProfileEnvelope<T>>(endpoint, false).await?;
        Ok(response.data)
    }

    pub async fn fetch_game_profile(&self, identifier: &str) -> Result<GameProfile, String> {
        self.fetch_profile("games", identifier).await
    }

    pub async fn fetch_organization_profile(
        &self,
        identifier: &str,
        kind: OrganizationKind,
    ) -> Result<OrganizationProfile, String> {
        self.fetch_profile(kind.as_query_value(), identifier).await
    }

    pub async fn fetch_organizations(
        &self,
        kind: OrganizationKind,
        query: &str,
        country: Option<&str>,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<OrganizationDirectoryItem>, String> {
        if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
            return Err("The requested catalogue page is outside the supported range.".to_owned());
        }

        let normalized_country = country.unwrap_or_default().trim().to_ascii_uppercase();
        if !normalized_country.is_empty()
            && (normalized_country.len() != 2
                || !normalized_country
                    .bytes()
                    .all(|byte| byte.is_ascii_uppercase()))
        {
            return Err("Country must be a two-letter ISO 3166-1 alpha-2 code.".to_owned());
        }

        let mut endpoint = self.endpoint(CATALOGUE_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("kind", kind.as_query_value())
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());

            let normalized_query = query.trim();
            if !normalized_query.is_empty() {
                query_pairs
                    .append_pair("q", &normalized_query.chars().take(100).collect::<String>());
            }

            if !normalized_country.is_empty() {
                query_pairs.append_pair("country", &normalized_country);
            }
        }

        self.get_json(endpoint, false).await
    }

    pub async fn fetch_games(
        &self,
        query: &str,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<GameDirectoryItem>, String> {
        if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
            return Err("The requested catalogue page is outside the supported range.".to_owned());
        }

        let mut endpoint = self.endpoint(CATALOGUE_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("kind", "games")
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());

            let normalized_query = query.trim();
            if !normalized_query.is_empty() {
                query_pairs
                    .append_pair("q", &normalized_query.chars().take(100).collect::<String>());
            }
        }

        self.get_json(endpoint, false).await
    }
}

fn valid_profile_identifier(identifier: &str) -> Result<&str, String> {
    let normalized = identifier.trim();
    if normalized.is_empty() || normalized.len() > 200 || normalized.chars().any(char::is_control) {
        return Err("The profile identifier is invalid.".to_owned());
    }
    Ok(normalized)
}

fn is_degraded_health_response(status: StatusCode, body: &[u8], allow_degraded: bool) -> bool {
    if !allow_degraded || status != StatusCode::SERVICE_UNAVAILABLE {
        return false;
    }

    serde_json::from_slice::<Value>(body)
        .ok()
        .and_then(|payload| {
            payload
                .get("status")
                .and_then(Value::as_str)
                .map(str::to_owned)
        })
        .is_some_and(|value| value.eq_ignore_ascii_case("degraded"))
}

fn api_error_message(status: StatusCode, body: &[u8]) -> String {
    let payload = serde_json::from_slice::<Value>(body).ok();
    payload
        .as_ref()
        .and_then(|value| value.get("message").or_else(|| value.get("error")))
        .and_then(Value::as_str)
        .filter(|message| !message.trim().is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| format!("The backend returned HTTP {}.", status.as_u16()))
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

    let is_loopback = matches!(host.as_str(), "localhost" | "127.0.0.1" | "::1" | "[::1]");

    if parsed.scheme() == "http" && !is_loopback {
        return Err(
            "Use HTTPS for remote backends. HTTP is allowed only for localhost.".to_owned(),
        );
    }

    parsed.set_path("");
    Ok(parsed.as_str().trim_end_matches('/').to_owned())
}

#[cfg(test)]
mod tests {
    use super::{
        ApiClient, CataloguePage, GameDirectoryItem, GameProfile, HealthResponse,
        OrganizationDirectoryItem, OrganizationProfile, ProfileEnvelope, normalize_backend_url,
    };

    #[test]
    fn only_a_degraded_health_payload_is_accepted_with_http_503() {
        use super::{StatusCode, is_degraded_health_response};

        assert!(is_degraded_health_response(
            StatusCode::SERVICE_UNAVAILABLE,
            br#"{"status":"degraded"}"#,
            true,
        ));
        assert!(!is_degraded_health_response(
            StatusCode::SERVICE_UNAVAILABLE,
            br#"{"status":"ok"}"#,
            true,
        ));
        assert!(!is_degraded_health_response(
            StatusCode::SERVICE_UNAVAILABLE,
            br#"{"error":"temporarily unavailable"}"#,
            true,
        ));
        assert!(!is_degraded_health_response(
            StatusCode::SERVICE_UNAVAILABLE,
            br#"{"status":"degraded"}"#,
            false,
        ));
    }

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
        assert_eq!(
            normalize_backend_url("http://[::1]:3000").expect("IPv6 loopback URL"),
            "http://[::1]:3000"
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
    fn creates_a_reusable_http_client_for_the_validated_origin() {
        let client = ApiClient::new("https://api.example.org/").expect("valid API client");
        assert_eq!(client.backend_url, "https://api.example.org");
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

    #[test]
    fn parses_the_live_organization_catalogue_contract() {
        let response: CataloguePage<OrganizationDirectoryItem> = serde_json::from_str(
            r#"{
                "data": [{
                    "id": "studio-001",
                    "displayName": "Example Studio",
                    "slug": "example-studio",
                    "unitType": "studio",
                    "operatingStatus": "active",
                    "legalName": null,
                    "foundedOn": "2010-01-01",
                    "roles": ["developer"],
                    "cityName": "Warsaw",
                    "countryCode": "PL",
                    "countryName": "Poland",
                    "lastVerifiedAt": null
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1},
                "filters": {"kind": "developers", "q": null, "country": "PL"}
            }"#,
        )
        .expect("organization catalogue response should parse");

        assert_eq!(response.data.len(), 1);
        assert_eq!(response.data[0].display_name, "Example Studio");
        assert_eq!(response.data[0].operating_status, "active");
        assert_eq!(response.data[0].country_code.as_deref(), Some("PL"));
        assert_eq!(response.pagination.total, 1);
    }

    #[test]
    fn parses_a_game_profile_with_credits_releases_and_evidence() {
        let response: ProfileEnvelope<GameProfile> = serde_json::from_str(
            r#"{
                "kind": "games",
                "data": {
                    "id": "game-001",
                    "slug": "example-game",
                    "title": "Example Game",
                    "gameType": "video_game",
                    "developmentStatus": "released",
                    "firstAnnouncedOn": null,
                    "announcementDatePrecision": "unknown",
                    "description": "A verified public description.",
                    "officialWebsiteUrl": "https://example.org",
                    "identityVerifiedAt": "2026-01-01T00:00:00.000Z",
                    "aliases": [{
                        "alias": "Example",
                        "languageTag": "en",
                        "aliasKind": "short",
                        "source": {"sourceName": "Official site", "evidenceUrl": "https://example.org/about"}
                    }],
                    "genres": [{
                        "name": "Adventure",
                        "source": {"sourceName": "Studio", "evidenceUrl": "https://example.org/game"}
                    }],
                    "developersAndPublishers": [{
                        "organizationId": "studio-001",
                        "organizationName": "Example Studio",
                        "organizationSlug": "example-studio",
                        "role": "developer",
                        "validFrom": null,
                        "validUntil": null,
                        "source": {"sourceName": "Credits", "evidenceUrl": "https://example.org/credits"}
                    }],
                    "releases": [{
                        "platformName": "PC",
                        "platformFamily": "PC",
                        "countryName": null,
                        "releaseDate": "2024-01-01",
                        "datePrecision": "day",
                        "releaseStatus": "released",
                        "editionName": null,
                        "versionLabel": null,
                        "source": {"sourceName": "Store", "evidenceUrl": "https://example.org/store"}
                    }],
                    "franchises": [],
                    "lineage": []
                }
            }"#,
        )
        .expect("game profile envelope should parse");

        assert_eq!(response.kind, "games");
        assert_eq!(response.data.title, "Example Game");
        assert_eq!(
            response.data.developers_and_publishers[0].organization_name,
            "Example Studio"
        );
        assert_eq!(response.data.releases[0].platform_name, "PC");
        assert_eq!(response.data.aliases[0].source.source_name, "Official site");
    }

    #[test]
    fn parses_an_organization_profile_with_public_evidence() {
        let response: ProfileEnvelope<OrganizationProfile> = serde_json::from_str(
            r#"{
                "kind": "developers",
                "data": {
                    "id": "studio-001",
                    "slug": "example-studio",
                    "displayName": "Example Studio",
                    "unitType": "studio",
                    "operatingStatus": "active",
                    "foundedOn": "2010-01-01",
                    "closedOn": null,
                    "description": null,
                    "websiteUrl": "https://example.org",
                    "legalName": null,
                    "legalEntityType": null,
                    "legalEntityStatus": null,
                    "jurisdictionCountry": "Poland",
                    "parentOrganization": {"id": "parent-001", "name": "Parent", "slug": "parent"},
                    "roles": ["developer"],
                    "lastVerifiedAt": null,
                    "locations": [{
                        "locationKind": "headquarters",
                        "cityName": "Warsaw",
                        "countryName": "Poland",
                        "countryCode": "PL",
                        "coordinatePrecision": "city",
                        "isPrimary": true,
                        "source": {"sourceName": "Official site", "evidenceUrl": "https://example.org/contact"}
                    }],
                    "gameCredits": [{
                        "gameId": "game-001",
                        "gameTitle": "Example Game",
                        "gameSlug": "example-game",
                        "role": "developer",
                        "validFrom": null,
                        "validUntil": null,
                        "source": {"sourceName": "Credits", "evidenceUrl": "https://example.org/game"}
                    }],
                    "relationships": [{
                        "organizationId": "partner-001",
                        "organizationName": "Partner",
                        "organizationSlug": "partner",
                        "relationshipType": "subsidiary",
                        "direction": "outgoing",
                        "validFrom": null,
                        "validUntil": null,
                        "source": {"sourceName": "Registry", "evidenceUrl": "https://example.org/registry"}
                    }]
                }
            }"#,
        )
        .expect("organization profile envelope should parse");

        assert_eq!(response.kind, "developers");
        assert_eq!(response.data.display_name, "Example Studio");
        assert_eq!(
            response.data.locations[0].country_code.as_deref(),
            Some("PL")
        );
        assert_eq!(response.data.game_credits[0].game_title, "Example Game");
        assert_eq!(response.data.relationships[0].direction, "outgoing");
    }

    #[test]
    fn rejects_empty_or_unsafe_profile_identifiers_before_requesting() {
        assert!(super::valid_profile_identifier("").is_err());
        assert!(super::valid_profile_identifier("bad\nslug").is_err());
        assert!(super::valid_profile_identifier("x".repeat(201).as_str()).is_err());
        assert!(super::valid_profile_identifier("good-profile").is_ok());
    }

    #[test]
    fn parses_the_live_game_catalogue_contract() {
        let response: CataloguePage<GameDirectoryItem> = serde_json::from_str(
            r#"{
                "data": [{
                    "id": "game-001",
                    "title": "Example Game",
                    "slug": "example-game",
                    "gameType": "video_game",
                    "developmentStatus": "released",
                    "firstAnnouncedOn": null,
                    "developers": [{"id": "studio-001", "name": "Example Studio"}],
                    "publishers": [],
                    "platforms": ["PC"],
                    "firstReleaseDate": "2024-01-01",
                    "nextReleaseDate": null,
                    "lastVerifiedAt": null
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1},
                "filters": {"kind": "games", "q": null}
            }"#,
        )
        .expect("catalogue response should parse");

        assert_eq!(response.data.len(), 1);
        assert_eq!(response.data[0].title, "Example Game");
        assert_eq!(response.data[0].development_status, "released");
        assert_eq!(response.data[0].developers[0].name, "Example Studio");
        assert_eq!(response.pagination.total, 1);
    }

    #[test]
    fn parses_catalogue_fields_that_can_be_null_or_empty() {
        let response: CataloguePage<GameDirectoryItem> = serde_json::from_str(
            r#"{
                "data": [{
                    "id": "game-002",
                    "title": "No Release Date",
                    "slug": null,
                    "gameType": "video_game",
                    "developmentStatus": "unknown",
                    "developers": [],
                    "publishers": [],
                    "platforms": []
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
            }"#,
        )
        .expect("optional catalogue fields should parse");

        assert!(response.data[0].slug.is_none());
        assert!(response.data[0].first_release_date.is_none());
    }
}
