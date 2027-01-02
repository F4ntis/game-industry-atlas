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
const SEC_FINANCIALS_PATH: &str = "/api/desktop/sec-financials";
const FINANCIALS_PATH: &str = "/api/desktop/financials";
const FINANCIAL_MEASUREMENT_KINDS: &[&str] =
    &["actual", "estimate", "forecast", "range", "not_disclosed"];
const SECURITY_LISTING_STATUSES: &[&str] = &["active", "suspended", "delisted", "unknown"];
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
    pub listing_source_name: String,
    pub listing_source_url: Option<String>,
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
    #[serde(default)]
    pub attribution_text: Option<String>,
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
    #[serde(default)]
    pub source: ProfileSource,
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

fn backend_http_client_builder() -> reqwest::ClientBuilder {
    Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(REQUEST_TIMEOUT)
        .pool_idle_timeout(Duration::from_secs(90))
        .pool_max_idle_per_host(4)
        .tcp_keepalive(Some(Duration::from_secs(30)))
        .redirect(reqwest::redirect::Policy::none())
        .user_agent("GAME-INDUSTRY-ATLAS-Desktop/0.1.0")
}

fn blocked_redirect_message(status: StatusCode) -> Option<&'static str> {
    status.is_redirection().then_some(
        "The backend attempted to redirect this request. Redirects are blocked; use the canonical backend address.",
    )
}

impl ApiClient {
    pub fn new(raw_backend_url: &str) -> Result<Self, String> {
        let backend_url = normalize_backend_url(raw_backend_url)?;
        let http = backend_http_client_builder()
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
                if error.is_redirect() {
                    "The backend attempted to redirect this request. Redirects are blocked; use the canonical backend address."
                        .to_owned()
                } else if error.is_timeout() {
                    "The backend did not respond within 12 seconds.".to_owned()
                } else {
                    "Could not reach the backend. Check its address, TLS certificate and availability."
                        .to_owned()
                }
            })?;

        let status = response.status();
        if let Some(message) = blocked_redirect_message(status) {
            return Err(message.to_owned());
        }
        let retry_after = response
            .headers()
            .get(reqwest::header::RETRY_AFTER)
            .and_then(|value| value.to_str().ok())
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(|value| value.chars().take(80).collect::<String>());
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
            return Err(api_error_message(status, &body, retry_after.as_deref()));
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

    pub async fn fetch_any_organization_profile(
        &self,
        identifier: &str,
    ) -> Result<OrganizationProfile, String> {
        self.fetch_profile("organizations", identifier).await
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
        let (query, measurement_kind) = normalize_financial_directory_query(
            query,
            measurement_kind,
            FINANCIAL_MEASUREMENT_KINDS,
            page,
            page_size,
        )?;
        let mut endpoint = self.endpoint(FINANCIALS_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("dataset", "observations")
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());
            if !query.is_empty() {
                query_pairs.append_pair("q", &query);
            }
            if let Some(kind) = measurement_kind.as_deref() {
                query_pairs.append_pair("measurementKind", kind);
            }
        }
        let response: CataloguePage<FinancialObservationItem> =
            self.get_json(endpoint, false).await?;
        validate_financial_page(&response, page, page_size)?;
        Ok(response)
    }

    pub async fn fetch_market_securities(
        &self,
        query: &str,
        listing_status: Option<&str>,
        page: u32,
        page_size: u32,
    ) -> Result<CataloguePage<MarketSecurityItem>, String> {
        let (query, listing_status) = normalize_financial_directory_query(
            query,
            listing_status,
            SECURITY_LISTING_STATUSES,
            page,
            page_size,
        )?;
        let mut endpoint = self.endpoint(FINANCIALS_PATH)?;
        {
            let mut query_pairs = endpoint.query_pairs_mut();
            query_pairs
                .append_pair("dataset", "securities")
                .append_pair("page", &page.to_string())
                .append_pair("pageSize", &page_size.to_string());
            if !query.is_empty() {
                query_pairs.append_pair("q", &query);
            }
            if let Some(status) = listing_status.as_deref() {
                query_pairs.append_pair("listingStatus", status);
            }
        }
        let response: CataloguePage<MarketSecurityItem> = self.get_json(endpoint, false).await?;
        validate_financial_page(&response, page, page_size)?;
        Ok(response)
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

fn normalize_financial_directory_query(
    query: &str,
    filter: Option<&str>,
    allowed_filters: &[&str],
    page: u32,
    page_size: u32,
) -> Result<(String, Option<String>), String> {
    if !(1..=10_000).contains(&page) || !(1..=50).contains(&page_size) {
        return Err(
            "The requested financial directory page is outside the supported range.".to_owned(),
        );
    }
    let query = query.trim();
    if query.encode_utf16().count() > 100 {
        return Err("Financial directory search queries are limited to 100 characters.".to_owned());
    }
    let filter = filter
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_owned);
    if filter
        .as_deref()
        .is_some_and(|value| !allowed_filters.contains(&value))
    {
        return Err("The selected financial directory filter is not supported.".to_owned());
    }
    Ok((query.to_owned(), filter))
}

fn validate_financial_page<T>(
    response: &CataloguePage<T>,
    expected_page: u32,
    expected_page_size: u32,
) -> Result<(), String> {
    if response.data.len() > expected_page_size as usize
        || response.pagination.page != expected_page
        || response.pagination.page_size != expected_page_size
        || response.pagination.total_pages > 10_000
    {
        return Err("The backend returned invalid financial directory pagination.".to_owned());
    }
    Ok(())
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

fn bounded_error_text(value: &str) -> Option<String> {
    let normalized = value
        .chars()
        .map(|character| {
            if character.is_control() {
                ' '
            } else {
                character
            }
        })
        .collect::<String>()
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let sanitized = normalized.chars().take(240).collect::<String>();
    (!sanitized.is_empty()).then_some(sanitized)
}

fn api_error_message(status: StatusCode, body: &[u8], retry_after: Option<&str>) -> String {
    let payload = serde_json::from_slice::<Value>(body).ok();
    let detail = payload
        .as_ref()
        .and_then(|value| value.get("message").or_else(|| value.get("error")))
        .and_then(Value::as_str)
        .and_then(bounded_error_text)
        .unwrap_or_else(|| format!("The backend returned HTTP {}.", status.as_u16()));

    if status == StatusCode::TOO_MANY_REQUESTS {
        return match retry_after.and_then(bounded_error_text) {
            Some(value) => format!("{detail} Retry after: {value}."),
            None => format!("{detail} Wait before trying again."),
        };
    }

    detail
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
        ApiClient, CATALOGUE_PATH, CataloguePage, FINANCIAL_MEASUREMENT_KINDS,
        FinancialObservationItem, GameDirectoryItem, GameProfile, HEALTH_PATH, HealthResponse,
        MarketSecurityItem, OrganizationDirectoryItem, OrganizationProfile, ProfileEnvelope,
        SECURITY_LISTING_STATUSES, Url, api_error_message, backend_http_client_builder,
        blocked_redirect_message, normalize_backend_url, normalize_financial_directory_query,
        normalize_sec_ticker, validate_financial_page,
    };

    use std::collections::HashMap;

    fn spawn_json_response_server(
        body: &'static [u8],
    ) -> (String, std::thread::JoinHandle<String>) {
        use std::io::{Read, Write};
        use std::net::TcpListener;
        use std::thread;
        use std::time::{Duration, Instant};

        let listener = TcpListener::bind("127.0.0.1:0").expect("local API test server should bind");
        listener
            .set_nonblocking(true)
            .expect("local API test server should be non-blocking");
        let address = listener
            .local_addr()
            .expect("local API test server address");

        let server = thread::spawn(move || {
            let deadline = Instant::now() + Duration::from_secs(5);
            let (mut stream, _) = loop {
                match listener.accept() {
                    Ok(connection) => break connection,
                    Err(error)
                        if error.kind() == std::io::ErrorKind::WouldBlock
                            && Instant::now() < deadline =>
                    {
                        thread::sleep(Duration::from_millis(10));
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        panic!("the API client did not send a request within five seconds");
                    }
                    Err(error) => panic!("accepting the API request failed: {error}"),
                }
            };

            stream
                .set_read_timeout(Some(Duration::from_secs(2)))
                .expect("request header read timeout should be configured");
            let mut request_headers = Vec::with_capacity(1024);
            let mut buffer = [0u8; 1024];
            loop {
                let read = stream
                    .read(&mut buffer)
                    .expect("the API request headers should be readable");
                if read == 0 {
                    panic!("the API client closed the connection before completing its headers");
                }
                request_headers.extend_from_slice(&buffer[..read]);
                if request_headers
                    .windows(4)
                    .any(|window| window == b"\r\n\r\n")
                {
                    break;
                }
                assert!(
                    request_headers.len() <= 16 * 1024,
                    "the HTTP request headers exceeded the test server limit"
                );
            }

            let request = String::from_utf8_lossy(&request_headers).into_owned();
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            )
            .expect("the API response headers should write");
            stream
                .write_all(body)
                .expect("the API response body should write");
            stream.flush().expect("the API response should flush");
            request
        });

        (format!("http://{address}"), server)
    }

    fn query_parameters_from_request(request: &str) -> HashMap<String, String> {
        let request_line = request.lines().next().expect("HTTP request line");
        let target = request_line
            .split_whitespace()
            .nth(1)
            .expect("HTTP request target");
        let url = Url::parse(&format!("http://localhost{target}"))
            .expect("request target should be a valid URL");

        url.query_pairs()
            .map(|(key, value)| (key.into_owned(), value.into_owned()))
            .collect()
    }

    fn local_test_api_client(backend_address: &str) -> (tokio::runtime::Runtime, ApiClient) {
        let backend_url =
            normalize_backend_url(backend_address).expect("loopback backend should be accepted");
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("test runtime should build");
        let http = {
            let _runtime_guard = runtime.enter();
            backend_http_client_builder()
                .no_proxy()
                .build()
                .expect("direct HTTP client should build")
        };

        (runtime, ApiClient { backend_url, http })
    }

    #[test]
    fn fetch_games_sends_page_and_filters_to_the_catalogue_endpoint() {
        let response_body = br#"{
            "data": [{
                "id": "game-001",
                "title": "Example Game",
                "gameType": "video_game",
                "developmentStatus": "released",
                "developers": [],
                "publishers": [],
                "platforms": ["PC"]
            }],
            "pagination": {"page": 2, "pageSize": 25, "total": 26, "totalPages": 2}
        }"#;
        let (backend_address, server) = spawn_json_response_server(response_body);
        let (runtime, client) = local_test_api_client(&backend_address);

        let page = runtime
            .block_on(client.fetch_games(
                "  Example & Co  ",
                Some("released"),
                Some("steam"),
                2,
                25,
            ))
            .expect("the games catalogue response should load");

        let request = server.join().expect("local API test server should finish");
        let request_line = request.lines().next().expect("HTTP request line");
        assert!(
            request_line.starts_with(&format!("GET {CATALOGUE_PATH}?")),
            "the client should request the catalogue endpoint: {request_line}"
        );
        let query = query_parameters_from_request(&request);
        assert_eq!(query.get("kind").map(String::as_str), Some("games"));
        assert_eq!(query.get("page").map(String::as_str), Some("2"));
        assert_eq!(query.get("pageSize").map(String::as_str), Some("25"));
        assert_eq!(query.get("q").map(String::as_str), Some("Example & Co"));
        assert_eq!(query.get("status").map(String::as_str), Some("released"));
        assert_eq!(query.get("platform").map(String::as_str), Some("steam"));

        assert_eq!(page.data.len(), 1);
        assert_eq!(page.data[0].title, "Example Game");
        assert_eq!(page.pagination.page, 2);
        assert_eq!(page.pagination.page_size, 25);
        assert_eq!(page.pagination.total, 26);
        assert_eq!(page.pagination.total_pages, 2);
    }

    #[test]
    fn fetch_organizations_sends_page_kind_query_and_country_to_the_catalogue_endpoint() {
        let response_body = br#"{
            "data": [{
                "id": "studio-001",
                "displayName": "Example Studio",
                "unitType": "studio",
                "operatingStatus": "active",
                "roles": ["developer"],
                "countryCode": "PL",
                "countryName": "Poland"
            }],
            "pagination": {"page": 3, "pageSize": 25, "total": 51, "totalPages": 3}
        }"#;
        let (backend_address, server) = spawn_json_response_server(response_body);
        let (runtime, client) = local_test_api_client(&backend_address);

        let page = runtime
            .block_on(client.fetch_organizations(
                super::OrganizationKind::Developer,
                "  Studio / Publishing  ",
                Some("pl"),
                3,
                25,
            ))
            .expect("the organization catalogue response should load");

        let request = server.join().expect("local API test server should finish");
        let request_line = request.lines().next().expect("HTTP request line");
        assert!(
            request_line.starts_with(&format!("GET {CATALOGUE_PATH}?")),
            "the client should request the catalogue endpoint: {request_line}"
        );
        let query = query_parameters_from_request(&request);
        assert_eq!(query.get("kind").map(String::as_str), Some("developers"));
        assert_eq!(query.get("page").map(String::as_str), Some("3"));
        assert_eq!(query.get("pageSize").map(String::as_str), Some("25"));
        assert_eq!(
            query.get("q").map(String::as_str),
            Some("Studio / Publishing")
        );
        assert_eq!(query.get("country").map(String::as_str), Some("PL"));

        assert_eq!(page.data.len(), 1);
        assert_eq!(page.data[0].display_name, "Example Studio");
        assert_eq!(page.data[0].country_code.as_deref(), Some("PL"));
        assert_eq!(page.pagination.page, 3);
        assert_eq!(page.pagination.page_size, 25);
        assert_eq!(page.pagination.total, 51);
        assert_eq!(page.pagination.total_pages, 3);
    }

    #[test]
    fn formats_http_errors_without_controls_or_unbounded_provider_text() {
        use super::StatusCode;

        let plain = api_error_message(
            StatusCode::BAD_REQUEST,
            br#"{"message":"Invalid query parameter."}"#,
            None,
        );
        assert_eq!(plain, "Invalid query parameter.");

        let control_chars = api_error_message(
            StatusCode::BAD_REQUEST,
            b"{\"message\":\"Invalid\\nparameter\\tvalue\"}",
            None,
        );
        assert_eq!(control_chars, "Invalid parameter value");

        let huge_message = "x".repeat(1000);
        let body = serde_json::json!({ "message": huge_message });
        let bounded = api_error_message(
            StatusCode::INTERNAL_SERVER_ERROR,
            body.to_string().as_bytes(),
            None,
        );
        assert_eq!(bounded.len(), 240);
    }

    #[test]
    fn includes_retry_after_for_rate_limited_responses_without_retrying() {
        use super::StatusCode;

        assert_eq!(
            api_error_message(
                StatusCode::TOO_MANY_REQUESTS,
                br#"{"message":"Provider rate limit reached."}"#,
                Some("30"),
            ),
            "Provider rate limit reached. Retry after: 30."
        );
        assert_eq!(
            api_error_message(
                StatusCode::TOO_MANY_REQUESTS,
                br#"{"message":"Provider rate limit reached."}"#,
                None,
            ),
            "Provider rate limit reached. Wait before trying again."
        );
    }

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
    fn backend_client_does_not_follow_redirects_to_another_origin() {
        use std::io::{Read, Write};
        use std::net::TcpListener;
        use std::thread;
        use std::time::{Duration, Instant};

        let destination =
            TcpListener::bind("127.0.0.1:0").expect("redirect destination should bind");
        destination
            .set_nonblocking(true)
            .expect("redirect destination should be non-blocking");
        let destination_address = destination
            .local_addr()
            .expect("redirect destination address");
        let destination_server = thread::spawn(move || {
            let deadline = Instant::now() + Duration::from_secs(2);
            loop {
                match destination.accept() {
                    Ok(_) => break true,
                    Err(error)
                        if error.kind() == std::io::ErrorKind::WouldBlock
                            && Instant::now() < deadline =>
                    {
                        thread::sleep(Duration::from_millis(10));
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => break false,
                    Err(error) => panic!("checking redirect destination failed: {error}"),
                }
            }
        });

        let listener = TcpListener::bind("127.0.0.1:0").expect("local test server should bind");
        listener
            .set_nonblocking(true)
            .expect("local test server should be non-blocking");
        let address = listener.local_addr().expect("local server address");
        let server = thread::spawn(move || {
            let deadline = Instant::now() + Duration::from_secs(5);
            let mut stream = loop {
                match listener.accept() {
                    Ok((stream, _)) => break stream,
                    Err(error)
                        if error.kind() == std::io::ErrorKind::WouldBlock
                            && Instant::now() < deadline =>
                    {
                        thread::sleep(Duration::from_millis(10));
                    }
                    Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                        panic!("the client did not make the initial request within five seconds");
                    }
                    Err(error) => panic!("accepting the initial request failed: {error}"),
                }
            };
            stream
                .set_read_timeout(Some(Duration::from_secs(2)))
                .expect("request header read timeout should be configured");
            let mut request_headers = Vec::with_capacity(1024);
            let mut buffer = [0u8; 1024];
            loop {
                let read = stream
                    .read(&mut buffer)
                    .expect("the client request headers should be readable");
                if read == 0 {
                    panic!(
                        "the client closed the connection before completing its request headers"
                    );
                }
                request_headers.extend_from_slice(&buffer[..read]);
                if request_headers
                    .windows(4)
                    .any(|window| window == b"\r\n\r\n")
                {
                    break;
                }
                assert!(
                    request_headers.len() <= 16 * 1024,
                    "the HTTP request headers exceeded the test server limit"
                );
            }
            let request_text = String::from_utf8_lossy(&request_headers);
            assert!(
                request_text.starts_with(&format!("GET {HEALTH_PATH} HTTP/1.1\r\n")),
                "the client sent an unexpected request line: {}",
                request_text.lines().next().unwrap_or_default()
            );

            let body = br#"{"message":"redirect intentionally blocked"}"#;
            write!(
                stream,
                "HTTP/1.1 302 Found\r\nLocation: http://{destination_address}/redirected\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                body.len()
            )
            .expect("redirect headers should write");
            stream.write_all(body).expect("redirect body should write");
            stream.flush().expect("redirect response should flush");
        });

        let backend_url = normalize_backend_url(&format!("http://{address}"))
            .expect("localhost backend should be accepted");
        let runtime = tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("test runtime should build");
        let http = {
            let _runtime_guard = runtime.enter();
            backend_http_client_builder()
                .no_proxy()
                .build()
                .expect("the direct test HTTP client should build")
        };
        let client = ApiClient { backend_url, http };
        let endpoint = client
            .endpoint(HEALTH_PATH)
            .expect("health endpoint should be valid");
        let response = runtime
            .block_on(async { client.http.get(endpoint).send().await })
            .unwrap_or_else(|error| {
                panic!("the client failed before receiving the redirect response: {error:?}")
            });

        assert_eq!(response.status(), super::StatusCode::FOUND);
        drop(response);

        server.join().expect("initial server should finish");
        let destination_was_contacted = destination_server
            .join()
            .expect("redirect destination check should finish");
        assert!(
            !destination_was_contacted,
            "the client must not connect to the redirect destination"
        );
    }
    #[test]
    fn rejects_all_redirect_statuses_with_a_canonical_address_error() {
        for status in [
            super::StatusCode::MOVED_PERMANENTLY,
            super::StatusCode::FOUND,
            super::StatusCode::SEE_OTHER,
            super::StatusCode::TEMPORARY_REDIRECT,
            super::StatusCode::PERMANENT_REDIRECT,
        ] {
            let message =
                blocked_redirect_message(status).expect("every 3xx response must be rejected");
            assert!(message.contains("Redirects are blocked"));
        }
        assert_eq!(blocked_redirect_message(super::StatusCode::OK), None);
        assert_eq!(blocked_redirect_message(super::StatusCode::NOT_FOUND), None);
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
    fn parses_source_backed_financial_observation_fields_without_coercing_values() {
        let response: CataloguePage<FinancialObservationItem> = serde_json::from_str(
            r#"{
                "dataset": "observations",
                "data": [{
                    "id": "observation-001",
                    "entityName": "Example Studio",
                    "entityKind": "organization_unit",
                    "metricKey": "annual_revenue",
                    "measurementKind": "estimate",
                    "valueNumeric": "1234567.8900",
                    "rangeMin": null,
                    "rangeMax": null,
                    "valueUnit": "USD",
                    "currencyCode": "USD",
                    "periodStart": "2025-01-01",
                    "periodEnd": "2025-12-31",
                    "reportedAt": "2026-03-01T10:00:00.000Z",
                    "methodologyNote": "Public annual report; estimate clearly labelled.",
                    "sourceName": "Company annual report",
                    "sourceUrl": "https://example.org/investors/report"
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
            }"#,
        )
        .expect("financial observation response should parse");

        assert_eq!(response.data[0].entity_name, "Example Studio");
        assert_eq!(
            response.data[0].value_numeric.as_deref(),
            Some("1234567.8900")
        );
        assert_eq!(response.data[0].currency_code.as_deref(), Some("USD"));
        assert_eq!(response.data[0].measurement_kind, "estimate");
        assert_eq!(response.data[0].source_name, "Company annual report");
        assert_eq!(response.pagination.total, 1);
    }

    #[test]
    fn parses_market_security_records_and_optional_latest_observations() {
        let response: CataloguePage<MarketSecurityItem> = serde_json::from_str(
            r#"{
                "dataset": "securities",
                "data": [{
                    "id": "security-001",
                    "legalName": "Example Interactive plc",
                    "ticker": "EXI",
                    "exchangeName": "London Stock Exchange",
                    "micCode": "XLON",
                    "currencyCode": "GBP",
                    "listingStatus": "active",
                    "listingSourceName": "Company filing",
                    "listingSourceUrl": "https://example.org/listing",
                    "observedValue": "123.4500",
                    "observationKind": "delayed_quote",
                    "observationCurrency": "GBP",
                    "feedTiming": "delayed",
                    "observedAt": "2026-12-31T16:30:00.000Z",
                    "sourceName": "Exchange feed",
                    "sourceUrl": "https://example.org/market-data"
                }],
                "pagination": {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
            }"#,
        )
        .expect("market security response should parse");

        assert_eq!(response.data[0].ticker, "EXI");
        assert_eq!(response.data[0].listing_source_name, "Company filing");
        assert_eq!(
            response.data[0].listing_source_url.as_deref(),
            Some("https://example.org/listing")
        );
        assert_eq!(response.data[0].observed_value.as_deref(), Some("123.4500"));
        assert_eq!(response.data[0].feed_timing.as_deref(), Some("delayed"));
        assert_eq!(response.data[0].mic_code.as_deref(), Some("XLON"));
    }

    #[test]
    fn validates_financial_directory_filters_and_pagination_before_requests() {
        let (query, kind) = normalize_financial_directory_query(
            "  publisher  ",
            Some(" estimate "),
            FINANCIAL_MEASUREMENT_KINDS,
            2,
            25,
        )
        .expect("valid financial observation filters");
        assert_eq!(query, "publisher");
        assert_eq!(kind.as_deref(), Some("estimate"));

        let (query, status) = normalize_financial_directory_query(
            "",
            Some(" active "),
            SECURITY_LISTING_STATUSES,
            1,
            50,
        )
        .expect("valid market security filters");
        assert!(query.is_empty());
        assert_eq!(status.as_deref(), Some("active"));

        assert!(
            normalize_financial_directory_query(
                "x".repeat(101).as_str(),
                None,
                FINANCIAL_MEASUREMENT_KINDS,
                1,
                25
            )
            .is_err()
        );
        assert!(
            normalize_financial_directory_query(
                "studio",
                Some("unreviewed"),
                FINANCIAL_MEASUREMENT_KINDS,
                1,
                25
            )
            .is_err()
        );
        assert!(
            normalize_financial_directory_query("", Some("live"), SECURITY_LISTING_STATUSES, 1, 25)
                .is_err()
        );
        assert!(
            normalize_financial_directory_query("", None, SECURITY_LISTING_STATUSES, 0, 25)
                .is_err()
        );
        assert!(
            normalize_financial_directory_query("", None, SECURITY_LISTING_STATUSES, 1, 51)
                .is_err()
        );
    }

    #[test]
    fn rejects_backend_financial_pages_that_exceed_the_requested_bounds() {
        let page: CataloguePage<FinancialObservationItem> = serde_json::from_str(
            r#"{
                "data": [],
                "pagination": {"page": 2, "pageSize": 25, "total": 0, "totalPages": 0}
            }"#,
        )
        .expect("pagination response should parse");
        assert!(validate_financial_page(&page, 2, 25).is_ok());
        assert!(validate_financial_page(&page, 1, 25).is_err());
        assert!(validate_financial_page(&page, 2, 10).is_err());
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
