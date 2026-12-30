/* GAME INDUSTRY ATLAS — client-side tools for the public static snapshot. */
(() => {
  "use strict";

  const SNAPSHOT_URL = "./data/snapshot.json";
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
    return record.displayName || record.title || record.name || record.countryName || record.cityName || record.cells?.[0] || "Unnamed record";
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
      { slug: "cities", label: "City", records: Array.isArray(data?.cities) ? data.cities : [] },
      { slug: "releases", label: "Release", records: Array.isArray(data?.releases) ? data.releases : [] },
      { slug: "updates", label: "Game update", records: Array.isArray(data?.updates) ? data.updates : [] },
      { slug: "awards", label: "Award", records: Array.isArray(data?.awards) ? data.awards : [] },
      { slug: "franchises", label: "Franchise", records: Array.isArray(data?.franchises) ? data.franchises : [] },
      { slug: "financials", label: "Financial record", records: Array.isArray(data?.financials) ? data.financials : [] },
      { slug: "markets", label: "Public company", records: Array.isArray(data?.markets) ? data.markets : [] },
      { slug: "stores", label: "Store", records: Array.isArray(data?.stores) ? data.stores : [] },
      { slug: "newsroom", label: "News item", records: Array.isArray(data?.newsroom) ? data.newsroom : [] },
      { slug: "reports", label: "Report", records: Array.isArray(data?.reports) ? data.reports : [] },
      { slug: "recognition", label: "Recognition", records: Array.isArray(data?.recognition) ? data.recognition : [] },
      { slug: "data-sources", label: "Data source", records: Array.isArray(data?.sources) ? data.sources : [] },
      { slug: "data-activity", label: "Data activity", records: Array.isArray(data?.activity) ? data.activity : [] }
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
      const latestData = window.GIAWorkspace?.getSnapshot?.() || data;
      const recordMatches = searchSets(latestData).flatMap((set) => set.records.map((record) => ({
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
        if (heading.hasAttribute("data-no-sort")) return;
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

  function exportTable(button) {
    const table = button.closest(".directory-panel")?.querySelector(".data-table");
    if (!table || !table.tBodies[0] || !table.tBodies[0].rows.length) return;
    const exportableHeaders = Array.from(table.tHead?.rows[0]?.cells || []).filter((cell) => !cell.hasAttribute("data-no-export"));
    const exportableIndexes = exportableHeaders.map((cell) => Array.from(cell.parentElement.children).indexOf(cell));
    const headers = exportableHeaders.map((cell) => cell.querySelector(".table-sort span:first-child")?.textContent?.trim() || cell.textContent.trim());
    const rows = Array.from(table.tBodies[0].rows).map((row) =>
      exportableIndexes.map((index) => row.cells[index]?.textContent.trim() || "")
    );
    const quote = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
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
      const response = await fetch(SNAPSHOT_URL, { cache: "no-cache", headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Data snapshot unavailable");
      const data = await response.json();
      if (!data || data.schemaVersion !== 1) throw new Error("Unsupported data snapshot");
      snapshot = data;
      bindGlobalSearch(snapshot);
    } catch (error) {
      const localSnapshot = window.GIAWorkspace?.getSnapshot?.();
      if (localSnapshot) {
        snapshot = localSnapshot;
        bindGlobalSearch(snapshot);
      } else {
        const input = document.querySelector("#global-search");
        const results = document.querySelector("#search-results");
        if (input && results) {
          input.addEventListener("input", () => {
            if (!input.value.trim()) {
              results.classList.remove("is-open");
              results.replaceChildren();
              input.setAttribute("aria-expanded", "false");
              return;
            }
            results.innerHTML = '<div class="search-results-label">DATA STATUS</div><div class="search-result">Public records are unavailable. Module navigation is still available.</div>';
            results.classList.add("is-open");
            input.setAttribute("aria-expanded", "true");
          });
        }
      }
      console.warn("GAME INDUSTRY ATLAS: using available local data because the public snapshot could not be fetched.", error);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise, { once: true });
  } else {
    initialise();
  }
})();
