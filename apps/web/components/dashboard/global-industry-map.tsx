"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent } from "maplibre-gl";
import {
  AlertCircle,
  Building2,
  Crosshair,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Search,
} from "lucide-react";

type MapRole = "all" | "developer" | "publisher";

type MapLocation = {
  id: string;
  organizationId: string;
  displayName: string;
  roles: string[];
  locationKind: string;
  coordinatePrecision: string;
  cityName: string | null;
  countryCode: string | null;
  countryName: string | null;
  longitude: number;
  latitude: number;
  sourceName: string;
  sourceAttribution: string | null;
  attributionRequired: boolean;
};

type MapApiResponse = {
  data: MapLocation[];
  pagination: {
    returned: number;
    limit: number;
    truncated: boolean;
  };
};

type GeoJsonFeature = {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: MapLocation;
};

type GeoJsonCollection = {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
};

const EMPTY_COLLECTION: GeoJsonCollection = {
  type: "FeatureCollection",
  features: [],
};

const DEFAULT_STYLE = "https://tiles.openfreemap.org/styles/dark";
const SOURCE_ID = "gia-public-locations";
const CLUSTER_LAYER_ID = "gia-location-clusters";
const CLUSTER_COUNT_LAYER_ID = "gia-location-cluster-count";
const POINT_LAYER_ID = "gia-location-points";

function buildFeatureCollection(locations: MapLocation[]): GeoJsonCollection {
  return {
    type: "FeatureCollection",
    features: locations.map((location) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [location.longitude, location.latitude],
      },
      properties: location,
    })),
  };
}

function locationDescription(location: MapLocation) {
  return [location.cityName, location.countryName ?? location.countryCode]
    .filter(Boolean)
    .join(", ") || "Location not disclosed";
}

function roleLabel(roles: string[]) {
  const values = roles
    .filter((role) => role === "developer" || role === "publisher")
    .map((role) => role === "developer" ? "Developer" : "Publisher");
  return values.length ? [...new Set(values)].join(" · ") : "Game industry organization";
}

export function GlobalIndustryMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const sourceRef = useRef<GeoJSONSource | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);
  const roleRef = useRef<MapRole>("all");
  const [role, setRole] = useState<MapRole>("all");
  const [selected, setSelected] = useState<MapLocation | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locationCount, setLocationCount] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLocations = useCallback(async (map: MapLibreMap, selectedRole: MapRole) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const bounds = map.getBounds();
    const west = Math.max(-180, Math.min(180, bounds.getWest()));
    const east = Math.max(-180, Math.min(180, bounds.getEast()));
    const south = Math.max(-90, Math.min(90, bounds.getSouth()));
    const north = Math.max(-90, Math.min(90, bounds.getNorth()));

    const parameters = new URLSearchParams({
      role: selectedRole,
      limit: "500",
    });

    // A view crossing the anti-meridian is requested without a bbox.
    if (west < east) {
      parameters.set("bbox", [west, south, east, north].map((value) => value.toFixed(5)).join(","));
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/map/locations?" + parameters.toString(), {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(payload?.message ?? "Map locations could not be loaded.");
      }

      const payload = await response.json() as MapApiResponse;
      if (controller.signal.aborted) return;

      sourceRef.current?.setData(
        buildFeatureCollection(payload.data) as Parameters<GeoJSONSource["setData"]>[0],
      );
      setLocationCount(payload.pagination.returned);
      setTruncated(payload.pagination.truncated);
      setSelected((current) => (
        current && payload.data.some((location) => location.id === current.id) ? current : null
      ));
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError(caught instanceof Error ? caught.message : "Map locations could not be loaded.");
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let activeMap: MapLibreMap | null = null;

    async function initializeMap() {
      if (!containerRef.current) return;

      try {
        const maplibre = await import("maplibre-gl");
        if (disposed || !containerRef.current) return;

        const style = process.env.NEXT_PUBLIC_MAP_STYLE_URL || DEFAULT_STYLE;
        const map = new maplibre.Map({
          container: containerRef.current,
          style,
          center: [0, 20],
          zoom: 1.65,
          minZoom: 1,
          maxZoom: 18,
          attributionControl: { compact: true },
          cooperativeGestures: true,
          renderWorldCopies: true,
        });

        activeMap = map;
        mapRef.current = map;

        map.addControl(new maplibre.NavigationControl({ showCompass: true, visualizePitch: false }), "top-right");
        map.addControl(new maplibre.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");

        map.once("load", () => {
          if (disposed) return;

          map.addSource(SOURCE_ID, {
            type: "geojson",
            data: EMPTY_COLLECTION,
            cluster: true,
            clusterMaxZoom: 13,
            clusterRadius: 52,
          });

          map.addLayer({
            id: CLUSTER_LAYER_ID,
            type: "circle",
            source: SOURCE_ID,
            filter: ["has", "point_count"],
            paint: {
              "circle-color": [
                "step",
                ["get", "point_count"],
                "#b83238",
                20, "#d23a42",
                100, "#ef6267",
              ],
              "circle-radius": [
                "step",
                ["get", "point_count"],
                17,
                20, 21,
                100, 26,
              ],
              "circle-stroke-width": 1.5,
              "circle-stroke-color": "#f8d7d8",
              "circle-opacity": 0.94,
            },
          });

          map.addLayer({
            id: CLUSTER_COUNT_LAYER_ID,
            type: "symbol",
            source: SOURCE_ID,
            filter: ["has", "point_count"],
            layout: {
              "text-field": ["get", "point_count_abbreviated"],
              "text-font": ["Noto Sans Bold"],
              "text-size": 11,
            },
            paint: {
              "text-color": "#ffffff",
            },
          });

          map.addLayer({
            id: POINT_LAYER_ID,
            type: "circle",
            source: SOURCE_ID,
            filter: ["!", ["has", "point_count"]],
            paint: {
              "circle-color": "#f4f4f5",
              "circle-radius": [
                "interpolate",
                ["linear"],
                ["zoom"],
                2, 4,
                8, 6,
                14, 8,
              ],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#d92d32",
              "circle-opacity": 0.96,
            },
          });

          sourceRef.current = map.getSource(SOURCE_ID) as GeoJSONSource;

          map.on("click", CLUSTER_LAYER_ID, (event: MapLayerMouseEvent) => {
            const features = map.queryRenderedFeatures(event.point, { layers: [CLUSTER_LAYER_ID] });
            const feature = features[0];
            if (!feature) return;

            const clusterId = Number(feature.properties?.cluster_id);
            if (feature.geometry.type !== "Point") return;
            const coordinates = feature.geometry.coordinates as [number, number];
            const geoSource = map.getSource(SOURCE_ID) as GeoJSONSource;

            void geoSource.getClusterExpansionZoom(clusterId).then((zoom) => {
              map.easeTo({ center: coordinates, zoom: zoom + 0.35, duration: 500 });
            }).catch(() => undefined);
          });

          map.on("click", POINT_LAYER_ID, (event: MapLayerMouseEvent) => {
            const feature = map.queryRenderedFeatures(event.point, { layers: [POINT_LAYER_ID] })[0];
            if (!feature?.properties) return;
            const properties = feature.properties;
            if (feature.geometry.type !== "Point") return;
            const coordinates = feature.geometry.coordinates as [number, number];

            setSelected({
              id: String(properties.id),
              organizationId: String(properties.organizationId),
              displayName: String(properties.displayName),
              roles: Array.isArray(properties.roles)
                ? properties.roles as string[]
                : String(properties.roles ?? "").replace(/[{}"]/g, "").split(",").filter(Boolean),
              locationKind: String(properties.locationKind),
              coordinatePrecision: String(properties.coordinatePrecision),
              cityName: properties.cityName ? String(properties.cityName) : null,
              countryCode: properties.countryCode ? String(properties.countryCode) : null,
              countryName: properties.countryName ? String(properties.countryName) : null,
              longitude: Number(coordinates[0]),
              latitude: Number(coordinates[1]),
              sourceName: String(properties.sourceName),
              sourceAttribution: properties.sourceAttribution ? String(properties.sourceAttribution) : null,
              attributionRequired: properties.attributionRequired === true || properties.attributionRequired === "true",
            });
          });

          for (const layer of [CLUSTER_LAYER_ID, POINT_LAYER_ID]) {
            map.on("mouseenter", layer, () => {
              map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", layer, () => {
              map.getCanvas().style.cursor = "";
            });
          }

          map.on("moveend", () => {
            if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
            debounceRef.current = window.setTimeout(() => {
              void refreshLocations(map, roleRef.current);
            }, 180);
          });

          setMapReady(true);
          void refreshLocations(map, roleRef.current);
        });

        map.on("error", (event) => {
          if (disposed) return;
          const message = event.error instanceof Error ? event.error.message : "Map tiles could not be loaded.";
          // A single failed tile is not fatal: keep the map controls and retry on the next viewport change.
          setError((current) => current ?? message);
        });
      } catch {
        if (!disposed) setError("The map library could not be initialized.");
      }
    }

    void initializeMap();

    return () => {
      disposed = true;
      abortRef.current?.abort();
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      sourceRef.current = null;
      mapRef.current = null;
      activeMap?.remove();
    };
  }, [refreshLocations]);

  useEffect(() => {
    roleRef.current = role;
    const map = mapRef.current;
    if (map && mapReady) void refreshLocations(map, role);
  }, [role, mapReady, refreshLocations]);

  const resetView = () => {
    mapRef.current?.flyTo({
      center: [0, 20],
      zoom: 1.65,
      duration: 650,
    });
    setSelected(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {([
            ["all", "All locations"],
            ["developer", "Developers"],
            ["publisher", "Publishers"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setRole(value)}
              aria-pressed={role === value}
              className={`h-8 rounded-lg border px-3 text-[10px] font-medium transition ${
                role === value
                  ? "border-red-500/30 bg-red-500/[0.12] text-red-200"
                  : "border-white/[0.07] bg-white/[0.02] text-zinc-500 hover:border-white/15 hover:text-zinc-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] text-zinc-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-zinc-100 ring-2 ring-red-500/70" />
            Public office
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-3 rounded-full border border-red-300 bg-red-600" />
            Cluster
          </span>
          <button
            type="button"
            onClick={resetView}
            className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] px-2.5 text-zinc-400 transition hover:border-white/15 hover:bg-white/[0.03] hover:text-white"
          >
            <Crosshair className="size-3" />
            Reset view
          </button>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-[#0b0c0f]">
        <div
          ref={containerRef}
          className="h-[390px] w-full sm:h-[480px] xl:h-[540px]"
          aria-label="Interactive world map of public game development and publishing locations"
        />

        {!mapReady ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0b0c0f]/45 backdrop-blur-[1px]">
            <div className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#101013]/95 px-3 py-2 text-[11px] text-zinc-400 shadow-xl">
              <LoaderCircle className="size-4 animate-spin text-red-400" />
              Loading global map…
            </div>
          </div>
        ) : null}

        {mapReady && !loading && locationCount === 0 && !error ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 max-w-[280px] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-white/[0.08] bg-[#0d0e12]/90 px-4 py-3 text-center shadow-xl backdrop-blur-md">
            <div className="mx-auto flex size-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-500">
              <MapPin className="size-4" />
            </div>
            <div className="mt-2 text-[11px] font-medium text-zinc-300">No verified public offices in this view</div>
            <p className="mt-1 text-[9px] leading-relaxed text-zinc-600">
              Locations will appear after source-backed records are reviewed and marked public.
            </p>
          </div>
        ) : null}

        {loading ? (
          <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-[#0c0d10]/90 px-2.5 py-1.5 text-[9px] text-zinc-400 backdrop-blur">
            <LoaderCircle className="size-3 animate-spin" />
            Updating visible locations…
          </div>
        ) : null}

        {error ? (
          <div className="absolute left-3 right-3 top-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-[#15110d]/95 px-3 py-2.5 text-[10px] text-amber-200/90 shadow-lg sm:left-auto sm:max-w-[360px]">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 leading-relaxed">{error}</span>
            <button
              type="button"
              onClick={() => {
                const map = mapRef.current;
                if (map) void refreshLocations(map, roleRef.current);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-amber-100 hover:bg-white/[0.06]"
            >
              <RefreshCw className="size-3" />
              Retry
            </button>
          </div>
        ) : null}

        {truncated ? (
          <div className="absolute bottom-3 left-3 rounded-md border border-amber-500/15 bg-[#15110d]/90 px-2.5 py-1.5 text-[9px] text-amber-200/80 backdrop-blur">
            Showing up to 500 public locations in this view. Zoom in to narrow the results.
          </div>
        ) : null}

        {selected ? (
          <div className="absolute bottom-3 right-3 left-3 rounded-xl border border-white/10 bg-[#101013]/95 p-3 shadow-2xl backdrop-blur-xl sm:left-auto sm:w-[290px]">
            <div className="flex items-start gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-red-500/15 bg-red-500/[0.08] text-red-300">
                <Building2 className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-semibold text-zinc-100">{selected.displayName}</div>
                <div className="mt-1 text-[9px] text-zinc-500">{locationDescription(selected)}</div>
                <div className="mt-1.5 text-[9px] text-zinc-400">{roleLabel(selected.roles)}</div>
                <div className="mt-1 text-[8px] uppercase tracking-[0.12em] text-zinc-600">
                  {selected.locationKind.replaceAll("_", " ")} · {selected.coordinatePrecision.replaceAll("_", " ")} precision
                </div>
                <div className="mt-1.5 text-[8px] leading-relaxed text-zinc-600">
                  Source: {selected.sourceName}
                  {selected.attributionRequired && selected.sourceAttribution ? " · " + selected.sourceAttribution : ""}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close selected location"
                className="rounded p-1 text-zinc-600 hover:bg-white/[0.06] hover:text-zinc-200"
              >
                <span aria-hidden="true">×</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="pointer-events-none absolute right-3 top-3 rounded-md border border-white/[0.06] bg-[#0c0d10]/75 px-2 py-1 text-[8px] tracking-wide text-zinc-600 backdrop-blur">
          {locationCount.toLocaleString("en-US")} LOCATIONS IN VIEW
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-[9px] leading-relaxed text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
        <span>OpenFreeMap © OpenMapTiles · Data from OpenStreetMap</span>
        <span>Only reviewed public office coordinates are displayed.</span>
      </div>
      <div className="flex items-center gap-1.5 text-[9px] text-zinc-700">
        <Search className="size-3" />
        Move or zoom the map to load locations for the visible area.
      </div>
    </div>
  );
}
