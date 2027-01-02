#[path = "src/brand_icon.rs"]
mod brand_icon;

use std::env;
use std::fs;
use std::path::PathBuf;

fn main() {
    println!("cargo:rerun-if-changed=src/brand_icon.rs");
    println!("cargo:rerun-if-changed=../ui/app-icon.png");

    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }

    let output_directory =
        PathBuf::from(env::var_os("OUT_DIR").expect("Cargo must provide an OUT_DIR"));
    let icon_path = output_directory.join("gia-native.ico");
    fs::write(&icon_path, brand_icon::encode_ico())
        .expect("the native Windows icon must be generated");

    let mut resources = winres::WindowsResource::new();
    resources.set_icon(
        icon_path
            .to_str()
            .expect("Windows icon path must be valid UTF-8"),
    );
    resources.set("ProductName", "GAME INDUSTRY ATLAS");
    resources.set(
        "FileDescription",
        "GAME INDUSTRY ATLAS - Native Desktop Client",
    );
    resources.set("CompanyName", "F4ntis");
    resources
        .compile()
        .expect("the native Windows icon resource must compile");
}
