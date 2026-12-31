use futures_util::StreamExt;
use reqwest::{Client, StatusCode};
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use std::collections::HashSet;
use std::time::Duration;
use url::Url;

const HEALTH_PATH: &str = "/api/desktop/health";
const CATALOGUE_PATH: &str = "/api/desktop/catalogue";
const PROFILE_PATH: &str = "/api/desktop/profile";
const PLATFORMS_PATH: &str = "/api/desktop/platforms";
const PRICES_PATH: &str = "/api/desktop/prices";
const FINANCIALS_PATH: &str = "/api/desktop/financials";
const SEC_FINANCIALS_PATH: &str = "/api/desktop/sec-financials";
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

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FinancialObservationItem {
    pub id: String,
    pub entity_name: String,
    pub entity_kind: String,
    pub metric_key: String,
    pub measurement_kind: String,
    pub value_numeric: Option<String>,
    pub range_min: Option<String>,
    pub range_max: Option<String>,
    pub value_unit: String,
    pub currency_code: Option<String>,
    pub period_start: Option<String>,
    pub period_end: Option<String>,
    pub reported_at: Option<String>,
    pub methodology_note: Option<String>,
    pub source_name: String,
    pub source_url: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MarketSecurityItem {
    pub id: String,
    pub legal_name: String,
    pub ticker: String,
    pub exchange_name: String,
    pub mic_code: Option<String>,
    pub currency_code: String,
    pub listing_status: String,
    pub observed_value: Option<String>,
    pub observation_kind: Option<String>,
    pub observation_currency: Option<String>,
    pub feed_timing: Option<String>,
    pub observed_at: Option<String>,
    pub source_name: Option<String>,
    pub source_url: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlatformDirectoryResponse {
    #[serde(default)]
    pub data: Vec<PlatformDirectoryItem>,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PlatformDirectoryItem {
    pub platform_key: String,
    pub display_name: String,
    pub platform_family: String,
    pub manufacturer: Option<String>,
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
pub struct OfficialRetailPrice {
    pub game_id: String,
    pub steam_app_id: String,
    pub title: String,
    pub gg_deals_url: Option<String>,
    pub current_retail_price: Option<String>,
    pub historical_retail_price: Option<String>,
    pub currency: String,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
pub struct PriceAttribution {
    pub provider: String,
    pub url: String,
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PriceComparisonResponse {
    #[serde(default)]
    pub data: Vec<OfficialRetailPrice>,
    #[serde(default)]
    pub unmatched_game_ids: Vec<String>,
    pub region: String,
    #[serde(default)]
    pub attribution: PriceAttribution,
    pub price_scope: Option<String>,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SecFinancialEnvelope {
    pub data: SecFinancialData,
    pub attribution: SecAttribution,
    pub scope: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SecFinancialData {
    pub company: SecCompany,
    pub taxonomy: String,
    pub metrics: Vec<SecMetric>,
    pub observed_at: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct SecCompany {
    pub ticker: String,
    pub cik: String,
    pub name: String,
    pub url: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct SecMetric {
    pub key: String,
    pub label: String,
    pub observations: Vec<SecObservation>,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SecObservation {
    pub period_start: Option<String>,
    pub period_end: String,
    pub value: serde_json::Number,
    pub unit: String,
    pub form: String,
    pub filed_at: String,
    pub accession_number: Option<String>,
    pub filing_url: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
pub struct SecAttribution {
    pub provider: String,
    pub url: String,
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

    pub async fn fetch_platforms(&self) -> Result<Vec<PlatformDirectoryItem>, String> {
        let endpoint = self.endpoint(PLATFORMS_PATH)?;
        let response: PlatformDirectoryResponse = self.get_json(endpoint, false).await?;

        if response.data.len() > 500 {
            return Err("The backend returned more than 500 platform records.".to_owned());
        }

        let mut seen = HashSet::with_capacity(response.data.len());
        for platform in &response.data {
            let (_, normalized_key) = normalize_game_filters(None, Some(&platform.platform_key))?;
            if !seen.insert(normalized_key) {
                return Err("The backend returned duplicate platform identifiers.".to_owned());
            }
        }

        Ok(response.data)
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

    pub async fn fetch_prices(
        &self,
        game_ids: &[String],
        region: &str,
    ) -> Result<PriceComparisonResponse, String> {
        let (normalized_ids, normalized_region) = normalize_price_request(game_ids, region)?;
        let mut endpoint = self.endpoint(PRICES_PATH)?;
        endpoint
            .query_pairs_mut()
            .append_pair("gameIds", &normalized_ids.join(","))
            .append_pair("region", &normalized_region);

        self.get_json(endpoint, false).await
    }

    pub async fn fetch_sec_financials(&self, ticker: &str) -> Result<SecFinancialEnvelope, String> {
        let ticker = normalize_sec_ticker(ticker)?;
        let mut endpoint = self.endpoint(SEC_FINANCIALS_PATH)?;
        endpoint.query_pairs_mut().append_pair("ticker", &ticker);

        let response: SecFinancialEnvelope = self.get_json(endpoint, false).await?;
        if response.data.company.ticker != ticker {
            return Err(
                "The backend returned a company that does not match the requested ticker."
                    .to_owned(),
            );
        }
        if response.data.metrics.len() > 4
            || response
                .data
                .metrics
                .iter()
                .any(|metric| metric.observations.len() > 5)
        {
            return Err(
                "The SEC response exceeded the supported metric or reporting-period limit."
                    .to_owned(),
            );
        }
        Ok(response)
    }

    pub async fn fetch_financial_observations(
        &self,
        query: &str,
        measurement_kind: Option<&str>,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<FinancialObservationItem>, String> {
        if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
            return Err("The requested financial page is outside the supported range.".to_owned());
        }
        let measurement_kind = normalize_filter(
            measurement_kind,
            &["actual", "estimate", "forecast", "range", "not_disclosed"],
            "The selected financial measurement kind is not supported.",
        )?;
        let normalized_query = normalize_directory_query(query);
        let mut endpoint = self.endpoint(FINANCIALS_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("dataset", "observations")
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());
            if !normalized_query.is_empty() {
                query_pairs.append_pair("q", &normalized_query);
            }
            if let Some(kind) = measurement_kind.as_deref() {
                query_pairs.append_pair("measurementKind", kind);
            }
        }
        self.get_json(endpoint, false).await
    }

    pub async fn fetch_market_securities(
        &self,
        query: &str,
        listing_status: Option<&str>,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<MarketSecurityItem>, String> {
        if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
            return Err("The requested securities page is outside the supported range.".to_owned());
        }
        let listing_status = normalize_filter(
            listing_status,
            &["active", "suspended", "delisted", "unknown"],
            "The selected listing status is not supported.",
        )?;
        let normalized_query = normalize_directory_query(query);
        let mut endpoint = self.endpoint(FINANCIALS_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("dataset", "securities")
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());
            if !normalized_query.is_empty() {
                query_pairs.append_pair("q", &normalized_query);
            }
            if let Some(status) = listing_status.as_deref() {
                query_pairs.append_pair("listingStatus", status);
            }
        }
        self.get_json(endpoint, false).await
    }

    pub async fn fetch_games(
        &self,
        query: &str,
        status: Option<&str>,
        platform: Option<&str>,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<GameDirectoryItem>, String> {
        if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
            return Err("The requested catalogue page is outside the supported range.".to_owned());
        }
        let (normalized_status, normalized_platform) = normalize_game_filters(status, platform)?;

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
            if let Some(status) = normalized_status.as_deref() {
                query_pairs.append_pair("status", status);
            }
            if let Some(platform) = normalized_platform.as_deref() {
                query_pairs.append_pair("platform", platform);
            }
        }

        self.get_json(endpoint, false).await
    }
}

const PRICE_REGIONS: &[&str] = &[
    "au", "be", "br", "ca", "ch", "de", "dk", "es", "eu", "fi", "fr", "gb", "ie", "it", "nl", "no",
    "pl", "se", "us",
];

fn valid_game_uuid(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() != 36
        || ![8, 13, 18, 23]
            .into_iter()
            .all(|index| bytes[index] == b'-')
    {
        return false;
    }

    bytes.iter().enumerate().all(|(index, byte)| {
        if [8, 13, 18, 23].contains(&index) {
            true
        } else {
            byte.is_ascii_hexdigit()
        }
    }) && matches!(bytes[14].to_ascii_lowercase(), b'1'..=b'8')
        && matches!(bytes[19].to_ascii_lowercase(), b'8' | b'9' | b'a' | b'b')
}

fn normalize_price_request(
    game_ids: &[String],
    region: &str,
) -> Result<(Vec<String>, String), String> {
    if game_ids.is_empty() || game_ids.len() > 10 {
        return Err("Select between 1 and 10 games for a price comparison.".to_owned());
    }

    let mut normalized_ids = Vec::with_capacity(game_ids.len());
    let mut seen = HashSet::with_capacity(game_ids.len().min(10));

    for raw_id in game_ids {
        let identifier = raw_id.trim().to_ascii_lowercase();
        if identifier.is_empty() || !valid_game_uuid(&identifier) {
            return Err("Every selected game must have a valid GIA UUID.".to_owned());
        }
        if seen.insert(identifier.clone()) {
            normalized_ids.push(identifier);
        }
    }

    if normalized_ids.is_empty() || normalized_ids.len() > 10 {
        return Err("Select between 1 and 10 unique catalogue games.".to_owned());
    }

    let normalized_region = region.trim().to_ascii_lowercase();
    if !PRICE_REGIONS.contains(&normalized_region.as_str()) {
        return Err("The selected GG.deals market is not supported.".to_owned());
    }

    Ok((normalized_ids, normalized_region))
}

pub fn normalize_sec_ticker(ticker: &str) -> Result<String, String> {
    let normalized = ticker.trim().to_ascii_uppercase();
    let mut chars = normalized.chars();
    let valid_first = chars
        .next()
        .is_some_and(|character| character.is_ascii_alphanumeric());
    let valid_rest = chars
        .all(|character| character.is_ascii_alphanumeric() || character == '.' || character == '-');
    if normalized.is_empty() || normalized.len() > 10 || !valid_first || !valid_rest {
        return Err(
            "Enter a valid SEC-listed ticker (1–10 letters, numbers, dots or hyphens).".to_owned(),
        );
    }
    Ok(normalized)
}

fn normalize_directory_query(query: &str) -> String {
    query.trim().chars().take(100).collect()
}

fn normalize_filter(
    value: Option<&str>,
    allowed: &[&str],
    error_message: &str,
) -> Result<Option<String>, String> {
    let normalized = value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase);
    if normalized
        .as_deref()
        .is_some_and(|value| !allowed.contains(&value))
    {
        return Err(error_message.to_owned());
    }
    Ok(normalized)
}

const GAME_DEVELOPMENT_STATUSES: &[&str] = &[
    "rumoured",
    "announced",
    "in_development",
    "early_access",
    "released",
    "cancelled",
    "unknown",
];

fn normalize_game_filters(
    status: Option<&str>,
    platform: Option<&str>,
) -> Result<(Option<String>, Option<String>), String> {
    let normalized_status = status
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase);
    if normalized_status
        .as_deref()
        .is_some_and(|value| !GAME_DEVELOPMENT_STATUSES.contains(&value))
    {
        return Err("The selected game development status is not supported.".to_owned());
    }

    let normalized_platform = platform
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase);
    if let Some(value) = normalized_platform.as_deref() {
        let bytes = value.as_bytes();
        if !(2..=80).contains(&bytes.len())
            || !bytes[0].is_ascii_lowercase() && !bytes[0].is_ascii_digit()
            || !bytes.iter().all(|byte| {
                byte.is_ascii_lowercase()
                    || byte.is_ascii_digit()
                    || matches!(*byte, b'.' | b'_' | b'-')
            })
        {
            return Err("The selected game platform key is invalid.".to_owned());
        }
    }

    Ok((normalized_status, normalized_platform))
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
        normalize_sec_ticker,
    };

    #[test]
    fn normalizes_sec_tickers_and_rejects_unsafe_values() {
        assert_eq!(normalize_sec_ticker(" ea ").expect("valid ticker"), "EA");
        assert_eq!(normalize_sec_ticker("ttwo").expect("valid ticker"), "TTWO");
        assert!(normalize_sec_ticker("").is_err());
        assert!(normalize_sec_ticker("MSFT/../../").is_err());
        assert!(normalize_sec_ticker("LONGTICKER123").is_err());
        assert!(normalize_sec_ticker("ÄBC").is_err());
    }

    #[test]
    fn parses_sec_financial_response_and_preserves_reported_numeric_value() {
        let response: super::SecFinancialEnvelope = serde_json::from_str(
            r#"{
                "data": {
                    "company": {
                        "ticker": "EA",
                        "cik": "0000712515",
                        "name": "Electronic Arts Inc.",
                        "url": "https://www.sec.gov/edgar/browse/?CIK=712515"
                    },
                    "taxonomy": "us-gaap",
                    "metrics": [{
                        "key": "revenue",
                        "label": "Revenue",
                        "observations": [{
                            "periodStart": "2025-04-01",
                            "periodEnd": "2026-03-31",
                            "value": 7500000000,
                            "unit": "USD",
                            "form": "10-K",
                            "filedAt": "2026-05-20",
                            "accessionNumber": "0000712515-26-000001",
                            "filingUrl": "https://www.sec.gov/Archives/edgar/data/712515/000071251526000001/0000712515-26-000001-index.htm"
                        }]
                    }],
                    "observedAt": "2026-12-31T12:00:00.000Z"
                },
                "attribution": {
                    "provider": "U.S. Securities and Exchange Commission (SEC) EDGAR",
                    "url": "https://www.sec.gov/edgar"
                },
                "scope": "annual_us_gaap_facts_research_preview"
            }"#,
        )
        .expect("SEC financial response should parse");

        assert_eq!(response.data.company.ticker, "EA");
        assert_eq!(
            response.data.metrics[0].observations[0].value.to_string(),
            "7500000000"
        );
        assert_eq!(response.data.metrics[0].observations[0].form, "10-K");
        assert_eq!(response.scope, "annual_us_gaap_facts_research_preview");
    }

    #[test]
    fn normalizes_financial_directory_filters_and_search_query() {
        use super::{normalize_directory_query, normalize_filter};

        assert_eq!(
            normalize_filter(
                Some(" ACTUAL "),
                &["actual", "estimate", "forecast", "range", "not_disclosed"],
                "invalid",
            )
            .expect("valid measurement kind")
            .as_deref(),
            Some("actual")
        );
        assert_eq!(
            normalize_filter(None, &["active", "delisted"], "invalid").expect("empty filter"),
            None
        );
        assert!(normalize_filter(Some("insider"), &["active", "delisted"], "invalid").is_err());
        assert_eq!(
            normalize_directory_query("  example company  "),
            "example company"
        );
        assert_eq!(normalize_directory_query(&"x".repeat(120)).len(), 100);
    }

    #[test]
    fn parses_financial_observation_directory_contract() {
        let response: CataloguePage<super::FinancialObservationItem> = serde_json::from_str(
            r#"{
                "dataset": "observations",
                "data": [{
                    "id": "fact-001",
                    "entityName": "Example Studio Ltd",
                    "entityKind": "legal_entity",
                    "metricKey": "revenue",
                    "measurementKind": "actual",
                    "valueNumeric": "120000.00",
                    "rangeMin": null,
                    "rangeMax": null,
                    "valueUnit": "currency",
                    "currencyCode": "USD",
                    "periodStart": "2025-01-01",
                    "periodEnd": "2025-12-31",
                    "reportedAt": "2026-02-01T10:00:00.000Z",
                    "methodologyNote": "Consolidated annual revenue.",
                    "sourceName": "Approved annual report",
                    "sourceUrl": "https://example.org/report.pdf"
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
            }"#,
        )
        .expect("financial observation response should parse");

        assert_eq!(response.data[0].metric_key, "revenue");
        assert_eq!(response.data[0].value_numeric.as_deref(), Some("120000.00"));
        assert_eq!(
            response.data[0].source_url.as_deref(),
            Some("https://example.org/report.pdf")
        );
        assert_eq!(response.pagination.total, 1);
    }

    #[test]
    fn parses_market_security_directory_contract() {
        let response: CataloguePage<super::MarketSecurityItem> = serde_json::from_str(
            r#"{
                "dataset": "securities",
                "data": [{
                    "id": "security-001",
                    "legalName": "Example Studio Ltd",
                    "ticker": "EXM",
                    "exchangeName": "Example Exchange",
                    "micCode": "XEXM",
                    "currencyCode": "USD",
                    "listingStatus": "active",
                    "observedValue": "42.50",
                    "observationKind": "close",
                    "observationCurrency": "USD",
                    "feedTiming": "delayed",
                    "observedAt": "2026-12-30T16:00:00.000Z",
                    "sourceName": "Approved market feed",
                    "sourceUrl": "https://example.org/market"
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
            }"#,
        )
        .expect("market security response should parse");

        assert_eq!(response.data[0].ticker, "EXM");
        assert_eq!(response.data[0].listing_status, "active");
        assert_eq!(response.data[0].observed_value.as_deref(), Some("42.50"));
        assert_eq!(response.data[0].feed_timing.as_deref(), Some("delayed"));
        assert_eq!(
            response.data[0].source_url.as_deref(),
            Some("https://example.org/market")
        );
    }

    #[test]
    fn normalizes_supported_game_status_and_platform_filters() {
        use super::normalize_game_filters;

        let (status, platform) =
            normalize_game_filters(Some(" RELEASED "), Some(" Steam-PC ")).expect("valid filters");
        assert_eq!(status.as_deref(), Some("released"));
        assert_eq!(platform.as_deref(), Some("steam-pc"));

        let (status, platform) = normalize_game_filters(None, None).expect("empty filters");
        assert_eq!(status, None);
        assert_eq!(platform, None);
    }

    #[test]
    fn rejects_unknown_status_and_malformed_platform_filters() {
        use super::normalize_game_filters;

        assert!(normalize_game_filters(Some("in beta"), None).is_err());
        assert!(normalize_game_filters(None, Some("!steam")).is_err());
        assert!(normalize_game_filters(None, Some("x")).is_err());
        assert!(normalize_game_filters(None, Some("platform/../../secret")).is_err());
    }

    #[test]
    fn parses_the_platform_directory_contract() {
        use super::PlatformDirectoryResponse;

        let response: PlatformDirectoryResponse = serde_json::from_str(
            r#"{
                "data": [{
                    "platformKey": "steam-pc",
                    "displayName": "Steam",
                    "platformFamily": "pc",
                    "manufacturer": "Valve"
                }]
            }"#,
        )
        .expect("platform directory response should parse");

        assert_eq!(response.data.len(), 1);
        assert_eq!(response.data[0].platform_key, "steam-pc");
        assert_eq!(response.data[0].display_name, "Steam");
        assert_eq!(response.data[0].manufacturer.as_deref(), Some("Valve"));
    }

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
    fn normalizes_price_lookup_ids_and_region() {
        use super::normalize_price_request;

        let (ids, region) = normalize_price_request(
            &[
                "550E8400-E29B-41D4-A716-446655440000".to_owned(),
                "550e8400-e29b-41d4-a716-446655440000".to_owned(),
            ],
            " PL ",
        )
        .expect("valid price query");

        assert_eq!(ids, vec!["550e8400-e29b-41d4-a716-446655440000"]);
        assert_eq!(region, "pl");
    }

    #[test]
    fn rejects_empty_invalid_or_oversized_price_requests() {
        use super::normalize_price_request;

        assert!(normalize_price_request(&[], "pl").is_err());
        assert!(normalize_price_request(&["not-a-uuid".to_owned()], "pl").is_err());
        let ids = (0..11)
            .map(|index| format!("550e8400-e29b-41d4-a716-{index:012x}"))
            .collect::<Vec<_>>();
        assert!(normalize_price_request(&ids, "pl").is_err());
        assert!(
            normalize_price_request(&["550e8400-e29b-41d4-a716-446655440000".to_owned()], "xx",)
                .is_err()
        );
    }

    #[test]
    fn parses_the_official_retail_price_contract() {
        use super::PriceComparisonResponse;

        let response: PriceComparisonResponse = serde_json::from_str(
            r#"{
                "data": [{
                    "gameId": "550e8400-e29b-41d4-a716-446655440000",
                    "steamAppId": "123456",
                    "title": "Example Game",
                    "ggDealsUrl": "https://gg.deals/game/example-game/",
                    "currentRetailPrice": "19.99",
                    "historicalRetailPrice": "9.99",
                    "currency": "PLN"
                }],
                "region": "pl",
                "attribution": {
                    "provider": "GG.deals",
                    "url": "https://gg.deals/"
                },
                "priceScope": "lowest_official_retail_only"
            }"#,
        )
        .expect("price response should parse");

        assert_eq!(response.data.len(), 1);
        assert_eq!(
            response.data[0].current_retail_price.as_deref(),
            Some("19.99")
        );
        assert_eq!(
            response.data[0].historical_retail_price.as_deref(),
            Some("9.99")
        );
        assert_eq!(response.data[0].currency, "PLN");
        assert_eq!(
            response.price_scope.as_deref(),
            Some("lowest_official_retail_only")
        );
    }

    #[test]
    fn parses_unmatched_price_records_without_requiring_a_price_scope() {
        use super::PriceComparisonResponse;

        let response: PriceComparisonResponse = serde_json::from_str(
            r#"{
                "data": [],
                "unmatchedGameIds": ["550e8400-e29b-41d4-a716-446655440000"],
                "region": "pl",
                "attribution": {
                    "provider": "GG.deals",
                    "url": "https://gg.deals/"
                }
            }"#,
        )
        .expect("empty price response should parse");

        assert!(response.data.is_empty());
        assert_eq!(response.unmatched_game_ids.len(), 1);
        assert!(response.price_scope.is_none());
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
