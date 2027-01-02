use crate::api::{
    ApiClient, CataloguePage, FinancialObservationItem, GameDirectoryItem, GameProfile,
    HealthResponse, MarketSecurityItem, OrganizationDirectoryItem, OrganizationKind,
    OrganizationProfile, Pagination, PlatformDirectoryItem, PriceComparisonResponse, ProfileSource,
    SecFinancialEnvelope, normalize_backend_url, normalize_sec_ticker,
};
use crate::config::AppConfig;
use crate::saved::{
    LegacySavedImport, SavedRecord, SavedRecordKind, load_saved_records,
    merge_legacy_saved_records, read_legacy_export_file, save_saved_records, toggle_record,
};
use eframe::egui::{self, Align, Color32, RichText, Stroke, Ui};
use rfd::AsyncFileDialog;
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tokio::runtime::{Builder, Runtime};
use url::Url;

enum UiMessage {
    Health {
        request_id: u64,
        result: Result<HealthResponse, String>,
        latency_ms: u64,
        checked_at_unix_seconds: u64,
    },
    Games {
        request_id: u64,
        result: Result<CataloguePage<GameDirectoryItem>, String>,
    },
    Platforms {
        request_id: u64,
        result: Result<Vec<PlatformDirectoryItem>, String>,
    },
    Organizations {
        request_id: u64,
        result: Result<CataloguePage<OrganizationDirectoryItem>, String>,
    },
    Profile {
        request_id: u64,
        result: Result<Box<ProfileContent>, String>,
    },
    Prices {
        request_id: u64,
        result: Result<PriceComparisonResponse, String>,
    },
    SecFinancials {
        request_id: u64,
        result: Result<SecFinancialEnvelope, String>,
    },
    FinancialObservations {
        request_id: u64,
        result: Result<CataloguePage<FinancialObservationItem>, String>,
    },
    MarketSecurities {
        request_id: u64,
        result: Result<CataloguePage<MarketSecurityItem>, String>,
    },
    SavedImport {
        request_id: u64,
        result: Result<Option<LegacySavedImport>, String>,
    },
    FinancialExport {
        request_id: u64,
        result: Result<Option<String>, String>,
    },
}

#[derive(Clone, Debug, PartialEq, Eq)]
enum ProfileTarget {
    Game {
        identifier: String,
        label: String,
    },
    Organization {
        identifier: String,
        label: String,
        kind: OrganizationKind,
    },
    OrganizationAny {
        identifier: String,
        label: String,
    },
}

#[derive(Clone, Debug)]
enum ProfileContent {
    Game(GameProfile),
    Organization(OrganizationProfile),
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct SelectedPriceGame {
    id: String,
    title: String,
}

const GAME_STATUS_FILTERS: [(&str, &str); 8] = [
    ("", "All statuses"),
    ("rumoured", "Rumoured"),
    ("announced", "Announced"),
    ("in_development", "In development"),
    ("early_access", "Early access"),
    ("released", "Released"),
    ("cancelled", "Cancelled"),
    ("unknown", "Unknown"),
];

const SEARCH_DEBOUNCE: Duration = Duration::from_millis(350);

const PRICE_REGIONS: [(&str, &str); 19] = [
    ("au", "Australia"),
    ("be", "Belgium"),
    ("br", "Brazil"),
    ("ca", "Canada"),
    ("ch", "Switzerland"),
    ("de", "Germany"),
    ("dk", "Denmark"),
    ("es", "Spain"),
    ("eu", "European Union"),
    ("fi", "Finland"),
    ("fr", "France"),
    ("gb", "United Kingdom"),
    ("ie", "Ireland"),
    ("it", "Italy"),
    ("nl", "Netherlands"),
    ("no", "Norway"),
    ("pl", "Poland"),
    ("se", "Sweden"),
    ("us", "United States"),
];

fn safe_gg_deals_url(raw: &str) -> Option<Url> {
    let url = safe_external_url(raw)?;
    if url.scheme() != "https" || !matches!(url.host_str(), Some("gg.deals" | "www.gg.deals")) {
        return None;
    }
    Some(url)
}

fn csv_cell(value: &str) -> String {
    let mut normalized = value
        .chars()
        .map(|character| {
            if matches!(character, '\r' | '\n' | '\0') {
                ' '
            } else {
                character
            }
        })
        .collect::<String>();
    if matches!(
        normalized
            .trim_start_matches(
                |character: char| character.is_whitespace() || character == '\u{feff}'
            )
            .chars()
            .next(),
        Some('=' | '+' | '-' | '@')
    ) {
        normalized.insert(0, '\'');
    }
    format!("\"{}\"", normalized.replace('"', "\"\""))
}

fn csv_line<'a>(cells: impl IntoIterator<Item = &'a str>) -> String {
    cells
        .into_iter()
        .map(csv_cell)
        .collect::<Vec<_>>()
        .join(",")
}

fn financial_observations_csv(records: &[FinancialObservationItem]) -> String {
    let headers = [
        "id",
        "entity_name",
        "entity_kind",
        "metric_key",
        "measurement_kind",
        "value_numeric",
        "range_min",
        "range_max",
        "value_unit",
        "currency_code",
        "period_start",
        "period_end",
        "reported_at",
        "methodology_note",
        "source_name",
        "source_url",
    ];
    let mut csv = String::from("\u{feff}");
    csv.push_str(&headers.join(","));
    csv.push_str("\r\n");

    for item in records {
        let row = [
            item.id.as_str(),
            item.entity_name.as_str(),
            item.entity_kind.as_str(),
            item.metric_key.as_str(),
            item.measurement_kind.as_str(),
            item.value_numeric.as_deref().unwrap_or(""),
            item.range_min.as_deref().unwrap_or(""),
            item.range_max.as_deref().unwrap_or(""),
            item.value_unit.as_str(),
            item.currency_code.as_deref().unwrap_or(""),
            item.period_start.as_deref().unwrap_or(""),
            item.period_end.as_deref().unwrap_or(""),
            item.reported_at.as_deref().unwrap_or(""),
            item.methodology_note.as_deref().unwrap_or(""),
            item.source_name.as_str(),
            item.source_url.as_deref().unwrap_or(""),
        ];
        csv.push_str(&csv_line(row));
        csv.push_str("\r\n");
    }
    csv
}

fn market_securities_csv(records: &[MarketSecurityItem]) -> String {
    let headers = [
        "id",
        "legal_name",
        "ticker",
        "exchange_name",
        "mic_code",
        "currency_code",
        "listing_status",
        "observed_value",
        "observation_kind",
        "observation_currency",
        "feed_timing",
        "observed_at",
        "listing_source_name",
        "listing_source_url",
        "observation_source_name",
        "observation_source_url",
    ];
    let mut csv = String::from("\u{feff}");
    csv.push_str(&headers.join(","));
    csv.push_str("\r\n");

    for item in records {
        let row = [
            item.id.as_str(),
            item.legal_name.as_str(),
            item.ticker.as_str(),
            item.exchange_name.as_str(),
            item.mic_code.as_deref().unwrap_or(""),
            item.currency_code.as_str(),
            item.listing_status.as_str(),
            item.observed_value.as_deref().unwrap_or(""),
            item.observation_kind.as_deref().unwrap_or(""),
            item.observation_currency.as_deref().unwrap_or(""),
            item.feed_timing.as_deref().unwrap_or(""),
            item.observed_at.as_deref().unwrap_or(""),
            item.listing_source_name.as_str(),
            item.listing_source_url.as_deref().unwrap_or(""),
            item.source_name.as_deref().unwrap_or(""),
            item.source_url.as_deref().unwrap_or(""),
        ];
        csv.push_str(&csv_line(row));
        csv.push_str("\r\n");
    }
    csv
}

fn safe_sec_url(raw: &str) -> Option<Url> {
    let url = safe_external_url(raw)?;
    if url.scheme() != "https" || !matches!(url.host_str(), Some("sec.gov" | "www.sec.gov")) {
        return None;
    }
    Some(url)
}

fn format_sec_number(value: &serde_json::Number) -> String {
    let raw = value.to_string();
    if raw.contains('.') || raw.contains('e') || raw.contains('E') {
        return raw;
    }
    let digits = raw.strip_prefix('-').unwrap_or(&raw);
    if digits.is_empty() || !digits.chars().all(|character| character.is_ascii_digit()) {
        return raw;
    }
    let mut grouped = String::with_capacity(raw.len() + raw.len() / 3);
    if raw.starts_with('-') {
        grouped.push('-');
    }
    for (index, character) in digits.chars().enumerate() {
        if index > 0 && (digits.len() - index) % 3 == 0 {
            grouped.push(',');
        }
        grouped.push(character);
    }
    grouped
}

fn profile_target_for_saved(record: &SavedRecord) -> ProfileTarget {
    match record.kind {
        SavedRecordKind::Game => ProfileTarget::Game {
            identifier: record.identifier.clone(),
            label: record.label.clone(),
        },
        SavedRecordKind::Developer => ProfileTarget::Organization {
            identifier: record.identifier.clone(),
            label: record.label.clone(),
            kind: OrganizationKind::Developer,
        },
        SavedRecordKind::Publisher => ProfileTarget::Organization {
            identifier: record.identifier.clone(),
            label: record.label.clone(),
            kind: OrganizationKind::Publisher,
        },
    }
}

const MAX_PROFILE_HISTORY: usize = 20;

fn profile_target_label(target: &ProfileTarget) -> &str {
    match target {
        ProfileTarget::Game { label, .. }
        | ProfileTarget::Organization { label, .. }
        | ProfileTarget::OrganizationAny { label, .. } => label,
    }
}

fn same_profile_target(left: &ProfileTarget, right: &ProfileTarget) -> bool {
    match (left, right) {
        (
            ProfileTarget::Game {
                identifier: left, ..
            },
            ProfileTarget::Game {
                identifier: right, ..
            },
        ) => left.trim().eq_ignore_ascii_case(right.trim()),
        (
            ProfileTarget::Organization {
                identifier: left, ..
            },
            ProfileTarget::Organization {
                identifier: right, ..
            },
        )
        | (
            ProfileTarget::Organization {
                identifier: left, ..
            },
            ProfileTarget::OrganizationAny {
                identifier: right, ..
            },
        )
        | (
            ProfileTarget::OrganizationAny {
                identifier: left, ..
            },
            ProfileTarget::Organization {
                identifier: right, ..
            },
        )
        | (
            ProfileTarget::OrganizationAny {
                identifier: left, ..
            },
            ProfileTarget::OrganizationAny {
                identifier: right, ..
            },
        ) => left.trim().eq_ignore_ascii_case(right.trim()),
        _ => false,
    }
}

fn push_profile_history(
    history: &mut Vec<ProfileTarget>,
    current: &ProfileTarget,
    next: &ProfileTarget,
) {
    if same_profile_target(current, next) {
        return;
    }
    if history.len() >= MAX_PROFILE_HISTORY {
        history.rotate_left(1);
        let _ = history.pop();
    }
    history.push(current.clone());
}

fn saved_record_kind_for_organization_roles(roles: &[String]) -> Option<SavedRecordKind> {
    if roles
        .iter()
        .any(|role| role.eq_ignore_ascii_case("developer"))
    {
        Some(SavedRecordKind::Developer)
    } else if roles
        .iter()
        .any(|role| role.eq_ignore_ascii_case("publisher"))
    {
        Some(SavedRecordKind::Publisher)
    } else {
        None
    }
}

fn saved_age_label(saved_at_unix_seconds: u64) -> String {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let age = now.saturating_sub(saved_at_unix_seconds);

    if age < 60 {
        "Saved just now".to_owned()
    } else if age < 3_600 {
        format!("Saved {} min ago", age / 60)
    } else if age < 86_400 {
        format!("Saved {} hr ago", age / 3_600)
    } else {
        format!("Saved {} days ago", age / 86_400)
    }
}

fn format_financial_observation_value(item: &FinancialObservationItem) -> String {
    let unit = item
        .currency_code
        .as_deref()
        .filter(|value| !value.is_empty())
        .or_else(|| (!item.value_unit.is_empty()).then_some(item.value_unit.as_str()));
    if let Some(value) = item.value_numeric.as_deref() {
        return unit
            .map(|unit| format!("{unit} {value}"))
            .unwrap_or_else(|| value.to_owned());
    }
    let minimum = item.range_min.as_deref();
    let maximum = item.range_max.as_deref();
    if minimum.is_some() || maximum.is_some() {
        let range = format!(
            "{} — {}",
            minimum.unwrap_or("Not specified"),
            maximum.unwrap_or("Not specified")
        );
        return unit.map(|unit| format!("{unit} {range}")).unwrap_or(range);
    }
    if item.measurement_kind == "not_disclosed" {
        return "Not disclosed".to_owned();
    }
    "Unavailable".to_owned()
}

fn safe_external_url(raw: &str) -> Option<Url> {
    let url = Url::parse(raw.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return None;
    }
    Some(url)
}

fn safe_diagnostic_backend_origin(raw: &str) -> Option<String> {
    let mut url = Url::parse(raw.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https") || url.host_str().is_none() {
        return None;
    }
    url.set_username("").ok()?;
    url.set_password(None).ok()?;
    url.set_path("");
    url.set_query(None);
    url.set_fragment(None);
    Some(url.as_str().trim_end_matches('/').to_owned())
}

fn format_utc_timestamp(unix_seconds: u64) -> String {
    let bounded_seconds = unix_seconds.min(253_402_300_799);
    let days = (bounded_seconds / 86_400) as i64;
    let seconds_of_day = bounded_seconds % 86_400;

    let shifted_days = days + 719_468;
    let era = shifted_days / 146_097;
    let day_of_era = shifted_days - era * 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let mut year = year_of_era + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_prime = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_prime + 2) / 5 + 1;
    let month = month_prime + if month_prime < 10 { 3 } else { -9 };
    if month <= 2 {
        year += 1;
    }

    let hour = seconds_of_day / 3_600;
    let minute = (seconds_of_day % 3_600) / 60;
    let second = seconds_of_day % 60;
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

fn safe_diagnostic_version(raw: Option<&str>) -> String {
    let value = raw
        .unwrap_or_default()
        .chars()
        .filter(|character| {
            character.is_ascii_alphanumeric() || matches!(character, '.' | '-' | '_' | '+')
        })
        .take(64)
        .collect::<String>();
    if value.is_empty() {
        "unavailable".to_owned()
    } else {
        value
    }
}

fn diagnostic_error_code(error: Option<&str>) -> &'static str {
    let Some(error) = error else {
        return "none";
    };
    let normalized = error.to_ascii_lowercase();
    if normalized.contains("12 seconds") || normalized.contains("timeout") {
        "timeout"
    } else if normalized.contains("redirect") {
        "redirect_blocked"
    } else if normalized.contains("tls certificate") || normalized.contains("could not reach") {
        "network_or_tls_failure"
    } else if normalized.contains("invalid json") || normalized.contains("invalid response") {
        "invalid_backend_response"
    } else if normalized.contains("backend returned") {
        "backend_http_error"
    } else {
        "request_failed"
    }
}

struct ConnectionDiagnosticsSnapshot<'a> {
    backend_url: &'a str,
    runtime_available: bool,
    checking: bool,
    health: Option<&'a HealthResponse>,
    latency_ms: Option<u64>,
    checked_at_unix_seconds: Option<u64>,
    error: Option<&'a str>,
    captured_at_unix_seconds: u64,
}

fn connection_diagnostics_report(snapshot: &ConnectionDiagnosticsSnapshot<'_>) -> String {
    let backend_origin = safe_diagnostic_backend_origin(snapshot.backend_url)
        .unwrap_or_else(|| "not_configured".to_owned());
    let api_status = if snapshot.checking {
        "checking"
    } else {
        match snapshot.health.map(|response| response.status.as_str()) {
            Some("ok") => "online",
            Some("degraded") => "degraded",
            Some(_) => "responded_unknown",
            None if snapshot.error.is_some() => "offline",
            None => "not_checked",
        }
    };
    let database_status = snapshot
        .health
        .map(|response| safe_diagnostic_version(Some(&response.database.status)))
        .unwrap_or_else(|| "unknown".to_owned());
    let postgresql_version = snapshot
        .health
        .and_then(|response| response.database.postgres_version.as_deref());
    let postgis_version = snapshot
        .health
        .and_then(|response| response.database.postgis_version.as_deref());
    let gg_deals_configured = snapshot
        .health
        .is_some_and(|response| response.providers.gg_deals.configured);
    let sec_edgar_configured = snapshot
        .health
        .is_some_and(|response| response.providers.sec_edgar.configured);
    let latency = snapshot
        .latency_ms
        .map(|value| format!("{value} ms"))
        .unwrap_or_else(|| "unavailable".to_owned());
    let checked_at = snapshot
        .checked_at_unix_seconds
        .map(format_utc_timestamp)
        .unwrap_or_else(|| "not_checked".to_owned());

    format!(
        "GAME INDUSTRY ATLAS — CONNECTION DIAGNOSTICS\n         Captured at UTC: {}\n         Backend origin: {}\n         Client runtime: {}\n         API status: {}\n         Last health-check latency: {}\n         Last health-check time (UTC): {}\n         Database status: {}\n         PostgreSQL version: {}\n         PostGIS version: {}\n         GG.deals provider configured: {}\n         SEC EDGAR provider configured: {}\n         Last error category: {}\n         Sensitive credentials, URL paths and query parameters are excluded.\n",
        format_utc_timestamp(snapshot.captured_at_unix_seconds),
        backend_origin,
        if snapshot.runtime_available {
            "available"
        } else {
            "unavailable"
        },
        api_status,
        latency,
        checked_at,
        database_status,
        safe_diagnostic_version(postgresql_version),
        safe_diagnostic_version(postgis_version),
        if gg_deals_configured { "yes" } else { "no" },
        if sec_edgar_configured { "yes" } else { "no" },
        diagnostic_error_code(snapshot.error),
    )
}

fn render_profile_source(ui: &mut Ui, source: &ProfileSource) {
    ui.horizontal_wrapped(|ui| {
        ui.label(
            RichText::new(format!("Source: {}", source.source_name))
                .size(10.0)
                .color(MUTED),
        );
        if let Some(url) = safe_external_url(&source.evidence_url) {
            ui.hyperlink_to("Open evidence", url.as_str());
        } else {
            ui.label(
                RichText::new("Evidence link unavailable")
                    .size(10.0)
                    .color(MUTED),
            );
        }
    });
    if let Some(attribution) = source
        .attribution_text
        .as_deref()
        .filter(|value| !value.trim().is_empty())
    {
        ui.label(
            RichText::new(format!("Attribution: {attribution}"))
                .size(10.0)
                .color(MUTED),
        );
    }
}

fn render_external_website(ui: &mut Ui, label: &str, raw: &str) {
    if let Some(url) = safe_external_url(raw) {
        ui.horizontal_wrapped(|ui| {
            ui.label(RichText::new(label).size(11.0).color(MUTED));
            ui.hyperlink_to(url.as_str(), url.as_str());
        });
    }
}

const BACKGROUND: Color32 = Color32::from_rgb(15, 16, 18);
const SIDEBAR: Color32 = Color32::from_rgb(20, 21, 24);
const SURFACE: Color32 = Color32::from_rgb(27, 28, 32);
const SURFACE_HOVER: Color32 = Color32::from_rgb(38, 39, 44);
const BORDER: Color32 = Color32::from_rgb(54, 55, 60);
const TEXT: Color32 = Color32::from_rgb(241, 242, 244);
const MUTED: Color32 = Color32::from_rgb(160, 162, 168);
const RED: Color32 = Color32::from_rgb(220, 32, 54);
const GREEN: Color32 = Color32::from_rgb(76, 190, 125);
const AMBER: Color32 = Color32::from_rgb(232, 173, 75);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum View {
    Overview,
    Games,
    Developers,
    Publishers,
    Saved,
    Prices,
    Financials,
    Settings,
    Profile,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
enum FinancialSection {
    #[default]
    SecEdgar,
    Observations,
    Securities,
}

const NAVIGATION: [(View, &str, &str); 8] = [
    (View::Overview, "01", "Overview"),
    (View::Games, "02", "Games"),
    (View::Developers, "03", "Developers"),
    (View::Publishers, "04", "Publishers"),
    (View::Saved, "05", "Saved records"),
    (View::Prices, "06", "Price intelligence"),
    (View::Financials, "07", "Financial data"),
    (View::Settings, "08", "Connection settings"),
];

fn is_search_debounce_ready(deadline: Option<Instant>, now: Instant) -> bool {
    deadline.is_some_and(|deadline| now >= deadline)
}

fn search_repaint_delay(deadline: Option<Instant>, now: Instant) -> Option<Duration> {
    deadline.and_then(|deadline| deadline.checked_duration_since(now))
}

fn labelled_text_input(
    ui: &mut Ui,
    label: &str,
    value: &mut String,
    hint: &str,
    width: f32,
    height: f32,
    max_chars: usize,
) -> egui::Response {
    let label_response = ui.label(RichText::new(label).size(10.0).color(MUTED));
    ui.add_sized(
        [width, height],
        egui::TextEdit::singleline(value)
            .hint_text(hint)
            .char_limit(max_chars),
    )
    .labelled_by(label_response.id)
}

pub struct AtlasApp {
    brand_texture: egui::TextureHandle,
    config: AppConfig,
    backend_draft: String,
    active_view: View,
    runtime: Option<Runtime>,
    api_client: Option<ApiClient>,
    ui_sender: Sender<UiMessage>,
    ui_receiver: Receiver<UiMessage>,
    health: Option<HealthResponse>,
    health_request_id: u64,
    health_abort: Option<tokio::task::AbortHandle>,
    health_latency_ms: Option<u64>,
    health_checked_at_unix_seconds: Option<u64>,
    health_error: Option<String>,
    checking: bool,
    games: Vec<GameDirectoryItem>,
    games_pagination: Option<Pagination>,
    platforms: Vec<PlatformDirectoryItem>,
    platforms_request_id: u64,
    platforms_abort: Option<tokio::task::AbortHandle>,
    platforms_loading: bool,
    platforms_error: Option<String>,
    games_query: String,
    games_status: String,
    games_platform: String,
    games_query_draft: String,
    games_search_due: Option<Instant>,
    games_request_id: u64,
    games_abort: Option<tokio::task::AbortHandle>,
    games_loading: bool,
    games_error: Option<String>,
    organizations_kind: Option<OrganizationKind>,
    organizations: Vec<OrganizationDirectoryItem>,
    organizations_pagination: Option<Pagination>,
    organizations_query: String,
    organizations_query_draft: String,
    organizations_country: String,
    organizations_country_draft: String,
    organizations_search_due: Option<Instant>,
    organizations_request_id: u64,
    organizations_abort: Option<tokio::task::AbortHandle>,
    organizations_loading: bool,
    organizations_error: Option<String>,
    active_profile_target: Option<ProfileTarget>,
    profile_history: Vec<ProfileTarget>,
    profile_return_view: View,
    profile_content: Option<ProfileContent>,
    profile_request_id: u64,
    profile_abort: Option<tokio::task::AbortHandle>,
    profile_loading: bool,
    profile_error: Option<String>,
    saved_records: Vec<SavedRecord>,
    saved_storage_error: Option<String>,
    saved_storage_read_only: bool,
    saved_import_request_id: u64,
    saved_import_loading: bool,
    saved_import_notice: Option<String>,
    saved_import_error: Option<String>,
    price_selected_games: Vec<SelectedPriceGame>,
    price_region: String,
    price_response: Option<PriceComparisonResponse>,
    price_request_id: u64,
    price_abort: Option<tokio::task::AbortHandle>,
    price_loading: bool,
    price_error: Option<String>,
    price_notice: Option<String>,
    sec_ticker: String,
    sec_result: Option<SecFinancialEnvelope>,
    sec_request_id: u64,
    sec_abort: Option<tokio::task::AbortHandle>,
    sec_loading: bool,
    sec_error: Option<String>,
    financial_section: FinancialSection,
    financial_observations_query: String,
    financial_observations_query_draft: String,
    financial_observations_kind: String,
    financial_observations: Vec<FinancialObservationItem>,
    financial_observations_pagination: Option<Pagination>,
    financial_observations_request_id: u64,
    financial_observations_abort: Option<tokio::task::AbortHandle>,
    financial_observations_loading: bool,
    financial_observations_error: Option<String>,
    market_securities_query: String,
    market_securities_query_draft: String,
    market_securities_status: String,
    market_securities: Vec<MarketSecurityItem>,
    market_securities_pagination: Option<Pagination>,
    market_securities_request_id: u64,
    market_securities_abort: Option<tokio::task::AbortHandle>,
    market_securities_loading: bool,
    market_securities_error: Option<String>,
    financial_export_request_id: u64,
    financial_export_loading: bool,
    financial_export_notice: Option<String>,
    financial_export_error: Option<String>,
    error: Option<String>,
    notice: Option<String>,
}

impl AtlasApp {
    pub fn new(
        creation_context: &eframe::CreationContext<'_>,
        config: AppConfig,
        config_error: Option<String>,
    ) -> Self {
        let mut visuals = egui::Visuals::dark();
        visuals.override_text_color = Some(TEXT);
        visuals.panel_fill = BACKGROUND;
        visuals.window_fill = SURFACE;
        visuals.widgets.noninteractive.bg_fill = SURFACE;
        visuals.widgets.inactive.bg_fill = SURFACE_HOVER;
        visuals.widgets.hovered.bg_fill = Color32::from_rgb(51, 38, 42);
        visuals.widgets.active.bg_fill = RED;
        creation_context.egui_ctx.set_visuals(visuals);

        let brand_icon_rgba = crate::brand_icon::render_rgba(256);
        let brand_image = egui::ColorImage::from_rgba_unmultiplied([256, 256], &brand_icon_rgba);
        let brand_texture = creation_context.egui_ctx.load_texture(
            "gia-native-brand-icon",
            brand_image,
            egui::TextureOptions::LINEAR,
        );

        let backend_draft = config.backend_url.clone();
        let saved_backend_url = !config.backend_url.trim().is_empty();
        let runtime = Builder::new_multi_thread()
            .worker_threads(2)
            .thread_name("gia-api")
            .enable_all()
            .build()
            .ok();
        let (ui_sender, ui_receiver) = mpsc::channel();
        let api_client = if saved_backend_url {
            runtime.as_ref().and_then(|runtime| {
                let _runtime_guard = runtime.enter();
                ApiClient::new(&config.backend_url).ok()
            })
        } else {
            None
        };
        let (saved_records, saved_storage_error, saved_storage_read_only) =
            match load_saved_records() {
                Ok(records) => (records, None, false),
                Err(message) => (Vec::new(), Some(message), true),
            };

        let mut app = Self {
            brand_texture,
            config,
            backend_draft,
            active_view: View::Overview,
            runtime,
            api_client,
            ui_sender,
            ui_receiver,
            health: None,
            health_request_id: 0,
            health_abort: None,
            health_latency_ms: None,
            health_checked_at_unix_seconds: None,
            health_error: None,
            checking: false,
            games: Vec::new(),
            games_pagination: None,
            platforms: Vec::new(),
            platforms_request_id: 0,
            platforms_abort: None,
            platforms_loading: false,
            platforms_error: None,
            games_query: String::new(),
            games_status: String::new(),
            games_platform: String::new(),
            games_query_draft: String::new(),
            games_search_due: None,
            games_request_id: 0,
            games_abort: None,
            games_loading: false,
            games_error: None,
            organizations_kind: None,
            organizations: Vec::new(),
            organizations_pagination: None,
            organizations_query: String::new(),
            organizations_query_draft: String::new(),
            organizations_country: String::new(),
            organizations_country_draft: String::new(),
            organizations_search_due: None,
            organizations_request_id: 0,
            organizations_abort: None,
            organizations_loading: false,
            organizations_error: None,
            active_profile_target: None,
            profile_history: Vec::new(),
            profile_return_view: View::Games,
            profile_content: None,
            profile_request_id: 0,
            profile_abort: None,
            profile_loading: false,
            profile_error: None,
            saved_records,
            saved_storage_error,
            saved_storage_read_only,
            saved_import_request_id: 0,
            saved_import_loading: false,
            saved_import_notice: None,
            saved_import_error: None,
            price_selected_games: Vec::new(),
            price_region: "pl".to_owned(),
            price_response: None,
            price_request_id: 0,
            price_abort: None,
            price_loading: false,
            price_error: None,
            price_notice: None,
            sec_ticker: String::new(),
            sec_result: None,
            sec_request_id: 0,
            sec_abort: None,
            sec_loading: false,
            sec_error: None,
            financial_section: FinancialSection::SecEdgar,
            financial_observations_query: String::new(),
            financial_observations_query_draft: String::new(),
            financial_observations_kind: String::new(),
            financial_observations: Vec::new(),
            financial_observations_pagination: None,
            financial_observations_request_id: 0,
            financial_observations_abort: None,
            financial_observations_loading: false,
            financial_observations_error: None,
            market_securities_query: String::new(),
            market_securities_query_draft: String::new(),
            market_securities_status: String::new(),
            market_securities: Vec::new(),
            market_securities_pagination: None,
            market_securities_request_id: 0,
            market_securities_abort: None,
            market_securities_loading: false,
            market_securities_error: None,
            financial_export_request_id: 0,
            financial_export_loading: false,
            financial_export_notice: None,
            financial_export_error: None,
            error: config_error,
            notice: None,
        };

        if app.runtime.is_none() {
            let message = "Could not initialize the background network runtime.".to_owned();
            app.health_error = Some(message.clone());
            app.error = Some(message);
        } else if saved_backend_url && app.api_client.is_none() {
            let message = "The saved backend address is invalid.".to_owned();
            app.health_error = Some(message.clone());
            app.error = Some(message);
        } else if saved_backend_url {
            app.start_health_check();
        }

        app
    }

    fn poll_api_results(&mut self) {
        while let Ok(message) = self.ui_receiver.try_recv() {
            match message {
                UiMessage::Health {
                    request_id,
                    result,
                    latency_ms,
                    checked_at_unix_seconds,
                } if request_id == self.health_request_id => {
                    self.health_abort = None;
                    self.checking = false;
                    self.health_latency_ms = Some(latency_ms);
                    self.health_checked_at_unix_seconds = Some(checked_at_unix_seconds);
                    match result {
                        Ok(health) => {
                            self.error = None;
                            self.health_error = None;
                            self.notice = Some("Backend health check completed.".to_owned());
                            self.health = Some(health);
                        }
                        Err(message) => {
                            self.health = None;
                            self.health_error = Some(message.clone());
                            self.error = Some(message);
                            self.notice = None;
                        }
                    }
                }
                UiMessage::Games { request_id, result } if request_id == self.games_request_id => {
                    self.games_abort = None;
                    self.games_loading = false;
                    match result {
                        Ok(response) => {
                            self.games = response.data;
                            self.games_pagination = Some(response.pagination);
                            self.games_error = None;
                        }
                        Err(message) => {
                            self.games.clear();
                            self.games_pagination = None;
                            self.games_error = Some(message);
                        }
                    }
                }
                UiMessage::Platforms { request_id, result }
                    if request_id == self.platforms_request_id =>
                {
                    self.platforms_abort = None;
                    self.platforms_loading = false;
                    match result {
                        Ok(platforms) => {
                            self.platforms = platforms;
                            self.platforms_error = None;
                        }
                        Err(message) => {
                            self.platforms.clear();
                            self.platforms_error = Some(message);
                        }
                    }
                }
                UiMessage::Organizations { request_id, result }
                    if request_id == self.organizations_request_id =>
                {
                    self.organizations_abort = None;
                    self.organizations_loading = false;
                    match result {
                        Ok(response) => {
                            self.organizations = response.data;
                            self.organizations_pagination = Some(response.pagination);
                            self.organizations_error = None;
                        }
                        Err(message) => {
                            self.organizations.clear();
                            self.organizations_pagination = None;
                            self.organizations_error = Some(message);
                        }
                    }
                }
                UiMessage::Profile { request_id, result }
                    if request_id == self.profile_request_id =>
                {
                    self.profile_abort = None;
                    self.profile_loading = false;
                    match result {
                        Ok(profile) => {
                            self.profile_content = Some(*profile);
                            self.profile_error = None;
                        }
                        Err(message) => {
                            self.profile_content = None;
                            self.profile_error = Some(message);
                        }
                    }
                }
                UiMessage::Prices { request_id, result } if request_id == self.price_request_id => {
                    self.price_abort = None;
                    self.price_loading = false;
                    match result {
                        Ok(response) => {
                            self.price_response = Some(response);
                            self.price_error = None;
                            self.price_notice = None;
                        }
                        Err(message) => {
                            self.price_response = None;
                            self.price_error = Some(message);
                            self.price_notice = None;
                        }
                    }
                }
                UiMessage::SecFinancials { request_id, result }
                    if request_id == self.sec_request_id =>
                {
                    self.sec_abort = None;
                    self.sec_loading = false;
                    match result {
                        Ok(response) => {
                            self.sec_result = Some(response);
                            self.sec_error = None;
                        }
                        Err(message) => {
                            self.sec_result = None;
                            self.sec_error = Some(message);
                        }
                    }
                }
                UiMessage::FinancialObservations { request_id, result }
                    if request_id == self.financial_observations_request_id =>
                {
                    self.financial_observations_abort = None;
                    self.financial_observations_loading = false;
                    match result {
                        Ok(response) => {
                            self.financial_observations = response.data;
                            self.financial_observations_pagination = Some(response.pagination);
                            self.financial_observations_error = None;
                        }
                        Err(message) => {
                            self.financial_observations.clear();
                            self.financial_observations_pagination = None;
                            self.financial_observations_error = Some(message);
                        }
                    }
                }
                UiMessage::MarketSecurities { request_id, result }
                    if request_id == self.market_securities_request_id =>
                {
                    self.market_securities_abort = None;
                    self.market_securities_loading = false;
                    match result {
                        Ok(response) => {
                            self.market_securities = response.data;
                            self.market_securities_pagination = Some(response.pagination);
                            self.market_securities_error = None;
                        }
                        Err(message) => {
                            self.market_securities.clear();
                            self.market_securities_pagination = None;
                            self.market_securities_error = Some(message);
                        }
                    }
                }
                UiMessage::FinancialExport { request_id, result }
                    if request_id == self.financial_export_request_id =>
                {
                    self.financial_export_loading = false;
                    match result {
                        Ok(Some(file_name)) => {
                            self.financial_export_notice =
                                Some(format!("CSV exported: {file_name}"));
                            self.financial_export_error = None;
                        }
                        Ok(None) => {
                            self.financial_export_notice = None;
                            self.financial_export_error = None;
                        }
                        Err(message) => {
                            self.financial_export_notice = None;
                            self.financial_export_error = Some(message);
                        }
                    }
                }
                UiMessage::SavedImport { request_id, result }
                    if request_id == self.saved_import_request_id =>
                {
                    self.saved_import_loading = false;
                    match result {
                        Ok(None) => {
                            self.saved_import_error = None;
                            self.saved_import_notice = None;
                        }
                        Err(message) => {
                            self.saved_import_error = Some(message);
                            self.saved_import_notice = None;
                        }
                        Ok(Some(import)) => {
                            match merge_legacy_saved_records(&self.saved_records, import) {
                                Ok((merged, summary)) => match save_saved_records(&merged) {
                                    Ok(()) => {
                                        self.saved_records = merged;
                                        self.saved_import_error = None;
                                        self.saved_import_notice = Some(format!(
                                            "Imported {} records. Skipped {} duplicates and {} invalid entries.",
                                            summary.imported,
                                            summary.skipped_duplicates,
                                            summary.skipped_invalid
                                        ));
                                    }
                                    Err(message) => {
                                        self.saved_import_error = Some(message);
                                        self.saved_import_notice = None;
                                    }
                                },
                                Err(message) => {
                                    self.saved_import_error = Some(message);
                                    self.saved_import_notice = None;
                                }
                            }
                        }
                    }
                }
                UiMessage::Health { .. }
                | UiMessage::Games { .. }
                | UiMessage::Platforms { .. }
                | UiMessage::Organizations { .. }
                | UiMessage::Profile { .. }
                | UiMessage::Prices { .. }
                | UiMessage::SecFinancials { .. }
                | UiMessage::FinancialObservations { .. }
                | UiMessage::MarketSecurities { .. }
                | UiMessage::SavedImport { .. }
                | UiMessage::FinancialExport { .. } => {}
            }
        }
    }

    fn start_health_check(&mut self) {
        if self.checking {
            return;
        }

        let Some(api_client) = self.api_client.clone() else {
            let message =
                "Configure a valid backend address before testing the connection.".to_owned();
            self.health_error = Some(message.clone());
            self.error = Some(message);
            self.notice = None;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            let message = "The background network runtime is unavailable.".to_owned();
            self.health_error = Some(message.clone());
            self.error = Some(message);
            self.notice = None;
            return;
        };

        let request_id = self.health_request_id.wrapping_add(1);
        self.health_request_id = request_id;
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let started = Instant::now();
            let result = api_client.check_health().await;
            let latency_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
            let checked_at_unix_seconds = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs();
            let _ = sender.send(UiMessage::Health {
                request_id,
                result,
                latency_ms,
                checked_at_unix_seconds,
            });
        });

        self.health_abort = Some(task.abort_handle());
        self.checking = true;
        self.health_error = None;
        self.error = None;
        self.notice = Some("Checking the configured backend...".to_owned());
    }

    fn start_platforms_load(&mut self) {
        if let Some(task) = self.platforms_abort.take() {
            task.abort();
        }

        let Some(api_client) = self.api_client.clone() else {
            self.platforms_error =
                Some("Configure the GIA backend to load available platforms.".to_owned());
            self.platforms_loading = false;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.platforms_error =
                Some("The background network runtime is unavailable.".to_owned());
            self.platforms_loading = false;
            return;
        };

        let request_id = self.platforms_request_id.wrapping_add(1);
        self.platforms_request_id = request_id;
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client.fetch_platforms().await;
            let _ = sender.send(UiMessage::Platforms { request_id, result });
        });

        self.platforms_abort = Some(task.abort_handle());
        self.platforms_loading = true;
        self.platforms_error = None;
    }

    fn start_games_load(&mut self, page: u32) {
        if let Some(task) = self.games_abort.take() {
            task.abort();
        }

        let Some(api_client) = self.api_client.clone() else {
            self.games_error =
                Some("Configure the GIA backend to load the live games catalogue.".to_owned());
            self.games_loading = false;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.games_error = Some("The background network runtime is unavailable.".to_owned());
            self.games_loading = false;
            return;
        };

        let request_id = self.games_request_id.wrapping_add(1);
        self.games_request_id = request_id;
        let query = self.games_query.clone();
        let status = (!self.games_status.is_empty()).then(|| self.games_status.clone());
        let platform = (!self.games_platform.is_empty()).then(|| self.games_platform.clone());
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client
                .fetch_games(&query, status.as_deref(), platform.as_deref(), page, 25)
                .await;
            let _ = sender.send(UiMessage::Games { request_id, result });
        });

        self.games_abort = Some(task.abort_handle());
        self.games_loading = true;
        self.games_error = None;
    }

    fn start_organizations_load(&mut self, kind: OrganizationKind, page: u32) {
        if let Some(task) = self.organizations_abort.take() {
            task.abort();
        }

        let Some(api_client) = self.api_client.clone() else {
            self.organizations_kind = Some(kind);
            self.organizations_error =
                Some("Configure the GIA backend to load organization records.".to_owned());
            self.organizations_loading = false;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.organizations_error =
                Some("The background network runtime is unavailable.".to_owned());
            self.organizations_loading = false;
            return;
        };

        let request_id = self.organizations_request_id.wrapping_add(1);
        self.organizations_request_id = request_id;
        self.organizations_kind = Some(kind);
        let query = self.organizations_query.clone();
        let country = self.organizations_country.clone();
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let country_filter = if country.is_empty() {
                None
            } else {
                Some(country.as_str())
            };
            let result = api_client
                .fetch_organizations(kind, &query, country_filter, page, 25)
                .await;
            let _ = sender.send(UiMessage::Organizations { request_id, result });
        });

        self.organizations_abort = Some(task.abort_handle());
        self.organizations_loading = true;
        self.organizations_error = None;
    }

    fn start_saved_import(&mut self) {
        if self.saved_import_loading {
            return;
        }
        if self.saved_storage_read_only {
            self.saved_import_error = Some(
                "The existing saved-record store is read-only. The import was not started."
                    .to_owned(),
            );
            return;
        }

        let Some(runtime) = self.runtime.as_ref() else {
            self.saved_import_error =
                Some("The background task runtime is unavailable.".to_owned());
            return;
        };

        let request_id = self.saved_import_request_id.wrapping_add(1);
        self.saved_import_request_id = request_id;
        self.saved_import_loading = true;
        self.saved_import_notice = None;
        self.saved_import_error = None;

        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let selected_file = AsyncFileDialog::new()
                .add_filter("GAME INDUSTRY ATLAS saved records", &["json"])
                .pick_file()
                .await;

            let result = match selected_file {
                None => Ok(None),
                Some(file) => {
                    let path = file.path().to_path_buf();
                    match tokio::task::spawn_blocking(move || read_legacy_export_file(&path)).await
                    {
                        Ok(Ok(import)) => Ok(Some(import)),
                        Ok(Err(message)) => Err(message),
                        Err(_) => {
                            Err("The saved-record import worker stopped unexpectedly.".to_owned())
                        }
                    }
                }
            };
            let _ = sender.send(UiMessage::SavedImport { request_id, result });
        });

        drop(task);
    }

    fn start_financial_export(&mut self, csv: String, suggested_name: String) {
        if self.financial_export_loading {
            return;
        }

        let Some(runtime) = self.runtime.as_ref() else {
            self.financial_export_error =
                Some("The background task runtime is unavailable.".to_owned());
            self.financial_export_notice = None;
            return;
        };

        self.financial_export_request_id = self.financial_export_request_id.wrapping_add(1);
        let request_id = self.financial_export_request_id;
        self.financial_export_loading = true;
        self.financial_export_notice = None;
        self.financial_export_error = None;

        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let selected_file = AsyncFileDialog::new()
                .add_filter("Comma-separated values", &["csv"])
                .set_file_name(suggested_name)
                .set_title("Export financial data")
                .save_file()
                .await;

            let result = match selected_file {
                None => Ok(None),
                Some(file) => {
                    let path = file.path().to_path_buf();
                    let file_name = path
                        .file_name()
                        .map(|name| name.to_string_lossy().into_owned())
                        .unwrap_or_else(|| "financial-data.csv".to_owned());
                    match tokio::task::spawn_blocking(move || std::fs::write(path, csv.into_bytes())).await {
                        Ok(Ok(())) => Ok(Some(file_name)),
                        Ok(Err(error)) => Err(format!(
                            "The CSV file could not be written. Check the destination and permissions ({error})."
                        )),
                        Err(_) => Err(
                            "The CSV export worker stopped unexpectedly; no success was reported."
                                .to_owned(),
                        ),
                    }
                }
            };
            let _ = sender.send(UiMessage::FinancialExport { request_id, result });
        });

        drop(task);
    }

    fn render_financial_export_feedback(&self, ui: &mut Ui) {
        if self.financial_export_loading {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Waiting for the save location and writing CSV…")
                        .size(11.0)
                        .color(MUTED),
                );
            });
        }
        if let Some(message) = self.financial_export_notice.as_deref() {
            ui.label(RichText::new(message).size(11.0).color(GREEN));
        }
        if let Some(message) = self.financial_export_error.as_deref() {
            ui.label(RichText::new(message).size(11.0).color(RED));
        }
    }

    fn invalidate_price_comparison(&mut self) {
        if let Some(task) = self.price_abort.take() {
            task.abort();
        }
        self.price_request_id = self.price_request_id.wrapping_add(1);
        self.price_loading = false;
        self.price_response = None;
        self.price_error = None;
    }

    fn clear_price_selection(&mut self) {
        self.invalidate_price_comparison();
        self.price_selected_games.clear();
        self.price_notice = None;
    }

    fn start_prices_load(&mut self) {
        self.invalidate_price_comparison();

        if self.price_selected_games.is_empty() || self.price_selected_games.len() > 10 {
            self.price_error =
                Some("Select between 1 and 10 games before comparing prices.".to_owned());
            self.price_loading = false;
            return;
        }

        let Some(api_client) = self.api_client.clone() else {
            self.price_error =
                Some("Configure the GIA backend to check official-retail prices.".to_owned());
            self.price_loading = false;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.price_error = Some("The background network runtime is unavailable.".to_owned());
            self.price_loading = false;
            return;
        };

        let request_id = self.price_request_id;
        let game_ids = self
            .price_selected_games
            .iter()
            .map(|game| game.id.clone())
            .collect::<Vec<_>>();
        let region = self.price_region.clone();
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client.fetch_prices(&game_ids, &region).await;
            let _ = sender.send(UiMessage::Prices { request_id, result });
        });

        self.price_abort = Some(task.abort_handle());
        self.price_loading = true;
        self.price_response = None;
        self.price_error = None;
        self.price_notice = None;
    }

    fn invalidate_sec_lookup(&mut self) {
        if let Some(task) = self.sec_abort.take() {
            task.abort();
        }
        self.sec_request_id = self.sec_request_id.wrapping_add(1);
        self.sec_loading = false;
        self.sec_result = None;
        self.sec_error = None;
    }

    fn start_sec_lookup(&mut self) {
        self.invalidate_sec_lookup();
        let ticker = match normalize_sec_ticker(&self.sec_ticker) {
            Ok(ticker) => ticker,
            Err(message) => {
                self.sec_error = Some(message);
                return;
            }
        };
        self.sec_ticker = ticker.clone();

        let Some(api_client) = self.api_client.clone() else {
            self.sec_error =
                Some("Configure the GIA backend before requesting SEC EDGAR data.".to_owned());
            return;
        };
        let Some(runtime) = self.runtime.as_ref() else {
            self.sec_error = Some("The background network runtime is unavailable.".to_owned());
            return;
        };

        let request_id = self.sec_request_id;
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client.fetch_sec_financials(&ticker).await;
            let _ = sender.send(UiMessage::SecFinancials { request_id, result });
        });

        self.sec_abort = Some(task.abort_handle());
        self.sec_loading = true;
        self.sec_error = None;
    }

    fn invalidate_financial_requests(&mut self) {
        if let Some(task) = self.financial_observations_abort.take() {
            task.abort();
        }
        if let Some(task) = self.market_securities_abort.take() {
            task.abort();
        }
        self.financial_observations_request_id =
            self.financial_observations_request_id.wrapping_add(1);
        self.market_securities_request_id = self.market_securities_request_id.wrapping_add(1);
        self.financial_observations_loading = false;
        self.market_securities_loading = false;
    }

    fn start_financial_observations_load(&mut self, page: u32) {
        if let Some(task) = self.financial_observations_abort.take() {
            task.abort();
        }
        self.financial_observations_request_id =
            self.financial_observations_request_id.wrapping_add(1);
        self.financial_observations_loading = false;

        let Some(api_client) = self.api_client.clone() else {
            self.financial_observations_error = Some(
                "Configure the GIA backend to browse source-backed financial observations."
                    .to_owned(),
            );
            return;
        };
        let Some(runtime) = self.runtime.as_ref() else {
            self.financial_observations_error =
                Some("The background network runtime is unavailable.".to_owned());
            return;
        };

        let request_id = self.financial_observations_request_id;
        let query = self.financial_observations_query.clone();
        let measurement_kind = if self.financial_observations_kind.is_empty() {
            None
        } else {
            Some(self.financial_observations_kind.clone())
        };
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client
                .fetch_financial_observations(&query, measurement_kind.as_deref(), page, 25)
                .await;
            let _ = sender.send(UiMessage::FinancialObservations { request_id, result });
        });

        self.financial_observations_abort = Some(task.abort_handle());
        self.financial_observations_loading = true;
        self.financial_observations_error = None;
    }

    fn start_market_securities_load(&mut self, page: u32) {
        if let Some(task) = self.market_securities_abort.take() {
            task.abort();
        }
        self.market_securities_request_id = self.market_securities_request_id.wrapping_add(1);
        self.market_securities_loading = false;

        let Some(api_client) = self.api_client.clone() else {
            self.market_securities_error = Some(
                "Configure the GIA backend to browse source-backed listed securities.".to_owned(),
            );
            return;
        };
        let Some(runtime) = self.runtime.as_ref() else {
            self.market_securities_error =
                Some("The background network runtime is unavailable.".to_owned());
            return;
        };

        let request_id = self.market_securities_request_id;
        let query = self.market_securities_query.clone();
        let listing_status = if self.market_securities_status.is_empty() {
            None
        } else {
            Some(self.market_securities_status.clone())
        };
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client
                .fetch_market_securities(&query, listing_status.as_deref(), page, 25)
                .await;
            let _ = sender.send(UiMessage::MarketSecurities { request_id, result });
        });

        self.market_securities_abort = Some(task.abort_handle());
        self.market_securities_loading = true;
        self.market_securities_error = None;
    }

    fn set_price_game_selected(&mut self, game: &GameDirectoryItem, selected: bool) {
        if selected {
            if self
                .price_selected_games
                .iter()
                .any(|item| item.id == game.id)
            {
                return;
            }
            if self.price_selected_games.len() >= 10 {
                self.price_notice =
                    Some("The comparison is limited to 10 games per request.".to_owned());
                return;
            }
            self.price_selected_games.push(SelectedPriceGame {
                id: game.id.clone(),
                title: game.title.clone(),
            });
        } else {
            self.price_selected_games.retain(|item| item.id != game.id);
        }

        self.invalidate_price_comparison();
        self.price_notice = None;
    }

    fn remove_price_selection(&mut self, identifier: &str) {
        self.price_selected_games
            .retain(|item| item.id != identifier);
        self.invalidate_price_comparison();
    }

    fn price_comparison_csv(&self) -> String {
        let Some(response) = self.price_response.as_ref() else {
            return String::new();
        };

        let mut rows = vec![vec![
            "Game".to_owned(),
            "GIA game ID".to_owned(),
            "Steam app ID".to_owned(),
            "Market".to_owned(),
            "Lowest official retail".to_owned(),
            "Historical official retail low".to_owned(),
            "Currency".to_owned(),
            "GG.deals URL".to_owned(),
            "Price scope".to_owned(),
        ]];

        for record in &response.data {
            rows.push(vec![
                record.title.clone(),
                record.game_id.clone(),
                record.steam_app_id.clone(),
                response.region.to_ascii_uppercase(),
                record.current_retail_price.clone().unwrap_or_default(),
                record.historical_retail_price.clone().unwrap_or_default(),
                record.currency.clone(),
                safe_gg_deals_url(record.gg_deals_url.as_deref().unwrap_or(""))
                    .map(|url| url.to_string())
                    .unwrap_or_default(),
                "Lowest official retail only".to_owned(),
            ]);
        }

        let returned_ids = response
            .data
            .iter()
            .map(|record| record.game_id.as_str())
            .collect::<std::collections::HashSet<_>>();
        for selected in &self.price_selected_games {
            if !returned_ids.contains(selected.id.as_str()) {
                rows.push(vec![
                    selected.title.clone(),
                    selected.id.clone(),
                    String::new(),
                    response.region.to_ascii_uppercase(),
                    String::new(),
                    String::new(),
                    String::new(),
                    String::new(),
                    "No price record returned".to_owned(),
                ]);
            }
        }

        rows.into_iter()
            .map(|row| {
                row.iter()
                    .map(|cell| csv_cell(cell))
                    .collect::<Vec<_>>()
                    .join(",")
            })
            .collect::<Vec<_>>()
            .join("\r\n")
    }

    fn toggle_saved_record(&mut self, kind: SavedRecordKind, identifier: &str, label: &str) {
        if self.saved_storage_read_only {
            return;
        }

        match toggle_record(&self.saved_records, kind, identifier, label) {
            Ok((updated, _saved)) => match save_saved_records(&updated) {
                Ok(()) => {
                    self.saved_records = updated;
                    self.saved_storage_error = None;
                }
                Err(message) => self.saved_storage_error = Some(message),
            },
            Err(message) => self.saved_storage_error = Some(message),
        }
    }

    fn current_profile_saved_record(&self) -> Option<(SavedRecordKind, String, String)> {
        self.profile_content.as_ref()?;

        match self.active_profile_target.as_ref()? {
            ProfileTarget::Game {
                identifier, label, ..
            } => Some((SavedRecordKind::Game, identifier.clone(), label.clone())),
            ProfileTarget::Organization {
                identifier,
                label,
                kind,
            } => Some((
                match kind {
                    OrganizationKind::Developer => SavedRecordKind::Developer,
                    OrganizationKind::Publisher => SavedRecordKind::Publisher,
                },
                identifier.clone(),
                label.clone(),
            )),
            ProfileTarget::OrganizationAny { identifier, label } => {
                let Some(ProfileContent::Organization(profile)) = self.profile_content.as_ref()
                else {
                    return None;
                };
                Some((
                    saved_record_kind_for_organization_roles(&profile.roles)?,
                    identifier.clone(),
                    label.clone(),
                ))
            }
        }
    }

    fn render_profile_save_action(&mut self, ui: &mut Ui) {
        let Some((kind, identifier, label)) = self.current_profile_saved_record() else {
            return;
        };
        let is_saved = self
            .saved_records
            .iter()
            .any(|record| record.kind == kind && record.identifier == identifier);

        ui.horizontal_wrapped(|ui| {
            let button_label = if is_saved {
                "Remove from saved records"
            } else {
                "Save record"
            };
            let button = egui::Button::new(RichText::new(button_label).strong().color(TEXT))
                .fill(if is_saved { SURFACE } else { RED })
                .stroke(Stroke::new(1.0, if is_saved { BORDER } else { RED }));
            if ui
                .add_enabled(!self.saved_storage_read_only, button)
                .clicked()
            {
                self.toggle_saved_record(kind, &identifier, &label);
            }

            ui.label(
                RichText::new("Stored locally on this device")
                    .size(10.0)
                    .color(MUTED),
            );
        });

        if let Some(message) = self.saved_storage_error.as_deref() {
            ui.label(RichText::new(message).size(11.0).color(RED));
        }
        ui.add_space(8.0);
    }

    fn open_profile(&mut self, target: ProfileTarget, return_view: View) {
        if self.active_view != View::Profile {
            self.cancel_requests_when_leaving(View::Profile);
        }

        if self.active_view == View::Profile {
            if let Some(current) = self.active_profile_target.as_ref() {
                if same_profile_target(current, &target) {
                    return;
                }
                push_profile_history(&mut self.profile_history, current, &target);
            }
        } else {
            self.profile_history.clear();
            self.profile_return_view = return_view;
        }

        if let Some(task) = self.profile_abort.take() {
            task.abort();
        }
        self.profile_request_id = self.profile_request_id.wrapping_add(1);
        self.active_profile_target = Some(target.clone());
        self.active_view = View::Profile;
        self.profile_content = None;
        self.profile_error = None;
        self.profile_loading = false;
        self.start_profile_load(target);
    }

    fn start_profile_load(&mut self, target: ProfileTarget) {
        if let Some(task) = self.profile_abort.take() {
            task.abort();
        }

        let Some(api_client) = self.api_client.clone() else {
            self.profile_error =
                Some("Configure the GIA backend to open live record profiles.".to_owned());
            self.profile_loading = false;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.profile_error = Some("The background network runtime is unavailable.".to_owned());
            self.profile_loading = false;
            return;
        };

        let request_id = self.profile_request_id.wrapping_add(1);
        self.profile_request_id = request_id;
        self.profile_loading = true;
        self.profile_error = None;
        self.profile_content = None;

        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = match target {
                ProfileTarget::Game { identifier, .. } => api_client
                    .fetch_game_profile(&identifier)
                    .await
                    .map(|profile| Box::new(ProfileContent::Game(profile))),
                ProfileTarget::Organization {
                    identifier, kind, ..
                } => api_client
                    .fetch_organization_profile(&identifier, kind)
                    .await
                    .map(|profile| Box::new(ProfileContent::Organization(profile))),
                ProfileTarget::OrganizationAny { identifier, .. } => api_client
                    .fetch_any_organization_profile(&identifier)
                    .await
                    .map(|profile| Box::new(ProfileContent::Organization(profile))),
            };
            let _ = sender.send(UiMessage::Profile { request_id, result });
        });

        self.profile_abort = Some(task.abort_handle());
    }

    fn leave_profile(&mut self) {
        if let Some(task) = self.profile_abort.take() {
            task.abort();
        }
        self.profile_loading = false;
        self.profile_content = None;
        self.profile_error = None;

        if let Some(previous) = self.profile_history.pop() {
            self.active_profile_target = Some(previous.clone());
            self.active_view = View::Profile;
            self.start_profile_load(previous);
            return;
        }

        self.profile_request_id = self.profile_request_id.wrapping_add(1);
        self.active_profile_target = None;
        self.active_view = self.profile_return_view;

        match self.active_view {
            View::Games | View::Prices
                if self.games.is_empty()
                    && !self.games_loading
                    && self.games_error.is_none() =>
            {
                self.start_games_load(1);
            }
            View::Developers | View::Publishers => {
                let kind = if self.active_view == View::Developers {
                    OrganizationKind::Developer
                } else {
                    OrganizationKind::Publisher
                };
                if self.organizations.is_empty()
                    && !self.organizations_loading
                    && self.organizations_error.is_none()
                {
                    self.start_organizations_load(kind, 1);
                }
            }
            _ => {}
        }
    }

    fn connection_label(&self) -> (&'static str, Color32) {
        if self.checking {
            return ("CHECKING", AMBER);
        }

        match self.health.as_ref().map(|health| health.status.as_str()) {
            Some("ok") => ("API ONLINE", GREEN),
            Some("degraded") => ("API DEGRADED", AMBER),
            Some(_) => ("API RESPONDED", AMBER),
            None => ("NOT CONNECTED", MUTED),
        }
    }

    fn render_sidebar(&mut self, ui: &mut Ui) {
        egui::Panel::left("gia_native_sidebar")
            .exact_size(244.0)
            .resizable(false)
            .frame(egui::Frame::new().fill(SIDEBAR).inner_margin(18.0))
            .show(ui, |ui| {
                ui.add_space(8.0);
                ui.horizontal(|ui| {
                    ui.add(
                        egui::Image::new(&self.brand_texture)
                            .fit_to_exact_size(egui::vec2(48.0, 48.0)),
                    );
                    ui.add_space(4.0);
                    ui.vertical(|ui| {
                        ui.add_space(6.0);
                        ui.label(
                            RichText::new("GAME INDUSTRY")
                                .size(12.0)
                                .strong()
                                .color(TEXT),
                        );
                        ui.label(
                            RichText::new("ATLAS  /  NATIVE DESKTOP")
                                .size(9.0)
                                .strong()
                                .color(MUTED),
                        );
                    });
                });
                ui.add_space(28.0);
                ui.label(RichText::new("WORKSPACE").size(10.0).strong().color(MUTED));
                ui.add_space(8.0);

                for (view, number, label) in NAVIGATION.iter().copied().take(7) {
                    self.navigation_button(ui, view, number, label);
                }

                ui.add_space(26.0);
                ui.label(RichText::new("SYSTEM").size(10.0).strong().color(MUTED));
                ui.add_space(8.0);
                self.navigation_button(ui, View::Settings, "08", "Connection settings");

                ui.add_space(22.0);
                ui.separator();
                let (status, status_color) = self.connection_label();
                ui.horizontal(|ui| {
                    let (_, indicator_rect) = ui.allocate_space(egui::vec2(11.0, 11.0));
                    ui.painter()
                        .circle_filled(indicator_rect.center(), 4.0, status_color);
                    ui.label(RichText::new(status).size(10.0).strong().color(TEXT));
                });
                ui.label(
                    RichText::new(if self.config.backend_url.is_empty() {
                        "Configure the API address"
                    } else {
                        "Separate GIA backend"
                    })
                    .size(10.0)
                    .color(MUTED),
                );
                ui.add_space(8.0);
                ui.label(
                    RichText::new("NATIVE RUST PROTOTYPE")
                        .size(9.0)
                        .strong()
                        .color(RED),
                );
                ui.label(RichText::new("MIGRATION / PHASE 2").size(9.0).color(MUTED));
            });
    }

    fn cancel_requests_when_leaving(&mut self, next_view: View) {
        let current_view = self.active_view;

        if matches!(current_view, View::Games | View::Prices)
            && !matches!(next_view, View::Games | View::Prices)
        {
            if let Some(task) = self.games_abort.take() {
                task.abort();
                self.games_request_id = self.games_request_id.wrapping_add(1);
                self.games_loading = false;
                self.games.clear();
                self.games_pagination = None;
                self.games_error = None;
            }
        }

        if matches!(current_view, View::Developers | View::Publishers)
            && !matches!(next_view, View::Developers | View::Publishers)
        {
            if let Some(task) = self.organizations_abort.take() {
                task.abort();
                self.organizations_request_id = self.organizations_request_id.wrapping_add(1);
                self.organizations_loading = false;
                self.organizations.clear();
                self.organizations_pagination = None;
                self.organizations_error = None;
            }
        }

        if current_view == View::Prices && next_view != View::Prices {
            if let Some(task) = self.price_abort.take() {
                task.abort();
                self.price_request_id = self.price_request_id.wrapping_add(1);
                self.price_loading = false;
            }
        }

        if current_view == View::Financials && next_view != View::Financials {
            if let Some(task) = self.sec_abort.take() {
                task.abort();
                self.sec_request_id = self.sec_request_id.wrapping_add(1);
                self.sec_loading = false;
            }
            self.invalidate_financial_requests();
        }
    }

    fn navigation_button(&mut self, ui: &mut Ui, view: View, number: &str, label: &str) {
        let active = self.active_view == view;
        let fill = if active {
            Color32::from_rgb(56, 32, 38)
        } else {
            SIDEBAR
        };
        let text_color = if active { TEXT } else { MUTED };
        let button = egui::Button::new(
            RichText::new(format!("{number}     {label}"))
                .size(13.0)
                .strong()
                .color(text_color),
        )
        .fill(fill)
        .stroke(Stroke::new(1.0, if active { RED } else { SIDEBAR }));

        if ui.add_sized([208.0, 38.0], button).clicked() {
            self.cancel_requests_when_leaving(view);
            if let Some(task) = self.profile_abort.take() {
                task.abort();
            }
            self.profile_request_id = self.profile_request_id.wrapping_add(1);
            self.profile_loading = false;
            self.profile_content = None;
            self.profile_error = None;
            self.active_profile_target = None;
            self.active_view = view;
            self.error = None;
            self.notice = None;
            if matches!(view, View::Games | View::Prices)
                && self.games.is_empty()
                && !self.games_loading
                && self.games_error.is_none()
            {
                self.start_games_load(1);
            }

            let organization_kind = match view {
                View::Developers => Some(OrganizationKind::Developer),
                View::Publishers => Some(OrganizationKind::Publisher),
                _ => None,
            };
            if let Some(kind) = organization_kind {
                if self.organizations_kind != Some(kind) {
                    if let Some(task) = self.organizations_abort.take() {
                        task.abort();
                    }
                    self.organizations_request_id = self.organizations_request_id.wrapping_add(1);
                    self.organizations_loading = false;
                    self.organizations.clear();
                    self.organizations_pagination = None;
                    self.organizations_error = None;
                    self.organizations_query.clear();
                    self.organizations_query_draft.clear();
                    self.organizations_country.clear();
                    self.organizations_country_draft.clear();
                    self.organizations_kind = Some(kind);
                }

                if self.organizations.is_empty()
                    && !self.organizations_loading
                    && self.organizations_error.is_none()
                {
                    self.start_organizations_load(kind, 1);
                }
            }
        }
    }

    fn render_topbar(&mut self, ui: &mut Ui) {
        egui::Panel::top("gia_native_topbar")
            .frame(
                egui::Frame::new()
                    .fill(BACKGROUND)
                    .inner_margin(egui::Margin::symmetric(22, 14)),
            )
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    let section = match self.active_view {
                        View::Overview => "Overview",
                        View::Games => "Games",
                        View::Developers => "Developers",
                        View::Publishers => "Publishers",
                        View::Saved => "Saved records",
                        View::Prices => "Price intelligence",
                        View::Financials => "Financial data",
                        View::Settings => "Connection settings",
                        View::Profile => "Record profile",
                    };
                    ui.label(RichText::new("GIA").strong().color(MUTED));
                    ui.label(RichText::new("/").color(MUTED));
                    ui.label(RichText::new(section).strong().color(TEXT));
                    ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                        if ui
                            .add(
                                egui::Button::new(RichText::new("Refresh connection").size(12.0))
                                    .fill(SURFACE)
                                    .stroke(Stroke::new(1.0, BORDER)),
                            )
                            .clicked()
                        {
                            self.start_health_check();
                        }

                        let (status, color) = self.connection_label();
                        ui.label(RichText::new(status).size(10.0).strong().color(color));
                    });
                });
            });
    }

    fn page_heading(ui: &mut Ui, eyebrow: &str, title: &str, description: &str) {
        ui.label(RichText::new(eyebrow).size(10.0).strong().color(RED));
        ui.add_space(5.0);
        ui.label(RichText::new(title).size(29.0).strong().color(TEXT));
        ui.add_space(4.0);
        ui.label(RichText::new(description).size(14.0).color(MUTED));
        ui.add_space(20.0);
    }

    fn section_card(ui: &mut Ui, title: &str, add_contents: impl FnOnce(&mut Ui)) {
        egui::Frame::new()
            .fill(SURFACE)
            .stroke(Stroke::new(1.0, BORDER))
            .inner_margin(18.0)
            .show(ui, |ui| {
                ui.label(RichText::new(title).size(15.0).strong().color(TEXT));
                ui.add_space(12.0);
                add_contents(ui);
            });
    }

    fn metric_card(ui: &mut Ui, label: &str, value: &str, detail: &str) {
        egui::Frame::new()
            .fill(SURFACE)
            .stroke(Stroke::new(1.0, BORDER))
            .inner_margin(16.0)
            .show(ui, |ui| {
                ui.set_min_width(170.0);
                ui.label(RichText::new(label).size(10.0).strong().color(MUTED));
                ui.add_space(7.0);
                ui.label(RichText::new(value).size(22.0).strong().color(TEXT));
                ui.add_space(3.0);
                ui.label(RichText::new(detail).size(10.0).color(MUTED));
            });
    }

    fn render_overview(&self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "DESKTOP WORKSPACE / NATIVE RUST",
            "Industry intelligence",
            "A native desktop client connected to the separate GAME INDUSTRY ATLAS backend.",
        );

        Self::section_card(ui, "A focused workspace for the games industry", |ui| {
            ui.label(
                RichText::new(
                    "The native Rust client is being built alongside the current desktop release.",
                )
                .size(17.0)
                .strong()
                .color(TEXT),
            );
            ui.add_space(8.0);
            ui.label(
                RichText::new("This prototype replaces the WebView-based interface with a Rust-rendered window. The public GitHub Pages website remains a separate static product.")
                    .size(13.0)
                    .color(MUTED),
            );
            ui.add_space(14.0);
            ui.horizontal_wrapped(|ui| {
                ui.label(RichText::new("BLACK").size(9.0).strong().color(MUTED));
                ui.label(RichText::new(" / ").color(RED));
                ui.label(RichText::new("WHITE").size(9.0).strong().color(TEXT));
                ui.label(RichText::new(" / ").color(RED));
                ui.label(RichText::new("RED").size(9.0).strong().color(RED));
            });
        });

        ui.add_space(14.0);
        ui.horizontal_wrapped(|ui| {
            let api_value = if self.health.is_some() {
                "RESPONDED"
            } else {
                "NOT CHECKED"
            };
            let database_value = self
                .health
                .as_ref()
                .map(|health| health.database.status.as_str())
                .unwrap_or("unknown");
            let price_provider = if self
                .health
                .as_ref()
                .is_some_and(|health| health.providers.gg_deals.configured)
            {
                "CONFIGURED"
            } else {
                "NOT CONFIGURED"
            };
            let sec_provider = if self
                .health
                .as_ref()
                .is_some_and(|health| health.providers.sec_edgar.configured)
            {
                "CONFIGURED"
            } else {
                "NOT CONFIGURED"
            };

            Self::metric_card(ui, "BACKEND API", api_value, "Live connection state");
            Self::metric_card(ui, "DATABASE", database_value, "PostgreSQL / PostGIS");
            Self::metric_card(ui, "GG.DEALS", price_provider, "Server-side provider");
            Self::metric_card(ui, "SEC EDGAR", sec_provider, "Server-side provider");
        });

        ui.add_space(14.0);
        Self::section_card(ui, "Migration status", |ui| {
            ui.horizontal(|ui| {
                ui.label(RichText::new("01").size(13.0).strong().color(RED));
                ui.label(RichText::new("Native window and Rust UI shell").color(TEXT));
                ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                    ui.label(
                        RichText::new("IN PROGRESS")
                            .size(10.0)
                            .strong()
                            .color(AMBER),
                    );
                });
            });
            ui.separator();
            ui.horizontal(|ui| {
                ui.label(RichText::new("02").size(13.0).strong().color(MUTED));
                ui.label(RichText::new("Catalogue and profile modules").color(MUTED));
            });
            ui.separator();
            ui.horizontal(|ui| {
                ui.label(RichText::new("03").size(13.0).strong().color(MUTED));
                ui.label(RichText::new("Prices, saved records and financial data").color(MUTED));
            });
        });
    }

    fn render_game_filters(&mut self, ui: &mut Ui) -> bool {
        if self.platforms.is_empty()
            && !self.platforms_loading
            && self.platforms_error.is_none()
            && self.api_client.is_some()
        {
            self.start_platforms_load();
        }

        let mut selected_status = self.games_status.clone();
        let mut selected_platform = self.games_platform.clone();
        let platform_options = self.platforms.clone();

        ui.horizontal_wrapped(|ui| {
            let status_label = GAME_STATUS_FILTERS
                .iter()
                .find(|(value, _)| *value == selected_status.as_str())
                .map(|(_, label)| *label)
                .unwrap_or("All statuses");
            let status_accessible_label = ui.label(RichText::new("Status").size(10.0).color(MUTED));
            let status_combo = egui::ComboBox::from_id_salt("gia_game_status_filter")
                .selected_text(status_label)
                .show_ui(ui, |ui| {
                    for (value, label) in GAME_STATUS_FILTERS {
                        ui.selectable_value(&mut selected_status, value.to_owned(), label);
                    }
                });
            let _status_combo_response = status_combo
                .response
                .labelled_by(status_accessible_label.id);

            let platform_label = platform_options
                .iter()
                .find(|platform| platform.platform_key == selected_platform)
                .map(|platform| platform.display_name.as_str())
                .unwrap_or("All platforms");
            let platform_accessible_label =
                ui.label(RichText::new("Platform").size(10.0).color(MUTED));
            let platform_combo = egui::ComboBox::from_id_salt("gia_game_platform_filter")
                .selected_text(platform_label)
                .show_ui(ui, |ui| {
                    ui.selectable_value(&mut selected_platform, String::new(), "All platforms");
                    for platform in &platform_options {
                        ui.selectable_value(
                            &mut selected_platform,
                            platform.platform_key.clone(),
                            platform.display_name.as_str(),
                        );
                    }
                });
            let _platform_combo_response = platform_combo
                .response
                .labelled_by(platform_accessible_label.id);
        });

        if self.platforms_loading {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading platform directory…")
                        .size(10.0)
                        .color(MUTED),
                );
            });
        }
        if let Some(message) = self.platforms_error.clone() {
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    RichText::new(format!("Platform list unavailable: {message}"))
                        .size(10.0)
                        .color(AMBER),
                );
                if ui.small_button("Retry platform list").clicked() {
                    self.start_platforms_load();
                }
            });
        }

        let filters_changed =
            selected_status != self.games_status || selected_platform != self.games_platform;
        if filters_changed {
            self.games_status = selected_status;
            self.games_platform = selected_platform;
            self.invalidate_price_comparison();
            self.price_notice =
                Some("Catalogue filters changed. Compare selected games again.".to_owned());
        }
        filters_changed
    }

    fn render_games(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "LIVE CATALOGUE / API",
            "Games",
            "Published game records loaded directly from the separate GIA backend.",
        );

        let mut should_search = false;
        ui.horizontal(|ui| {
            let search_response = labelled_text_input(
                ui,
                "Search games",
                &mut self.games_query_draft,
                "Search games by title or verified alias",
                420.0,
                34.0,
                100,
            );
            if search_response.changed() {
                self.games_search_due = Some(Instant::now() + SEARCH_DEBOUNCE);
            }
            let enter_pressed = search_response.lost_focus()
                && ui.input(|input| input.key_pressed(egui::Key::Enter));
            if ui
                .add_sized(
                    [104.0, 34.0],
                    egui::Button::new(RichText::new("Search").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || enter_pressed
            {
                should_search = true;
            }

            if ui
                .add_sized(
                    [92.0, 34.0],
                    egui::Button::new(RichText::new("Refresh").color(TEXT))
                        .fill(SURFACE)
                        .stroke(Stroke::new(1.0, BORDER)),
                )
                .clicked()
            {
                should_search = true;
            }
        });

        if is_search_debounce_ready(self.games_search_due, Instant::now()) {
            self.games_search_due = None;
            let draft = self
                .games_query_draft
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            if draft != self.games_query {
                should_search = true;
            }
        }

        if self.render_game_filters(ui) {
            should_search = true;
        }

        if should_search {
            self.games_search_due = None;
            self.games_query = self.games_query_draft.trim().chars().take(100).collect();
            self.games_query_draft = self.games_query.clone();
            self.start_games_load(1);
        }

        ui.add_space(14.0);
        if self.games_loading {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading live catalogue…")
                        .size(12.0)
                        .color(MUTED),
                );
            });
            ui.add_space(8.0);
        }

        if let Some(message) = self.games_error.clone() {
            Self::section_card(ui, "Catalogue request failed", |ui| {
                ui.label(RichText::new(message.as_str()).size(12.0).color(RED));
                ui.add_space(8.0);
                if ui.button("Retry request").clicked() {
                    self.start_games_load(1);
                }
            });
            return;
        }

        if self.games.is_empty() {
            if !self.games_loading {
                Self::section_card(ui, "No published game records", |ui| {
                    ui.label(
                        RichText::new("The API returned no records. The native client does not create sample or unverified catalogue entries.")
                            .size(12.0)
                            .color(MUTED),
                    );
                    ui.add_space(10.0);
                    if ui.button("Load catalogue").clicked() {
                        self.start_games_load(1);
                    }
                });
            }
            return;
        }

        let pagination = self.games_pagination.clone().unwrap_or_default();
        let mut open_game: Option<(String, String)> = None;
        Self::section_card(ui, "Published games", |ui| {
            ui.horizontal(|ui| {
                ui.label(RichText::new("GAME").size(9.0).strong().color(MUTED));
                ui.add_space(205.0);
                ui.label(RichText::new("STATUS").size(9.0).strong().color(MUTED));
                ui.add_space(75.0);
                ui.label(RichText::new("PLATFORMS").size(9.0).strong().color(MUTED));
                ui.add_space(100.0);
                ui.label(RichText::new("DEVELOPERS").size(9.0).strong().color(MUTED));
                ui.add_space(100.0);
                ui.label(
                    RichText::new("FIRST RELEASE")
                        .size(9.0)
                        .strong()
                        .color(MUTED),
                );
            });
            ui.separator();

            egui::ScrollArea::vertical()
                .id_salt("gia_native_games_rows")
                .auto_shrink([false, false])
                .max_height(560.0)
                .show_rows(ui, 42.0, self.games.len(), |ui, row_range| {
                    for index in row_range {
                        let game = &self.games[index];
                        let title = game.title.as_str();
                        let status = game.development_status.replace('_', " ");
                        let platforms = game
                            .platforms
                            .iter()
                            .take(3)
                            .cloned()
                            .collect::<Vec<_>>()
                            .join(", ");
                        let developers = game
                            .developers
                            .iter()
                            .take(2)
                            .map(|developer| developer.name.as_str())
                            .collect::<Vec<_>>()
                            .join(", ");
                        let first_release = game.first_release_date.as_deref().unwrap_or("—");

                        ui.horizontal(|ui| {
                            if ui
                                .add_sized(
                                    [220.0, 34.0],
                                    egui::Button::new(
                                        RichText::new(title).size(12.0).strong().color(TEXT),
                                    )
                                    .fill(SURFACE)
                                    .stroke(Stroke::new(1.0, BORDER)),
                                )
                                .clicked()
                            {
                                open_game = Some((game.id.clone(), game.title.clone()));
                            }
                            ui.add_sized(
                                [120.0, 34.0],
                                egui::Label::new(RichText::new(status).size(11.0).color(MUTED)),
                            );
                            ui.add_sized(
                                [190.0, 34.0],
                                egui::Label::new(
                                    RichText::new(if platforms.is_empty() {
                                        "—"
                                    } else {
                                        &platforms
                                    })
                                    .size(11.0)
                                    .color(MUTED),
                                ),
                            );
                            ui.add_sized(
                                [190.0, 34.0],
                                egui::Label::new(
                                    RichText::new(if developers.is_empty() {
                                        "—"
                                    } else {
                                        &developers
                                    })
                                    .size(11.0)
                                    .color(MUTED),
                                ),
                            );
                            ui.add_sized(
                                [110.0, 34.0],
                                egui::Label::new(
                                    RichText::new(first_release).size(11.0).color(MUTED),
                                ),
                            );
                        });
                        ui.separator();
                    }
                });
        });

        if let Some((identifier, label)) = open_game {
            self.open_profile(ProfileTarget::Game { identifier, label }, View::Games);
            return;
        }

        ui.add_space(10.0);
        let current_page = pagination.page.max(1);
        let total_pages = pagination.total_pages.max(1);
        ui.horizontal(|ui| {
            ui.label(
                RichText::new(format!(
                    "Page {} of {} · {} published records",
                    current_page, total_pages, pagination.total
                ))
                .size(11.0)
                .color(MUTED),
            );
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                let next_enabled = current_page < total_pages;
                let previous_enabled = current_page > 1;
                let next_clicked = ui
                    .add_enabled(
                        next_enabled,
                        egui::Button::new("Next page")
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                    )
                    .clicked();
                let previous_clicked = ui
                    .add_enabled(
                        previous_enabled,
                        egui::Button::new("Previous page")
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                    )
                    .clicked();

                if next_clicked {
                    self.start_games_load(current_page.saturating_add(1));
                } else if previous_clicked {
                    self.start_games_load(current_page.saturating_sub(1).max(1));
                }
            });
        });
    }

    fn render_organizations(&mut self, ui: &mut Ui, kind: OrganizationKind) {
        let (eyebrow, title) = match kind {
            OrganizationKind::Developer => ("DEVELOPER DIRECTORY / API", "Developers"),
            OrganizationKind::Publisher => ("PUBLISHER DIRECTORY / API", "Publishers"),
        };
        Self::page_heading(
            ui,
            eyebrow,
            title,
            "Verified organization records loaded from the separate GIA backend.",
        );

        let mut should_search = false;
        ui.horizontal(|ui| {
            let search_response = labelled_text_input(
                ui,
                "Search organizations",
                &mut self.organizations_query_draft,
                "Search organizations by name",
                340.0,
                34.0,
                100,
            );
            let country_response = labelled_text_input(
                ui,
                "Country code",
                &mut self.organizations_country_draft,
                "ISO country code",
                112.0,
                34.0,
                2,
            );
            if search_response.changed() || country_response.changed() {
                self.organizations_search_due = Some(Instant::now() + SEARCH_DEBOUNCE);
            }
            let enter_pressed = search_response.lost_focus()
                && ui.input(|input| input.key_pressed(egui::Key::Enter));
            if ui
                .add_sized(
                    [104.0, 34.0],
                    egui::Button::new(RichText::new("Search").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || enter_pressed
            {
                should_search = true;
            }

            if ui
                .add_sized(
                    [92.0, 34.0],
                    egui::Button::new(RichText::new("Refresh").color(TEXT))
                        .fill(SURFACE)
                        .stroke(Stroke::new(1.0, BORDER)),
                )
                .clicked()
            {
                should_search = true;
            }
        });

        if is_search_debounce_ready(self.organizations_search_due, Instant::now()) {
            self.organizations_search_due = None;
            let query = self
                .organizations_query_draft
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            let country = self.organizations_country_draft.trim().to_ascii_uppercase();
            if query != self.organizations_query || country != self.organizations_country {
                should_search = true;
            }
        }

        if should_search {
            self.organizations_search_due = None;
            self.organizations_query = self
                .organizations_query_draft
                .trim()
                .chars()
                .take(100)
                .collect();
            self.organizations_query_draft = self.organizations_query.clone();
            self.organizations_country =
                self.organizations_country_draft.trim().to_ascii_uppercase();
            self.organizations_country_draft = self.organizations_country.clone();
            self.start_organizations_load(kind, 1);
        }

        ui.add_space(14.0);
        if self.organizations_loading {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading organization directory…")
                        .size(12.0)
                        .color(MUTED),
                );
            });
            ui.add_space(8.0);
        }

        if let Some(message) = self.organizations_error.clone() {
            Self::section_card(ui, "Organization request failed", |ui| {
                ui.label(RichText::new(message.as_str()).size(12.0).color(RED));
                ui.add_space(8.0);
                if ui.button("Retry request").clicked() {
                    self.start_organizations_load(kind, 1);
                }
            });
            return;
        }

        if self.organizations.is_empty() {
            if !self.organizations_loading {
                Self::section_card(ui, "No published organization records", |ui| {
                    ui.label(
                        RichText::new("The API returned no records. No sample or unverified organizations are displayed.")
                            .size(12.0)
                            .color(MUTED),
                    );
                    ui.add_space(10.0);
                    if ui.button("Load directory").clicked() {
                        self.start_organizations_load(kind, 1);
                    }
                });
            }
            return;
        }

        let pagination = self.organizations_pagination.clone().unwrap_or_default();
        let mut open_organization: Option<(String, String)> = None;
        Self::section_card(ui, "Published organizations", |ui| {
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new("ORGANIZATION")
                        .size(9.0)
                        .strong()
                        .color(MUTED),
                );
                ui.add_space(196.0);
                ui.label(RichText::new("TYPE").size(9.0).strong().color(MUTED));
                ui.add_space(90.0);
                ui.label(RichText::new("STATUS").size(9.0).strong().color(MUTED));
                ui.add_space(85.0);
                ui.label(RichText::new("LOCATION").size(9.0).strong().color(MUTED));
                ui.add_space(165.0);
                ui.label(RichText::new("FOUNDED").size(9.0).strong().color(MUTED));
            });
            ui.separator();

            egui::ScrollArea::vertical()
                .id_salt("gia_native_organization_rows")
                .auto_shrink([false, false])
                .max_height(560.0)
                .show_rows(ui, 42.0, self.organizations.len(), |ui, row_range| {
                    for index in row_range {
                        let organization = &self.organizations[index];
                        let unit_type = organization.unit_type.replace('_', " ");
                        let status = organization.operating_status.replace('_', " ");
                        let location = match (
                            organization.city_name.as_deref(),
                            organization
                                .country_name
                                .as_deref()
                                .or(organization.country_code.as_deref()),
                        ) {
                            (Some(city), Some(country)) => format!("{city}, {country}"),
                            (Some(city), None) => city.to_owned(),
                            (None, Some(country)) => country.to_owned(),
                            (None, None) => "—".to_owned(),
                        };
                        let founded = organization.founded_on.as_deref().unwrap_or("—");

                        ui.horizontal(|ui| {
                            if ui
                                .add_sized(
                                    [210.0, 34.0],
                                    egui::Button::new(
                                        RichText::new(organization.display_name.as_str())
                                            .size(12.0)
                                            .strong()
                                            .color(TEXT),
                                    )
                                    .fill(SURFACE)
                                    .stroke(Stroke::new(1.0, BORDER)),
                                )
                                .clicked()
                            {
                                open_organization = Some((
                                    organization.id.clone(),
                                    organization.display_name.clone(),
                                ));
                            }
                            ui.add_sized(
                                [118.0, 34.0],
                                egui::Label::new(RichText::new(unit_type).size(11.0).color(MUTED)),
                            );
                            ui.add_sized(
                                [110.0, 34.0],
                                egui::Label::new(RichText::new(status).size(11.0).color(MUTED)),
                            );
                            ui.add_sized(
                                [180.0, 34.0],
                                egui::Label::new(RichText::new(location).size(11.0).color(MUTED)),
                            );
                            ui.add_sized(
                                [100.0, 34.0],
                                egui::Label::new(RichText::new(founded).size(11.0).color(MUTED)),
                            );
                        });
                        ui.separator();
                    }
                });
        });

        if let Some((identifier, label)) = open_organization {
            self.open_profile(
                ProfileTarget::Organization {
                    identifier,
                    label,
                    kind,
                },
                match kind {
                    OrganizationKind::Developer => View::Developers,
                    OrganizationKind::Publisher => View::Publishers,
                },
            );
            return;
        }

        ui.add_space(10.0);
        let current_page = pagination.page.max(1);
        let total_pages = pagination.total_pages.max(1);
        ui.horizontal(|ui| {
            ui.label(
                RichText::new(format!(
                    "Page {} of {} · {} published records",
                    current_page, total_pages, pagination.total
                ))
                .size(11.0)
                .color(MUTED),
            );
            ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                let next_enabled = current_page < total_pages;
                let previous_enabled = current_page > 1;
                let next_clicked = ui
                    .add_enabled(
                        next_enabled,
                        egui::Button::new("Next page")
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                    )
                    .clicked();
                let previous_clicked = ui
                    .add_enabled(
                        previous_enabled,
                        egui::Button::new("Previous page")
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                    )
                    .clicked();

                if next_clicked {
                    self.start_organizations_load(kind, current_page.saturating_add(1));
                } else if previous_clicked {
                    self.start_organizations_load(kind, current_page.saturating_sub(1).max(1));
                }
            });
        });
    }

    fn render_profile_overview(
        ui: &mut Ui,
        heading: &str,
        status: &str,
        secondary: &str,
        description: Option<&str>,
    ) {
        Self::section_card(ui, heading, |ui| {
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    RichText::new(status.replace('_', " "))
                        .size(12.0)
                        .strong()
                        .color(TEXT),
                );
                if !secondary.is_empty() {
                    ui.label(RichText::new(" / ").size(12.0).color(RED));
                    ui.label(RichText::new(secondary).size(12.0).color(MUTED));
                }
            });
            if let Some(description) = description.filter(|value| !value.trim().is_empty()) {
                ui.add_space(8.0);
                ui.label(RichText::new(description).size(13.0).color(TEXT));
            }
        });
    }

    fn render_game_profile(&self, ui: &mut Ui, profile: &GameProfile) -> Option<ProfileTarget> {
        let mut open_target = None;
        Self::page_heading(
            ui,
            "VERIFIED GAME RECORD / LIVE API",
            &profile.title,
            profile.slug.as_deref().unwrap_or("Canonical game profile"),
        );

        Self::render_profile_overview(
            ui,
            "Game overview",
            &profile.development_status,
            &profile.game_type.replace('_', " "),
            profile.description.as_deref(),
        );

        ui.add_space(12.0);
        Self::section_card(ui, "Identity and classification", |ui| {
            ui.horizontal_wrapped(|ui| {
                if let Some(date) = profile.first_announced_on.as_deref() {
                    ui.label(
                        RichText::new(format!("Announced: {date}"))
                            .size(11.0)
                            .color(TEXT),
                    );
                }
                ui.label(
                    RichText::new(format!(
                        "Date precision: {}",
                        profile.announcement_date_precision
                    ))
                    .size(11.0)
                    .color(MUTED),
                );
                if let Some(verified) = profile.identity_verified_at.as_deref() {
                    ui.label(
                        RichText::new(format!("Identity verified: {verified}"))
                            .size(11.0)
                            .color(GREEN),
                    );
                }
            });
            if let Some(website) = profile.official_website_url.as_deref() {
                ui.add_space(8.0);
                render_external_website(ui, "Official website", website);
            }
            if !profile.aliases.is_empty() {
                ui.add_space(10.0);
                ui.label(RichText::new("Aliases").size(11.0).strong().color(TEXT));
                for alias in profile.aliases.iter().take(30) {
                    ui.horizontal_wrapped(|ui| {
                        ui.label(RichText::new(&alias.alias).size(12.0).color(TEXT));
                        ui.label(
                            RichText::new(format!(
                                "{} · {}",
                                alias.alias_kind,
                                alias
                                    .language_tag
                                    .as_deref()
                                    .unwrap_or("language unspecified")
                            ))
                            .size(10.0)
                            .color(MUTED),
                        );
                    });
                    render_profile_source(ui, &alias.source);
                }
            }
            if !profile.genres.is_empty() {
                ui.add_space(10.0);
                ui.label(RichText::new("Genres").size(11.0).strong().color(TEXT));
                for genre in profile.genres.iter().take(30) {
                    ui.label(RichText::new(&genre.name).size(12.0).color(TEXT));
                    render_profile_source(ui, &genre.source);
                }
            }
        });

        ui.add_space(12.0);
        Self::section_card(ui, "Developers and publishers", |ui| {
            if profile.developers_and_publishers.is_empty() {
                ui.label(
                    RichText::new("No public organization credits are currently available.")
                        .size(11.0)
                        .color(MUTED),
                );
            }
            for credit in profile.developers_and_publishers.iter().take(100) {
                ui.horizontal_wrapped(|ui| {
                    if ui
                        .add(
                            egui::Button::new(
                                RichText::new(&credit.organization_name)
                                    .size(12.0)
                                    .strong()
                                    .color(TEXT),
                            )
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked()
                        && open_target.is_none()
                    {
                        let identifier = credit
                            .organization_slug
                            .as_deref()
                            .filter(|slug| !slug.trim().is_empty())
                            .unwrap_or(&credit.organization_id)
                            .to_owned();
                        open_target = Some(ProfileTarget::OrganizationAny {
                            identifier,
                            label: credit.organization_name.clone(),
                        });
                    }
                    ui.label(
                        RichText::new(credit.role.replace('_', " "))
                            .size(11.0)
                            .color(MUTED),
                    );
                    if let Some(slug) = credit.organization_slug.as_deref() {
                        ui.label(RichText::new(format!("/{slug}")).size(10.0).color(MUTED));
                    }
                });
                render_profile_source(ui, &credit.source);
                ui.separator();
            }
        });

        ui.add_space(12.0);
        Self::section_card(ui, "Release history", |ui| {
            if profile.releases.is_empty() {
                ui.label(
                    RichText::new("No public release records are currently available.")
                        .size(11.0)
                        .color(MUTED),
                );
            }
            for release in profile.releases.iter().take(100) {
                ui.horizontal_wrapped(|ui| {
                    ui.label(
                        RichText::new(&release.platform_name)
                            .size(12.0)
                            .strong()
                            .color(TEXT),
                    );
                    ui.label(
                        RichText::new(release.release_status.replace('_', " "))
                            .size(11.0)
                            .color(MUTED),
                    );
                    if let Some(date) = release.release_date.as_deref() {
                        ui.label(RichText::new(date).size(11.0).color(TEXT));
                    }
                    if let Some(country) = release.country_name.as_deref() {
                        ui.label(RichText::new(country).size(10.0).color(MUTED));
                    }
                });
                ui.label(
                    RichText::new(format!(
                        "{} · {}{}",
                        release.platform_family,
                        release.date_precision,
                        release
                            .edition_name
                            .as_deref()
                            .map(|value| format!(" · {value}"))
                            .unwrap_or_default()
                    ))
                    .size(10.0)
                    .color(MUTED),
                );
                render_profile_source(ui, &release.source);
                ui.separator();
            }
        });

        if !profile.franchises.is_empty() {
            ui.add_space(12.0);
            Self::section_card(ui, "Franchise connections", |ui| {
                for franchise in profile.franchises.iter().take(100) {
                    ui.horizontal_wrapped(|ui| {
                        ui.label(
                            RichText::new(&franchise.franchise_name)
                                .size(12.0)
                                .strong()
                                .color(TEXT),
                        );
                        ui.label(
                            RichText::new(format!(
                                "{} · {}{}",
                                franchise.franchise_kind.replace('_', " "),
                                franchise.relation_kind.replace('_', " "),
                                franchise
                                    .sequence_order
                                    .map(|order| format!(" · #{order}"))
                                    .unwrap_or_default()
                            ))
                            .size(11.0)
                            .color(MUTED),
                        );
                    });
                    render_profile_source(ui, &franchise.source);
                }
            });
        }

        if !profile.lineage.is_empty() {
            ui.add_space(12.0);
            Self::section_card(ui, "Game lineage", |ui| {
                for relation in profile.lineage.iter().take(100) {
                    ui.horizontal_wrapped(|ui| {
                        if ui
                            .add(
                                egui::Button::new(
                                    RichText::new(&relation.related_game_title)
                                        .size(12.0)
                                        .strong()
                                        .color(TEXT),
                                )
                                .fill(SURFACE)
                                .stroke(Stroke::new(1.0, BORDER)),
                            )
                            .clicked()
                            && open_target.is_none()
                        {
                            let identifier = relation
                                .related_game_slug
                                .as_deref()
                                .filter(|slug| !slug.trim().is_empty())
                                .unwrap_or(&relation.related_game_id)
                                .to_owned();
                            open_target = Some(ProfileTarget::Game {
                                identifier,
                                label: relation.related_game_title.clone(),
                            });
                        }
                        ui.label(
                            RichText::new(format!(
                                "{} · {}",
                                relation.direction,
                                relation.relation_kind.replace('_', " ")
                            ))
                            .size(11.0)
                            .color(MUTED),
                        );
                    });
                    render_profile_source(ui, &relation.source);
                }
            });
        }
        open_target
    }

    fn render_organization_profile(
        &self,
        ui: &mut Ui,
        profile: &OrganizationProfile,
    ) -> Option<ProfileTarget> {
        let mut open_target = None;
        Self::page_heading(
            ui,
            "VERIFIED ORGANIZATION RECORD / LIVE API",
            &profile.display_name,
            profile
                .slug
                .as_deref()
                .unwrap_or("Canonical organization profile"),
        );

        Self::render_profile_overview(
            ui,
            "Organization overview",
            &profile.operating_status,
            &profile.unit_type.replace('_', " "),
            profile.description.as_deref(),
        );

        ui.add_space(12.0);
        Self::section_card(ui, "Organization identity", |ui| {
            ui.horizontal_wrapped(|ui| {
                if let Some(date) = profile.founded_on.as_deref() {
                    ui.label(
                        RichText::new(format!("Founded: {date}"))
                            .size(11.0)
                            .color(TEXT),
                    );
                }
                if let Some(date) = profile.closed_on.as_deref() {
                    ui.label(
                        RichText::new(format!("Closed: {date}"))
                            .size(11.0)
                            .color(MUTED),
                    );
                }
                if !profile.roles.is_empty() {
                    ui.label(
                        RichText::new(format!("Roles: {}", profile.roles.join(", ")))
                            .size(11.0)
                            .color(MUTED),
                    );
                }
                if let Some(country) = profile.jurisdiction_country.as_deref() {
                    ui.label(
                        RichText::new(format!("Jurisdiction: {country}"))
                            .size(11.0)
                            .color(MUTED),
                    );
                }
                if let Some(verified) = profile.last_verified_at.as_deref() {
                    ui.label(
                        RichText::new(format!("Last verified: {verified}"))
                            .size(10.0)
                            .color(GREEN),
                    );
                }
            });
            if let Some(website) = profile.website_url.as_deref() {
                ui.add_space(8.0);
                render_external_website(ui, "Official website", website);
            }
            if let Some(parent) = profile.parent_organization.as_ref() {
                ui.add_space(8.0);
                ui.horizontal_wrapped(|ui| {
                    ui.label(RichText::new("Parent organization").size(11.0).color(MUTED));
                    if ui
                        .add(
                            egui::Button::new(
                                RichText::new(&parent.name).size(12.0).strong().color(TEXT),
                            )
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked()
                        && open_target.is_none()
                    {
                        let identifier = parent
                            .slug
                            .as_deref()
                            .filter(|slug| !slug.trim().is_empty())
                            .unwrap_or(&parent.id)
                            .to_owned();
                        open_target = Some(ProfileTarget::OrganizationAny {
                            identifier,
                            label: parent.name.clone(),
                        });
                    }
                    if let Some(slug) = parent.slug.as_deref() {
                        ui.label(RichText::new(format!("/{slug}")).size(10.0).color(MUTED));
                    }
                });
                render_profile_source(ui, &parent.source);
            }
            if profile.legal_name.is_some()
                || profile.legal_entity_type.is_some()
                || profile.legal_entity_status.is_some()
            {
                ui.add_space(10.0);
                ui.label(
                    RichText::new("Legal entity")
                        .size(11.0)
                        .strong()
                        .color(TEXT),
                );
                for (label, value) in [
                    ("Legal name", profile.legal_name.as_deref()),
                    ("Entity type", profile.legal_entity_type.as_deref()),
                    ("Entity status", profile.legal_entity_status.as_deref()),
                ] {
                    if let Some(value) = value {
                        ui.horizontal_wrapped(|ui| {
                            ui.label(RichText::new(label).size(10.0).color(MUTED));
                            ui.label(RichText::new(value).size(11.0).color(TEXT));
                        });
                    }
                }
            }
        });

        ui.add_space(12.0);
        Self::section_card(ui, "Public locations", |ui| {
            if profile.locations.is_empty() {
                ui.label(RichText::new("No public, sufficiently precise locations with approved redistribution evidence are available.").size(11.0).color(MUTED));
            }
            for location in profile.locations.iter().take(30) {
                let place = [
                    location.city_name.as_deref(),
                    location.country_name.as_deref(),
                ]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(", ");
                ui.horizontal_wrapped(|ui| {
                    ui.label(
                        RichText::new(if place.is_empty() {
                            "Location record"
                        } else {
                            &place
                        })
                        .size(12.0)
                        .strong()
                        .color(TEXT),
                    );
                    ui.label(
                        RichText::new(location.location_kind.replace('_', " "))
                            .size(11.0)
                            .color(MUTED),
                    );
                    ui.label(
                        RichText::new(format!("{} precision", location.coordinate_precision))
                            .size(10.0)
                            .color(MUTED),
                    );
                    if location.is_primary {
                        ui.label(RichText::new("PRIMARY").size(9.0).strong().color(RED));
                    }
                });
                render_profile_source(ui, &location.source);
            }
        });

        ui.add_space(12.0);
        Self::section_card(ui, "Game credits", |ui| {
            if profile.game_credits.is_empty() {
                ui.label(
                    RichText::new("No public game credits are currently available.")
                        .size(11.0)
                        .color(MUTED),
                );
            }
            for credit in profile.game_credits.iter().take(100) {
                ui.horizontal_wrapped(|ui| {
                    if ui
                        .add(
                            egui::Button::new(
                                RichText::new(&credit.game_title)
                                    .size(12.0)
                                    .strong()
                                    .color(TEXT),
                            )
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked()
                        && open_target.is_none()
                    {
                        let identifier = credit
                            .game_slug
                            .as_deref()
                            .filter(|slug| !slug.trim().is_empty())
                            .unwrap_or(&credit.game_id)
                            .to_owned();
                        open_target = Some(ProfileTarget::Game {
                            identifier,
                            label: credit.game_title.clone(),
                        });
                    }
                    ui.label(
                        RichText::new(credit.role.replace('_', " "))
                            .size(11.0)
                            .color(MUTED),
                    );
                    if let Some(slug) = credit.game_slug.as_deref() {
                        ui.label(RichText::new(format!("/{slug}")).size(10.0).color(MUTED));
                    }
                });
                render_profile_source(ui, &credit.source);
                ui.separator();
            }
        });

        ui.add_space(12.0);
        Self::section_card(ui, "Organization relationships", |ui| {
            if profile.relationships.is_empty() {
                ui.label(
                    RichText::new("No public organization relationships are currently available.")
                        .size(11.0)
                        .color(MUTED),
                );
            }
            for relation in profile.relationships.iter().take(100) {
                ui.horizontal_wrapped(|ui| {
                    if ui
                        .add(
                            egui::Button::new(
                                RichText::new(&relation.organization_name)
                                    .size(12.0)
                                    .strong()
                                    .color(TEXT),
                            )
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked()
                        && open_target.is_none()
                    {
                        let identifier = relation
                            .organization_slug
                            .as_deref()
                            .filter(|slug| !slug.trim().is_empty())
                            .unwrap_or(&relation.organization_id)
                            .to_owned();
                        open_target = Some(ProfileTarget::OrganizationAny {
                            identifier,
                            label: relation.organization_name.clone(),
                        });
                    }
                    ui.label(
                        RichText::new(relation.direction.as_str())
                            .size(10.0)
                            .color(MUTED),
                    );
                    ui.label(
                        RichText::new(relation.relationship_type.replace('_', " "))
                            .size(11.0)
                            .color(TEXT),
                    );
                    if let Some(slug) = relation.organization_slug.as_deref() {
                        ui.label(RichText::new(format!("/{slug}")).size(10.0).color(MUTED));
                    }
                    if relation.valid_from.is_some() || relation.valid_until.is_some() {
                        ui.label(
                            RichText::new(format!(
                                "{} — {}",
                                relation.valid_from.as_deref().unwrap_or("unknown"),
                                relation.valid_until.as_deref().unwrap_or("current/unknown")
                            ))
                            .size(10.0)
                            .color(MUTED),
                        );
                    }
                });
                render_profile_source(ui, &relation.source);
            }
        });
        open_target
    }

    fn render_profile(&mut self, ui: &mut Ui) {
        let back_label = self
            .profile_history
            .last()
            .map(|target| format!("Back to {}", profile_target_label(target)))
            .unwrap_or_else(|| match self.profile_return_view {
                View::Games => "Back to games".to_owned(),
                View::Developers => "Back to developers".to_owned(),
                View::Publishers => "Back to publishers".to_owned(),
                View::Saved => "Back to saved records".to_owned(),
                _ => "Back".to_owned(),
            });
        if ui.button(back_label).clicked() {
            self.leave_profile();
            return;
        }
        ui.add_space(8.0);

        if self.profile_loading {
            Self::section_card(ui, "Loading verified profile", |ui| {
                ui.horizontal(|ui| {
                    ui.spinner();
                    ui.label(
                        RichText::new("Fetching public record and evidence links…")
                            .size(12.0)
                            .color(MUTED),
                    );
                });
            });
            return;
        }

        if let Some(message) = self.profile_error.clone() {
            Self::section_card(ui, "Profile request failed", |ui| {
                ui.label(RichText::new(message.as_str()).size(12.0).color(RED));
                ui.add_space(8.0);
                if ui.button("Retry profile request").clicked()
                    && let Some(target) = self.active_profile_target.clone()
                {
                    self.start_profile_load(target);
                }
            });
            return;
        }

        self.render_profile_save_action(ui);

        let related_target = match self.profile_content.as_ref() {
            Some(ProfileContent::Game(profile)) => self.render_game_profile(ui, profile),
            Some(ProfileContent::Organization(profile)) => {
                self.render_organization_profile(ui, profile)
            }
            None => {
                let title = self
                    .active_profile_target
                    .as_ref()
                    .map(profile_target_label)
                    .unwrap_or("Record profile");
                Self::page_heading(
                    ui,
                    "PUBLIC RECORD / LIVE API",
                    title,
                    "No profile data has been received yet.",
                );
                Self::section_card(ui, "Profile unavailable", |ui| {
                    ui.label(
                        RichText::new("Connect to the backend and retry this record.")
                            .size(12.0)
                            .color(MUTED),
                    );
                });
                None
            }
        };
        if let Some(target) = related_target {
            let return_view = self.profile_return_view;
            self.open_profile(target, return_view);
        }
    }

    fn render_saved(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "PERSONAL WORKSPACE / LOCAL STORAGE",
            "Saved records",
            "A private device-local shortlist of games, developers and publishers. It is never sent to the backend.",
        );

        ui.horizontal_wrapped(|ui| {
            Self::metric_card(
                ui,
                "SAVED RECORDS",
                &self.saved_records.len().to_string(),
                "Stored on this device",
            );
            Self::metric_card(ui, "MAXIMUM", "500", "Validated entries");
            Self::metric_card(ui, "SYNC", "LOCAL ONLY", "No backend synchronization");
        });

        if let Some(message) = self.saved_storage_error.as_deref() {
            ui.add_space(10.0);
            Self::section_card(ui, "Local storage notice", |ui| {
                ui.label(RichText::new(message).size(12.0).color(RED));
                if self.saved_storage_read_only {
                    ui.add_space(4.0);
                    ui.label(
                        RichText::new("The existing file was not modified. Saving and removing records are disabled until the file can be read.")
                            .size(11.0)
                            .color(MUTED),
                    );
                }
            });
        }

        let can_import = !self.saved_storage_read_only && !self.saved_import_loading;
        let mut request_import = false;
        ui.add_space(12.0);
        Self::section_card(ui, "Import from the previous Tauri desktop app", |ui| {
            ui.label(
                RichText::new("In the Tauri version, open Saved records and select Export JSON for native app. Then choose that file here. The import merges entries with this device's list; existing saved records are never overwritten.")
                    .size(12.0)
                    .color(MUTED),
            );
            ui.add_space(8.0);
            if ui
                .add_enabled(
                    can_import,
                    egui::Button::new("Import saved records JSON")
                        .fill(SURFACE)
                        .stroke(Stroke::new(1.0, BORDER)),
                )
                .clicked()
            {
                request_import = true;
            }
            if self.saved_import_loading {
                ui.horizontal(|ui| {
                    ui.spinner();
                    ui.label(
                        RichText::new("Waiting for a saved-record JSON file…")
                            .size(11.0)
                            .color(MUTED),
                    );
                });
            }
            if let Some(message) = self.saved_import_notice.as_deref() {
                ui.label(RichText::new(message).size(11.0).color(GREEN));
            }
            if let Some(message) = self.saved_import_error.as_deref() {
                ui.label(RichText::new(message).size(11.0).color(RED));
            }
            if self.saved_storage_read_only {
                ui.label(
                    RichText::new("Import is disabled because the current local store could not be read safely.")
                        .size(10.0)
                        .color(AMBER),
                );
            }
        });
        if request_import {
            self.start_saved_import();
        }

        if self.saved_records.is_empty() {
            ui.add_space(12.0);
            Self::section_card(ui, "Your list is empty", |ui| {
                ui.label(
                    RichText::new("Open a game, developer or publisher profile and select Save record. Saved entries remain available in this list when the backend is offline.")
                        .size(13.0)
                        .color(MUTED),
                );
            });
            return;
        }

        let records = self.saved_records.clone();
        let backend_ready = self.api_client.is_some();
        let storage_read_only = self.saved_storage_read_only;
        let mut record_to_open: Option<SavedRecord> = None;
        let mut record_to_remove: Option<SavedRecord> = None;

        ui.add_space(12.0);
        Self::section_card(ui, "Your saved records", |ui| {
            egui::ScrollArea::vertical()
                .id_salt("gia_native_saved_records")
                .auto_shrink([false, false])
                .max_height(620.0)
                .show_rows(ui, 64.0, records.len(), |ui, row_range| {
                    for index in row_range {
                        let record = &records[index];
                        ui.horizontal_wrapped(|ui| {
                            ui.label(
                                RichText::new(record.kind.label())
                                    .size(9.0)
                                    .strong()
                                    .color(RED),
                            );
                            ui.add_sized(
                                [270.0, 36.0],
                                egui::Label::new(
                                    RichText::new(record.label.as_str())
                                        .size(12.0)
                                        .strong()
                                        .color(TEXT),
                                ),
                            );
                            ui.add_sized(
                                [118.0, 36.0],
                                egui::Label::new(
                                    RichText::new(saved_age_label(record.saved_at_unix_seconds))
                                        .size(10.0)
                                        .color(MUTED),
                                ),
                            );

                            if ui
                                .add_enabled(
                                    backend_ready,
                                    egui::Button::new("Open profile")
                                        .fill(SURFACE)
                                        .stroke(Stroke::new(1.0, BORDER)),
                                )
                                .clicked()
                            {
                                record_to_open = Some(record.clone());
                            }

                            if ui
                                .add_enabled(
                                    !storage_read_only,
                                    egui::Button::new("Remove")
                                        .fill(SURFACE)
                                        .stroke(Stroke::new(1.0, BORDER)),
                                )
                                .clicked()
                            {
                                record_to_remove = Some(record.clone());
                            }
                        });
                        ui.separator();
                    }
                });
        });

        if !backend_ready {
            ui.add_space(8.0);
            ui.label(
                RichText::new("The backend is not configured. Saved records remain visible, but opening live profiles requires a connection.")
                    .size(11.0)
                    .color(MUTED),
            );
        }

        if let Some(record) = record_to_remove {
            self.toggle_saved_record(record.kind, &record.identifier, &record.label);
        }

        if let Some(record) = record_to_open {
            self.open_profile(profile_target_for_saved(&record), View::Saved);
        }
    }

    fn render_prices(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "MARKET INTELLIGENCE / OFFICIAL RETAIL",
            "Price intelligence",
            "Compare the aggregated lowest official-retail prices for up to 10 selected games.",
        );

        Self::section_card(ui, "Price data scope", |ui| {
            ui.label(
                RichText::new("GG.deals provides an aggregated lowest official-retail price and historical retail low. The API does not return separate Steam, GOG or Epic store rows. Keyshop prices are excluded.")
                    .size(12.0)
                    .color(MUTED),
            );
            ui.add_space(6.0);
            ui.horizontal_wrapped(|ui| {
                ui.label(RichText::new("PROVIDER").size(9.0).strong().color(MUTED));
                ui.label(RichText::new("GG.deals").size(11.0).strong().color(TEXT));
                ui.label(RichText::new("SCOPE").size(9.0).strong().color(MUTED));
                ui.label(
                    RichText::new("Official retail only")
                        .size(11.0)
                        .strong()
                        .color(TEXT),
                );
                ui.label(RichText::new("SELECTION").size(9.0).strong().color(MUTED));
                ui.label(RichText::new("1–10 games").size(11.0).strong().color(TEXT));
            });
        });

        ui.add_space(12.0);
        let mut should_search = false;
        let mut selected_region = self.price_region.clone();
        ui.horizontal_wrapped(|ui| {
            let search_response = labelled_text_input(
                ui,
                "Search games for pricing",
                &mut self.games_query_draft,
                "Search games by title or verified alias",
                340.0,
                34.0,
                100,
            );
            if search_response.changed() {
                self.games_search_due = Some(Instant::now() + SEARCH_DEBOUNCE);
            }
            let enter_pressed = search_response.lost_focus()
                && ui.input(|input| input.key_pressed(egui::Key::Enter));
            if ui
                .add_sized(
                    [96.0, 34.0],
                    egui::Button::new(RichText::new("Search").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || enter_pressed
            {
                should_search = true;
            }

            let market_accessible_label = ui.label(RichText::new("Market").size(10.0).color(MUTED));
            let market_combo = egui::ComboBox::from_id_salt("gia_price_region")
                .selected_text(
                    PRICE_REGIONS
                        .iter()
                        .find(|(code, _)| *code == self.price_region.as_str())
                        .map(|(code, label)| format!("{label} ({})", code.to_ascii_uppercase()))
                        .unwrap_or_else(|| "Select market".to_owned()),
                )
                .show_ui(ui, |ui| {
                    for (code, label) in PRICE_REGIONS {
                        ui.selectable_value(
                            &mut selected_region,
                            code.to_owned(),
                            format!("{label} ({})", code.to_ascii_uppercase()),
                        );
                    }
                });
            let _market_combo_response = market_combo
                .response
                .labelled_by(market_accessible_label.id);
        });

        if selected_region != self.price_region {
            self.invalidate_price_comparison();
            self.price_region = selected_region;
            self.price_notice =
                Some("Market changed. Compare the selected games again.".to_owned());
        }

        if is_search_debounce_ready(self.games_search_due, Instant::now()) {
            self.games_search_due = None;
            let draft = self
                .games_query_draft
                .trim()
                .chars()
                .take(100)
                .collect::<String>();
            if draft != self.games_query {
                should_search = true;
            }
        }

        if self.render_game_filters(ui) {
            should_search = true;
        }

        if should_search {
            self.games_search_due = None;
            self.games_query = self.games_query_draft.trim().chars().take(100).collect();
            self.games_query_draft = self.games_query.clone();
            self.start_games_load(1);
        }

        ui.add_space(12.0);
        Self::section_card(ui, "Selected games", |ui| {
            ui.horizontal_wrapped(|ui| {
                ui.label(
                    RichText::new(format!(
                        "{} of 10 selected",
                        self.price_selected_games.len()
                    ))
                    .size(12.0)
                    .strong()
                    .color(TEXT),
                );
                if ui
                    .add_enabled(
                        !self.price_selected_games.is_empty(),
                        egui::Button::new("Clear selection")
                            .fill(SURFACE)
                            .stroke(Stroke::new(1.0, BORDER)),
                    )
                    .clicked()
                {
                    self.clear_price_selection();
                }
                if ui
                    .add_enabled(
                        !self.price_selected_games.is_empty() && !self.price_loading,
                        egui::Button::new(RichText::new("Compare selected").strong().color(TEXT))
                            .fill(RED)
                            .stroke(Stroke::new(1.0, RED)),
                    )
                    .clicked()
                {
                    self.start_prices_load();
                }
            });
            if self.price_selected_games.is_empty() {
                ui.label(
                    RichText::new("Select games from the catalogue below. Your selection is kept while changing catalogue pages.")
                        .size(11.0)
                        .color(MUTED),
                );
            } else {
                for game in self.price_selected_games.clone() {
                    ui.horizontal(|ui| {
                        ui.label(RichText::new(game.title.as_str()).size(12.0).color(TEXT));
                        if ui.small_button("Remove").clicked() {
                            self.remove_price_selection(&game.id);
                        }
                    });
                }
            }
        });

        ui.add_space(12.0);
        if self.games_loading {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading game catalogue…")
                        .size(11.0)
                        .color(MUTED),
                );
            });
        }

        if let Some(message) = self.games_error.clone() {
            Self::section_card(ui, "Game catalogue unavailable", |ui| {
                ui.label(RichText::new(message.as_str()).size(12.0).color(RED));
                if ui.button("Retry catalogue").clicked() {
                    self.start_games_load(1);
                }
            });
        } else if self.games.is_empty() {
            if !self.games_loading {
                Self::section_card(ui, "No published game records", |ui| {
                    ui.label(
                        RichText::new("The API returned no published games.")
                            .size(12.0)
                            .color(MUTED),
                    );
                    if ui.button("Load games").clicked() {
                        self.start_games_load(1);
                    }
                });
            }
        } else {
            let games = self.games.clone();
            let pagination = self.games_pagination.clone().unwrap_or_default();
            let selected_ids = self
                .price_selected_games
                .iter()
                .map(|game| game.id.clone())
                .collect::<std::collections::HashSet<_>>();
            let mut changed_selection: Option<(GameDirectoryItem, bool)> = None;

            Self::section_card(ui, "Game catalogue", |ui| {
                egui::ScrollArea::vertical()
                    .id_salt("gia_native_price_game_rows")
                    .auto_shrink([false, false])
                    .max_height(380.0)
                    .show_rows(ui, 42.0, games.len(), |ui, row_range| {
                        for index in row_range {
                            let game = &games[index];
                            let mut checked = selected_ids.contains(&game.id);
                            ui.horizontal(|ui| {
                                let checkbox_response = ui.checkbox(&mut checked, "");
                                let selection_changed = checkbox_response.changed();
                                let title_response = ui.add_sized(
                                    [390.0, 32.0],
                                    egui::Label::new(
                                        RichText::new(game.title.as_str())
                                            .size(12.0)
                                            .strong()
                                            .color(TEXT),
                                    ),
                                );
                                let _checkbox_accessible_response =
                                    checkbox_response.labelled_by(title_response.id);
                                if selection_changed {
                                    changed_selection = Some((game.clone(), checked));
                                }
                                ui.add_sized(
                                    [140.0, 32.0],
                                    egui::Label::new(
                                        RichText::new(game.development_status.replace('_', " "))
                                            .size(10.0)
                                            .color(MUTED),
                                    ),
                                );
                                ui.add_sized(
                                    [150.0, 32.0],
                                    egui::Label::new(
                                        RichText::new(
                                            game.first_release_date.as_deref().unwrap_or("—"),
                                        )
                                        .size(10.0)
                                        .color(MUTED),
                                    ),
                                );
                            });
                            ui.separator();
                        }
                    });
            });

            if let Some((game, checked)) = changed_selection {
                self.set_price_game_selected(&game, checked);
            }

            let current_page = pagination.page.max(1);
            let total_pages = pagination.total_pages.max(1);
            ui.horizontal(|ui| {
                ui.label(
                    RichText::new(format!(
                        "Page {} of {} · {} published games",
                        current_page, total_pages, pagination.total
                    ))
                    .size(11.0)
                    .color(MUTED),
                );
                ui.with_layout(egui::Layout::right_to_left(Align::Center), |ui| {
                    let next_clicked = ui
                        .add_enabled(
                            current_page < total_pages,
                            egui::Button::new("Next page")
                                .fill(SURFACE)
                                .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked();
                    let previous_clicked = ui
                        .add_enabled(
                            current_page > 1,
                            egui::Button::new("Previous page")
                                .fill(SURFACE)
                                .stroke(Stroke::new(1.0, BORDER)),
                        )
                        .clicked();

                    if next_clicked {
                        self.start_games_load(current_page.saturating_add(1));
                    } else if previous_clicked {
                        self.start_games_load(current_page.saturating_sub(1).max(1));
                    }
                });
            });
        }

        if self.price_loading {
            ui.add_space(12.0);
            Self::section_card(ui, "Comparing official retail prices", |ui| {
                ui.horizontal(|ui| {
                    ui.spinner();
                    ui.label(
                        RichText::new("Requesting price data through the GIA backend…")
                            .size(12.0)
                            .color(MUTED),
                    );
                });
            });
        }

        if let Some(message) = self.price_notice.as_deref() {
            ui.add_space(8.0);
            ui.label(RichText::new(message).size(11.0).color(AMBER));
        }

        if let Some(message) = self.price_error.clone() {
            ui.add_space(12.0);
            Self::section_card(ui, "Price comparison failed", |ui| {
                ui.label(RichText::new(message.as_str()).size(12.0).color(RED));
                if ui.button("Retry comparison").clicked() {
                    self.start_prices_load();
                }
            });
        }

        if let Some(response) = self.price_response.clone() {
            ui.add_space(12.0);
            let returned_ids = response
                .data
                .iter()
                .map(|record| record.game_id.as_str())
                .collect::<std::collections::HashSet<_>>();
            let unmatched = self
                .price_selected_games
                .iter()
                .filter(|game| !returned_ids.contains(game.id.as_str()))
                .cloned()
                .collect::<Vec<_>>();

            Self::section_card(ui, "Official retail comparison", |ui| {
                ui.horizontal_wrapped(|ui| {
                    ui.label(
                        RichText::new(format!("Market: {}", response.region.to_ascii_uppercase()))
                            .size(11.0)
                            .strong()
                            .color(TEXT),
                    );
                    ui.label(
                        RichText::new(format!("{} matched", response.data.len()))
                            .size(11.0)
                            .color(GREEN),
                    );
                    if !unmatched.is_empty() {
                        ui.label(
                            RichText::new(format!("{} without a price record", unmatched.len()))
                                .size(11.0)
                                .color(AMBER),
                        );
                    }
                    if ui.button("Copy CSV").clicked() {
                        ui.ctx().copy_text(self.price_comparison_csv());
                        self.price_notice =
                            Some("CSV comparison copied to the clipboard.".to_owned());
                    }
                });
                ui.add_space(8.0);
                ui.label(
                    RichText::new("The returned values are aggregate lowest official-retail prices, not separate store offers. No keyshop data is included.")
                        .size(11.0)
                        .color(MUTED),
                );
                ui.separator();

                if response.data.is_empty() {
                    ui.label(RichText::new("No official-retail price records were returned for this selection and market.").size(12.0).color(MUTED));
                } else {
                    egui::Grid::new("gia_price_comparison_grid")
                        .striped(true)
                        .num_columns(4)
                        .show(ui, |ui| {
                            for heading in [
                                "GAME",
                                "CURRENT RETAIL LOW",
                                "HISTORICAL RETAIL LOW",
                                "SOURCE",
                            ] {
                                ui.label(RichText::new(heading).size(9.0).strong().color(MUTED));
                            }
                            ui.end_row();

                            for record in &response.data {
                                ui.label(
                                    RichText::new(record.title.as_str())
                                        .size(11.0)
                                        .strong()
                                        .color(TEXT),
                                );
                                ui.label(
                                    RichText::new(format!(
                                        "{} {}",
                                        record.current_retail_price.as_deref().unwrap_or("—"),
                                        record.currency
                                    ))
                                    .size(11.0)
                                    .color(TEXT),
                                );
                                ui.label(
                                    RichText::new(format!(
                                        "{} {}",
                                        record.historical_retail_price.as_deref().unwrap_or("—"),
                                        record.currency
                                    ))
                                    .size(11.0)
                                    .color(MUTED),
                                );
                                if let Some(url) =
                                    record.gg_deals_url.as_deref().and_then(safe_gg_deals_url)
                                {
                                    ui.hyperlink_to("GG.deals", url.as_str());
                                } else {
                                    ui.label(RichText::new("Unavailable").size(10.0).color(MUTED));
                                }
                                ui.end_row();
                            }
                        });
                }

                if !unmatched.is_empty() {
                    ui.add_space(12.0);
                    ui.label(
                        RichText::new("No returned price record")
                            .size(11.0)
                            .strong()
                            .color(AMBER),
                    );
                    for game in &unmatched {
                        let reason = if response.unmatched_game_ids.contains(&game.id) {
                            "No approved, redistributable Steam app ID is linked."
                        } else {
                            "No matching official-retail price record was returned."
                        };
                        ui.label(
                            RichText::new(format!("{} — {}", game.title, reason))
                                .size(11.0)
                                .color(MUTED),
                        );
                    }
                }

                ui.add_space(8.0);
                if let Some(url) = safe_gg_deals_url(&response.attribution.url) {
                    ui.hyperlink_to(
                        format!("Price data attribution: {}", response.attribution.provider),
                        url.as_str(),
                    );
                }
            });
        }
    }

    fn render_financials(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "INDUSTRY INTELLIGENCE / FINANCIAL DATA",
            "Financial data",
            "Browse source-backed GIA observations, public-company listings and annual SEC filings.",
        );

        let current_section = self.financial_section;
        let mut next_section = current_section;
        ui.horizontal_wrapped(|ui| {
            for (section, label) in [
                (FinancialSection::SecEdgar, "SEC EDGAR"),
                (FinancialSection::Observations, "Financial observations"),
                (FinancialSection::Securities, "Listed securities"),
            ] {
                if ui
                    .selectable_label(next_section == section, label)
                    .clicked()
                {
                    next_section = section;
                }
            }
        });
        ui.add_space(12.0);

        if next_section != current_section {
            self.financial_section = next_section;
            self.invalidate_financial_requests();
            match next_section {
                FinancialSection::SecEdgar => {}
                FinancialSection::Observations => {
                    if self.financial_observations_pagination.is_none()
                        && self.financial_observations_error.is_none()
                    {
                        self.start_financial_observations_load(1);
                    }
                }
                FinancialSection::Securities => {
                    if self.market_securities_pagination.is_none()
                        && self.market_securities_error.is_none()
                    {
                        self.start_market_securities_load(1);
                    }
                }
            }
        }

        match self.financial_section {
            FinancialSection::SecEdgar => self.render_sec_financials(ui),
            FinancialSection::Observations => self.render_financial_observations(ui),
            FinancialSection::Securities => self.render_market_securities(ui),
        }
    }

    fn render_financial_observations(&mut self, ui: &mut Ui) {
        Self::section_card(ui, "Source-backed financial observations", |ui| {
            ui.label(
                RichText::new("These records come from the GIA financial research database. The API returns only observations whose evidence rights and source redistribution permissions are both allowed. Estimates, forecasts, ranges and undisclosed values remain explicitly labelled.")
                    .size(12.0)
                    .color(MUTED),
            );
        });
        ui.add_space(12.0);

        let mut should_search = false;
        let mut selected_kind = self.financial_observations_kind.clone();
        ui.horizontal_wrapped(|ui| {
            let input = labelled_text_input(
                ui,
                "Search entity or metric",
                &mut self.financial_observations_query_draft,
                "Company, studio or metric key",
                250.0,
                36.0,
                100,
            );
            let enter_pressed =
                input.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter));
            egui::ComboBox::from_label("Measurement type")
                .selected_text(match selected_kind.as_str() {
                    "actual" => "Actual",
                    "estimate" => "Estimate",
                    "forecast" => "Forecast",
                    "range" => "Range",
                    "not_disclosed" => "Not disclosed",
                    _ => "All types",
                })
                .show_ui(ui, |ui| {
                    for (value, label) in [
                        ("", "All types"),
                        ("actual", "Actual"),
                        ("estimate", "Estimate"),
                        ("forecast", "Forecast"),
                        ("range", "Range"),
                        ("not_disclosed", "Not disclosed"),
                    ] {
                        ui.selectable_value(&mut selected_kind, value.to_owned(), label);
                    }
                });
            if selected_kind != self.financial_observations_kind {
                should_search = true;
            }
            if ui
                .add_enabled(
                    !self.financial_observations_loading,
                    egui::Button::new(RichText::new("Search observations").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || (!self.financial_observations_loading && enter_pressed)
            {
                should_search = true;
            }
        });
        if should_search {
            self.financial_observations_query = self
                .financial_observations_query_draft
                .trim()
                .chars()
                .take(100)
                .collect();
            self.financial_observations_query_draft = self.financial_observations_query.clone();
            self.financial_observations_kind = selected_kind;
            self.start_financial_observations_load(1);
        }

        if self.financial_observations_loading {
            ui.add_space(10.0);
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading source-backed financial observations…")
                        .size(11.0)
                        .color(MUTED),
                );
            });
        }
        let mut retry = false;
        if let Some(message) = self.financial_observations_error.as_deref() {
            Self::section_card(ui, "Financial observations unavailable", |ui| {
                ui.label(RichText::new(message).size(12.0).color(RED));
                retry = ui.button("Retry observations").clicked();
            });
        }
        if retry {
            self.start_financial_observations_load(1);
        }

        let records = self.financial_observations.clone();
        Self::section_card(ui, "Observation results", |ui| {
            if records.is_empty() {
                ui.label(
                    RichText::new("No public observations match these filters. This is not a zero value and does not imply that the entity has no financial activity.")
                        .size(12.0)
                        .color(MUTED),
                );
            } else {
                egui::ScrollArea::horizontal().show(ui, |ui| {
                    egui::Grid::new("gia_financial_observations_grid")
                        .striped(true)
                        .num_columns(7)
                        .show(ui, |ui| {
                            for heading in [
                                "ENTITY", "METRIC", "VALUE", "PERIOD", "TYPE", "REPORTED", "SOURCE",
                            ] {
                                ui.label(RichText::new(heading).size(9.0).strong().color(MUTED));
                            }
                            ui.end_row();

                            for item in &records {
                                ui.label(
                                    RichText::new(item.entity_name.as_str())
                                        .size(11.0)
                                        .strong()
                                        .color(TEXT),
                                )
                                .on_hover_text(item.entity_kind.as_str());
                                ui.label(
                                    RichText::new(item.metric_key.as_str())
                                        .size(10.0)
                                        .color(TEXT),
                                )
                                .on_hover_text(
                                    item.methodology_note
                                        .as_deref()
                                        .unwrap_or("No methodology note supplied."),
                                );
                                ui.label(
                                    RichText::new(format_financial_observation_value(item))
                                        .size(11.0)
                                        .color(TEXT),
                                );
                                let period = match (
                                    item.period_start.as_deref(),
                                    item.period_end.as_deref(),
                                ) {
                                    (Some(start), Some(end)) => format!("{start} — {end}"),
                                    (None, Some(end)) => format!("As of {end}"),
                                    (Some(start), None) => format!("From {start}"),
                                    (None, None) => "Not specified".to_owned(),
                                };
                                ui.label(RichText::new(period).size(10.0).color(MUTED));
                                ui.label(
                                    RichText::new(item.measurement_kind.replace('_', " "))
                                        .size(10.0)
                                        .color(MUTED),
                                );
                                ui.label(
                                    RichText::new(item.reported_at.as_deref().unwrap_or("—"))
                                        .size(10.0)
                                        .color(MUTED),
                                );
                                if let Some(url) =
                                    item.source_url.as_deref().and_then(safe_external_url)
                                {
                                    ui.hyperlink_to(item.source_name.as_str(), url.as_str());
                                } else {
                                    ui.label(
                                        RichText::new(item.source_name.as_str())
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                }
                                ui.end_row();
                            }
                        });
                });
            }
        });
        self.render_financial_pagination(ui, true);
        ui.add_space(8.0);
        let export_enabled =
            !self.financial_observations.is_empty() && !self.financial_export_loading;
        let export_clicked = ui
            .add_enabled(
                export_enabled,
                egui::Button::new("Export current page CSV")
                    .fill(SURFACE)
                    .stroke(Stroke::new(1.0, BORDER)),
            )
            .clicked();
        if export_clicked {
            let page = self
                .financial_observations_pagination
                .as_ref()
                .map(|pagination| pagination.page)
                .unwrap_or(1);
            let csv = financial_observations_csv(&self.financial_observations);
            self.start_financial_export(csv, format!("gia-financial-observations-page-{page}.csv"));
        }
        self.render_financial_export_feedback(ui);
    }

    fn render_market_securities(&mut self, ui: &mut Ui) {
        Self::section_card(ui, "Listed securities and market observations", |ui| {
            ui.label(
                RichText::new("This directory contains listed securities returned by the GIA backend. Latest market observations are shown only when their evidence and source permit redistribution. Feed timing is displayed as supplied; values are not presented as guaranteed real-time quotes.")
                    .size(12.0)
                    .color(MUTED),
            );
        });
        ui.add_space(12.0);

        let mut should_search = false;
        let mut selected_status = self.market_securities_status.clone();
        ui.horizontal_wrapped(|ui| {
            let input = labelled_text_input(
                ui,
                "Search issuer, ticker or exchange",
                &mut self.market_securities_query_draft,
                "Company name, ticker or exchange",
                270.0,
                36.0,
                100,
            );
            let enter_pressed =
                input.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter));
            egui::ComboBox::from_label("Listing status")
                .selected_text(match selected_status.as_str() {
                    "active" => "Active",
                    "suspended" => "Suspended",
                    "delisted" => "Delisted",
                    "unknown" => "Unknown",
                    _ => "All statuses",
                })
                .show_ui(ui, |ui| {
                    for (value, label) in [
                        ("", "All statuses"),
                        ("active", "Active"),
                        ("suspended", "Suspended"),
                        ("delisted", "Delisted"),
                        ("unknown", "Unknown"),
                    ] {
                        ui.selectable_value(&mut selected_status, value.to_owned(), label);
                    }
                });
            if selected_status != self.market_securities_status {
                should_search = true;
            }
            if ui
                .add_enabled(
                    !self.market_securities_loading,
                    egui::Button::new(RichText::new("Search securities").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || (!self.market_securities_loading && enter_pressed)
            {
                should_search = true;
            }
        });
        if should_search {
            self.market_securities_query = self
                .market_securities_query_draft
                .trim()
                .chars()
                .take(100)
                .collect();
            self.market_securities_query_draft = self.market_securities_query.clone();
            self.market_securities_status = selected_status;
            self.start_market_securities_load(1);
        }

        if self.market_securities_loading {
            ui.add_space(10.0);
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(
                    RichText::new("Loading listed securities…")
                        .size(11.0)
                        .color(MUTED),
                );
            });
        }
        let mut retry = false;
        if let Some(message) = self.market_securities_error.as_deref() {
            Self::section_card(ui, "Listed securities unavailable", |ui| {
                ui.label(RichText::new(message).size(12.0).color(RED));
                retry = ui.button("Retry securities").clicked();
            });
        }
        if retry {
            self.start_market_securities_load(1);
        }

        let records = self.market_securities.clone();
        Self::section_card(ui, "Listed security results", |ui| {
            if records.is_empty() {
                ui.label(
                    RichText::new("No listed securities match these filters. An empty result is not proof that an issuer is privately held or no longer operating.")
                        .size(12.0)
                        .color(MUTED),
                );
            } else {
                egui::ScrollArea::horizontal().show(ui, |ui| {
                    egui::Grid::new("gia_market_securities_grid")
                        .striped(true)
                        .num_columns(9)
                        .show(ui, |ui| {
                            for heading in [
                                "ISSUER",
                                "TICKER",
                                "EXCHANGE",
                                "STATUS",
                                "OBSERVED VALUE",
                                "FEED",
                                "OBSERVED AT",
                                "LISTING SOURCE",
                                "OBSERVATION SOURCE",
                            ] {
                                ui.label(RichText::new(heading).size(9.0).strong().color(MUTED));
                            }
                            ui.end_row();

                            for item in &records {
                                ui.label(
                                    RichText::new(item.legal_name.as_str())
                                        .size(11.0)
                                        .strong()
                                        .color(TEXT),
                                );
                                ui.label(
                                    RichText::new(item.ticker.as_str())
                                        .size(11.0)
                                        .strong()
                                        .color(TEXT),
                                );
                                ui.label(
                                    RichText::new(item.exchange_name.as_str())
                                        .size(10.0)
                                        .color(MUTED),
                                )
                                .on_hover_text(
                                    item.mic_code
                                        .as_deref()
                                        .unwrap_or("Exchange identifier unavailable."),
                                );
                                ui.label(
                                    RichText::new(item.listing_status.as_str())
                                        .size(10.0)
                                        .color(MUTED),
                                );
                                let observed_value = item
                                    .observed_value
                                    .as_deref()
                                    .map(|value| {
                                        format!(
                                            "{} {}",
                                            item.observation_currency
                                                .as_deref()
                                                .unwrap_or(&item.currency_code),
                                            value
                                        )
                                    })
                                    .unwrap_or_else(|| "No observation".to_owned());
                                ui.label(RichText::new(observed_value).size(11.0).color(TEXT));
                                ui.label(
                                    RichText::new(
                                        item.feed_timing.as_deref().unwrap_or("Not supplied"),
                                    )
                                    .size(10.0)
                                    .color(MUTED),
                                )
                                .on_hover_text(
                                    item.observation_kind
                                        .as_deref()
                                        .unwrap_or("No observation type supplied."),
                                );
                                ui.label(
                                    RichText::new(item.observed_at.as_deref().unwrap_or("—"))
                                        .size(10.0)
                                        .color(MUTED),
                                );
                                if let Some(url) = item
                                    .listing_source_url
                                    .as_deref()
                                    .and_then(safe_external_url)
                                {
                                    ui.hyperlink_to(
                                        item.listing_source_name.as_str(),
                                        url.as_str(),
                                    );
                                } else {
                                    ui.label(
                                        RichText::new(item.listing_source_name.as_str())
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                }
                                if let (Some(name), Some(url)) = (
                                    item.source_name.as_deref(),
                                    item.source_url.as_deref().and_then(safe_external_url),
                                ) {
                                    ui.hyperlink_to(name, url.as_str());
                                } else {
                                    ui.label(
                                        RichText::new("No public observation")
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                }
                                ui.end_row();
                            }
                        });
                });
            }
        });
        self.render_financial_pagination(ui, false);
        ui.add_space(8.0);
        let export_enabled = !self.market_securities.is_empty() && !self.financial_export_loading;
        let export_clicked = ui
            .add_enabled(
                export_enabled,
                egui::Button::new("Export current page CSV")
                    .fill(SURFACE)
                    .stroke(Stroke::new(1.0, BORDER)),
            )
            .clicked();
        if export_clicked {
            let page = self
                .market_securities_pagination
                .as_ref()
                .map(|pagination| pagination.page)
                .unwrap_or(1);
            let csv = market_securities_csv(&self.market_securities);
            self.start_financial_export(csv, format!("gia-listed-securities-page-{page}.csv"));
        }
        self.render_financial_export_feedback(ui);
    }

    fn render_financial_pagination(&mut self, ui: &mut Ui, observations: bool) {
        let pagination = if observations {
            self.financial_observations_pagination.clone()
        } else {
            self.market_securities_pagination.clone()
        };
        let Some(pagination) = pagination else {
            return;
        };
        ui.add_space(8.0);
        ui.horizontal(|ui| {
            let page_status = if pagination.total_pages == 0 {
                format!("{} records", pagination.total)
            } else {
                format!(
                    "Page {} of {} · {} records",
                    pagination.page, pagination.total_pages, pagination.total
                )
            };
            ui.label(RichText::new(page_status).size(10.0).color(MUTED));
            let previous = ui
                .add_enabled(pagination.page > 1, egui::Button::new("Previous page"))
                .clicked();
            let next = ui
                .add_enabled(
                    pagination.page < pagination.total_pages,
                    egui::Button::new("Next page"),
                )
                .clicked();
            if previous {
                if observations {
                    self.start_financial_observations_load(pagination.page.saturating_sub(1));
                } else {
                    self.start_market_securities_load(pagination.page.saturating_sub(1));
                }
            }
            if next {
                let next_page = pagination.page.saturating_add(1);
                if observations {
                    self.start_financial_observations_load(next_page);
                } else {
                    self.start_market_securities_load(next_page);
                }
            }
        });
    }

    fn render_sec_financials(&mut self, ui: &mut Ui) {
        Self::section_card(ui, "Research scope and data source", |ui| {
            ui.label(
                RichText::new("This is an on-demand, read-only research view. It does not publish facts to the GIA database or GitHub Pages snapshot. Annual facts may use different accounting concepts or fiscal periods; open the original filing before comparing issuers.")
                    .size(12.0)
                    .color(MUTED),
            );
            ui.add_space(6.0);
            ui.label(
                RichText::new("The backend resolves exact tickers and contacts SEC EDGAR. Its SEC_EDGAR_USER_AGENT and contact email remain server-side; the native client never calls SEC directly and requires no SEC API key.")
                    .size(11.0)
                    .color(MUTED),
            );
        });

        if self
            .health
            .as_ref()
            .is_some_and(|health| !health.providers.sec_edgar.configured)
        {
            Self::section_card(ui, "Backend configuration", |ui| {
                ui.label(
                    RichText::new("SEC EDGAR is not configured on the backend. Set SEC_EDGAR_USER_AGENT to a descriptive application name with a monitored contact email, then check the connection again.")
                        .size(12.0)
                        .color(AMBER),
                );
            });
        }

        let mut should_lookup = false;
        ui.add_space(12.0);
        ui.horizontal_wrapped(|ui| {
            let input = labelled_text_input(
                ui,
                "Company ticker",
                &mut self.sec_ticker,
                "Ticker, e.g. EA, MSFT, TTWO",
                260.0,
                36.0,
                10,
            );
            let enter_pressed =
                input.lost_focus() && ui.input(|input| input.key_pressed(egui::Key::Enter));
            if ui
                .add_enabled(
                    !self.sec_loading,
                    egui::Button::new(RichText::new("Load SEC facts").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked()
                || (!self.sec_loading && enter_pressed)
            {
                should_lookup = true;
            }
        });
        if should_lookup {
            self.start_sec_lookup();
        }

        if self.sec_loading {
            ui.add_space(12.0);
            Self::section_card(ui, "Retrieving SEC filing facts", |ui| {
                ui.horizontal(|ui| {
                    ui.spinner();
                    ui.label(
                        RichText::new("Resolving the issuer and retrieving annual Company Facts through the GIA backend…")
                            .size(12.0)
                            .color(MUTED),
                    );
                });
            });
        }

        let mut retry_lookup = false;
        if let Some(message) = self.sec_error.as_deref() {
            ui.add_space(12.0);
            Self::section_card(ui, "SEC lookup unavailable", |ui| {
                ui.label(RichText::new(message).size(12.0).color(RED));
                if ui.button("Retry lookup").clicked() {
                    retry_lookup = true;
                }
            });
        }
        if retry_lookup {
            self.start_sec_lookup();
        }

        if let Some(response) = self.sec_result.clone() {
            ui.add_space(12.0);
            Self::section_card(ui, "SEC issuer", |ui| {
                ui.horizontal_wrapped(|ui| {
                    ui.label(
                        RichText::new(response.data.company.name.as_str())
                            .size(17.0)
                            .strong()
                            .color(TEXT),
                    );
                    ui.label(
                        RichText::new(format!(
                            "{} · CIK {}",
                            response.data.company.ticker, response.data.company.cik
                        ))
                        .size(11.0)
                        .color(MUTED),
                    );
                    if let Some(url) = safe_sec_url(&response.data.company.url) {
                        ui.hyperlink_to("SEC issuer page", url.as_str());
                    }
                });
                ui.label(
                    RichText::new(format!(
                        "Taxonomy: {} · Retrieved: {}",
                        response.data.taxonomy, response.data.observed_at
                    ))
                    .size(10.0)
                    .color(MUTED),
                );
            });

            let observation_count = response
                .data
                .metrics
                .iter()
                .map(|metric| metric.observations.len())
                .sum::<usize>();
            Self::section_card(ui, "Annual reported facts", |ui| {
                if observation_count == 0 {
                    ui.label(
                        RichText::new("No supported annual US-GAAP facts were returned for this issuer. This does not mean the company reported zero values.")
                            .size(12.0)
                            .color(MUTED),
                    );
                } else {
                    egui::Grid::new("gia_sec_annual_facts")
                        .striped(true)
                        .num_columns(7)
                        .show(ui, |ui| {
                            for heading in [
                                "METRIC",
                                "FISCAL PERIOD",
                                "REPORTED VALUE",
                                "UNIT",
                                "FORM",
                                "FILED",
                                "SOURCE",
                            ] {
                                ui.label(RichText::new(heading).size(9.0).strong().color(MUTED));
                            }
                            ui.end_row();

                            for metric in &response.data.metrics {
                                if metric.observations.is_empty() {
                                    ui.label(
                                        RichText::new(metric.label.as_str()).size(11.0).color(TEXT),
                                    );
                                    ui.label(RichText::new("Not reported").size(10.0).color(MUTED));
                                    ui.label("—");
                                    ui.label("—");
                                    ui.label("—");
                                    ui.label("—");
                                    ui.label("—");
                                    ui.end_row();
                                    continue;
                                }
                                for observation in &metric.observations {
                                    ui.label(
                                        RichText::new(metric.label.as_str())
                                            .size(11.0)
                                            .strong()
                                            .color(TEXT),
                                    );
                                    let period = observation
                                        .period_start
                                        .as_deref()
                                        .map(|start| {
                                            format!("{start} — {}", observation.period_end)
                                        })
                                        .unwrap_or_else(|| {
                                            format!("As of {}", observation.period_end)
                                        });
                                    ui.label(RichText::new(period).size(10.0).color(MUTED));
                                    ui.label(
                                        RichText::new(format_sec_number(&observation.value))
                                            .size(11.0)
                                            .strong()
                                            .color(TEXT),
                                    );
                                    ui.label(
                                        RichText::new(observation.unit.as_str())
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                    ui.label(
                                        RichText::new(observation.form.as_str())
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                    ui.label(
                                        RichText::new(observation.filed_at.as_str())
                                            .size(10.0)
                                            .color(MUTED),
                                    );
                                    if let Some(url) = safe_sec_url(&observation.filing_url) {
                                        ui.hyperlink_to("Open filing", url.as_str());
                                    } else {
                                        ui.label(
                                            RichText::new("Unavailable").size(10.0).color(MUTED),
                                        );
                                    }
                                    ui.end_row();
                                }
                            }
                        });
                }
                ui.add_space(8.0);
                ui.label(
                    RichText::new("Values retain the issuer's reported unit and period. The view covers selected annual 10-K, 10-K/A, 20-F, 20-F/A, 40-F and 40-F/A facts only; missing concepts remain unavailable.")
                        .size(10.0)
                        .color(MUTED),
                );
                if let Some(url) = safe_sec_url(&response.attribution.url) {
                    ui.hyperlink_to(
                        format!("Data attribution: {}", response.attribution.provider),
                        url.as_str(),
                    );
                }
            });
        }
    }

    fn render_settings(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "SYSTEM / CONNECTION",
            "Connection settings",
            "The native client reads current data from the separately hosted GIA API.",
        );

        Self::section_card(ui, "Backend address", |ui| {
            let backend_label = ui.label(
                RichText::new("Backend origin")
                    .size(12.0)
                    .strong()
                    .color(TEXT),
            );
            ui.add_space(6.0);
            ui.add(
                egui::TextEdit::singleline(&mut self.backend_draft)
                    .hint_text("https://your-gia-backend.example")
                    .desired_width(520.0),
            )
            .labelled_by(backend_label.id);
            ui.add_space(6.0);
            ui.label(
                RichText::new("Use HTTPS for remote servers. HTTP is accepted only for localhost development.")
                    .size(11.0)
                    .color(MUTED),
            );
        });

        ui.add_space(12.0);
        let mut save_clicked = false;
        let mut check_clicked = false;
        ui.horizontal(|ui| {
            save_clicked = ui
                .add(
                    egui::Button::new(RichText::new("Save address").strong().color(TEXT))
                        .fill(RED)
                        .stroke(Stroke::new(1.0, RED)),
                )
                .clicked();

            check_clicked = ui
                .add(
                    egui::Button::new(RichText::new("Test connection").color(TEXT))
                        .fill(SURFACE)
                        .stroke(Stroke::new(1.0, BORDER)),
                )
                .clicked();
        });

        if save_clicked {
            match normalize_backend_url(&self.backend_draft) {
                Ok(normalized) => match ApiClient::new(&normalized) {
                    Ok(api_client) => {
                        let previous_backend_url = self.config.backend_url.clone();
                        self.config.backend_url = normalized.clone();

                        match self.config.save() {
                            Ok(()) => {
                                if let Some(task) = self.health_abort.take() {
                                    task.abort();
                                }
                                if let Some(task) = self.games_abort.take() {
                                    task.abort();
                                }
                                if let Some(task) = self.platforms_abort.take() {
                                    task.abort();
                                }
                                if let Some(task) = self.organizations_abort.take() {
                                    task.abort();
                                }
                                if let Some(task) = self.profile_abort.take() {
                                    task.abort();
                                }
                                if let Some(task) = self.price_abort.take() {
                                    task.abort();
                                }

                                self.health_request_id = self.health_request_id.wrapping_add(1);
                                self.platforms_request_id =
                                    self.platforms_request_id.wrapping_add(1);
                                self.profile_request_id = self.profile_request_id.wrapping_add(1);
                                self.price_request_id = self.price_request_id.wrapping_add(1);
                                self.invalidate_sec_lookup();
                                self.invalidate_financial_requests();
                                self.financial_observations.clear();
                                self.financial_observations_pagination = None;
                                self.financial_observations_error = None;
                                self.market_securities.clear();
                                self.market_securities_pagination = None;
                                self.market_securities_error = None;
                                self.games_request_id = self.games_request_id.wrapping_add(1);
                                self.organizations_request_id =
                                    self.organizations_request_id.wrapping_add(1);
                                self.health_abort = None;
                                self.games_abort = None;
                                self.platforms_abort = None;
                                self.organizations_abort = None;
                                self.checking = false;
                                self.games_loading = false;
                                self.platforms_loading = false;
                                self.platforms.clear();
                                self.platforms_error = None;
                                self.games_status.clear();
                                self.games_platform.clear();
                                self.organizations_loading = false;
                                self.profile_loading = false;
                                self.profile_content = None;
                                self.profile_error = None;
                                self.active_profile_target = None;
                                self.profile_history.clear();
                                self.price_abort = None;
                                self.price_loading = false;
                                self.price_selected_games.clear();
                                self.price_response = None;
                                self.price_error = None;
                                self.price_notice = None;
                                self.api_client = Some(api_client);
                                self.backend_draft = normalized;
                                self.health = None;
                                self.health_latency_ms = None;
                                self.health_checked_at_unix_seconds = None;
                                self.health_error = None;
                                self.games.clear();
                                self.games_pagination = None;
                                self.games_error = None;
                                self.organizations.clear();
                                self.organizations_pagination = None;
                                self.organizations_error = None;
                                self.organizations_kind = None;
                                self.organizations_query.clear();
                                self.organizations_query_draft.clear();
                                self.organizations_country.clear();
                                self.organizations_country_draft.clear();
                                self.organizations_search_due = None;
                                self.games_search_due = None;
                                self.games_query.clear();
                                self.games_query_draft.clear();
                                self.error = None;
                                self.notice =
                                    Some("Backend address saved on this device.".to_owned());
                                self.start_health_check();
                            }
                            Err(message) => {
                                self.config.backend_url = previous_backend_url;
                                self.error = Some(message);
                                self.notice = None;
                            }
                        }
                    }
                    Err(message) => {
                        self.error = Some(message);
                        self.notice = None;
                    }
                },
                Err(message) => {
                    self.error = Some(message);
                    self.notice = None;
                }
            }
        }

        if check_clicked {
            self.start_health_check();
        }

        if let Some(message) = self.notice.as_deref() {
            ui.add_space(10.0);
            ui.label(RichText::new(message).size(12.0).color(GREEN));
        }
        if let Some(message) = self.error.as_deref() {
            ui.add_space(10.0);
            ui.label(RichText::new(message).size(12.0).color(RED));
        }

        ui.add_space(16.0);
        let diagnostics_report = connection_diagnostics_report(&ConnectionDiagnosticsSnapshot {
            backend_url: &self.config.backend_url,
            runtime_available: self.runtime.is_some(),
            checking: self.checking,
            health: self.health.as_ref(),
            latency_ms: self.health_latency_ms,
            checked_at_unix_seconds: self.health_checked_at_unix_seconds,
            error: self.health_error.as_deref(),
            captured_at_unix_seconds: SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap_or_default()
                .as_secs(),
        });
        let mut copy_diagnostics = false;
        Self::section_card(ui, "Connection diagnostics", |ui| {
            let (status, color) = self.connection_label();
            ui.horizontal(|ui| {
                ui.label(RichText::new("API status").size(12.0).color(MUTED));
                ui.label(RichText::new(status).size(12.0).strong().color(color));
            });

            ui.add_space(6.0);
            ui.label(
                RichText::new(format!(
                    "Backend: {}",
                    safe_diagnostic_backend_origin(&self.config.backend_url)
                        .unwrap_or_else(|| "Not configured".to_owned())
                ))
                .size(11.0)
                .color(MUTED),
            );
            ui.label(
                RichText::new(format!(
                    "Client runtime: {}",
                    if self.runtime.is_some() {
                        "available"
                    } else {
                        "unavailable"
                    }
                ))
                .size(11.0)
                .color(MUTED),
            );
            if let Some(latency) = self.health_latency_ms {
                ui.label(
                    RichText::new(format!("Last response time: {latency} ms"))
                        .size(11.0)
                        .color(MUTED),
                );
            }
            if let Some(checked_at) = self.health_checked_at_unix_seconds {
                ui.label(
                    RichText::new(format!(
                        "Last checked (UTC): {}",
                        format_utc_timestamp(checked_at)
                    ))
                    .size(11.0)
                    .color(MUTED),
                );
            }

            if let Some(health) = self.health.as_ref() {
                ui.add_space(8.0);
                ui.label(
                    RichText::new(format!("Database: {}", health.database.status))
                        .size(12.0)
                        .color(TEXT),
                );
                if let Some(version) = health.database.postgres_version.as_deref() {
                    ui.label(
                        RichText::new(format!("PostgreSQL: {version}"))
                            .size(11.0)
                            .color(MUTED),
                    );
                }
                if let Some(version) = health.database.postgis_version.as_deref() {
                    ui.label(
                        RichText::new(format!("PostGIS: {version}"))
                            .size(11.0)
                            .color(MUTED),
                    );
                }
                ui.label(
                    RichText::new(format!(
                        "GG.deals: {}",
                        if health.providers.gg_deals.configured {
                            "configured"
                        } else {
                            "not configured"
                        }
                    ))
                    .size(11.0)
                    .color(MUTED),
                );
                ui.label(
                    RichText::new(format!(
                        "SEC EDGAR: {}",
                        if health.providers.sec_edgar.configured {
                            "configured"
                        } else {
                            "not configured"
                        }
                    ))
                    .size(11.0)
                    .color(MUTED),
                );
            } else {
                ui.label(
                    RichText::new("No successful health response is available.")
                        .size(11.0)
                        .color(MUTED),
                );
            }

            if let Some(message) = self.health_error.as_deref() {
                ui.add_space(6.0);
                ui.label(RichText::new(message).size(11.0).color(RED));
            }
            ui.add_space(8.0);
            copy_diagnostics = ui
                .add(
                    egui::Button::new("Copy diagnostic report")
                        .fill(SURFACE)
                        .stroke(Stroke::new(1.0, BORDER)),
                )
                .clicked();
            ui.label(
                RichText::new("The report excludes credentials, URL paths and query parameters.")
                    .size(10.0)
                    .color(MUTED),
            );
        });
        if copy_diagnostics {
            ui.ctx().copy_text(diagnostics_report);
            self.notice = Some("Redacted connection diagnostics copied.".to_owned());
            self.error = None;
        }

        ui.add_space(12.0);
        Self::section_card(ui, "Data and privacy boundary", |ui| {
            ui.label(
                RichText::new("The desktop client stores the backend address in this user account's application settings. Provider API keys and database credentials stay on the backend; the native client does not connect directly to PostgreSQL.")
                    .size(12.0)
                    .color(MUTED),
            );
            ui.add_space(6.0);
            ui.label(
                RichText::new("The GitHub Pages website remains static and is not used as the desktop application's data source.")
                    .size(12.0)
                    .color(MUTED),
            );
        });
    }
}

impl eframe::App for AtlasApp {
    fn ui(&mut self, ui: &mut Ui, _frame: &mut eframe::Frame) {
        self.poll_api_results();
        self.render_sidebar(ui);
        self.render_topbar(ui);
        if !matches!(self.active_view, View::Games | View::Prices) {
            self.games_search_due = None;
        }
        if !matches!(self.active_view, View::Developers | View::Publishers) {
            self.organizations_search_due = None;
        }

        egui::CentralPanel::default()
            .frame(egui::Frame::new().fill(BACKGROUND).inner_margin(24.0))
            .show(ui, |ui| {
                egui::ScrollArea::vertical()
                    .auto_shrink([false, false])
                    .show(ui, |ui| match self.active_view {
                        View::Overview => self.render_overview(ui),
                        View::Games => self.render_games(ui),
                        View::Developers => {
                            self.render_organizations(ui, OrganizationKind::Developer)
                        }
                        View::Publishers => {
                            self.render_organizations(ui, OrganizationKind::Publisher)
                        }
                        View::Saved => self.render_saved(ui),
                        View::Prices => self.render_prices(ui),
                        View::Financials => self.render_financials(ui),
                        View::Profile => self.render_profile(ui),
                        View::Settings => self.render_settings(ui),
                    });
            });

        let search_deadline = match self.active_view {
            View::Games | View::Prices => self.games_search_due,
            View::Developers | View::Publishers => self.organizations_search_due,
            _ => None,
        };
        if let Some(delay) = search_repaint_delay(search_deadline, Instant::now()) {
            ui.ctx().request_repaint_after(delay);
        }

        if self.checking
            || self.games_loading
            || self.organizations_loading
            || self.profile_loading
            || self.price_loading
            || self.sec_loading
            || self.financial_observations_loading
            || self.market_securities_loading
            || self.financial_export_loading
        {
            ui.ctx().request_repaint_after(Duration::from_millis(100));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{    use super::{
        AtlasApp, ConnectionDiagnosticsSnapshot, FinancialSection, MAX_PROFILE_HISTORY,
        OrganizationKind, ProfileTarget, SelectedPriceGame, UiMessage, View,
        connection_diagnostics_report, csv_cell, diagnostic_error_code, financial_observations_csv,
        format_financial_observation_value, format_utc_timestamp, is_search_debounce_ready,
        market_securities_csv, profile_target_label, push_profile_history,
        safe_diagnostic_backend_origin, safe_external_url, safe_gg_deals_url, safe_sec_url,
        saved_record_kind_for_organization_roles, search_repaint_delay,
    };
    use crate::api::{
        DatabaseHealth, FinancialObservationItem, HealthResponse, MarketSecurityItem,
        ProviderHealth, ProviderStatus,
    };
    use crate::config::AppConfig;
    use eframe::egui::{Key, accesskit::Role};
    use egui_kittest::{Harness, kittest::Queryable};
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::time::{Duration, Instant};
    use tokio::runtime::{Builder, Runtime};
    use tokio::task::{AbortHandle, JoinHandle};

    struct TaskDropProbe(Arc<AtomicBool>);

    impl Drop for TaskDropProbe {
        fn drop(&mut self) {
            self.0.store(true, Ordering::SeqCst);
        }
    }

    fn spawn_pending_task(runtime: &Runtime) -> (AbortHandle, JoinHandle<()>, Arc<AtomicBool>) {
        let dropped = Arc::new(AtomicBool::new(false));
        let task_dropped = Arc::clone(&dropped);
        let (started_sender, started_receiver) = std::sync::mpsc::channel();

        let task = runtime.spawn(async move {
            let _probe = TaskDropProbe(task_dropped);
            started_sender
                .send(())
                .expect("test should still be waiting for task startup");
            std::future::pending::<()>().await;
        });

        started_receiver
            .recv_timeout(Duration::from_secs(2))
            .expect("pending test task should start before navigation");

        (task.abort_handle(), task, dropped)
    }

    fn assert_task_was_cancelled(runtime: &Runtime, task: JoinHandle<()>, dropped: &AtomicBool) {
        let error = runtime
            .block_on(task)
            .expect_err("navigation should abort the pending task");
        assert!(error.is_cancelled(), "the task should end as cancelled");
        assert!(
            dropped.load(Ordering::SeqCst),
            "aborting the task should drop its in-flight future"
        );
    }

    #[test]
    fn every_native_view_has_named_accessible_widgets() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });

        let views = [
            View::Overview,
            View::Games,
            View::Developers,
            View::Publishers,
            View::Saved,
            View::Prices,
            View::Financials,
            View::Settings,
            View::Profile,
        ];

        for view in views {
            harness.state_mut().active_view = view;
            harness.run();
            let unnamed = harness.unnamed_widgets();
            assert!(
                unnamed.is_empty(),
                "The {view:?} screen contains unnamed accessible widgets: {unnamed:?}"
            );
        }
    }

    #[test]
    fn financial_tabs_expose_named_accessible_widgets() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.state_mut().active_view = View::Financials;

        for section in [
            FinancialSection::SecEdgar,
            FinancialSection::Observations,
            FinancialSection::Securities,
        ] {
            harness.state_mut().financial_section = section;
            harness.run();
            let unnamed = harness.unnamed_widgets();
            assert!(
                unnamed.is_empty(),
                "The {section:?} financial tab contains unnamed accessible widgets: {unnamed:?}"
            );
        }
    }

    #[test]
    fn financial_observation_values_preserve_units_ranges_and_disclosed_state() {
        let mut item = FinancialObservationItem {
            value_numeric: Some("1250000.2500".to_owned()),
            value_unit: "USD".to_owned(),
            currency_code: Some("USD".to_owned()),
            ..FinancialObservationItem::default()
        };
        assert_eq!(
            format_financial_observation_value(&item),
            "USD 1250000.2500"
        );

        item.value_numeric = None;
        item.range_min = Some("100".to_owned());
        item.range_max = Some("250".to_owned());
        assert_eq!(format_financial_observation_value(&item), "USD 100 — 250");

        item.range_min = None;
        item.range_max = None;
        item.measurement_kind = "not_disclosed".to_owned();
        assert_eq!(format_financial_observation_value(&item), "Not disclosed");
    }

    #[test]
    fn debounced_search_waits_until_the_full_idle_window_has_elapsed() {
        let start = Instant::now();
        let due = start + Duration::from_millis(350);

        assert!(!is_search_debounce_ready(None, due));
        assert!(!is_search_debounce_ready(Some(due), start));
        assert!(!is_search_debounce_ready(
            Some(due),
            due - Duration::from_nanos(1)
        ));
        assert!(is_search_debounce_ready(Some(due), due));
        assert!(is_search_debounce_ready(
            Some(due),
            due + Duration::from_secs(1)
        ));
    }

    #[test]
    fn search_debounce_schedules_one_repaint_at_the_remaining_deadline() {
        let start = Instant::now();
        let due = start + Duration::from_millis(350);

        assert_eq!(search_repaint_delay(None, start), None);
        assert_eq!(
            search_repaint_delay(Some(due), start),
            Some(Duration::from_millis(350))
        );
        assert_eq!(
            search_repaint_delay(Some(due), start + Duration::from_millis(250)),
            Some(Duration::from_millis(100))
        );
        assert_eq!(search_repaint_delay(Some(due), due), Some(Duration::ZERO));
        assert_eq!(
            search_repaint_delay(Some(due), due + Duration::from_millis(1)),
            None
        );
    }

    #[test]
    fn sec_filing_links_are_restricted_to_https_sec_hosts() {
        assert!(safe_sec_url("https://www.sec.gov/Archives/edgar/data/1/filing.htm").is_some());
        assert!(safe_sec_url("https://sec.gov/edgar/browse/").is_some());
        assert!(safe_sec_url("http://www.sec.gov/filing").is_none());
        assert!(safe_sec_url("https://sec.gov.evil.example/filing").is_none());
        assert!(safe_sec_url("https://user:pass@www.sec.gov/filing").is_none());
        assert!(safe_sec_url("https://example.org/filing").is_none());
    }

    #[test]
    fn csv_export_quotes_cells_and_neutralizes_formula_prefixes() {
        assert_eq!(csv_cell("Example, Game"), r#""Example, Game""#);
        assert_eq!(csv_cell("  =1+1"), r#""'  =1+1""#);
        assert_eq!(csv_cell("\u{feff}=1+1"), "\"'\u{feff}=1+1\"");
        assert_eq!(csv_cell("+SUM(A1:A2)"), r#""'+SUM(A1:A2)""#);
        assert_eq!(csv_cell("-1+1"), r#""'-1+1""#);
        assert_eq!(csv_cell("@SUM(A1)"), r#""'@SUM(A1)""#);
        assert_eq!(csv_cell("Name \"Quoted\""), r#""Name ""Quoted""""#);
        assert_eq!(csv_cell("Line one\nLine two"), r#""Line one Line two""#);
    }

    #[test]
    fn financial_observation_csv_preserves_exact_values_and_source_fields() {
        let records = [FinancialObservationItem {
            id: "observation-001".to_owned(),
            entity_name: "=HYPERLINK(\"https://example.invalid\")".to_owned(),
            entity_kind: "organization_unit".to_owned(),
            metric_key: "annual_revenue".to_owned(),
            measurement_kind: "estimate".to_owned(),
            value_numeric: Some("1234567.8900".to_owned()),
            range_min: None,
            range_max: None,
            value_unit: "USD".to_owned(),
            currency_code: Some("USD".to_owned()),
            period_start: Some("2025-01-01".to_owned()),
            period_end: Some("2025-12-31".to_owned()),
            reported_at: Some("2026-03-01T10:00:00.000Z".to_owned()),
            methodology_note: Some("Company filing; estimate.".to_owned()),
            source_name: "Annual report".to_owned(),
            source_url: Some("https://example.org/report".to_owned()),
        }];

        let csv = financial_observations_csv(&records);
        assert!(csv.starts_with("\u{feff}id,entity_name,entity_kind,metric_key"));
        assert!(csv.contains("\"'=HYPERLINK"));
        assert!(csv.contains("\"1234567.8900\""));
        assert!(csv.contains("\"Company filing; estimate.\""));
        assert!(csv.contains("\"https://example.org/report\""));
        assert!(csv.ends_with("\r\n"));
    }

    #[test]
    fn listed_securities_csv_keeps_listing_and_quote_sources_in_separate_columns() {
        let records = [MarketSecurityItem {
            id: "security-001".to_owned(),
            legal_name: "Example Interactive plc".to_owned(),
            ticker: "EXI".to_owned(),
            exchange_name: "London Stock Exchange".to_owned(),
            mic_code: Some("XLON".to_owned()),
            currency_code: "GBP".to_owned(),
            listing_status: "active".to_owned(),
            observed_value: Some("123.4500".to_owned()),
            observation_kind: Some("delayed_quote".to_owned()),
            observation_currency: Some("GBP".to_owned()),
            feed_timing: Some("delayed".to_owned()),
            observed_at: Some("2026-12-31T16:30:00.000Z".to_owned()),
            listing_source_name: "Issuer annual report".to_owned(),
            listing_source_url: Some("https://example.org/listing".to_owned()),
            source_name: Some("Exchange feed".to_owned()),
            source_url: Some("https://example.org/quote".to_owned()),
        }];

        let csv = market_securities_csv(&records);
        assert!(csv.starts_with("\u{feff}id,legal_name,ticker,exchange_name"));
        assert!(csv.contains("\"Issuer annual report\""));
        assert!(csv.contains("\"https://example.org/listing\""));
        assert!(csv.contains("\"Exchange feed\""));
        assert!(csv.contains("\"https://example.org/quote\""));
        assert!(csv.contains("\"123.4500\""));
        assert!(csv.ends_with("\r\n"));
    }

    #[test]
    fn diagnostic_backend_origin_removes_userinfo_paths_queries_and_fragments() {
        assert_eq!(
            safe_diagnostic_backend_origin(
                "https://diagnostic-user:super-secret@example.org:8443/private/path?token=hidden#section"
            )
            .as_deref(),
            Some("https://example.org:8443")
        );
        assert_eq!(
            safe_diagnostic_backend_origin("http://127.0.0.1:4310/api/desktop/health").as_deref(),
            Some("http://127.0.0.1:4310")
        );
        assert!(safe_diagnostic_backend_origin("javascript:alert(1)").is_none());
        assert!(safe_diagnostic_backend_origin("file:///C:/private").is_none());
    }

    #[test]
    fn diagnostic_utc_timestamp_handles_epoch_day_boundaries_and_maximum_date() {
        assert_eq!(format_utc_timestamp(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_utc_timestamp(86_400), "1970-01-02T00:00:00Z");
        assert_eq!(
            format_utc_timestamp(253_402_300_799),
            "9999-12-31T23:59:59Z"
        );
        assert_eq!(format_utc_timestamp(u64::MAX), "9999-12-31T23:59:59Z");
    }

    #[test]
    fn diagnostic_error_classification_never_copies_raw_error_text() {
        assert_eq!(
            diagnostic_error_code(Some("The backend did not respond within 12 seconds.")),
            "timeout"
        );
        assert_eq!(
            diagnostic_error_code(Some("The backend attempted to redirect this request.")),
            "redirect_blocked"
        );
        assert_eq!(
            diagnostic_error_code(Some("Could not reach the backend. Check TLS certificate.")),
            "network_or_tls_failure"
        );
        assert_eq!(diagnostic_error_code(None), "none");
    }

    #[test]
    fn diagnostic_report_redacts_backend_secrets_and_includes_operational_state() {
        let health = HealthResponse {
            status: "degraded".to_owned(),
            application: "gia-api".to_owned(),
            database: DatabaseHealth {
                status: "degraded".to_owned(),
                postgres_version: Some("16.3".to_owned()),
                postgis_version: Some("3.4.2".to_owned()),
            },
            providers: ProviderHealth {
                gg_deals: ProviderStatus { configured: true },
                sec_edgar: ProviderStatus { configured: false },
            },
        };
        let report = connection_diagnostics_report(&ConnectionDiagnosticsSnapshot {
            backend_url: "https://diagnostic-user:super-secret@example.org:8443/private?token=hidden",
            runtime_available: true,
            checking: false,
            health: Some(&health),
            latency_ms: Some(145),
            checked_at_unix_seconds: Some(86_400),
            error: Some("request failed with opaque secret data"),
            captured_at_unix_seconds: 172_800,
        });

        assert!(report.contains("Backend origin: https://example.org:8443"));
        assert!(report.contains("Client runtime: available"));
        assert!(report.contains("API status: degraded"));
        assert!(report.contains("Last health-check latency: 145 ms"));
        assert!(report.contains("Last health-check time (UTC): 1970-01-02T00:00:00Z"));
        assert!(report.contains("PostgreSQL version: 16.3"));
        assert!(report.contains("PostGIS version: 3.4.2"));
        assert!(report.contains("GG.deals provider configured: yes"));
        assert!(report.contains("SEC EDGAR provider configured: no"));
        assert!(report.contains("Last error category: request_failed"));
        for secret in [
            "diagnostic-user",
            "super-secret",
            "/private",
            "token=hidden",
            "opaque secret data",
        ] {
            assert!(!report.contains(secret), "report leaked {secret}");
        }
    }

    #[test]
    fn gg_deals_links_are_limited_to_the_attributed_provider() {
        assert!(safe_gg_deals_url("https://gg.deals/game/example/").is_some());
        assert!(safe_gg_deals_url("https://www.gg.deals/game/example/").is_some());
        assert!(safe_gg_deals_url("http://gg.deals/game/example/").is_none());
        assert!(safe_gg_deals_url("https://example.org/").is_none());
        assert!(safe_gg_deals_url("https://gg.deals.example.org/").is_none());
    }

    #[test]
    fn general_organization_saved_kind_requires_a_supported_role() {
        assert_eq!(
            saved_record_kind_for_organization_roles(&["publisher".to_owned()]),
            Some(crate::saved::SavedRecordKind::Publisher)
        );
        assert_eq!(
            saved_record_kind_for_organization_roles(&["developer".to_owned()]),
            Some(crate::saved::SavedRecordKind::Developer)
        );
        assert_eq!(
            saved_record_kind_for_organization_roles(&["holding_company".to_owned()]),
            None
        );
    }

    #[test]
    fn profile_navigation_history_is_bounded_and_does_not_duplicate_self_links() {
        let game = ProfileTarget::Game {
            identifier: "game-one".to_owned(),
            label: "Game One".to_owned(),
        };
        let publisher = ProfileTarget::Organization {
            identifier: "publisher-one".to_owned(),
            label: "Publisher One".to_owned(),
            kind: OrganizationKind::Publisher,
        };
        let organization = ProfileTarget::Organization {
            identifier: "studio-one".to_owned(),
            label: "Studio One".to_owned(),
            kind: OrganizationKind::Developer,
        };
        let organization_link = ProfileTarget::OrganizationAny {
            identifier: "STUDIO-ONE".to_owned(),
            label: "Studio One from related record".to_owned(),
        };
        let mut history = Vec::new();

        push_profile_history(&mut history, &game, &game);
        push_profile_history(&mut history, &organization, &organization_link);
        assert!(history.is_empty());

        push_profile_history(&mut history, &game, &publisher);
        assert_eq!(history, vec![game.clone()]);
        assert_eq!(profile_target_label(&history[0]), "Game One");

        let mut current = publisher.clone();
        for index in 0..(MAX_PROFILE_HISTORY + 5) {
            let next = ProfileTarget::Game {
                identifier: format!("game-{index}"),
                label: format!("Game {index}"),
            };
            push_profile_history(&mut history, &current, &next);
            current = next;
        }

        assert_eq!(history.len(), MAX_PROFILE_HISTORY);
        assert_eq!(profile_target_label(&history[0]), "Game 4");
        assert_eq!(history.last().map(profile_target_label), Some("Game 23"));
    }

    #[test]
    fn profile_navigation_back_restores_previous_target_then_original_view() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        let game = ProfileTarget::Game {
            identifier: "game-one".to_owned(),
            label: "Game One".to_owned(),
        };
        let organization = ProfileTarget::OrganizationAny {
            identifier: "studio-one".to_owned(),
            label: "Studio One".to_owned(),
        };

        let app = harness.state_mut();
        app.open_profile(game.clone(), View::Games);
        assert_eq!(app.active_view, View::Profile);
        assert_eq!(app.active_profile_target, Some(game.clone()));
        assert_eq!(app.profile_return_view, View::Games);
        assert!(app.profile_history.is_empty());

        app.open_profile(organization.clone(), View::Games);
        assert_eq!(app.active_profile_target, Some(organization.clone()));
        assert_eq!(app.profile_history, vec![game.clone()]);

        app.open_profile(
            ProfileTarget::Organization {
                identifier: "STUDIO-ONE".to_owned(),
                label: "A different organization label".to_owned(),
                kind: OrganizationKind::Publisher,
            },
            View::Games,
        );
        assert_eq!(app.active_profile_target, Some(organization));
        assert_eq!(app.profile_history, vec![game.clone()]);

        app.leave_profile();
        assert_eq!(app.active_view, View::Profile);
        assert_eq!(app.active_profile_target, Some(game));
        assert!(app.profile_history.is_empty());

        app.leave_profile();
        assert_eq!(app.active_view, View::Games);
        assert!(app.active_profile_target.is_none());
        assert_eq!(app.profile_return_view, View::Games);
    }

    #[test]
    fn rendered_profile_back_button_returns_to_the_originating_directory() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        {
            let app = harness.state_mut();
            app.active_view = View::Profile;
            app.profile_return_view = View::Games;
            app.active_profile_target = Some(ProfileTarget::Game {
                identifier: "game-one".to_owned(),
                label: "Game One".to_owned(),
            });
        }

        harness.run();
        harness.get_by_label("Back to games").click();
        harness.run();

        let app = harness.state_mut();
        assert_eq!(app.active_view, View::Games);
        assert!(app.active_profile_target.is_none());
        assert!(app.profile_history.is_empty());
    }

    #[test]
    fn opening_game_profile_cancels_catalogue_request_and_reloads_when_returning() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (abort, task, dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        {
            let app = harness.state_mut();
            app.active_view = View::Games;
            app.games_request_id = 41;
            app.games_abort = Some(abort);
            app.games_loading = true;
        }

        harness.run();
        harness.state_mut().open_profile(
            ProfileTarget::Game {
                identifier: "game-one".to_owned(),
                label: "Game One".to_owned(),
            },
            View::Games,
        );
        harness.run();

        assert!(
            harness
                .state_mut()
                .ui_sender
                .send(UiMessage::Games {
                    request_id: 41,
                    result: Err("stale games failure".to_owned()),
                })
                .is_ok()
        );
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Profile);
            assert_eq!(app.games_request_id, 42);
            assert!(!app.games_loading);
            assert!(app.games_abort.is_none());
            assert!(app.games_error.is_none());
            assert_eq!(app.profile_return_view, View::Games);
        }
        assert_task_was_cancelled(&runtime, task, &dropped);

        harness.state_mut().leave_profile();
        harness.run();

        let app = harness.state_mut();
        assert_eq!(app.active_view, View::Games);
        assert!(app.active_profile_target.is_none());
        assert!(
            app.games_error.is_some(),
            "returning without a backend should show the catalogue recovery state"
        );
        assert!(!app.games_loading);
    }

    #[test]
    fn opening_organization_profile_cancels_directory_request_and_reloads_when_returning() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (abort, task, dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        {
            let app = harness.state_mut();
            app.active_view = View::Developers;
            app.organizations_kind = Some(OrganizationKind::Developer);
            app.organizations_request_id = 9;
            app.organizations_abort = Some(abort);
            app.organizations_loading = true;
        }

        harness.run();
        harness.state_mut().open_profile(
            ProfileTarget::Organization {
                identifier: "studio-one".to_owned(),
                label: "Studio One".to_owned(),
                kind: OrganizationKind::Developer,
            },
            View::Developers,
        );
        harness.run();

        assert!(
            harness
                .state_mut()
                .ui_sender
                .send(UiMessage::Organizations {
                    request_id: 9,
                    result: Err("stale organization failure".to_owned()),
                })
                .is_ok()
        );
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Profile);
            assert_eq!(app.organizations_request_id, 10);
            assert!(!app.organizations_loading);
            assert!(app.organizations_abort.is_none());
            assert!(app.organizations_error.is_none());
            assert_eq!(app.profile_return_view, View::Developers);
        }
        assert_task_was_cancelled(&runtime, task, &dropped);

        harness.state_mut().leave_profile();
        harness.run();

        let app = harness.state_mut();
        assert_eq!(app.active_view, View::Developers);
        assert!(app.active_profile_target.is_none());
        assert!(
            app.organizations_error.is_some(),
            "returning without a backend should show the directory recovery state"
        );
        assert!(!app.organizations_loading);
    }

    #[test]
    fn leaving_games_aborts_pending_catalogue_request_and_invalidates_its_response() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (abort, task, dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        {
            let app = harness.state_mut();
            app.active_view = View::Games;
            app.games_request_id = 41;
            app.games_abort = Some(abort);
            app.games_loading = true;
        }

        harness.run();
        harness
            .get_by_role_and_label(Role::Button, "08     Connection settings")
            .click();
        harness.run();
        assert!(
            harness
                .state_mut()
                .ui_sender
                .send(UiMessage::Games {
                    request_id: 41,
                    result: Err("stale games failure".to_owned()),
                })
                .is_ok()
        );
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Settings);
            assert_eq!(app.games_request_id, 42);
            assert!(!app.games_loading);
            assert!(app.games_abort.is_none());
            assert!(app.games.is_empty());
            assert!(app.games_pagination.is_none());
            assert!(
                app.games_error.is_none(),
                "a queued response from the cancelled request must be ignored"
            );
        }
        assert_task_was_cancelled(&runtime, task, &dropped);
    }

    #[test]
    fn leaving_organization_directory_aborts_pending_request_and_invalidates_its_response() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (abort, task, dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        {
            let app = harness.state_mut();
            app.active_view = View::Developers;
            app.organizations_kind = Some(OrganizationKind::Developer);
            app.organizations_request_id = 9;
            app.organizations_abort = Some(abort);
            app.organizations_loading = true;
        }

        harness.run();
        harness
            .get_by_role_and_label(Role::Button, "08     Connection settings")
            .click();
        harness.run();
        assert!(
            harness
                .state_mut()
                .ui_sender
                .send(UiMessage::Organizations {
                    request_id: 9,
                    result: Err("stale organization failure".to_owned()),
                })
                .is_ok()
        );
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Settings);
            assert_eq!(app.organizations_request_id, 10);
            assert!(!app.organizations_loading);
            assert!(app.organizations_abort.is_none());
            assert!(app.organizations.is_empty());
            assert!(app.organizations_pagination.is_none());
            assert!(
                app.organizations_error.is_none(),
                "a queued response from the cancelled request must be ignored"
            );
        }
        assert_task_was_cancelled(&runtime, task, &dropped);
    }

    #[test]
    fn leaving_price_intelligence_aborts_pending_comparison_without_losing_selection() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (abort, task, dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        {
            let app = harness.state_mut();
            app.active_view = View::Prices;
            app.price_request_id = 3;
            app.price_abort = Some(abort);
            app.price_loading = true;
            app.price_selected_games = vec![SelectedPriceGame {
                id: "game-one".to_owned(),
                title: "Game One".to_owned(),
            }];
        }

        harness.run();
        harness
            .get_by_role_and_label(Role::Button, "08     Connection settings")
            .click();
        harness.run();
        assert!(
            harness
                .state_mut()
                .ui_sender
                .send(UiMessage::Prices {
                    request_id: 3,
                    result: Err("stale price failure".to_owned()),
                })
                .is_ok()
        );
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Settings);
            assert_eq!(app.price_request_id, 4);
            assert!(!app.price_loading);
            assert!(app.price_abort.is_none());
            assert_eq!(app.price_selected_games.len(), 1);
            assert_eq!(app.price_selected_games[0].id, "game-one");
            assert!(app.price_error.is_none());
        }
        assert_task_was_cancelled(&runtime, task, &dropped);
    }

    #[test]
    fn leaving_financial_data_aborts_sec_and_database_requests() {
        let runtime = Builder::new_multi_thread()
            .worker_threads(1)
            .enable_all()
            .build()
            .expect("test runtime should build");
        let (sec_abort, sec_task, sec_dropped) = spawn_pending_task(&runtime);
        let (observations_abort, observations_task, observations_dropped) =
            spawn_pending_task(&runtime);
        let (securities_abort, securities_task, securities_dropped) = spawn_pending_task(&runtime);
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        {
            let app = harness.state_mut();
            app.active_view = View::Financials;
            app.sec_request_id = 5;
            app.sec_abort = Some(sec_abort);
            app.sec_loading = true;
            app.financial_observations_request_id = 7;
            app.financial_observations_abort = Some(observations_abort);
            app.financial_observations_loading = true;
            app.market_securities_request_id = 11;
            app.market_securities_abort = Some(securities_abort);
            app.market_securities_loading = true;
        }

        harness.run();
        harness
            .get_by_role_and_label(Role::Button, "08     Connection settings")
            .click();
        harness.run();
        {
            let sender = harness.state_mut().ui_sender.clone();
            assert!(
                sender
                    .send(UiMessage::SecFinancials {
                        request_id: 5,
                        result: Err("stale SEC failure".to_owned()),
                    })
                    .is_ok()
            );
            assert!(
                sender
                    .send(UiMessage::FinancialObservations {
                        request_id: 7,
                        result: Err("stale observations failure".to_owned()),
                    })
                    .is_ok()
            );
            assert!(
                sender
                    .send(UiMessage::MarketSecurities {
                        request_id: 11,
                        result: Err("stale securities failure".to_owned()),
                    })
                    .is_ok()
            );
        }
        harness.run();

        {
            let app = harness.state_mut();
            assert_eq!(app.active_view, View::Settings);
            assert_eq!(app.sec_request_id, 6);
            assert!(!app.sec_loading);
            assert!(app.sec_abort.is_none());
            assert!(app.sec_error.is_none());
            assert_eq!(app.financial_observations_request_id, 8);
            assert!(!app.financial_observations_loading);
            assert!(app.financial_observations_abort.is_none());
            assert!(app.financial_observations_error.is_none());
            assert_eq!(app.market_securities_request_id, 12);
            assert!(!app.market_securities_loading);
            assert!(app.market_securities_abort.is_none());
            assert!(app.market_securities_error.is_none());
        }

        assert_task_was_cancelled(&runtime, sec_task, &sec_dropped);
        assert_task_was_cancelled(&runtime, observations_task, &observations_dropped);
        assert_task_was_cancelled(&runtime, securities_task, &securities_dropped);
    }

    #[test]
    fn rendered_sidebar_navigation_reaches_every_workspace_view_with_tab_and_enter() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        // Keep the full sidebar visible at the app's documented minimum viewport.
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        harness.run();

        let navigation = [
            ("01     Overview", View::Overview),
            ("02     Games", View::Games),
            ("03     Developers", View::Developers),
            ("04     Publishers", View::Publishers),
            ("05     Saved records", View::Saved),
            ("06     Price intelligence", View::Prices),
            ("07     Financial data", View::Financials),
            ("08     Connection settings", View::Settings),
        ];

        harness
            .get_by_role_and_label(Role::Button, navigation[0].0)
            .focus();
        harness.run();

        for (index, (label, view)) in navigation.iter().copied().enumerate() {
            if index > 0 {
                harness.key_press(Key::Tab);
                harness.run();
            }

            assert!(
                harness
                    .get_by_role_and_label(Role::Button, label)
                    .is_focused(),
                "Keyboard focus should reach sidebar item {label} in navigation order"
            );

            harness.key_press(Key::Enter);
            harness.run();

            assert_eq!(
                harness.state_mut().active_view,
                view,
                "Enter should activate sidebar item {label}"
            );
        }
    }

    #[test]
    fn rendered_games_search_submits_with_tab_and_enter() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        // Match the native app's documented minimum viewport so the search controls remain clickable.
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        harness.state_mut().active_view = View::Games;

        harness.run();
        harness.get_by_role(Role::TextInput).focus();
        harness.run();
        harness
            .get_by_role(Role::TextInput)
            .type_text("Stellar Frontier");
        harness.run();

        assert_eq!(
            harness.get_by_role(Role::TextInput).value().as_deref(),
            Some("Stellar Frontier")
        );

        harness.key_press(Key::Tab);
        harness.run();
        assert!(
            harness
                .get_by_role_and_label(Role::Button, "Search")
                .is_focused(),
            "Tab should move focus from the games search input to the Search button"
        );

        harness.key_press(Key::Enter);
        harness.run();

        let app = harness.state_mut();
        assert_eq!(app.games_query, "Stellar Frontier");
        assert_eq!(app.games_query_draft, "Stellar Frontier");
        assert_eq!(
            app.games_error.as_deref(),
            Some("Configure the GIA backend to load the live games catalogue.")
        );
        assert!(!app.games_loading);
        assert!(app.games_search_due.is_none());
    }

    #[test]
    fn rendered_games_search_submits_when_enter_is_pressed_in_the_input() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        // Match the native app's documented minimum viewport so the search controls remain clickable.
        harness.set_size(eframe::egui::vec2(1120.0, 720.0));
        harness.state_mut().active_view = View::Games;

        harness.run();
        harness.get_by_role(Role::TextInput).focus();
        harness.run();
        harness
            .get_by_role(Role::TextInput)
            .type_text("Stellar Frontier");
        harness.run();
        harness.key_press(Key::Enter);
        harness.run();

        let app = harness.state_mut();
        assert_eq!(app.games_query, "Stellar Frontier");
        assert_eq!(app.games_query_draft, "Stellar Frontier");
        assert_eq!(
            app.games_error.as_deref(),
            Some("Configure the GIA backend to load the live games catalogue.")
        );
        assert!(!app.games_loading);
        assert!(app.games_search_due.is_none());
    }

    #[test]
    fn rendered_games_retry_action_recovers_to_missing_backend_guidance() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        {
            let app = harness.state_mut();
            app.active_view = View::Games;
            app.games_error = Some("The previous network request timed out.".to_owned());
        }

        harness.run();
        harness.get_by_label("Retry request").click();
        harness.run();

        let app = harness.state_mut();
        assert_eq!(
            app.games_error.as_deref(),
            Some("Configure the GIA backend to load the live games catalogue.")
        );
        assert!(!app.games_loading);
        assert!(app.games_abort.is_none());
    }

    #[test]
    fn rendered_settings_reject_remote_http_without_changing_backend_config() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        {
            let app = harness.state_mut();
            app.active_view = View::Settings;
            app.backend_draft = "http://example.org".to_owned();
        }

        harness.run();
        harness.get_by_label("Save address").click();
        harness.run();

        let app = harness.state_mut();
        assert!(app.config.backend_url.is_empty());
        assert!(app.api_client.is_none());
        assert_eq!(
            app.error.as_deref(),
            Some("Use HTTPS for remote backends. HTTP is allowed only for localhost.")
        );
        assert!(app.notice.is_none());
    }

    #[test]
    fn rendered_settings_test_connection_explains_unconfigured_backend() {
        let mut harness = Harness::new_eframe(|creation_context| {
            AtlasApp::new(creation_context, AppConfig::default(), None)
        });
        harness.state_mut().active_view = View::Settings;

        harness.run();
        harness.get_by_label("Test connection").click();
        harness.run();

        let app = harness.state_mut();
        let expected = "Configure a valid backend address before testing the connection.";
        assert_eq!(app.health_error.as_deref(), Some(expected));
        assert_eq!(app.error.as_deref(), Some(expected));
        assert!(!app.checking);
        assert!(app.health_abort.is_none());
    }

    #[test]
    fn only_http_and_https_external_links_are_openable() {
        assert!(safe_external_url("https://example.org/source").is_some());
        assert!(safe_external_url("http://example.org/source").is_some());
        assert!(safe_external_url("javascript:alert(1)").is_none());
        assert!(safe_external_url("file:///C:/Windows/win.ini").is_none());
        assert!(safe_external_url("ftp://example.org/file").is_none());
        assert!(safe_external_url("https://user:pass@example.org/").is_none());
    }
}
