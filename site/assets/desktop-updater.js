/* Load the native updater bundle only in a signed Tauri release build. */
(() => {
  "use strict";
  const config = window.GIA_UPDATER_CONFIG || { enabled: false };
  if (config.enabled !== true || !window.__TAURI_INTERNALS__) return;

  const source = document.currentScript?.src || document.baseURI;
  const bundleUrl = new URL("./desktop-updater.bundle.js", source);
  import(bundleUrl.href).catch((error) => {
    console.error("GAME INDUSTRY ATLAS updater bundle could not be loaded.", error);
    const button = document.querySelector("#desktop-update-check");
    if (button) button.hidden = true;
  });
})();
