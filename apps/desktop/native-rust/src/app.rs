use crate::api::{
    ApiClient, CataloguePage, GameDirectoryItem, HealthResponse, OrganizationDirectoryItem,
    OrganizationKind, Pagination, normalize_backend_url,
};
use crate::config::AppConfig;
use eframe::egui::{self, Align, Color32, RichText, Stroke, Ui};
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::Duration;
use tokio::runtime::{Builder, Runtime};

enum UiMessage {
    Health {
        request_id: u64,
        result: Result<HealthResponse, String>,
    },
    Games {
        request_id: u64,
        result: Result<CataloguePage<GameDirectoryItem>, String>,
    },
    Organizations {
        request_id: u64,
        result: Result<CataloguePage<OrganizationDirectoryItem>, String>,
    },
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

pub struct AtlasApp {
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
    checking: bool,
    games: Vec<GameDirectoryItem>,
    games_pagination: Option<Pagination>,
    games_query: String,
    games_query_draft: String,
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
    organizations_request_id: u64,
    organizations_abort: Option<tokio::task::AbortHandle>,
    organizations_loading: bool,
    organizations_error: Option<String>,
    error: Option<String>,
    notice: Option<String>,
}

impl AtlasApp {
    pub fn new(creation_context: &eframe::CreationContext<'_>, config: AppConfig) -> Self {
        let mut visuals = egui::Visuals::dark();
        visuals.override_text_color = Some(TEXT);
        visuals.panel_fill = BACKGROUND;
        visuals.window_fill = SURFACE;
        visuals.widgets.noninteractive.bg_fill = SURFACE;
        visuals.widgets.inactive.bg_fill = SURFACE_HOVER;
        visuals.widgets.hovered.bg_fill = Color32::from_rgb(51, 38, 42);
        visuals.widgets.active.bg_fill = RED;
        creation_context.egui_ctx.set_visuals(visuals);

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
            ApiClient::new(&config.backend_url).ok()
        } else {
            None
        };

        let mut app = Self {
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
            checking: false,
            games: Vec::new(),
            games_pagination: None,
            games_query: String::new(),
            games_query_draft: String::new(),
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
            organizations_request_id: 0,
            organizations_abort: None,
            organizations_loading: false,
            organizations_error: None,
            error: None,
            notice: None,
        };

        if app.runtime.is_none() {
            app.error = Some("Could not initialize the background network runtime.".to_owned());
        } else if saved_backend_url && app.api_client.is_none() {
            app.error = Some("The saved backend address is invalid.".to_owned());
        } else if saved_backend_url {
            app.start_health_check();
        }

        app
    }

    fn poll_api_results(&mut self) {
        while let Ok(message) = self.ui_receiver.try_recv() {
            match message {
                UiMessage::Health { request_id, result }
                    if request_id == self.health_request_id =>
                {
                    self.health_abort = None;
                    self.checking = false;
                    match result {
                        Ok(health) => {
                            self.error = None;
                            self.notice = Some("Backend health check completed.".to_owned());
                            self.health = Some(health);
                        }
                        Err(message) => {
                            self.health = None;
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
                UiMessage::Health { .. }
                | UiMessage::Games { .. }
                | UiMessage::Organizations { .. } => {}
            }
        }
    }

    fn start_health_check(&mut self) {
        if self.checking {
            return;
        }

        let Some(api_client) = self.api_client.clone() else {
            self.error =
                Some("Configure a valid backend address before testing the connection.".to_owned());
            self.notice = None;
            return;
        };

        let Some(runtime) = self.runtime.as_ref() else {
            self.error = Some("The background network runtime is unavailable.".to_owned());
            self.notice = None;
            return;
        };

        let request_id = self.health_request_id.wrapping_add(1);
        self.health_request_id = request_id;
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client.check_health().await;
            let _ = sender.send(UiMessage::Health { request_id, result });
        });

        self.health_abort = Some(task.abort_handle());
        self.checking = true;
        self.error = None;
        self.notice = Some("Checking the configured backend...".to_owned());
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
        let sender = self.ui_sender.clone();
        let task = runtime.spawn(async move {
            let result = api_client.fetch_games(&query, page, 25).await;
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
                    ui.label(RichText::new("G").size(31.0).strong().color(TEXT));
                    ui.label(RichText::new("/").size(31.0).strong().color(RED));
                    ui.label(RichText::new("A").size(31.0).strong().color(TEXT));
                });
                ui.add_space(2.0);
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
                    ui.label(RichText::new("●").size(11.0).color(status_color));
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
            self.active_view = view;
            self.error = None;
            self.notice = None;
            if view == View::Games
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

    fn render_games(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "LIVE CATALOGUE / API",
            "Games",
            "Published game records loaded directly from the separate GIA backend.",
        );

        let mut should_search = false;
        ui.horizontal(|ui| {
            let search_response = ui.add_sized(
                [420.0, 34.0],
                egui::TextEdit::singleline(&mut self.games_query_draft)
                    .hint_text("Search games by title or verified alias")
                    .char_limit(100),
            );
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

        if should_search {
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
                            ui.add_sized(
                                [220.0, 34.0],
                                egui::Label::new(
                                    RichText::new(title).size(12.0).strong().color(TEXT),
                                ),
                            );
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
            let search_response = ui.add_sized(
                [340.0, 34.0],
                egui::TextEdit::singleline(&mut self.organizations_query_draft)
                    .hint_text("Search organizations by name")
                    .char_limit(100),
            );
            ui.add_sized(
                [112.0, 34.0],
                egui::TextEdit::singleline(&mut self.organizations_country_draft)
                    .hint_text("Country")
                    .char_limit(2),
            );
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

        if should_search {
            self.organizations_query = self
                .organizations_query_draft
                .trim()
                .chars()
                .take(100)
                .collect();
            self.organizations_query_draft = self.organizations_query.clone();
            self.organizations_country = self
                .organizations_country_draft
                .trim()
                .to_ascii_uppercase();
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
        Self::section_card(ui, "Published organizations", |ui| {
            ui.horizontal(|ui| {
                ui.label(RichText::new("ORGANIZATION").size(9.0).strong().color(MUTED));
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
                            organization.country_name.as_deref().or(organization.country_code.as_deref()),
                        ) {
                            (Some(city), Some(country)) => format!("{city}, {country}"),
                            (Some(city), None) => city.to_owned(),
                            (None, Some(country)) => country.to_owned(),
                            (None, None) => "—".to_owned(),
                        };
                        let founded = organization.founded_on.as_deref().unwrap_or("—");

                        ui.horizontal(|ui| {
                            ui.add_sized(
                                [210.0, 34.0],
                                egui::Label::new(
                                    RichText::new(organization.display_name.as_str())
                                        .size(12.0)
                                        .strong()
                                        .color(TEXT),
                                ),
                            );
                            ui.add_sized(
                                [118.0, 34.0],
                                egui::Label::new(
                                    RichText::new(unit_type).size(11.0).color(MUTED),
                                ),
                            );
                            ui.add_sized(
                                [110.0, 34.0],
                                egui::Label::new(
                                    RichText::new(status).size(11.0).color(MUTED),
                                ),
                            );
                            ui.add_sized(
                                [180.0, 34.0],
                                egui::Label::new(
                                    RichText::new(location).size(11.0).color(MUTED),
                                ),
                            );
                            ui.add_sized(
                                [100.0, 34.0],
                                egui::Label::new(
                                    RichText::new(founded).size(11.0).color(MUTED),
                                ),
                            );
                        });
                        ui.separator();
                    }
                });
        });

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

    fn render_settings(&mut self, ui: &mut Ui) {
        Self::page_heading(
            ui,
            "SYSTEM / CONNECTION",
            "Connection settings",
            "The native client reads current data from the separately hosted GIA API.",
        );

        Self::section_card(ui, "Backend address", |ui| {
            ui.label(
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
            );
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
                                if let Some(task) = self.organizations_abort.take() {
                                    task.abort();
                                }

                                self.health_request_id = self.health_request_id.wrapping_add(1);
                                self.games_request_id = self.games_request_id.wrapping_add(1);
                                self.organizations_request_id =
                                    self.organizations_request_id.wrapping_add(1);
                                self.health_abort = None;
                                self.games_abort = None;
                                self.organizations_abort = None;
                                self.checking = false;
                                self.games_loading = false;
                                self.organizations_loading = false;
                                self.api_client = Some(api_client);
                                self.backend_draft = normalized;
                                self.health = None;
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
        Self::section_card(ui, "Connection diagnostics", |ui| {
            let (status, color) = self.connection_label();
            ui.horizontal(|ui| {
                ui.label(RichText::new("API status").size(12.0).color(MUTED));
                ui.label(RichText::new(status).size(12.0).strong().color(color));
            });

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
                    RichText::new("No health response has been received yet.")
                        .size(11.0)
                        .color(MUTED),
                );
            }
        });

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

    fn render_migration_placeholder(&self, ui: &mut Ui, view: View) {
        let (eyebrow, title, description) = match view {
            View::Games => (
                "CATALOGUE",
                "Games",
                "Search, pagination, filters and evidence-backed game profiles.",
            ),
            View::Developers => (
                "ORGANISATIONS",
                "Developers",
                "Developer directory and verified studio profiles.",
            ),
            View::Publishers => (
                "ORGANISATIONS",
                "Publishers",
                "Publisher directory and source-backed organisation profiles.",
            ),
            View::Saved => (
                "PERSONAL WORKSPACE",
                "Saved records",
                "A device-local list of bookmarked games and organisations.",
            ),
            View::Prices => (
                "MARKET INTELLIGENCE",
                "Price intelligence",
                "Official-retail price comparisons and historical low data.",
            ),
            View::Financials => (
                "FINANCIAL RESEARCH",
                "Financial data",
                "Annual public-company financial facts with direct source filings.",
            ),
            View::Overview | View::Settings => ("DESKTOP", "Workspace", "Native desktop module."),
        };

        Self::page_heading(ui, eyebrow, title, description);
        Self::section_card(ui, "Scheduled migration stage", |ui| {
            ui.label(
                RichText::new("This module has not been moved into the native client yet.")
                    .size(15.0)
                    .strong()
                    .color(TEXT),
            );
            ui.add_space(7.0);
            ui.label(
                RichText::new("It will be migrated after the Rust shell, configuration storage and asynchronous API boundary have passed the Windows CI checks. The current Tauri application remains available during this transition.")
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
                        View::Settings => self.render_settings(ui),
                        other => self.render_migration_placeholder(ui, other),
                    });
            });

        if self.checking || self.games_loading || self.organizations_loading {
            ui.ctx().request_repaint_after(Duration::from_millis(100));
        }
    }
}
