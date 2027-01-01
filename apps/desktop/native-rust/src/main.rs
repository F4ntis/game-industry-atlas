#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod api;
mod app;
mod brand_icon;
mod config;
mod saved;

use app::AtlasApp;
use config::AppConfig;

fn main() -> eframe::Result<()> {
    let icon_rgba = brand_icon::render_rgba(256);
    let icon = eframe::egui::IconData {
        width: 256,
        height: 256,
        rgba: icon_rgba,
    };
    let options = eframe::NativeOptions {
        renderer: eframe::Renderer::Glow,
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("GAME INDUSTRY ATLAS")
            .with_icon(icon)
            .with_inner_size([1440.0, 920.0])
            .with_min_inner_size([1120.0, 720.0])
            .with_resizable(true),
        ..Default::default()
    };

    eframe::run_native(
        "GAME INDUSTRY ATLAS",
        options,
        Box::new(|creation_context| {
            let (config, config_error) = match AppConfig::load() {
                Ok(config) => (config, None),
                Err(message) => (AppConfig::default(), Some(message)),
            };
            Ok(Box::new(AtlasApp::new(
                creation_context,
                config,
                config_error,
            )))
        }),
    )
}
