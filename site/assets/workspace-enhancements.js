/* GAME INDUSTRY ATLAS — client-side tools for the public static snapshot. */
(() => {
  "use strict";

  const MODULES = [
    { slug: "", label: "Overview", group: "Discover" },
    { slug: "explore", label: "Explore map", group: "Discover" },
    { slug: "developers", label: "Developers", group: "Discover" },
    { slug: "publishers", label: "Publishers", group: "Discover" },
    { slug: "countries", label: "Countries", group: "Discover" },
    { slug: "cities", label: "Cities", group: "Discover" },
    { slug: "games", label: "Games library", group: "Game database" },
    { slug: "releases", label: "Release calendar", group: "Game database" },
    { slug: "updates", label: "Game updates", group: "Game database" },
    { slug: "awards", label: "Awards", group: "Game database" },
    { slug: "franchises", label: "Franchises", group: "Game database" },
    { slug: "financials", label: "Financial insights", group: "Industry intelligence" },
    { slug: "markets", label: "Public companies", group: "Industry intelligence" },
    { slug: "stores", label: "Stores & distribution", group: "Industry intelligence" },
    { slug: "newsroom", label: "Newsroom", group: "Industry intelligence" },
    { slug: "reports", label: "Monthly reports", group: "Industry intelligence" },
    { slug: "data-sources", label: "Data sources", group: "System" },
    { slug: "data-activity", label: "Data activity", group: "System" },
    { slug: "recognition", label: "Recognition", group: "System" }
  ];

  let snapshot = null;

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function recordLabel(record) {
    return record.displayName || record.title || record.name || record.countryName || record.cityName || "Unnamed record";
  }

  function recordText(record) {
    try { return JSON.stringify(record); } catch { return recordLabel(record); }
  }

  function searchSets(data) {
    const organizations = Array.isArray(data?.organizations) ? data.organizations : [];
    return [
      { slug: "developers", label: "Studio", records: organizations.filter((row) => Array.isArray(row.roles) && row.roles.includes("developer")) },
      { slug: "publishers", label: "Publisher", records: organizations.filter((row) => Array.isArray(row.roles) && row.roles.includes("publisher")) },
      { slug: "games", label: "Game", records: Array.isArray(data?.games) ? data.games : [] },
      { slug: "countries", label: "Country", records: Array.isArray(data?.countries) ? data.countries : [] },
      { slug: "cities", label: "City", records: Array.isArray(data?.cities) ? data.cities : [] }
    ];
  }

  function addGroupLabel(container, text) {
    const label = document.createElement("div");
    label.className = "search-results-label";
    label.textContent = text;
    container.appendChild(label);
  }

  function addResult(container, { href, label, detail, marker }) {
    const link = document.createElement("a");
    link.className = "search-result";
    link.setAttribute("role", "option");
    link.href = href;

    const icon = document.createElement("span");
    icon.className = "search-result-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = marker;

    const title = document.createElement("span");
    title.textContent = label;
    const meta = document.createElement("small");
    meta.textContent = detail;
    link.append(icon, title, meta);
    container.appendChild(link);
  }

  function bindGlobalSearch(data) {
    const input = document.querySelector("#global-search");
    const results = document.querySelector("#search-results");
    if (!input || !results || input.dataset.giaSearchReady === "true") return;
    input.dataset.giaSearchReady = "true";
    results.setAttribute("aria-live", "polite");
    results.setAttribute("aria-relevant", "additions text");

    const update = () => {
      const query = input.value.trim().toLocaleLowerCase();
      results.replaceChildren();
      if (!query) {
        results.classList.remove("is-open");
        input.setAttribute("aria-expanded", "false");
        return;
      }

      const moduleMatches = MODULES.filter((module) =>
        (module.label + " " + module.group).toLocaleLowerCase().includes(query)
      ).slice(0, 5);
      const recordMatches = searchSets(data).flatMap((set) => set.records.map((record) => ({
        slug: set.slug,
        kind: set.label,
        label: recordLabel(record),
        searchable: recordText(record)
      }))).filter((record) =>
        (record.label + " " + record.searchable).toLocaleLowerCase().includes(query)
      ).slice(0, 6);

      if (moduleMatches.length) {
        addGroupLabel(results, "ATLAS MODULES");
        moduleMatches.forEach((module) => addResult(results, {
          href: "#/" + module.slug,
          label: module.label,
          detail: module.group,
          marker: "NAV"
        }));
      }
      if (recordMatches.length) {
        addGroupLabel(results, "PUBLIC RECORDS IN SNAPSHOT");
        recordMatches.forEach((record) => {
          const params = new URLSearchParams({ q: record.label });
          addResult(results, {
            href: "#/" + record.slug + "?" + params.toString(),
            label: record.label,
            detail: record.kind,
            marker: record.kind.slice(0, 3).toUpperCase()
          });
        });
      }
      if (!moduleMatches.length && !recordMatches.length) {
        const empty = document.createElement("div");
        empty.className = "search-result";
        empty.textContent = "No matching modules or published records";
        results.appendChild(empty);
      }
      results.classList.add("is-open");
      input.setAttribute("aria-expanded", "true");
    };

    input.addEventListener("input", update);
    input.addEventListener("focus", () => { if (input.value.trim()) update(); });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        results.classList.remove("is-open");
        input.setAttribute("aria-expanded", "false");
      }
    });
  }

  function enhanceDirectoryTables() {
    document.querySelectorAll(".data-table").forEach((table) => {
      if (table.dataset.giaEnhanced === "true") return;
      table.dataset.giaEnhanced = "true";

      table.querySelectorAll("thead th").forEach((heading, index) => {
        const label = heading.textContent.trim();
        heading.textContent = "";
        const button = document.createElement("button");
        button.type = "button";
        button.className = "table-sort";
        button.setAttribute("data-gia-sort", String(index));
        button.setAttribute("aria-label", "Sort by " + label);
        const title = document.createElement("span");
        title.textContent = label;
        const indicator = document.createElement("span");
        indicator.className = "sort-indicator";
        indicator.setAttribute("aria-hidden", "true");
        indicator.textContent = "↕";
        button.append(title, indicator);
        heading.appendChild(button);
      });

      const header = table.closest(".directory-panel")?.querySelector(".directory-head");
      if (header && !header.querySelector("[data-gia-export]")) {
        const exportButton = document.createElement("button");
        exportButton.type = "button";
        exportButton.className = "small-button export-button";
        exportButton.dataset.giaExport = "true";
        exportButton.textContent = "Export CSV";
        const rowCount = table.tBodies[0]?.rows.length || 0;
        exportButton.disabled = rowCount === 0;
        exportButton.title = rowCount ? "Download the currently filtered rows as CSV" : "There are no rows to export";
        header.appendChild(exportButton);
      }
    });
  }

  function sortTable(button) {
    const table = button.closest("table");
    const heading = button.closest("th");
    const body = table?.tBodies[0];
    const column = Number(button.dataset.giaSort);
    if (!table || !heading || !body || !Number.isInteger(column)) return;

    const direction = heading.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
    const rows = Array.from(body.rows);
    rows.sort((left, right) => {
      const a = left.cells[column]?.textContent?.trim() || "";
      const b = right.cells[column]?.textContent?.trim() || "";
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }) * (direction === "ascending" ? 1 : -1);
    });
    rows.forEach((row) => body.appendChild(row));
    table.querySelectorAll("thead th").forEach((cell) => cell.removeAttribute("aria-sort"));
    table.querySelectorAll(".sort-indicator").forEach((indicator) => { indicator.textContent = "↕"; });
    heading.setAttribute("aria-sort", direction);
    const indicator = button.querySelector(".sort-indicator");
    if (indicator) indicator.textContent = direction === "ascending" ? "↑" : "↓";
  }

  function neutralizeCsvFormula(value) {
    const text = String(value ?? "");
    const firstMeaningfulCharacter = text.replace(/^[\s\uFEFF]*/, "");
    return /^[=+\-@]/.test(firstMeaningfulCharacter) ? "'" + text : text;
  }

  function exportTable(button) {
    const table = button.closest(".directory-panel")?.querySelector(".data-table");
    if (!table || !table.tBodies[0] || !table.tBodies[0].rows.length) return;
    const headers = Array.from(table.tHead?.rows[0]?.cells || []).map((cell) => cell.querySelector(".table-sort span:first-child")?.textContent?.trim() || cell.textContent.trim());
    const rows = Array.from(table.tBodies[0].rows).map((row) =>
      Array.from(row.cells).map((cell) => cell.textContent.trim())
    );
    const quote = (value) => '"' + neutralizeCsvFormula(value).replace(/"/g, '""') + '"';
    const csv = [headers, ...rows].map((row) => row.map(quote).join(",")).join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const slug = window.location.hash.slice(1).split("?", 1)[0].split("/").filter(Boolean).join("-") || "overview";
    link.href = url;
    link.download = "game-industry-atlas-" + slug + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function observeWorkspace() {
    const root = document.querySelector("#app");
    if (!root || root.dataset.giaEnhancerReady === "true") return;
    root.dataset.giaEnhancerReady = "true";
    const observer = new MutationObserver(() => {
      enhanceDirectoryTables();
      if (snapshot) bindGlobalSearch(snapshot);
    });
    observer.observe(root, { childList: true, subtree: true });
    enhanceDirectoryTables();
  }

  document.addEventListener("click", (event) => {
    const sortButton = event.target.closest("[data-gia-sort]");
    if (sortButton) {
      sortTable(sortButton);
      return;
    }
    const exportButton = event.target.closest("[data-gia-export]");
    if (exportButton) exportTable(exportButton);
  });

  async function initialise() {
    observeWorkspace();
    try {
      const ready = window.GIA_PUBLIC_SNAPSHOT_READY;
      if (!ready || typeof ready.then !== "function") {
        throw new Error("The primary workspace did not expose its validated snapshot.");
      }
      snapshot = await ready;
      if (!snapshot || snapshot.schemaVersion !== 1) {
        throw new Error("The shared public snapshot is unavailable or unsupported.");
      }
      bindGlobalSearch(snapshot);
    } catch (error) {
      const input = document.querySelector("#global-search");
      const results = document.querySelector("#search-results");
      if (input && results) {
        input.addEventListener("input", () => {
          if (!input.value.trim()) return;
          const label = document.createElement("div");
          label.className = "search-results-label";
          label.textContent = "DATA STATUS";
          const message = document.createElement("div");
          message.className = "search-result";
          message.textContent = "Public records are unavailable. Module navigation is still available.";
          results.replaceChildren(label, message);
          results.classList.add("is-open");
          input.setAttribute("aria-expanded", "true");
        });
      }
      console.warn("GAME INDUSTRY ATLAS: public snapshot tools unavailable.", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise, { once: true });
  } else {
    initialise();
  }
})();
