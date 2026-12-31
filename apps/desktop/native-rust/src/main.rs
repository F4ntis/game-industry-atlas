#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod api;
mod app;
mod config;

use app::AtlasApp;
use config::AppConfig;

fn main() -> eframe::Result<()> {
    let options = eframe::NativeOptions {
        renderer: eframe::Renderer::Glow,
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("GAME INDUSTRY ATLAS")
            .with_inner_size([1440.0, 920.0])
            .with_min_inner_size([1120.0, 720.0])
            .with_resizable(true),
        ..Default::default()
    };

    eframe::run_native(
        "GAME INDUSTRY ATLAS",
        options,
        Box::new(|creation_context| {
            Ok(Box::new(AtlasApp::new(
                creation_context,
                AppConfig::load(),
            )))
        }),
    )
}
