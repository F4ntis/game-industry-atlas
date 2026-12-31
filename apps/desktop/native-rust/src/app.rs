use crate::api::{HealthResponse, check_health, normalize_backend_url};
use crate::config::AppConfig;
use eframe::egui::{self, Align, Color32, RichText, Stroke, Ui};
use std::sync::mpsc::{self, Receiver, TryRecvError};
use std::time::Duration;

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
    health: Option<HealthResponse>,
    health_receiver: Option<Receiver<Result<HealthResponse, String>>>,
    checking: bool,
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

        Self {
            config,
            backend_draft,
            active_view: View::Overview,
            health: None,
            health_receiver: None,
            checking: false,
            error: None,
            notice: None,
        }
    }

    fn poll_health_result(&mut self) {
        let received = match self.health_receiver.as_ref() {
            Some(receiver) => match receiver.try_recv() {
                Ok(result) => Some(result),
                Err(TryRecvError::Disconnected) => Some(Err(
                    "The background connection check stopped unexpectedly.".to_owned(),
                )),
                Err(TryRecvError::Empty) => None,
            },
            None => None,
        };

        if let Some(result) = received {
            self.health_receiver = None;
            self.checking = false;
            match result {
                Ok(health) => {
                    self.error = None;
                    self.notice = Some("Backend health check completed.".to_owned());
                    self.health = Some(health);
                }
                Err(message) => {
                    self.error = Some(message);
                    self.notice = None;
                }
            }
        }
    }

    fn start_health_check(&mut self) {
        if self.checking {
            return;
        }

        let backend_url = match normalize_backend_url(&self.config.backend_url) {
            Ok(url) => url,
            Err(message) => {
                self.error = Some(message);
                self.notice = None;
                return;
            }
        };

        let (sender, receiver) = mpsc::channel();
        let task = std::thread::Builder::new()
            .name("gia-backend-health".to_owned())
            .spawn(move || {
                let result = check_health(&backend_url);
                let _ = sender.send(result);
            });

        match task {
            Ok(_) => {
                self.health_receiver = Some(receiver);
                self.checking = true;
                self.error = None;
                self.notice = Some("Checking the configured backend...".to_owned());
            }
            Err(_) => {
                self.error = Some("Could not start the background connection check.".to_owned());
                self.notice = None;
            }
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

    fn render_sidebar(&mut self, context: &egui::Context) {
        egui::SidePanel::left("gia_native_sidebar")
            .exact_width(244.0)
            .resizable(false)
            .frame(egui::Frame::new().fill(SIDEBAR).inner_margin(18.0))
            .show(context, |ui| {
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
                ui.label(RichText::new("MIGRATION / PHASE 1").size(9.0).color(MUTED));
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
        }
    }

    fn render_topbar(&mut self, context: &egui::Context) {
        egui::TopBottomPanel::top("gia_native_topbar")
            .frame(
                egui::Frame::new()
                    .fill(BACKGROUND)
                    .inner_margin(egui::Margin::symmetric(22, 14)),
            )
            .show(context, |ui| {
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
                Ok(normalized) => {
                    self.config.backend_url = normalized.clone();
                    match self.config.save() {
                        Ok(()) => {
                            self.backend_draft = normalized;
                            self.error = None;
                            self.notice = Some("Backend address saved on this device.".to_owned());
                        }
                        Err(message) => {
                            self.error = Some(message);
                            self.notice = None;
                        }
                    }
                }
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
    fn update(&mut self, context: &egui::Context, _frame: &mut eframe::Frame) {
        self.poll_health_result();
        self.render_sidebar(context);
        self.render_topbar(context);

        egui::CentralPanel::default()
            .frame(egui::Frame::new().fill(BACKGROUND).inner_margin(24.0))
            .show(context, |ui| {
                egui::ScrollArea::vertical()
                    .auto_shrink([false, false])
                    .show(ui, |ui| match self.active_view {
                        View::Overview => self.render_overview(ui),
                        View::Settings => self.render_settings(ui),
                        other => self.render_migration_placeholder(ui, other),
                    });
            });

        if self.checking {
            context.request_repaint_after(Duration::from_millis(100));
        }
    }
}
