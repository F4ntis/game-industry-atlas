/* Load the native updater bridge only inside a signed Tauri desktop release. */
(() => {
  "use strict";
  const config = window.GIA_UPDATER_CONFIG || { enabled: false };
  if (config.enabled !== true || !window.__TAURI_INTERNALS__) return;

  const source = document.currentScript?.src || document.baseURI;
  const bundleUrl = new URL("./desktop-updater.bundle.js", source);
  import(bundleUrl.href).catch((error) => {
    console.error("GAME INDUSTRY ATLAS updater bridge could not be loaded.", error);
    const button = document.querySelector("#desktop-update-check");
    if (button) button.hidden = true;
  });
})();
