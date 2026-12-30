/* GAME INDUSTRY ATLAS — persistent local data tools for the browser and Tauri app. */
(() => {
  "use strict";

  const root = document.querySelector("#app");
  if (!root || root.dataset.giaLocalToolsReady === "true") return;
  root.dataset.giaLocalToolsReady = "true";

  let activeDialog = null;

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function currentSection() {
    const raw = window.location.hash.slice(1).split("?", 1)[0];
    return raw.split("/").filter(Boolean)[0] || "overview";
  }

  function localTools() {
    return window.GIAWorkspace || null;
  }

  function showMessage(message, kind = "info") {
    const existing = document.querySelector(".local-toast");
    existing?.remove();
    const toast = document.createElement("div");
    toast.className = "local-toast " + kind;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    document.body.appendChild(toast);
    window.setTimeout(() => toast.remove(), 4800);
  }

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function fieldType(label) {
    const value = label.toLowerCase();
    if (/latitude|longitude|count|number|value|amount|price|employees|cities|locations/.test(value)) return "number";
    if (/date|published|release|verified/.test(value)) return "text";
    return "text";
  }

  function makeInput(label, name, value = "", placeholder = "") {
    const wrapper = document.createElement("label");
    wrapper.className = "local-form-field";
    const caption = document.createElement("span");
    caption.textContent = label;
    const input = document.createElement("input");
    input.name = name;
    input.type = fieldType(label);
    input.value = value ?? "";
    input.placeholder = placeholder || label;
    if (input.type === "number") input.step = "any";
    wrapper.append(caption, input);
    return wrapper;
  }

  function closeDialog() {
    if (!activeDialog) return;
    activeDialog.close();
    activeDialog.remove();
    activeDialog = null;
  }

  function openRecordDialog(section, record = null) {
    const tools = localTools();
    if (!tools) {
      showMessage("Local data storage is not ready. Reload the application.", "error");
      return;
    }

    const panel = document.querySelector(".directory-panel[data-directory]");
    let columns = [];
    try {
      columns = JSON.parse(panel?.dataset.columns || "[]");
    } catch {
      columns = [];
    }
    if (!columns.length) {
      showMessage("This section does not expose a record form yet.", "error");
      return;
    }

    closeDialog();
    const dialog = document.createElement("dialog");
    dialog.className = "local-record-dialog";
    dialog.setAttribute("aria-labelledby", "local-record-title");

    const heading = document.createElement("h2");
    heading.id = "local-record-title";
    heading.textContent = record ? "Edit local record" : "Add a local record";
    const intro = document.createElement("p");
    intro.className = "local-dialog-description";
    intro.textContent = "This record is saved only in this browser or desktop installation. It is not sent to the public database.";

    const form = document.createElement("form");
    form.className = "local-record-form";
    form.method = "dialog";
    form.noValidate = true;

    const grid = document.createElement("div");
    grid.className = "local-form-grid";
    const currentCells = Array.isArray(record?.cells) ? record.cells : [];
    columns.forEach((column, index) => {
      if (column.toLowerCase() === "local actions") return;
      grid.appendChild(makeInput(column, "cell_" + index, currentCells[index] === "Not disclosed" ? "" : currentCells[index] || ""));
    });
    form.appendChild(grid);

    const metadata = document.createElement("details");
    metadata.className = "local-metadata";
    const summary = document.createElement("summary");
    summary.textContent = "Additional information";
    const metadataGrid = document.createElement("div");
    metadataGrid.className = "local-form-grid";
    const extras = section === "developers" || section === "publishers"
      ? [
          ["Country ISO code", "countryCode"],
          ["Website URL", "websiteUrl"],
          ["Latitude", "latitude"],
          ["Longitude", "longitude"]
        ]
      : section === "games"
        ? [["Release date", "releaseDate"], ["Official website", "websiteUrl"], ["Steam app ID", "steamAppId"]]
        : section === "countries"
          ? [["ISO alpha-2", "isoAlpha2"], ["ISO alpha-3", "isoAlpha3"], ["Region", "regionName"]]
          : section === "cities"
            ? [["Country ISO code", "countryCode"], ["Administrative area", "regionName"], ["Latitude", "latitude"], ["Longitude", "longitude"]]
            : section === "data-sources"
              ? [["Connector category", "category"], ["Rights / licence", "rights"], ["Last sync", "lastSyncAt"], ["Health status", "status"]]
              : section === "data-activity"
                ? [["Started at", "startedAt"], ["Records seen", "recordsSeen"], ["Status", "status"]]
                : [["Source URL", "sourceUrl"], ["Notes", "notes"]];
    extras.forEach(([label, name]) => metadataGrid.appendChild(makeInput(
      label, name, record?.[name] ?? "", name === "websiteUrl" || name === "sourceUrl" ? "https://…" : ""
    )));
    metadata.append(summary, metadataGrid);
    form.appendChild(metadata);

    const actions = document.createElement("div");
    actions.className = "local-dialog-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "small-button";
    cancel.textContent = "Cancel";
    cancel.addEventListener("click", closeDialog);
    const save = document.createElement("button");
    save.type = "submit";
    save.className = "small-button primary";
    save.textContent = record ? "Save changes" : "Save record";
    actions.append(cancel, save);
    form.appendChild(actions);

    const footer = document.createElement("p");
    footer.className = "local-dialog-footnote";
    footer.textContent = "Use Export JSON to create a backup or move these records to another device.";
    dialog.append(heading, intro, form, footer);
    document.body.appendChild(dialog);
    activeDialog = dialog;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const cells = columns
        .filter((column) => column.toLowerCase() !== "local actions")
        .map((_, index) => {
          const value = String(new FormData(form).get("cell_" + index) || "").trim();
          return value || "Not disclosed";
        });
      const meta = Object.fromEntries(extras.map(([, name]) => {
        const value = String(new FormData(form).get(name) || "").trim();
        return [name, value || null];
      }));
      const name = cells[0] === "Not disclosed" ? "Untitled record" : cells[0];
      const next = {
        ...(record || {}),
        ...meta,
        cells,
        name,
        title: name,
        displayName: name,
        local: true
      };

      if (section === "developers" || section === "publishers") {
        next.displayName = name;
        next.countryName = cells[1] === "Not disclosed" ? null : cells[1];
        next.cityName = cells[2] === "Not disclosed" ? null : cells[2];
        next.operatingStatus = cells[3] === "Not disclosed" ? "unknown" : cells[3];
        next.lastVerifiedAt = cells[4] === "Not disclosed" ? null : cells[4];
        next.longitude = meta.longitude ? Number(meta.longitude) : null;
        next.latitude = meta.latitude ? Number(meta.latitude) : null;
      } else if (section === "games") {
        next.title = name;
        next.developers = cells[1] === "Not disclosed" ? [] : cells[1].split(",").map((value) => ({ name: value.trim() })).filter((value) => value.name);
        next.publishers = cells[2] === "Not disclosed" ? [] : cells[2].split(",").map((value) => ({ name: value.trim() })).filter((value) => value.name);
        next.platforms = cells[3] === "Not disclosed" ? [] : cells[3].split(",").map((value) => value.trim()).filter(Boolean);
        next.developmentStatus = cells[4] === "Not disclosed" ? "unknown" : cells[4];
      } else if (section === "countries") {
        next.countryName = name;
        next.countryCode = meta.isoAlpha2 || (cells[1] || "").slice(0, 2).toUpperCase();
      } else if (section === "cities") {
        next.cityName = name;
        next.countryName = cells[1] === "Not disclosed" ? null : cells[1];
        next.countryCode = meta.countryCode || null;
        next.latitude = meta.latitude ? Number(meta.latitude) : null;
        next.longitude = meta.longitude ? Number(meta.longitude) : null;
      } else if (section === "data-sources") {
        next.category = meta.category || (cells[1] === "Not disclosed" ? null : cells[1]);
        next.rights = meta.rights || (cells[2] === "Not disclosed" ? null : cells[2]);
        next.lastSyncAt = meta.lastSyncAt || (cells[3] === "Not disclosed" ? null : cells[3]);
        next.status = meta.status ? meta.status.toLowerCase().replaceAll(" ", "_") : (cells[4] === "Not disclosed" ? "not_configured" : cells[4].toLowerCase().replaceAll(" ", "_"));
      } else if (section === "data-activity") {
        next.source = cells[1] === "Not disclosed" ? name : cells[1];
        next.startedAt = meta.startedAt || (cells[2] === "Not disclosed" ? null : cells[2]);
        next.recordsSeen = meta.recordsSeen ? Number(meta.recordsSeen) : (Number(cells[3]) || 0);
        next.status = meta.status ? meta.status.toLowerCase().replaceAll(" ", "_") : (cells[4] === "Not disclosed" ? "queued" : cells[4].toLowerCase().replaceAll(" ", "_"));
      }

      const result = record
        ? tools.updateRecord(section, record.id, next)
        : tools.addRecord(section, next);
      if (!result.ok) {
        showMessage(result.error || "The record could not be saved.", "error");
        return;
      }
      closeDialog();
      showMessage(record ? "Local record updated." : "Local record saved on this device.", "success");
    });

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog();
    });
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeDialog();
    });
    dialog.showModal();
  }

  function exportLocalData() {
    const tools = localTools();
    if (!tools) return showMessage("Local data tools are unavailable.", "error");
    downloadFile(
      "game-industry-atlas-local-data.json",
      tools.exportData(),
      "application/json;charset=utf-8"
    );
    showMessage("Local data backup downloaded.", "success");
  }

  async function importLocalData(file) {
    const tools = localTools();
    if (!tools || !file) return;
    try {
      const payload = JSON.parse(await file.text());
      const result = tools.importData(payload);
      if (!result.ok) {
        showMessage(result.error || "The data file could not be imported.", "error");
        return;
      }
      showMessage("Imported " + result.imported + " records into this device's local workspace.", "success");
    } catch (error) {
      showMessage(error instanceof Error ? "Invalid JSON: " + error.message : "The selected file is not valid JSON.", "error");
    }
  }

  function addToolsToPage() {
    const section = currentSection();
    if (section === "overview" || section === "explore" || section === "about") return;
    const directory = document.querySelector(".directory-panel[data-directory]");
    if (!directory) return;
    if (directory.dataset.localToolsReady === "true") return;
    directory.dataset.localToolsReady = "true";
    // Actions are handled by one delegated listener below.
  }

  const importInput = document.createElement("input");
  importInput.type = "file";
  importInput.accept = ".json,application/json";
  importInput.hidden = true;
  importInput.addEventListener("change", () => {
    const file = importInput.files?.[0];
    if (file) void importLocalData(file);
    importInput.value = "";
  });
  document.body.appendChild(importInput);

  const observer = new MutationObserver(() => addToolsToPage());
  observer.observe(root, { childList: true, subtree: true });
  addToolsToPage();

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest("[data-local-import]")) {
      importInput.click();
      return;
    }
    if (target.closest("[data-local-export]")) {
      exportLocalData();
      return;
    }
    const addButton = target.closest("[data-local-add]");
    if (addButton) {
      openRecordDialog(addButton.dataset.localAdd || currentSection());
      return;
    }
    const editButton = target.closest("[data-local-edit]");
    if (editButton) {
      const section = editButton.dataset.localSection || currentSection();
      const record = localTools()?.getLocalRecords(section).find((item) => item.id === editButton.dataset.localEdit);
      if (record) openRecordDialog(section, record);
      return;
    }
    const deleteButton = target.closest("[data-local-delete]");
    if (deleteButton) {
      const id = deleteButton.dataset.localDelete;
      const section = deleteButton.dataset.localSection || currentSection();
      if (!window.confirm("Delete this record from this device?")) return;
      const result = localTools()?.deleteRecord(section, id);
      if (result?.ok) showMessage("Local record deleted.", "success");
      else showMessage(result?.error || "The record could not be deleted.", "error");
      return;
    }
    if (target.closest("[data-local-reset]")) {
      if (!window.confirm("Remove all records saved locally on this device? Export a JSON backup first if you need to keep them.")) return;
      const result = localTools()?.clearLocalData();
      if (result?.ok) showMessage("Local workspace data cleared.", "success");
      else showMessage(result?.error || "Local data could not be cleared.", "error");
    }
  });
})();
