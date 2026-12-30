import { check } from "@tauri-apps/plugin-updater";

type UpdaterConfig = {
  enabled?: boolean;
  endpoint?: string;
};

type ProgressEvent =
  | { event: "Started"; data: { contentLength?: number } }
  | { event: "Progress"; data: { chunkLength?: number } }
  | { event: "Finished"; data?: unknown };

type AvailableUpdate = Awaited<ReturnType<typeof check>>;

declare global {
  interface Window {
    GIA_UPDATER_CONFIG?: UpdaterConfig;
    __TAURI_INTERNALS__?: unknown;
  }
}

function showNotice(message: string, kind: "info" | "error" = "info"): void {
  document.querySelector(".desktop-update-toast")?.remove();
  const toast = document.createElement("div");
  toast.className = "local-toast desktop-update-toast " + kind;
  toast.setAttribute("role", "status");
  toast.textContent = message;
  document.body.appendChild(toast);
  window.setTimeout(() => toast.remove(), 6500);
}

function bindUpdaterButton(button: HTMLButtonElement): void {
  if (button.dataset.updaterReady === "true") return;
  button.dataset.updaterReady = "true";
  button.hidden = false;

  let currentUpdate: AvailableUpdate = null;
  let checking = false;

  async function checkForUpdate(silent = false): Promise<void> {
    if (checking) return;
    checking = true;
    button.disabled = true;
    button.textContent = "Checking for updates…";

    try {
      const update = await check({ timeout: 30_000 });
      if (!update) {
        currentUpdate = null;
        button.textContent = "Check for updates";
        if (!silent) showNotice("GAME INDUSTRY ATLAS is up to date.");
        return;
      }

      currentUpdate = update;
      button.textContent = "Install update · " + update.version;
      if (!silent) {
        showNotice("Version " + update.version + " is ready to install.");
      } else {
        showNotice("GAME INDUSTRY ATLAS " + update.version + " is available.", "info");
      }
    } catch (error) {
      console.error("GAME INDUSTRY ATLAS update check failed.", error);
      button.textContent = "Retry update check";
      if (!silent) {
        showNotice(
          "Could not check for updates. The installed version is unchanged. " +
            (error instanceof Error ? error.message : String(error)),
          "error",
        );
      }
    } finally {
      checking = false;
      button.disabled = false;
    }
  }

  async function installUpdate(): Promise<void> {
    const update = currentUpdate;
    if (!update || checking) return;

    const approved = window.confirm(
      "Install GAME INDUSTRY ATLAS " + update.version + " now?" +
        (update.date ? "\nPublished: " + update.date : "") +
        (update.body ? "\n\nRelease notes:\n" + update.body.slice(0, 1400) : "") +
        "\n\nThe application will close while Windows installs the signed update.",
    );
    if (!approved) return;

    checking = true;
    button.disabled = true;
    button.textContent = "Downloading update…";

    let downloaded = 0;
    let contentLength = 0;
    try {
      await update.downloadAndInstall((event: ProgressEvent) => {
        if (event.event === "Started") {
          contentLength = Number(event.data?.contentLength || 0);
          button.textContent = contentLength > 0 ? "Downloading 0%" : "Downloading…";
        } else if (event.event === "Progress") {
          downloaded += Number(event.data?.chunkLength || 0);
          if (contentLength > 0) {
            const percentage = Math.min(100, Math.floor((downloaded / contentLength) * 100));
            button.textContent = "Downloading " + percentage + "%";
          }
        } else if (event.event === "Finished") {
          button.textContent = "Installing update…";
          showNotice("Download verified. Windows is installing the update.");
        }
      });

      // The Windows updater normally exits this process after launching its installer.
      currentUpdate = null;
    } catch (error) {
      console.error("GAME INDUSTRY ATLAS update installation failed.", error);
      showNotice(
        "The signed update could not be installed. Your current version remains available. " +
          (error instanceof Error ? error.message : String(error)),
        "error",
      );
      button.textContent = "Retry update check";
    } finally {
      if (currentUpdate && typeof currentUpdate.close === "function") {
        try {
          await currentUpdate.close();
        } catch {
          // The native updater resource may already have been released.
        }
      }
      currentUpdate = null;
      checking = false;
      button.disabled = false;
      if (button.isConnected && button.textContent === "Installing update…") {
        button.textContent = "Check for updates";
      }
    }
  }

  button.addEventListener("click", () => {
    if (currentUpdate) {
      void installUpdate();
    } else {
      void checkForUpdate(false);
    }
  });

  window.setTimeout(() => void checkForUpdate(true), 5000);
}

function initializeUpdater(): void {
  const config = window.GIA_UPDATER_CONFIG;
  if (config?.enabled !== true || !window.__TAURI_INTERNALS__) return;

  const attach = (): void => {
    const button = document.querySelector<HTMLButtonElement>("#desktop-update-check");
    if (button) bindUpdaterButton(button);
  };

  attach();
  const observer = new MutationObserver(() => attach());
  observer.observe(document.querySelector("#app") || document.body, {
    childList: true,
    subtree: true,
  });
  window.setTimeout(() => observer.disconnect(), 30_000);
}

initializeUpdater();
