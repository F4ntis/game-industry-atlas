(() => {
  "use strict";

  const APP = document.querySelector("#app");
  const DATA_URL = "./data/snapshot.json";
  const MAP_STYLE = "https://tiles.openfreemap.org/styles/dark";
  const REPO_URL = "https://github.com/F4ntis/game-industry-atlas";
  const ABOUT_URL = "./about.html";
  const iconPaths = {
    overview: '<path d="M3 3h7v7H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 14h7v7H3z"/>',
    explore: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    developers: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5V3h8v2M8 12h8M12 9v6"/>',
    publishers: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h1m4 0h1m-6 4h1m4 0h1m-5 7v-4h4v4"/>',
    countries: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18"/>',
    cities: '<path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6M9 11h.01M15 11h.01"/>',
    games: '<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4m-2-2h4m6-1h.01M18 13h.01"/>',
    releases: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 9h18m-13 4h3m-3 4h7"/>',
    updates: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0118 6l2 6M4 12l2 6a7 7 0 0012.5-3"/>',
    awards: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 6H4v2a4 4 0 004 4m8-6h4v2a4 4 0 01-4 4m-4-1v6m-4 3h8m-7-3h6"/>',
    franchises: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="8" y="13" width="8" height="8" rx="1"/><path d="M11 7h2M8 11v2m8-2v2"/>',
    financials: '<path d="M3 3v18h18"/><path d="M7 14l4-4 3 2 6-7"/>',
    markets: '<path d="M3 21V9l4-4 4 4v12M11 21V3l4 4v14m0-7h6v7M6 13h2m-2 4h2m5-9h2"/>',
    stores: '<path d="M3 9l2-5h14l2 5M4 9v11h16V9M3 9h18M9 20v-6h6v6"/>',
    newsroom: '<path d="M4 4h14a2 2 0 012 2v14H6a2 2 0 01-2-2z"/><path d="M8 8h8M8 12h8m-8 4h5M4 18a2 2 0 01-2-2V6"/>',
    reports: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v5h5M8 12h8m-8 4h8m-8 4h5"/>',
    sources: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5m-16 7v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7"/>',
    activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    recognition: '<circle cx="12" cy="8" r="5"/><path d="M8.5 12l-1 9 4.5-2 4.5 2-1-9"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    building: '<path d="M3 21h18M5 21V6l7-3 7 3v15M9 9h.01M15 9h.01M9 13h.01M15 13h.01M10 21v-4h4v4"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5m-16 7c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    external: '<path d="M14 4h6v6m0-6-9 9"/><path d="M18 13v6a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9h.01"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0112-2L20 12M4 12l2.4 5a7 7 0 0012-2"/>'
  };

  const icon = (name, extra = "") => '<svg class="' + extra + '" viewBox="0 0 24 24" aria-hidden="true">' + (iconPaths[name] || iconPaths.info) + '</svg>';
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);

  const navGroups = [
    { label: "DISCOVER", items: [
      ["overview", "Overview", "Global industry dashboard"],
      ["explore", "Explore map", "Companies and studios around the world"],
      ["developers", "Developers", "Game development studios and teams"],
      ["publishers", "Publishers", "Publishers and publishing labels"],
      ["countries", "Countries", "Country and regional explorer"],
      ["cities", "Cities", "Game industry cities and offices"]
    ]},
    { label: "GAME DATABASE", items: [
      ["games", "Games library", "Searchable game encyclopedia"],
      ["releases", "Release calendar", "Upcoming and historical releases"],
      ["updates", "Game updates", "Patches, hotfixes and announcements"],
      ["awards", "Awards", "Awards, nominations and winners"],
      ["franchises", "Franchises", "Series and connected universes"]
    ]},
    { label: "INDUSTRY INTELLIGENCE", items: [
      ["financials", "Financial insights", "Sales, revenue and company financials"],
      ["markets", "Public companies", "Listed companies, tickers and filings"],
      ["stores", "Stores & distribution", "Storefronts, fees and distribution"],
      ["newsroom", "Newsroom", "Verified gaming industry news"],
      ["reports", "Monthly reports", "Monthly industry research and analysis"]
    ]},
    { label: "SYSTEM", items: [
      ["data-sources", "Data sources", "Connectors, provenance and freshness"],
      ["data-activity", "Data activity", "Imports, validation and review queue"],
      ["recognition", "Recognition", "Industry awards and recognitions"]
    ]}
  ];

  const sections = {
    explore: {
      title: "Explore map", eyebrow: "GLOBAL ATLAS",
      description: "Explore the global games industry through verified studios, publishers and office locations.",
      icon: "explore", scope: "Public organization locations and geographic reference data.",
      capabilities: ["Developer and publisher layers", "Map navigation and zoom controls", "Country and source filters", "Coordinate precision and evidence"],
      columns: ["Company", "Location", "Country", "Organization role", "Source"],
      emptyTitle: "No verified locations in this snapshot",
      emptyDescription: "The interactive basemap is available. Company markers will appear only after public locations and coordinate evidence pass the project's review and redistribution checks.",
      map: true
    },
    developers: {
      title: "Developers", eyebrow: "COMPANY DIRECTORY",
      description: "A structured directory of game studios, development teams and co-development companies.",
      icon: "developers", scope: "Organization units with developer roles.",
      capabilities: ["Browse studio profiles", "Filter by country and name", "Trace parent organizations", "Connect studios to released games"],
      columns: ["Studio / organization", "Country", "City", "Status", "Last verified"],
      emptyTitle: "No verified studios imported",
      emptyDescription: "The discovery process is being prepared. Automatically discovered organizations remain candidates until reviewed."
    },
    publishers: {
      title: "Publishers", eyebrow: "COMPANY DIRECTORY",
      description: "A global directory of publishing companies, labels and publishing divisions.",
      icon: "publishers", scope: "Organization units with publisher roles.",
      capabilities: ["Explore publishing portfolios", "Trace parent and subsidiary relations", "Filter by country and market", "Compare publisher activity"],
      columns: ["Publisher", "Country", "City", "Organization type", "Last verified"],
      emptyTitle: "No verified publishers imported",
      emptyDescription: "Publisher records will enter the public catalogue only after identity and source review."
    },
    countries: {
      title: "Countries", eyebrow: "GEOGRAPHY",
      description: "Explore the games industry by country, region and data coverage.",
      icon: "countries", scope: "ISO countries, administrative regions and evidence-backed aggregates.",
      capabilities: ["Country profiles", "Regional company distribution", "Data completeness indicators", "Compare verified records"],
      columns: ["Country", "Developers", "Publishers", "Cities", "Coverage"],
      emptyTitle: "Country analytics are awaiting source data",
      emptyDescription: "Country totals will be calculated from verified records in the database, not inferred from global market size."
    },
    cities: {
      title: "Cities", eyebrow: "GEOGRAPHY",
      description: "Discover game development hubs and the companies operating in each city.",
      icon: "cities", scope: "Cities, administrative regions and organization-location links.",
      capabilities: ["City profiles", "Nearby studio discovery", "Public office locations", "Location source and precision"],
      columns: ["City", "Country", "Organizations", "Known offices", "Last checked"],
      emptyTitle: "No city records have been imported",
      emptyDescription: "City pages will be generated from verified organization-location links and geographic reference data."
    },
    games: {
      title: "Games library", eyebrow: "GAME DATABASE",
      description: "A connected encyclopedia of games, releases, franchises, studios and publishers.",
      icon: "games", scope: "Canonical game records and platform-specific releases.",
      capabilities: ["Search titles and aliases", "Filter by status and platform", "Explore release history", "Connect games to companies"],
      columns: ["Game", "Developer", "Publisher", "Platforms", "Release status"],
      emptyTitle: "The games catalogue is not populated yet",
      emptyDescription: "No game facts are fabricated for the interface. Game records will be added with external identifiers and source evidence."
    },
    releases: {
      title: "Release calendar", eyebrow: "GAME DATABASE",
      description: "A chronological view of announced and confirmed game releases by platform and region.",
      icon: "releases", scope: "Platform and regional release records.",
      capabilities: ["Upcoming and historical releases", "Release date changes", "Announcement versus confirmed date", "Platform and region filters"],
      columns: ["Game", "Platform", "Release date", "Region", "Date status"],
      emptyTitle: "No confirmed release dates are available",
      emptyDescription: "Dates will be displayed with their source and certainty status. Rumours will not be mixed with official announcements."
    },
    updates: {
      title: "Game updates", eyebrow: "GAME DATABASE",
      description: "Track official game announcements, patches, hotfixes, expansions and post-launch updates.",
      icon: "updates", scope: "Source-backed game news and update events.",
      capabilities: ["Global update feed", "Per-game history", "Publication and detection timestamps", "Duplicate detection"],
      columns: ["Game", "Update", "Summary", "Published", "Source"],
      emptyTitle: "Update collectors are not connected",
      emptyDescription: "The feed will show source-backed announcements only, with an explicit publication date."
    },
    awards: {
      title: "Awards", eyebrow: "GAME DATABASE",
      description: "A historical archive of game, studio and industry awards, nominations and winners.",
      icon: "awards", scope: "Award ceremonies, categories, nominees and outcomes.",
      capabilities: ["Year-by-year award history", "Award ceremony profiles", "Link awards to games and studios", "Track nominees and winners"],
      columns: ["Award", "Edition", "Category", "Nominee", "Outcome"],
      emptyTitle: "Award archives have not been imported",
      emptyDescription: "Award results will be tied to a specific ceremony, category and year, with an authoritative source."
    },
    franchises: {
      title: "Franchises", eyebrow: "GAME DATABASE",
      description: "Explore game series, fictional universes, sequels, prequels, remakes and spin-offs.",
      icon: "franchises", scope: "Game-to-franchise and game-to-game relationships.",
      capabilities: ["Series timelines", "Relationship graphs", "Remake and remaster lineage", "Connected game profiles"],
      columns: ["Franchise", "Games", "Relations", "First release", "Last release"],
      emptyTitle: "Franchise relations are not available yet",
      emptyDescription: "Series and game relationships will be created from source-backed evidence rather than title similarity alone."
    },
    financials: {
      title: "Financial insights", eyebrow: "INDUSTRY INTELLIGENCE",
      description: "Separate, source-backed information about game sales, revenue, budgets and company results.",
      icon: "financials", scope: "Financial observations, periods, currencies and methodology.",
      capabilities: ["Official results and estimates clearly separated", "Currency and reporting-period filters", "Financial source and methodology notes", "Explicit undisclosed states"],
      columns: ["Entity / game", "Metric", "Value", "Period", "Source"],
      emptyTitle: "No verified financial observations",
      emptyDescription: "The platform will not estimate undisclosed profit or present owner estimates as sold copies. Financial information requires a source and method."
    },
    markets: {
      title: "Public companies", eyebrow: "INDUSTRY INTELLIGENCE",
      description: "Explore listed gaming companies, their exchanges, tickers, filings and market-data freshness.",
      icon: "markets", scope: "Issuers, securities, exchange listings and licensed market observations.",
      capabilities: ["Company and ticker profiles", "Regulatory filings", "Realtime versus delayed data labels", "Provider and redistribution status"],
      columns: ["Issuer", "Ticker", "Exchange", "Currency", "Market-data status"],
      emptyTitle: "Market data providers are not configured",
      emptyDescription: "No prices will be shown until a provider and display / redistribution rights are confirmed."
    },
    stores: {
      title: "Stores & distribution", eyebrow: "INDUSTRY INTELLIGENCE",
      description: "Compare PC, console and mobile storefronts, publishing terms, distribution options and public fee schedules.",
      icon: "stores", scope: "Storefronts, publishing programmes, fees, regions and offer metadata.",
      capabilities: ["Store profiles", "Publicly documented revenue shares", "Pricing and regional availability", "Commercial terms and effective dates"],
      columns: ["Store", "Store type", "Public fee", "Regions", "Last checked"],
      emptyTitle: "Store terms have not been verified yet",
      emptyDescription: "Fees and commercial conditions will be recorded with a source and effective date. Private contract terms will remain undisclosed."
    },
    newsroom: {
      title: "Newsroom", eyebrow: "INDUSTRY INTELLIGENCE",
      description: "An editorial layer for verified announcements, industry developments and source-linked explainers.",
      icon: "newsroom", scope: "Editorial drafts, source events and publication records.",
      capabilities: ["Source-linked news cards", "Human-reviewed articles", "Topic and company filters", "Publication date and provenance"],
      columns: ["Headline", "Summary", "Related entity", "Published", "Source"],
      emptyTitle: "The newsroom is awaiting verified source events",
      emptyDescription: "Automation may prepare drafts, but narrative articles will not be published without editorial approval."
    },
    reports: {
      title: "Monthly reports", eyebrow: "INDUSTRY INTELLIGENCE",
      description: "Monthly summaries of notable releases, studio activity, awards, market disclosures and industry trends.",
      icon: "reports", scope: "Period snapshots, verified metrics and editorial analysis.",
      capabilities: ["Monthly industry summaries", "Transparent methods and coverage notes", "Downloadable report archive", "Documented data cutoff"],
      columns: ["Report", "Period", "Methodology", "Data cutoff", "Publication"],
      emptyTitle: "No monthly reports have been generated",
      emptyDescription: "Reports will be built from a documented data cutoff and methodology, then reviewed before publication."
    },
    "data-sources": {
      title: "Data sources", eyebrow: "SYSTEM",
      description: "A registry of external APIs, public records, official pages and their data-use conditions.",
      icon: "sources", scope: "Connectors, source policies, rights, quotas and freshness rules.",
      capabilities: ["Connector health", "Attribution and retention policies", "Per-source freshness status", "Review and disable sources"],
      columns: ["Source", "Connector", "Rights review", "Last sync", "Health"],
      emptyTitle: "No data connectors are active",
      emptyDescription: "Connectors will be enabled one by one after API, attribution, retention, rate-limit and redistribution checks."
    },
    "data-activity": {
      title: "Data activity", eyebrow: "SYSTEM",
      description: "Monitor imports, validation, deduplication, failed jobs and manual review decisions.",
      icon: "activity", scope: "Ingestion runs, job attempts, validation and review activity.",
      capabilities: ["Import history", "Validation errors", "Retry and pause state", "Candidate review queue"],
      columns: ["Run", "Source", "Started", "Records seen", "Status"],
      emptyTitle: "No ingestion runs have been recorded",
      emptyDescription: "Scheduled discovery and import jobs will appear here after the first connector run."
    },
    recognition: {
      title: "Recognition", eyebrow: "INDUSTRY HISTORY",
      description: "A cross-project view of the awards, honours and milestones recorded across the games industry.",
      icon: "recognition", scope: "Award ceremonies, nomination records and recognized entities.",
      capabilities: ["Explore award programmes", "Filter by year and category", "Link organizations and games", "Verify ceremony records"],
      columns: ["Programme", "Latest year", "Organizer", "Editions", "Website"],
      emptyTitle: "Recognition records are not loaded",
      emptyDescription: "The recognition overview will aggregate the same verified award records used by the awards directory."
    }
  };

  const defaultSources = [
    { name: "IGDB", category: "Games and companies", status: "not_configured", rights: "Provider setup and terms review required" },
    { name: "Steam News", category: "Game announcements", status: "not_configured", rights: "Official public endpoints; terms review pending" },
    { name: "Company sources", category: "Official websites and public registers", status: "not_configured", rights: "Reviewed source by source" },
    { name: "Market data", category: "Listed companies and financial observations", status: "review_required", rights: "Commercial use and redistribution must be confirmed" }
  ];

  const LOCAL_WORKSPACE_KEY = "gia-local-workspace-v1";
  const LOCAL_COLLECTIONS = [
    "organizations", "games", "countries", "cities", "mapLocations",
    "sources", "activity", "releases", "updates", "awards", "franchises",
    "financials", "markets", "stores", "newsroom", "reports", "recognition"
  ];
  let baseSnapshot = {
    organizations: [], games: [], countries: [], cities: [], mapLocations: [],
    sources: defaultSources, activity: []
  };
  let snapshot = { ...baseSnapshot };
  let mapInstance = null;

  function readLocalWorkspace() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_WORKSPACE_KEY) || "null");
      if (parsed && parsed.schemaVersion === 1 && parsed.records && typeof parsed.records === "object") {
        return parsed;
      }
    } catch (error) {
      console.warn("Local workspace data could not be read.", error);
    }
    return { schemaVersion: 1, updatedAt: null, records: {} };
  }

  function writeLocalWorkspace(workspace) {
    try {
      workspace.schemaVersion = 1;
      workspace.updatedAt = new Date().toISOString();
      localStorage.setItem(LOCAL_WORKSPACE_KEY, JSON.stringify(workspace));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Local storage is unavailable or full."
      };
    }
  }

  function collectionForSection(slug) {
    if (slug === "developers" || slug === "publishers") return "organizations";
    if (slug === "data-sources") return "sources";
    if (slug === "data-activity") return "activity";
    return slug;
  }

  function validLocalId() {
    return window.crypto?.randomUUID
      ? window.crypto.randomUUID()
      : "gia-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function refreshSnapshotFromLocal() {
    const local = readLocalWorkspace();
    snapshot = { ...baseSnapshot };

    for (const key of LOCAL_COLLECTIONS) {
      const published = Array.isArray(baseSnapshot[key]) ? baseSnapshot[key] : [];
      const localRows = Array.isArray(local.records[key]) ? local.records[key] : [];
      snapshot[key] = [...published, ...localRows];
    }

    const localOrganizations = Array.isArray(local.records.organizations) ? local.records.organizations : [];
    const localLocations = localOrganizations
      .filter((record) => record.longitude !== null && record.longitude !== undefined && String(record.longitude).trim() !== "")
      .filter((record) => record.latitude !== null && record.latitude !== undefined && String(record.latitude).trim() !== "")
      .filter((record) => Number.isFinite(Number(record.longitude)) && Number.isFinite(Number(record.latitude)))
      .filter((record) => Number(record.longitude) >= -180 && Number(record.longitude) <= 180)
      .filter((record) => Number(record.latitude) >= -90 && Number(record.latitude) <= 90)
      .map((record) => ({
        id: record.id + "-location",
        organizationId: record.id,
        displayName: record.displayName || record.name || "Local organization",
        cityName: record.cityName || null,
        countryName: record.countryName || null,
        countryCode: record.countryCode || null,
        longitude: Number(record.longitude),
        latitude: Number(record.latitude),
        roles: Array.isArray(record.roles) ? record.roles : [],
        sourceName: "Local workspace"
      }));

    snapshot.mapLocations = [
      ...(Array.isArray(baseSnapshot.mapLocations) ? baseSnapshot.mapLocations : []),
      ...(Array.isArray(local.records.mapLocations) ? local.records.mapLocations : []),
      ...localLocations
    ];
  }

  function createLocalRecord(slug, record) {
    const workspace = readLocalWorkspace();
    const collection = collectionForSection(slug);
    workspace.records[collection] = Array.isArray(workspace.records[collection]) ? workspace.records[collection] : [];
    const next = { ...record, id: record.id || validLocalId(), local: true };
    if (collection === "organizations") {
      const role = slug === "publishers" ? "publisher" : "developer";
      next.roles = Array.isArray(next.roles) ? [...new Set(next.roles)] : [role];
      if (!next.roles.includes(role)) next.roles.push(role);
    }
    workspace.records[collection].push(next);
    const saved = writeLocalWorkspace(workspace);
    if (!saved.ok) return saved;
    refreshSnapshotFromLocal();
    renderPage();
    return { ok: true, record: next };
  }

  function updateLocalRecord(slug, id, updates) {
    const workspace = readLocalWorkspace();
    const collection = collectionForSection(slug);
    const records = Array.isArray(workspace.records[collection]) ? workspace.records[collection] : [];
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) return { ok: false, error: "This record is not stored locally on this device." };
    records[index] = { ...records[index], ...updates, id, local: true };
    const saved = writeLocalWorkspace(workspace);
    if (!saved.ok) return saved;
    refreshSnapshotFromLocal();
    renderPage();
    return { ok: true, record: records[index] };
  }

  function deleteLocalRecord(slug, id) {
    const workspace = readLocalWorkspace();
    const collection = collectionForSection(slug);
    const records = Array.isArray(workspace.records[collection]) ? workspace.records[collection] : [];
    const index = records.findIndex((record) => record.id === id);
    if (index < 0) return { ok: false, error: "This record is not stored locally on this device." };
    if (collection === "organizations") {
      const role = slug === "publishers" ? "publisher" : "developer";
      const remainingRoles = (records[index].roles || []).filter((value) => value !== role);
      if (remainingRoles.length) records[index] = { ...records[index], roles: remainingRoles };
      else records.splice(index, 1);
    } else {
      records.splice(index, 1);
    }
    const saved = writeLocalWorkspace(workspace);
    if (!saved.ok) return saved;
    refreshSnapshotFromLocal();
    renderPage();
    return { ok: true };
  }

  function importLocalData(payload) {
    const incoming = payload && typeof payload === "object"
      ? (payload.records && typeof payload.records === "object" ? payload.records : payload)
      : null;
    if (!incoming) return { ok: false, error: "The selected file is not a valid JSON data export." };

    const workspace = readLocalWorkspace();
    const allowed = new Set(LOCAL_COLLECTIONS);
    const nextRecords = {};
    let imported = 0;

    for (const key of Object.keys(incoming)) {
      if (!allowed.has(key) || !Array.isArray(incoming[key])) continue;
      nextRecords[key] = incoming[key].filter((row) => row && typeof row === "object").map((row) => ({
        ...row,
        id: row.id || validLocalId(),
        local: true
      }));
      imported += nextRecords[key].length;
    }

    if (Array.isArray(incoming.developers) || Array.isArray(incoming.publishers)) {
      const organizations = [...(nextRecords.organizations || workspace.records.organizations || [])];
      for (const [key, role] of [["developers", "developer"], ["publishers", "publisher"]]) {
        for (const row of incoming[key] || []) {
          if (!row || typeof row !== "object") continue;
          organizations.push({
            ...row,
            id: row.id || validLocalId(),
            roles: [...new Set([...(Array.isArray(row.roles) ? row.roles : []), role])],
            local: true
          });
          imported += 1;
        }
      }
      nextRecords.organizations = organizations;
      delete nextRecords.developers;
      delete nextRecords.publishers;
    }

    if (!imported) return { ok: false, error: "No supported record collections were found in this JSON file." };
    const mergedRecords = { ...workspace.records };
    for (const [key, rows] of Object.entries(nextRecords)) {
      const existing = Array.isArray(mergedRecords[key]) ? mergedRecords[key] : [];
      const byId = new Map(existing.map((record) => [record.id, record]));
      for (const row of rows) byId.set(row.id, row);
      mergedRecords[key] = Array.from(byId.values());
    }
    workspace.records = mergedRecords;
    const saved = writeLocalWorkspace(workspace);
    if (!saved.ok) return saved;
    refreshSnapshotFromLocal();
    renderPage();
    return { ok: true, imported };
  }

  function exportLocalData() {
    const workspace = readLocalWorkspace();
    return JSON.stringify({
      application: "GAME INDUSTRY ATLAS",
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      records: workspace.records
    }, null, 2);
  }

  window.GIAWorkspace = {
    getSnapshot() { return snapshot; },
    getLocalRecords(slug) {
      const workspace = readLocalWorkspace();
      const collection = collectionForSection(slug);
      const rows = Array.isArray(workspace.records[collection]) ? workspace.records[collection] : [];
      return slug === "developers"
        ? rows.filter((record) => (record.roles || []).includes("developer"))
        : slug === "publishers"
          ? rows.filter((record) => (record.roles || []).includes("publisher"))
          : rows;
    },
    addRecord: createLocalRecord,
    updateRecord: updateLocalRecord,
    deleteRecord: deleteLocalRecord,
    importData: importLocalData,
    exportData: exportLocalData,
    clearLocalData() {
      try {
        localStorage.removeItem(LOCAL_WORKSPACE_KEY);
        refreshSnapshotFromLocal();
        renderPage();
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : "Local storage could not be cleared." };
      }
    }
  };

  function parseRoute() {
    const raw = window.location.hash.slice(1) || "/";
    const [encodedPath, query = ""] = raw.split("?", 2);
    let path = encodedPath;
    try {
      path = decodeURIComponent(encodedPath);
    } catch {
      path = "/";
    }
    const slug = path.split("/").filter(Boolean).join("/") || "overview";
    return { slug: (slug === "index.html" || slug === "main") ? "overview" : slug, params: new URLSearchParams(query) };
  }
  function go(route, query = "") {
    window.location.hash = "#/" + (route === "overview" ? "" : route) + (query ? "?" + query : "");
  }

  function statusLabel(status) {
    if (status === "active" || status === "succeeded") return ["Active", "active"];
    if (status === "review_required" || status === "conditional") return ["Rights review", "review"];
    if (status === "failed") return ["Failed", "review"];
    return ["Not configured", "off"];
  }

  function navMarkup(active) {
    return navGroups.map((group) => `
      <section class="nav-group">
        <h2 class="nav-group-title">${escapeHtml(group.label)}</h2>
        <div class="nav-list">
          ${group.items.map(([slug, label, description]) => `
            <a class="nav-link ${active === slug ? "is-active" : ""}" href="#/${slug === "overview" ? "" : slug}" ${active === slug ? 'aria-current="page"' : ""} title="${escapeHtml(description)}">
              <span class="nav-icon">${icon(slug === "overview" ? "overview" : slug)}</span>
              <span class="nav-label">${escapeHtml(label)}</span>
              ${active === slug ? '<span class="nav-indicator"></span>' : ""}
            </a>
          `).join("")}
        </div>
      </section>
    `).join("");
  }

  function shell(content, active) {
    return `
      <div class="app-layout">
        <button class="mobile-overlay" id="mobile-overlay" aria-label="Close navigation" tabindex="-1"></button>
        <aside class="sidebar" id="sidebar" aria-label="Main navigation">
          <div class="sidebar-head">
            <a class="brand" href="#/" aria-label="GAME INDUSTRY ATLAS overview">
              <img src="./assets/logo.webp" alt="" width="35" height="35">
              <span class="brand-copy"><span class="brand-main">GAME INDUSTRY <b>ATLAS</b></span><span class="brand-sub">GLOBAL INDUSTRY WORKSPACE</span></span>
            </a>
          </div>
          <nav class="sidebar-nav" aria-label="Workspace sections">${navMarkup(active)}</nav>
          <div class="sidebar-foot">
            <div class="demo-card"><div class="demo-head"><span class="demo-dot"></span> LOCAL WORKSPACE</div><p>Records you add are saved on this device. Use JSON import and export to move data between installations. Shared live data needs a hosted backend.</p></div>
            <a class="repo-link" href="${REPO_URL}" target="_blank" rel="noreferrer">${icon("external")}<span>Open-source repository</span><span class="external">↗</span></a>
            <div class="sidebar-version">GIA · WORKSPACE 0.7.0</div>
          </div>
        </aside>

        <div class="main-wrap">
          <header class="topbar">
            <button type="button" class="mobile-toggle" id="mobile-toggle" aria-label="Open navigation" aria-expanded="false">${icon("menu")}</button>
            <div class="search-wrap">
              <label class="global-search">
                ${icon("search")}
                <input id="global-search" type="search" placeholder="Search atlas modules…" autocomplete="off" aria-label="Search atlas modules">
                <span class="search-shortcut">CTRL K</span>
              </label>
              <div class="search-results" id="search-results" role="listbox" aria-label="Search results"></div>
            </div>
            <div class="topbar-spacer"></div>
            <div class="snapshot-status" id="snapshot-status" title="The public data snapshot is refreshed by the scheduled publisher.">
              <span class="snapshot-status-dot" aria-hidden="true"></span>
              <span id="snapshot-status-label">Static snapshot</span>
              <strong id="snapshot-status-time">Loading data status…</strong>
            </div>
            <button type="button" class="small-button snapshot-refresh-control" id="snapshot-refresh">Refresh data</button>
            <button type="button" class="small-button desktop-update-check" id="desktop-update-check" hidden>Check for updates</button>
            <span class="topbar-separator"></span>
            <span class="topbar-project">OPEN DATA · SOURCE FIRST</span>
            <div class="avatar" aria-label="Game Industry Atlas">GIA</div>
          </header>
          <main class="main-content" id="main" tabindex="-1">${content}
            <footer class="footer">
              <span>© <span id="current-year"></span> GAME INDUSTRY ATLAS · AGPL-3.0-ONLY</span>
              <span class="footer-links"><a href="./about.html">About the project</a><a href="${REPO_URL}/blob/main/README.md" target="_blank" rel="noreferrer">Documentation ↗</a><a href="${REPO_URL}" target="_blank" rel="noreferrer">GitHub ↗</a></span>
            </footer>
          </main>
        </div>
      </div>
    `;
  }

  function pageHeader(eyebrow, title, description, right = "") {
    return `
      <header class="page-header">
        <div><div class="page-eyebrow">${escapeHtml(eyebrow)}</div><h1 class="page-title">${escapeHtml(title)}</h1><p class="page-description">${escapeHtml(description)}</p></div>
        ${right ? '<div class="page-actions">' + right + '</div>' : ""}
      </header>
    `;
  }

  function sourceRows() {
    const sources = snapshot.sources?.length ? snapshot.sources : defaultSources;
    return sources.map((source) => {
      const [status, klass] = source.local ? ["LOCAL ENTRY", "review"] : statusLabel(source.status);
      return `<div class="source-row"><div><div class="source-name">${escapeHtml(source.name)}</div><div class="source-type">${escapeHtml(source.category || source.connector || "")}</div></div><span class="source-state ${klass}">${status}</span></div>`;
    }).join("");
  }

  function metric(label, value, detail, iconName) {
    return `<article class="metric-card"><div class="metric-head"><span>${escapeHtml(label)}</span><span class="metric-icon">${icon(iconName)}</span></div><div class="metric-value">${escapeHtml(value)}</div><div class="metric-detail">${escapeHtml(detail)}</div></article>`;
  }

  function publicLocationCount(role = "all") {
    return (snapshot.mapLocations || []).filter((location) => {
      if (role !== "all" && !(location.roles || []).includes(role)) return false;
      if (location.longitude === null || location.longitude === undefined || String(location.longitude).trim() === "") return false;
      if (location.latitude === null || location.latitude === undefined || String(location.latitude).trim() === "") return false;
      const longitude = Number(location.longitude);
      const latitude = Number(location.latitude);
      return Number.isFinite(longitude) && longitude >= -180 && longitude <= 180
        && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90;
    }).length;
  }

  function mapPanel(id, large = false, role = "all") {
    const count = publicLocationCount(role);
    return `
      <div class="map-stage ${large ? "large" : ""}">
        <div class="map-canvas" id="${id}" role="img" aria-label="Interactive world map showing public game industry locations"></div>
        <span class="map-corner-label">WORLD VIEW · WGS84</span>
        <div class="map-overlay"><b>${count.toLocaleString("en-US")} locations on map</b>${count ? "Published public coordinates and device-local markers are shown together." : "The map is interactive. Public markers appear after location evidence is approved; local markers appear after you save coordinates."}</div>
        <div class="map-error" id="${id}-error" hidden>Map tiles could not be loaded. Navigation and the rest of the atlas are still available.</div>
      </div>`;
  }
  function overviewPage() {
    const organizations = snapshot.organizations?.length ?? 0;
    const games = snapshot.games?.length ?? 0;
    const countries = snapshot.countries?.length ?? 0;
    return `
      <div class="page-stack">
        ${pageHeader("GLOBAL GAMING INDUSTRY", "Industry overview", "A connected view of the companies, games, markets and people behind the global gaming industry.", '<span class="chip"><span class="chip-dot"></span> Static public snapshot</span><span class="chip warning"><span class="chip-dot"></span> 30-minute publication cycle</span>')}
        <section class="metrics-grid">
          ${metric("COMPANIES IN WORKSPACE", organizations ? organizations.toLocaleString("en-US") : "—", organizations ? "Published and local entries" : "Add a local record to begin", "building")}
          ${metric("GAMES IN WORKSPACE", games ? games.toLocaleString("en-US") : "—", games ? "Published and local entries" : "Add a local game record to begin", "games")}
          ${metric("COUNTRIES IN WORKSPACE", countries ? countries.toLocaleString("en-US") : "—", countries ? "Published and local entries" : "Add a country record to begin", "countries")}
          ${metric("SOURCES LISTED", String((snapshot.sources || []).length), "Published and local registry entries", "sources")}
        </section>

        <section class="content-grid">
          <article class="panel panel-pad">
            <div class="panel-header"><div><div class="panel-eyebrow">GEOGRAPHIC DISCOVERY</div><h2 class="panel-title">Global atlas</h2></div><a class="small-button" href="#/explore">Open full map ${icon("arrow")}</a></div>
            ${mapPanel("overview-map")}
          </article>
          <article class="panel panel-pad">
            <div class="panel-header"><div><div class="panel-eyebrow">INGESTION MONITOR</div><h2 class="panel-title">Data source health</h2></div><a class="small-button" href="#/data-sources">Registry ${icon("arrow")}</a></div>
            <div class="source-list">${sourceRows()}</div>
            <div class="source-note">A source is not enabled just because it is publicly reachable. Terms, attribution, rate limits and redistribution rights must be reviewed.</div>
          </article>
        </section>

        <section class="content-grid">
          <article class="panel panel-pad">
            <div class="panel-header"><div><div class="panel-eyebrow">SYSTEM ACTIVITY</div><h2 class="panel-title">Recent ingestion runs</h2></div><a class="small-button" href="#/data-activity">Activity ${icon("arrow")}</a></div>
            ${snapshot.activity?.length ? renderActivity(snapshot.activity.slice(0,4)) : '<div class="activity-empty">' + icon("activity") + '<strong>No ingestion runs recorded</strong><span>Scheduled discovery and import jobs will appear here after a source connector completes its first run.</span></div>'}
          </article>
          <article class="panel panel-pad">
            <div class="panel-header"><div><div class="panel-eyebrow">DATA GOVERNANCE</div><h2 class="panel-title">Evidence before visibility</h2></div><span class="chip success">Source first</span></div>
            <div class="about-card"><h3>Public records need provenance</h3><p>Important facts require a source, observation time, review state and applicable data-use rights. Unknown sales, budgets, addresses and awards remain unknown until supported by evidence.</p></div>
          </article>
        </section>

        <section>
          <div class="panel-header"><div><div class="panel-eyebrow">EXPLORE THE PLATFORM</div><h2 class="panel-title">Atlas modules</h2></div><span class="panel-meta">18 MODULES</span></div>
          <div class="module-grid">
            ${["developers","publishers","countries","games","releases","awards"].map((slug, index) => {
              const config = sections[slug];
              return `<a class="module-card" href="#/${slug}"><div class="module-card-top"><span>0${index + 1} / ${escapeHtml(config.eyebrow)}</span><span>${icon("arrow")}</span></div><h3>${escapeHtml(config.title)}</h3><p>${escapeHtml(config.description)}</p></a>`;
            }).join("")}
          </div>
        </section>
        <div class="notice-panel">${icon("info")}<span><b>Hosting note:</b> this is the static GitHub Pages interface. The Next.js API, PostgreSQL/PostGIS database and background ingestion worker require a separate server deployment. The interface does not pretend that those services are online.</span></div>
      </div>`;
  }

  function renderActivity(items) {
    if (!items.length) return '<div class="activity-empty"><strong>No activity recorded</strong></div>';
    return '<div class="source-list">' + items.map((item) => {
      const [state, klass] = item.local ? ["LOCAL NOTE", "review"] : statusLabel(item.status);
      return `<div class="source-row"><div><div class="source-name">${escapeHtml(item.source || item.connector || "Import run")}</div><div class="source-type">${escapeHtml(item.startedAt || item.createdAt || "Date not recorded")}</div></div><span class="source-state ${klass}">${state}</span></div>`;
    }).join("") + '</div>';
  }

  function recordsFor(slug) {
    if (slug === "developers") return (snapshot.organizations || []).filter((record) => (record.roles || []).includes("developer"));
    if (slug === "publishers") return (snapshot.organizations || []).filter((record) => (record.roles || []).includes("publisher"));
    if (slug === "games") return snapshot.games || [];
    if (slug === "countries") return snapshot.countries || [];
    if (slug === "cities") return snapshot.cities || [];
    if (slug === "data-sources") return snapshot.sources || [];
    if (slug === "data-activity") return snapshot.activity || [];
    return snapshot[slug] || [];
  }

  function recordCells(record, slug) {
    if (Array.isArray(record.cells)) return record.cells;
    if (slug === "developers" || slug === "publishers") {
      return [record.displayName || record.name, record.countryName || "Not disclosed", record.cityName || "Not disclosed", record.operatingStatus || record.unitType || "Not disclosed", record.lastVerifiedAt || "Not verified"];
    }
    if (slug === "games") {
      return [record.title || record.name, record.developers?.map((row) => row.name).join(", ") || "Not disclosed", record.publishers?.map((row) => row.name).join(", ") || "Not disclosed", (record.platforms || []).join(", ") || "Not disclosed", record.developmentStatus || "Unknown"];
    }
    if (slug === "data-sources") {
      const state = statusLabel(record.status)[0];
      return [record.name, record.category, record.rights || "Not reviewed", record.lastSyncAt || "No sync", state];
    }
    if (slug === "data-activity") {
      return [record.id || "Run", record.source || record.connector, record.startedAt || "Not recorded", String(record.recordsSeen ?? "—"), record.local ? "LOCAL NOTE" : statusLabel(record.status)[0]];
    }
    return record.cells || [record.name || record.title || "Not disclosed", record.countryName || record.country || "—", record.status || "—", record.source || "—"];
  }

  function tableMarkup(config, rows, slug) {
    const filteredRows = rows.map((row) => recordCells(row, slug));
    const localRows = rows.filter((row) => row.local).length;
    const toolbar = `
      <div class="directory-local-tools">
        <span class="local-storage-note">LOCAL WORKSPACE · saved on this device</span>
        <button class="small-button" type="button" data-local-add="${escapeHtml(slug)}">+ Add record</button>
        <button class="small-button" type="button" data-local-import>Import JSON</button>
        <button class="small-button" type="button" data-local-export>Export JSON</button>
        <button class="small-button local-reset-button" type="button" data-local-reset>Clear local data</button>
      </div>`;
    return `
      <div class="directory-panel" data-directory="${escapeHtml(slug)}" data-columns="${escapeHtml(JSON.stringify(config.columns))}">
        <div class="directory-head">
          <div>
            <div class="directory-title">Records</div>
            <div class="directory-count">${filteredRows.length.toLocaleString("en-US")} records · ${localRows.toLocaleString("en-US")} saved locally</div>
          </div>
          ${toolbar}
        </div>
        <div class="table-wrap">
          ${filteredRows.length ? `
            <table class="data-table">
              <thead><tr>${config.columns.map((column) => '<th>' + escapeHtml(column) + '</th>').join("")}<th scope="col" data-no-export data-no-sort>Local actions</th></tr></thead>
              <tbody>${rows.map((row, rowIndex) => {
                const cells = filteredRows[rowIndex];
                const actions = row.local
                  ? '<button class="row-action" type="button" data-local-edit="' + escapeHtml(row.id) + '" data-local-section="' + escapeHtml(slug) + '">Edit</button><button class="row-action danger" type="button" data-local-delete="' + escapeHtml(row.id) + '" data-local-section="' + escapeHtml(slug) + '">Delete</button>'
                  : '<span class="row-origin">Published</span>';
                return '<tr data-record-id="' + escapeHtml(row.id || "") + '">' + config.columns.map((_, index) => '<td>' + escapeHtml(cells[index] ?? "Not disclosed") + '</td>').join("") + '<td class="table-actions" data-no-export>' + actions + '</td></tr>';
              }).join("")}</tbody>
            </table>
          ` : `
            <div class="empty-state">
              <div class="empty-icon">${icon(config.icon)}</div>
              <h3>${escapeHtml(config.emptyTitle)}</h3>
              <p>${escapeHtml(config.emptyDescription)}</p>
              <p class="local-empty-note">You can add your own records here. They are stored locally and are not published to the public database.</p>
              <button class="small-button" type="button" data-local-add="${escapeHtml(slug)}">+ Add the first record</button>
            </div>
          `}
        </div>
      </div>`;
  }

  function renderMapFilter(params) {
    const selected = params.get("role") || "all";
    const count = publicLocationCount(selected);
    return `
      <div class="map-controls">
        <select class="control-select" id="map-role" aria-label="Organization role">
          <option value="all" ${selected === "all" ? "selected" : ""}>All organizations</option>
          <option value="developer" ${selected === "developer" ? "selected" : ""}>Developers</option>
          <option value="publisher" ${selected === "publisher" ? "selected" : ""}>Publishers</option>
        </select>
        <button class="small-button" id="map-reset" type="button">${icon("refresh")} Reset view</button>
        <span class="panel-meta">${count.toLocaleString("en-US")} locations in this layer</span>
      </div>`;
  }
  function sectionPage(slug, params) {
    const config = sections[slug];
    if (!config) return '<div class="page-stack">' + pageHeader("NOT FOUND", "Module not found", "This route is not part of the current atlas workspace.") + '<a class="small-button" href="#/">Return to overview</a></div>';

    const rows = recordsFor(slug);
    const query = (params.get("q") || "").trim().toLowerCase();
    const country = (params.get("country") || "").trim().toUpperCase();
    const filtered = rows.filter((record) => {
      const cells = recordCells(record, slug).join(" ").toLowerCase();
      const countryCode = String(record.countryCode || record.countryIso2 || "").toUpperCase();
      return (!query || cells.includes(query)) && (!country || countryCode === country);
    });
    const supportsFilters = slug !== "explore";
    const supportsCountryFilter = ["developers", "publishers", "games", "cities"].includes(slug);
    const action = slug === "explore"
      ? '<span class="chip"><span class="chip-dot"></span> MapLibre basemap</span>'
      : '<span class="chip warning"><span class="chip-dot"></span> Local workspace</span>';

    const mapMarkup = config.map ? renderMapFilter(params) + mapPanel("section-map", true, params.get("role") || "all") : "";
    const filterMarkup = supportsFilters ? `
      <form class="directory-tools" id="directory-filters">
        <input class="control-input" type="search" name="q" value="${escapeHtml(params.get("q") || "")}" placeholder="Search records…" aria-label="Search records">
        ${supportsCountryFilter ? '<input class="control-input" style="min-width:100px;width:115px;flex:0 0 auto" name="country" value="' + escapeHtml(country) + '" maxlength="2" placeholder="Country code" aria-label="ISO country code">' : ""}
        <button class="small-button" type="submit">${icon("search")} Apply filters</button>
        <button class="small-button" type="button" id="clear-filters">Clear</button>
      </form>` : "";

    return `
      <div class="page-stack">
        <div><div class="breadcrumb"><a href="#/">Overview</a><span>›</span><span>${escapeHtml(config.eyebrow)}</span></div>${pageHeader(config.eyebrow, config.title, config.description, action)}</div>
        <section class="info-grid">
          <article class="info-card"><div class="info-label">DATA SCOPE</div><p class="info-copy">${escapeHtml(config.scope)}</p></article>
          <article class="info-card"><div class="info-label">MODULE FUNCTIONS</div><div class="capability-list">${config.capabilities.map((value) => '<div class="capability">' + escapeHtml(value) + '</div>').join("")}</div></article>
        </section>
        ${mapMarkup}
        ${supportsFilters ? '<div class="directory-head"><div><div class="directory-title">Directory filters</div><div class="directory-count">Search and filter records from this device and the published snapshot.</div></div>' + filterMarkup + '</div>' : ""}
        ${slug === "data-sources" ? '<div class="notice-panel">' + icon("info") + '<span>This registry combines published source metadata with entries saved locally on this device. A local status label does not activate a connector or approve provider rights.</span></div>' : ""}
        ${slug === "explore" ? "" : tableMarkup(config, filtered, slug)}
      </div>`;
  }

  function aboutInlinePage() {
    return `
      <div class="page-stack">
        ${pageHeader("PROJECT / ABOUT", "The industry. Mapped.", "An open-source project to connect the people, companies, games, markets and milestones shaping the global video game industry.", '<a class="small-button" href="./about.html">Full project page ↗</a>')}
        <section class="info-grid">
          <article class="info-card"><div class="info-label">PROJECT PRINCIPLE</div><h3 class="panel-title">Evidence before estimates</h3><p class="info-copy">Every important public fact should have a source, an observation time and an explicit review state. Missing figures remain undisclosed.</p></article>
          <article class="info-card"><div class="info-label">TECHNICAL FOUNDATION</div><h3 class="panel-title">A modular platform</h3><p class="info-copy">Next.js, TypeScript, PostgreSQL, PostGIS and MapLibre form the server-backed application. GitHub Pages serves this static interface until a separate backend host is configured.</p></article>
        </section>
        <section class="module-grid">
          <article class="module-card"><div class="module-card-top"><span>01 / SOURCE</span>${icon("sources")}</div><h3>Provenance</h3><p>Keep source URLs, capture times, terms and evidence attached to important claims.</p></article>
          <article class="module-card"><div class="module-card-top"><span>02 / RIGHTS</span>${icon("recognition")}</div><h3>Rights-aware data</h3><p>Separate the rights to read, retain, display and redistribute data.</p></article>
          <article class="module-card"><div class="module-card-top"><span>03 / REVIEW</span>${icon("activity")}</div><h3>Human review</h3><p>Automatically discovered candidates do not become public facts without verification.</p></article>
        </section>
      </div>`;
  }

  function renderPage() {
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }
    const route = parseRoute();
    const content = route.slug === "overview" ? overviewPage()
      : route.slug === "about" ? aboutInlinePage()
      : sectionPage(route.slug, route.params);

    APP.innerHTML = shell(content, route.slug);
    const year = document.querySelector("#current-year");
    if (year) year.textContent = String(new Date().getFullYear());

    bindShell();
    if (route.slug === "explore") bindMap("section-map", true, route.params.get("role") || "all");
    if (route.slug === "overview") bindMap("overview-map", false, "all");
    bindSection(route.slug);
    syncSnapshotStatus();
  }

  function bindShell() {
    const sidebar = document.querySelector("#sidebar");
    const toggle = document.querySelector("#mobile-toggle");
    const overlay = document.querySelector("#mobile-overlay");
    const closeMenu = () => {
      sidebar?.classList.remove("is-open");
      overlay?.classList.remove("is-visible");
      toggle?.setAttribute("aria-expanded", "false");
    };
    toggle?.addEventListener("click", () => {
      const open = !sidebar.classList.contains("is-open");
      sidebar.classList.toggle("is-open", open);
      overlay.classList.toggle("is-visible", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    overlay?.addEventListener("click", closeMenu);
    sidebar?.querySelectorAll("a[href^='#/']").forEach((link) => link.addEventListener("click", closeMenu));

    const input = document.querySelector("#global-search");
    const results = document.querySelector("#search-results");
    const updateResults = () => {
      const query = input.value.trim().toLowerCase();
      if (!query) {
        results.classList.remove("is-open");
        results.innerHTML = "";
        return;
      }
      const matches = navGroups.flatMap((group) => group.items.map((item) => ({ ...{ slug: item[0], label: item[1], description: item[2] }, group: group.label })))
        .filter((item) => (item.label + " " + item.description + " " + item.group).toLowerCase().includes(query))
        .slice(0, 7);
      results.innerHTML = '<div class="search-results-label">ATLAS MODULES</div>' + (matches.length
        ? matches.map((item) => `<a class="search-result" role="option" href="#/${item.slug === "overview" ? "" : item.slug}">${icon(item.slug)}<span>${escapeHtml(item.label)}</span><small>${escapeHtml(item.group)}</small></a>`).join("")
        : '<div class="search-result">No matching modules</div>');
      results.classList.add("is-open");
    };
    input?.addEventListener("input", updateResults);
    input?.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        const first = results.querySelector("a[href]");
        if (first) window.location.hash = first.getAttribute("href").slice(1);
      }
      if (event.key === "Escape") results.classList.remove("is-open");
    });
  }

  function bindSection(slug) {
    const form = document.querySelector("#directory-filters");
    if (form) {
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const values = new FormData(form);
        const params = new URLSearchParams();
        const q = String(values.get("q") || "").trim();
        const country = String(values.get("country") || "").trim().toUpperCase();
        if (q) params.set("q", q);
        if (country) params.set("country", country);
        go(slug, params.toString());
      });
    }
    document.querySelector("#clear-filters")?.addEventListener("click", () => go(slug));
    document.querySelector("#map-role")?.addEventListener("change", (event) => {
      const params = new URLSearchParams(parseRoute().params);
      if (event.target.value === "all") params.delete("role");
      else params.set("role", event.target.value);
      go("explore", params.toString());
    });
    document.querySelector("#map-reset")?.addEventListener("click", () => {
      if (mapInstance) mapInstance.flyTo({ center: [0, 20], zoom: 1.65, essential: true });
    });
  }

  function bindMap(containerId, large, role = "all") {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (!window.maplibregl) {
      showMapError(containerId, "MapLibre could not be loaded from the CDN. Check the browser connection and reload.");
      return;
    }

    try {
      const map = new window.maplibregl.Map({
        container,
        style: MAP_STYLE,
        center: [0, 20],
        zoom: 1.65,
        minZoom: 1,
        maxZoom: 18,
        attributionControl: { compact: true },
        cooperativeGestures: true,
        renderWorldCopies: true
      });
      mapInstance = map;
      map.addControl(new window.maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
      map.addControl(new window.maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");

      map.on("error", (event) => {
        if (event?.error && !map.isStyleLoaded()) showMapError(containerId, "The map style or tiles could not be reached. Other atlas modules remain available.");
      });

      map.on("load", () => {
        const locations = (snapshot.mapLocations || []).filter((location) => role === "all" || (location.roles || []).includes(role));
        const geojson = {
          type: "FeatureCollection",
          features: locations.filter((location) => location.longitude !== null && location.longitude !== undefined && String(location.longitude).trim() !== "" && location.latitude !== null && location.latitude !== undefined && String(location.latitude).trim() !== "" && Number.isFinite(Number(location.longitude)) && Number.isFinite(Number(location.latitude)) && Number(location.longitude) >= -180 && Number(location.longitude) <= 180 && Number(location.latitude) >= -90 && Number(location.latitude) <= 90)
            .map((location) => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: [Number(location.longitude), Number(location.latitude)] },
              properties: {
                id: location.id || "",
                name: location.displayName || "Organization",
                city: location.cityName || "",
                country: location.countryName || location.countryCode || "",
                roles: (location.roles || []).join(" · "),
                source: location.sourceName || ""
              }
            }))
        };

        map.addSource("gia-public-locations", {
          type: "geojson",
          data: geojson,
          cluster: true,
          clusterRadius: 48,
          clusterMaxZoom: 13
        });
        map.addLayer({
          id: "gia-clusters",
          type: "circle",
          source: "gia-public-locations",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": ["step", ["get", "point_count"], "#b83b43", 10, "#d36a54", 30, "#e0a05c"],
            "circle-radius": ["step", ["get", "point_count"], 15, 10, 19, 30, 24],
            "circle-opacity": .88,
            "circle-stroke-width": 1,
            "circle-stroke-color": "rgba(255,255,255,.4)"
          }
        });
        map.addLayer({
          id: "gia-cluster-count",
          type: "symbol",
          source: "gia-public-locations",
          filter: ["has", "point_count"],
          layout: { "text-field": "{point_count_abbreviated}", "text-size": 10 },
          paint: { "text-color": "#ffffff" }
        });
        map.addLayer({
          id: "gia-individual-points",
          type: "circle",
          source: "gia-public-locations",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": "#ed6268",
            "circle-radius": 5,
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#fff"
          }
        });
        map.on("click", "gia-clusters", (event) => {
          const feature = map.queryRenderedFeatures(event.point, { layers: ["gia-clusters"] })[0];
          const coordinates = feature?.geometry?.coordinates;
          if (!coordinates) return;
          map.easeTo({ center: coordinates, zoom: Math.min(map.getZoom() + 2, 15) });
        });
        map.on("click", "gia-individual-points", (event) => {
          const feature = map.queryRenderedFeatures(event.point, { layers: ["gia-individual-points"] })[0];
          if (!feature) return;
          const properties = feature.properties || {};
          const coords = feature.geometry.coordinates;
          const popup = document.createElement("div");
          popup.className = "map-popup";
          const title = document.createElement("strong");
          title.textContent = properties.name || "Organization";
          const detail = document.createElement("p");
          detail.textContent = [properties.city, properties.country].filter(Boolean).join(", ") || "Location not disclosed";
          popup.append(title, detail);
          new window.maplibregl.Popup({ offset: 13, maxWidth: "260px" }).setLngLat(coords).setDOMContent(popup).addTo(map);
        });
        map.on("mouseenter", "gia-clusters", () => map.getCanvas().style.cursor = "pointer");
        map.on("mouseleave", "gia-clusters", () => map.getCanvas().style.cursor = "");
        map.on("mouseenter", "gia-individual-points", () => map.getCanvas().style.cursor = "pointer");
        map.on("mouseleave", "gia-individual-points", () => map.getCanvas().style.cursor = "");
        window.setTimeout(() => map.resize(), 120);
      });
    } catch (error) {
      showMapError(containerId, error instanceof Error ? error.message : "Map initialization failed.");
    }
  }

  function showMapError(containerId, message) {
    const element = document.getElementById(containerId + "-error");
    if (element) {
      element.textContent = message;
      element.hidden = false;
    }
  }

  const SNAPSHOT_REFRESH_INTERVAL = 30 * 60 * 1000;
  let snapshotRefreshInFlight = false;
  let snapshotRefreshState = "loading";
  let snapshotLastCheckedAt = null;

  function normalizeSnapshot(data) {
    if (!data || data.schemaVersion !== 1) throw new Error("Unsupported public snapshot schema.");
    return {
      ...data,
      organizations: Array.isArray(data.organizations) ? data.organizations : [],
      games: Array.isArray(data.games) ? data.games : [],
      countries: Array.isArray(data.countries) ? data.countries : [],
      cities: Array.isArray(data.cities) ? data.cities : [],
      mapLocations: Array.isArray(data.mapLocations) ? data.mapLocations : [],
      sources: Array.isArray(data.sources) ? data.sources : defaultSources,
      activity: Array.isArray(data.activity) ? data.activity : []
    };
  }

  function snapshotVersion(data) {
    return String(data?.snapshotVersion || data?.generatedAt || data?.mode || "unknown");
  }

  function syncSnapshotStatus() {
    const label = document.querySelector("#snapshot-status-label");
    const time = document.querySelector("#snapshot-status-time");
    const status = document.querySelector("#snapshot-status");
    if (!label || !time || !status) return;

    const published = baseSnapshot.mode === "static-published" && Boolean(baseSnapshot.generatedAt);
    const date = baseSnapshot.generatedAt ? new Date(baseSnapshot.generatedAt) : null;
    const validDate = date && Number.isFinite(date.getTime());
    const truncated = Object.values(baseSnapshot.truncated || {}).some(Boolean);
    label.textContent = published ? "PUBLIC DATA" : "PREVIEW DATA";
    if (validDate) {
      time.textContent = "Updated " + new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)
        + (truncated ? " · Partial catalogue" : "");
      status.title = "Snapshot generated " + date.toISOString() + ". Scheduled publication interval: 30 minutes.";
    } else {
      time.textContent = "Awaiting first publication";
      status.title = "This is the checked-in static preview. No generated database snapshot has been published yet.";
    }
    status.dataset.state = snapshotRefreshState === "error" || truncated ? "warning" : snapshotRefreshState;
    if (truncated) status.title += " One or more collections reached their export limit; see snapshot metadata for details.";
    if (snapshotRefreshState === "error") status.title += " Latest refresh attempt failed; the last available snapshot is kept.";
  }

  function applySnapshot(data) {
    baseSnapshot = normalizeSnapshot(data);
    refreshSnapshotFromLocal();
  }

  async function refreshSnapshot({ initial = false } = {}) {
    if (snapshotRefreshInFlight || document.querySelector(".local-record-dialog[open]")) return false;
    snapshotRefreshInFlight = true;
    try {
      const response = await fetch(DATA_URL, {
        cache: "no-store",
        headers: { Accept: "application/json", "Cache-Control": "no-cache" }
      });
      if (!response.ok) throw new Error("Public snapshot request returned HTTP " + response.status + ".");
      const incoming = normalizeSnapshot(await response.json());
      const changed = snapshotVersion(incoming) !== snapshotVersion(baseSnapshot);
      snapshotLastCheckedAt = new Date();
      snapshotRefreshState = "current";
      if (changed || initial) {
        applySnapshot(incoming);
        renderPage();
      } else {
        syncSnapshotStatus();
      }
      return true;
    } catch (error) {
      snapshotLastCheckedAt = new Date();
      snapshotRefreshState = "error";
      console.warn("The latest public snapshot could not be fetched; keeping the last available data.", error);
      syncSnapshotStatus();
      return false;
    } finally {
      snapshotRefreshInFlight = false;
    }
  }

  async function loadSnapshot() {
    const response = await fetch(DATA_URL, { cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("snapshot unavailable");
    applySnapshot(await response.json());
    snapshotRefreshState = "current";
    snapshotLastCheckedAt = new Date();
  }

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".search-wrap")) {
      document.querySelector("#search-results")?.classList.remove("is-open");
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      document.querySelector("#global-search")?.focus();
    }
    if (event.key === "Escape") {
      document.querySelector("#sidebar")?.classList.remove("is-open");
      document.querySelector("#mobile-overlay")?.classList.remove("is-visible");
      document.querySelector("#mobile-toggle")?.setAttribute("aria-expanded", "false");
      document.querySelector("#search-results")?.classList.remove("is-open");
    }
  });

  document.addEventListener("click", async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest("#snapshot-refresh");
    if (!button) return;
    button.disabled = true;
    button.textContent = "Refreshing…";
    await refreshSnapshot();
    const currentButton = document.querySelector("#snapshot-refresh");
    if (currentButton) {
      currentButton.disabled = false;
      currentButton.textContent = "Refresh data";
    }
  });

  window.addEventListener("hashchange", renderPage);
  loadSnapshot()
    .catch((error) => {
      snapshotRefreshState = "error";
      console.warn("Public snapshot is not available; starting with an empty local workspace.", error);
      baseSnapshot = {
        organizations: [], games: [], countries: [], cities: [], mapLocations: [],
        sources: defaultSources, activity: [], mode: "static-preview"
      };
      refreshSnapshotFromLocal();
    })
    .finally(() => {
      renderPage();
      window.setInterval(() => {
        if (!document.hidden) void refreshSnapshot();
      }, SNAPSHOT_REFRESH_INTERVAL);
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && snapshotLastCheckedAt
          && Date.now() - snapshotLastCheckedAt.getTime() >= SNAPSHOT_REFRESH_INTERVAL) {
          void refreshSnapshot();
        }
      });
    });
})();
