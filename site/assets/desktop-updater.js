/* GAME INDUSTRY ATLAS — signed native desktop update UI. */
(() => {
  "use strict";

  const config = window.GIA_UPDATER_CONFIG || { enabled: false };
  const tauriUpdater = window.__TAURI__?.updater;
  const button = document.querySelector("#desktop-update-check");

  if (!button || !tauriUpdater?.check || config.enabled !== true) return;

  button.hidden = false;
  let checking = false;

  function notify(message, kind = "info") {
    document.querySelector(".desktop-update-toast")?.remove();
    const toast = document.createElement("div");
    toast.className = "local-toast desktop-update-toast " + kind;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    document.body.appendChild(toast);
    window.setTimeout(() => toast.remove(), 6500);
  }

  async function checkForUpdate(silent = false) {
    if (checking) return;
    checking = true;
    button.disabled = true;
    button.textContent = "Checking…";
    let update = null;
    let installing = false;

    try {
      update = await tauriUpdater.check({ timeout: 30000 });
      if (!update) {
        if (!silent) notify("GAME INDUSTRY ATLAS is up to date.");
        button.textContent = "Check for updates";
        return;
      }

      const version = String(update.version || "a newer version");
      const date = update.date ? "\nPublished: " + String(update.date) : "";
      const notes = update.body ? "\n\nRelease notes:\n" + String(update.body).slice(0, 1400) : "";
      const approved = window.confirm(
        "GAME INDUSTRY ATLAS " + version + " is available." + date +
        notes + "\n\nDownload and install this update now? The application will close while Windows applies it."
      );

      if (!approved) {
        notify("Update " + version + " is ready. You can install it later from this button.");
        button.textContent = "Install " + version;
        return;
      }

      installing = true;
      button.textContent = "Downloading…";
      notify("Downloading and verifying the signed update " + version + "…");

      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          const total = Number(event.data?.contentLength || 0);
          button.textContent = total > 0 ? "Downloading 0%" : "Downloading…";
        } else if (event.event === "Progress") {
          const total = Number(event.data?.contentLength || 0);
          const chunk = Number(event.data?.chunkLength || 0);
          if (total > 0 && chunk >= 0) {
            button.textContent = "Downloading…";
          }
        } else if (event.event === "Finished") {
          button.textContent = "Installing…";
          notify("Download complete. Windows is applying the update.");
        }
      });
      // On Windows, Tauri launches the signed installer and exits the current process.
    } catch (error) {
      console.error("Desktop update failed.", error);
      notify("The update could not be installed. The current version remains available. " +
        (error instanceof Error ? error.message : String(error)), "error");
      button.textContent = "Check for updates";
    } finally {
      if (update && !installing && typeof update.close === "function") {
        try { await update.close(); } catch { /* The update resource may already be closed. */ }
      }
      checking = false;
      button.disabled = false;
      if (button.textContent === "Checking…") button.textContent = "Check for updates";
    }
  }

  button.addEventListener("click", () => void checkForUpdate(false));
  window.setTimeout(() => void checkForUpdate(true), 6500);
})();
