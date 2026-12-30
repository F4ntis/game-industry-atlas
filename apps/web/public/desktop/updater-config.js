/* Native updater runs only inside an installed Tauri client with the updater plugin. */
window.GIA_UPDATER_CONFIG = Object.freeze({
  enabled: true,
  endpoint: "https://github.com/F4ntis/game-industry-atlas/releases/latest/download/latest.json",
  channel: "stable"
});
