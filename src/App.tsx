import { useRef, useState, useCallback, useEffect } from "react";
import { syncToCloud } from "./utils/sync";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Sidebar from "./components/Sidebar";
import TopBar from "./components/TopBar";
import { WaypointType, RouteType, MapLayerType, MeasureToolType, MeasureSession, MeasureResult, ImportedLayer, ImportedFeature, SidebarTabType } from "./types";
import { polygonAreaM2, polylineLengthM } from "./utils/coords";
import * as Exporter from "./utils/exportUtils";

// Fix leaflet default icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const TILE_LAYERS: Record<MapLayerType, { url: string; attribution: string; maxZoom?: number }> = {
  street: { url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: "© OSM", maxZoom: 19 },
  satellite: { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attribution: "© ESRI", maxZoom: 19 },
  terrain: { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", attribution: "© OpenTopo", maxZoom: 17 },
  dark: { url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", attribution: "© CARTO", maxZoom: 20 },
  topo: { url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", attribution: "© OpenTopo", maxZoom: 17 },
  hybrid: { url: "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}", attribution: "© Google", maxZoom: 20 },
};

const SESSION_COLORS = ["#38bdf8", "#86efac", "#c084fc", "#fbbf24", "#f87171", "#fb923c", "#a78bfa"];

// ─── Icon factories ───
function makePin(color: string, size = 36) {
  const r = size / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 8}" viewBox="0 0 ${size} ${size + 8}"><defs><filter id="s"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-opacity=".35"/></filter></defs><g filter="url(#s)"><path d="M${r} ${size + 6} L${r - 6} ${size - 2} A${r - 2} ${r - 2} 0 1 1 ${r + 6} ${size - 2} Z" fill="${color}" stroke="white" stroke-width="2.5"/><circle cx="${r}" cy="${r - 2}" r="${Math.max(3, r / 2.8)}" fill="white" opacity=".95"/></g></svg>`;
  return L.divIcon({ html: svg, className: "", iconSize: [size, size + 8], iconAnchor: [size / 2, size + 6], popupAnchor: [0, -size] });
}

function makeUserIcon(heading: number | null, accuracy: number | null) {
  const size = 44;
  const rot = heading != null ? `rotate(${heading}deg)` : "";
  const ring = accuracy ? Math.min(60, Math.max(18, accuracy)) : 0;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${ring ? `<circle cx="${size / 2}" cy="${size / 2}" r="${ring / 2}" fill="#38bdf822" stroke="#38bdf8" stroke-opacity=".5"/>` : ""}<g transform="translate(${size / 2},${size / 2}) ${rot}"><circle r="14" fill="#0ea5e9" stroke="white" stroke-width="3"/><path d="M0 -16 L5 -6 L-5 -6 Z" fill="white"/><circle r="5" fill="white"/></g></svg>`;
  return L.divIcon({ html: svg, className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}

function labelIcon(text: string, color: string) {
  const html = `<div style="background:${color};color:#fff;border:1px solid ${color};padding:1px 6px;border-radius:8px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.4)">${text}</div>`;
  return L.divIcon({ html, className: "", iconAnchor: [0, 10] });
}

// ─── Compute measure result ───
function computeResult(
  tool: MeasureToolType,
  points: [number, number][],
  circleRadius: number | null,
): MeasureResult {
  switch (tool) {
    case "distance":
      return { distance: polylineLengthM(points) };
    case "area":
      if (points.length < 3) return {};
      return { area: polygonAreaM2(points), perimeter: polylineLengthM([...points, points[0]]) };
    case "circle":
      if (circleRadius == null) return {};
      return { radius: circleRadius, area: Math.PI * circleRadius ** 2, perimeter: 2 * Math.PI * circleRadius };
    case "gps-trace":
      if (points.length < 3) return {};
      return { area: polygonAreaM2(points), perimeter: polylineLengthM([...points, points[0]]) };
  }
}

// ─── Render measure layer ───
function renderMeasureLayer(
  group: L.LayerGroup,
  tool: MeasureToolType | null,
  points: [number, number][],
  circleCenter: [number, number] | null,
  circleRadius: number | null,
  gpsPoints: [number, number][],
  color: string,
) {
  group.clearLayers();
  if (!tool) return;

  if (tool === "distance" && points.length >= 1) {
    points.forEach((pt, i) => {
      L.circleMarker(pt, { radius: 5, color, fillColor: color, fillOpacity: 1, weight: 2 }).addTo(group);
      if (i > 0) {
        const prev = points[i - 1];
        const seg = L.latLng(prev).distanceTo(L.latLng(pt));
        const mid: [number, number] = [(prev[0] + pt[0]) / 2, (prev[1] + pt[1]) / 2];
        L.polyline([prev, pt], { color, weight: 2.5, dashArray: "8 4" }).addTo(group);
        L.marker(mid, { icon: labelIcon(seg >= 1000 ? `${(seg / 1000).toFixed(2)}km` : `${seg.toFixed(0)}m`, color) }).addTo(group);
      }
    });
  }

  if (tool === "area" && points.length >= 2) {
    L.polygon(points, { color, weight: 2, fillColor: color, fillOpacity: 0.12, dashArray: points.length < 3 ? "8 4" : undefined }).addTo(group);
    points.forEach(pt => L.circleMarker(pt, { radius: 5, color, fillColor: color, fillOpacity: 1, weight: 2 }).addTo(group));
  }

  if (tool === "circle") {
    if (circleCenter) {
      L.circleMarker(circleCenter, { radius: 7, color, fillColor: color, fillOpacity: 1, weight: 2 }).addTo(group);
    }
    if (circleCenter && circleRadius != null) {
      L.circle(circleCenter, { radius: circleRadius, color, weight: 2, fillColor: color, fillOpacity: 0.1 }).addTo(group);
    }
  }

  if (tool === "gps-trace" && gpsPoints.length >= 2) {
    L.polygon(gpsPoints, { color, weight: 2.5, fillColor: color, fillOpacity: 0.15, dashArray: "10 4" }).addTo(group);
    if (gpsPoints.length > 0) {
      L.circleMarker(gpsPoints[0], { radius: 6, color, fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(group);
    }
  }
}

// ─── Render imported feature ───
function renderImportedLayer(features: ImportedFeature[], color: string): L.LayerGroup {
  const group = L.layerGroup();
  features.forEach(f => {
    if (f.featureType === "point") {
      const pt = f.coordinates as [number, number];
      L.circleMarker(pt, { radius: 6, color, fillColor: color, fillOpacity: 0.8, weight: 2 })
        .bindPopup(`<b>${f.name}</b>${f.description ? `<br/><small>${f.description}</small>` : ""}`)
        .addTo(group);
    } else if (f.featureType === "linestring") {
      const coords = f.coordinates as [number, number][];
      L.polyline(coords, { color, weight: 2.5, opacity: 0.85 })
        .bindPopup(`<b>${f.name}</b>`)
        .addTo(group);
    } else if (f.featureType === "polygon") {
      const coords = f.coordinates as [number, number][];
      L.polygon(coords, { color, weight: 2, fillColor: color, fillOpacity: 0.15 })
        .bindPopup(`<b>${f.name}</b>`)
        .addTo(group);
    }
  });
  return group;
}

// ─── Inline SVG icon helpers for JSX ───
const IcPin = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);
const IcRuler = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M3 12h18M3 17h18" />
  </svg>
);
const IcArea = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4z" />
  </svg>
);
const IcCircle = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="12" r="9" />
  </svg>
);
const IcGPS = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
  </svg>
);
const IcFolder = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
  </svg>
);
const IcCog = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);
const IcMapPin = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
  </svg>
);
const IcShield = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
  </svg>
);
const IcChat = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
  </svg>
);
const IcChart = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);
const IcWifi = () => (
  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
  </svg>
);


// Notification type icons (small)
const IcCheck = () => <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>;
const IcX = () => <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>;
const IcInfo = () => <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;

export default function App() {
  // ─── Refs ───
  const mapRef = useRef<L.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const userMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const routeLayersRef = useRef<L.Polyline[]>([]);
  const measureLayerRef = useRef<L.LayerGroup | null>(null);
  const savedSessionsRef = useRef<L.LayerGroup | null>(null);
  const importLayersRef = useRef<Map<string, L.LayerGroup>>(new Map());
  const watchIdRef = useRef<number | null>(null);
  const gpsTraceWatchRef = useRef<number | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const isAddingWaypointRef = useRef(false);
  const activeMeasureToolRef = useRef<MeasureToolType | null>(null);
  const circleCenterRef = useRef<[number, number] | null>(null);
  const pointsRef = useRef<[number, number][]>([]);
  const addWaypointRef = useRef<((latlng: L.LatLng, name?: string) => void) | null>(null);

  // ─── Core state ───
  const [waypoints, setWaypoints] = useState<WaypointType[]>([]);
  const [routes, setRoutes] = useState<RouteType[]>([]);
  const [activeLayer, setActiveLayer] = useState<MapLayerType>("street");
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [userHeading, setUserHeading] = useState<number | null>(null);
  const [userAccuracy, setUserAccuracy] = useState<number | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isTracking, setIsTracking] = useState(false);
  const [isAddingWaypoint, setIsAddingWaypoint] = useState(false);
  const [selectedWaypoint, setSelectedWaypoint] = useState<WaypointType | null>(null);
  const [activeRoute, setActiveRoute] = useState<RouteType | null>(null);
  const [sidebarTab, setSidebarTab] = useState<SidebarTabType>("measure");
  const [zoom, setZoom] = useState(13);
  const [center, setCenter] = useState<[number, number]>([6.0535, 80.2210]);
  const [notification, setNotification] = useState<{ msg: string; type: "info" | "success" | "error" } | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showSidebar, setShowSidebar] = useState(false);
  const [compassEnabled, setCompassEnabled] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstall, setShowInstall] = useState(false);

  // ─── Measure state ───
  const [activeMeasureTool, setActiveMeasureTool] = useState<MeasureToolType | null>(null);
  const [liveMeasurePoints, setLiveMeasurePoints] = useState<[number, number][]>([]);
  const [redoMeasurePoints, setRedoMeasurePoints] = useState<[number, number][]>([]);
  const [circleCenter, setCircleCenter] = useState<[number, number] | null>(null);
  const [circleRadius, setCircleRadius] = useState<number | null>(null);
  const [gpsTraceActive, setGpsTraceActive] = useState(false);
  const [gpsTracePoints, setGpsTracePoints] = useState<[number, number][]>([]);
  const [measureSessions, setMeasureSessions] = useState<MeasureSession[]>([]);

  // ─── Import state ───
  const [importedLayers, setImportedLayers] = useState<ImportedLayer[]>([]);
  // ─── Extra Features ───
  const [unitSystem, setUnitSystem] = useState<"metric" | "imperial">("metric");
  const [distUnit, setDistUnit] = useState<string>("meters");
  const [areaUnit, setAreaUnit] = useState<string>("sqm");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [pinMenuOpen, setPinMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<"about" | "privacy" | "feedback" | "compass" | "gps" | "gps_diag" | "settings" | "records" | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("terranav-theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    localStorage.setItem("terranav-theme", theme);
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme(prev => prev === "light" ? "dark" : "light"), []);

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => { });
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }, []);

  useEffect(() => {
    if (unitSystem === "metric") {
      setDistUnit("meters");
      setAreaUnit("sqm");
    } else {
      setDistUnit("feet");
      setAreaUnit("sqft");
    }
  }, [unitSystem]);

  useEffect(() => {
    isAddingWaypointRef.current = isAddingWaypoint;
    activeMeasureToolRef.current = activeMeasureTool;
    circleCenterRef.current = circleCenter;
    pointsRef.current = liveMeasurePoints;
  }, [isAddingWaypoint, activeMeasureTool, circleCenter, liveMeasurePoints]);

  const showNotification = useCallback((msg: string, type: "info" | "success" | "error" = "info") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 2800);
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => { });
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    const beforeInstall = (e: any) => { e.preventDefault(); setDeferredPrompt(e); setShowInstall(true); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    try {
      const saved = localStorage.getItem("terranav-state");
      if (saved) {
        const s = JSON.parse(saved);
        if (s.waypoints) setWaypoints(s.waypoints);
        if (s.routes) setRoutes(s.routes);
        if (s.center) setCenter(s.center);
        if (s.zoom) setZoom(s.zoom);
        if (s.activeLayer) setActiveLayer(s.activeLayer);
        if (s.measureSessions) setMeasureSessions(s.measureSessions);
        if (s.unitSystem) setUnitSystem(s.unitSystem);
        if (s.distUnit) setDistUnit(s.distUnit);
        if (s.areaUnit) setAreaUnit(s.areaUnit);
      }
    } catch { }
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", beforeInstall);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("terranav-state", JSON.stringify({ waypoints, routes, center, zoom, activeLayer, measureSessions, unitSystem, distUnit, areaUnit }));
    syncToCloud(waypoints, routes, measureSessions);
  }, [waypoints, routes, center, zoom, activeLayer, measureSessions, unitSystem]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current, { center, zoom, zoomControl: false, attributionControl: false, tapTolerance: 25 });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.scale({ metric: true, imperial: false, position: "bottomright" }).addTo(map);
    const { url, attribution, maxZoom } = TILE_LAYERS[activeLayer];
    tileLayerRef.current = L.tileLayer(url, { attribution, maxZoom, crossOrigin: true, keepBuffer: 4 }).addTo(map);
    measureLayerRef.current = L.layerGroup().addTo(map);
    savedSessionsRef.current = L.layerGroup().addTo(map);

    map.on("click", (e: L.LeafletMouseEvent) => {
      if (isAddingWaypointRef.current) {
        addWaypointRef.current?.(e.latlng);
        setIsAddingWaypoint(false);
        return;
      }
      const pt: [number, number] = [e.latlng.lat, e.latlng.lng];
      if (activeMeasureToolRef.current === "distance" || activeMeasureToolRef.current === "area") {
        setLiveMeasurePoints(prev => {
          const next = [...prev, pt];
          pointsRef.current = next;
          return next;
        });
        setRedoMeasurePoints([]);
      } else if (activeMeasureToolRef.current === "circle") {
        if (!circleCenterRef.current) {
          circleCenterRef.current = pt;
          setCircleCenter(pt);
        } else {
          const radius = L.latLng(circleCenterRef.current).distanceTo(e.latlng);
          setCircleRadius(radius);
        }
      }
    });

    map.on("mousemove", (e: L.LeafletMouseEvent) => {
      if (activeMeasureToolRef.current === "circle" && circleCenterRef.current && pointsRef.current.length === 0) {
        const radius = L.latLng(circleCenterRef.current).distanceTo(e.latlng);
        setCircleRadius(radius);
      }
    });

    const startLong = (e: L.LeafletMouseEvent) => {
      longPressTimer.current = window.setTimeout(() => { addWaypointRef.current?.(e.latlng); if (navigator.vibrate) navigator.vibrate(12); }, 520);
    };
    const cancelLong = () => { if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; } };
    map.on("mousedown", startLong as any);
    map.on("touchstart", startLong as any);
    map.on("mouseup", cancelLong as any);
    map.on("touchend", cancelLong as any);
    map.on("dragstart", cancelLong as any);
    map.on("moveend", () => { const c = map.getCenter(); setCenter([c.lat, c.lng]); setZoom(map.getZoom()); });

    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    const { url, attribution, maxZoom } = TILE_LAYERS[activeLayer];
    tileLayerRef.current.remove();
    tileLayerRef.current = L.tileLayer(url, { attribution, maxZoom, crossOrigin: true, keepBuffer: 4 }).addTo(mapRef.current);
  }, [activeLayer]);

  useEffect(() => {
    if (!mapRef.current) return;
    const ids = new Set(waypoints.map(w => w.id));
    markersRef.current.forEach((m, id) => { if (!ids.has(id)) { m.remove(); markersRef.current.delete(id); } });
    waypoints.forEach(wp => {
      const active = selectedWaypoint?.id === wp.id;
      const icon = makePin(wp.color, active ? 44 : 36);
      const existing = markersRef.current.get(wp.id);
      const popup = `<div style="min-width:160px"><div style="font-weight:700;font-size:13px">${wp.name}</div><div style="font-size:11px;color:#64748b;font-family:monospace">${wp.lat.toFixed(6)}, ${wp.lng.toFixed(6)}</div>${wp.note ? `<div style="font-size:12px;margin-top:4px;color:#334155">${wp.note}</div>` : ""}<div style="font-size:10px;color:#94a3b8;margin-top:4px">${wp.createdAt}</div></div>`;
      if (existing) { existing.setLatLng([wp.lat, wp.lng]); existing.setIcon(icon); existing.setPopupContent(popup); }
      else { const m = L.marker([wp.lat, wp.lng], { icon, riseOnHover: true }).addTo(mapRef.current!).bindPopup(popup, { maxWidth: 220 }); m.on("click", () => setSelectedWaypoint(wp)); markersRef.current.set(wp.id, m); }
    });
  }, [waypoints, selectedWaypoint]);

  useEffect(() => {
    if (!mapRef.current) return;
    if (userLocation) {
      const icon = makeUserIcon(userHeading, userAccuracy);
      if (userMarkerRef.current) { userMarkerRef.current.setLatLng(userLocation); userMarkerRef.current.setIcon(icon); }
      else { userMarkerRef.current = L.marker(userLocation, { icon, zIndexOffset: 1000 }).addTo(mapRef.current); }
      if (userAccuracy && userAccuracy < 120) {
        if (!accuracyCircleRef.current) accuracyCircleRef.current = L.circle(userLocation, { radius: userAccuracy, color: "#0ea5e9", weight: 1, fillOpacity: 0.07 }).addTo(mapRef.current);
        else { accuracyCircleRef.current.setLatLng(userLocation); accuracyCircleRef.current.setRadius(userAccuracy); }
      } else if (accuracyCircleRef.current) { accuracyCircleRef.current.remove(); accuracyCircleRef.current = null; }
    } else { userMarkerRef.current?.remove(); userMarkerRef.current = null; accuracyCircleRef.current?.remove(); accuracyCircleRef.current = null; }
  }, [userLocation, userHeading, userAccuracy]);

  useEffect(() => {
    if (!mapRef.current) return;
    routeLayersRef.current.forEach(l => l.remove()); routeLayersRef.current = [];
    routes.forEach(route => {
      const pts = route.waypointIds.map(id => waypoints.find(w => w.id === id)).filter(Boolean) as WaypointType[];
      if (pts.length < 2) return;
      const latlngs = pts.map(p => [p.lat, p.lng] as [number, number]);
      const isActive = activeRoute?.id === route.id;
      const shadow = L.polyline(latlngs, { color: "#000", weight: isActive ? 10 : 6, opacity: 0.18 }).addTo(mapRef.current!);
      const line = L.polyline(latlngs, { color: route.color, weight: isActive ? 5 : 3, opacity: isActive ? 1 : 0.7, dashArray: isActive ? undefined : "8 5" }).addTo(mapRef.current!);
      line.bindPopup(`<b>${route.name}</b><br/>${(route.totalDistance / 1000).toFixed(2)} km`);
      routeLayersRef.current.push(shadow, line);
    });
  }, [routes, waypoints, activeRoute]);

  useEffect(() => {
    if (!measureLayerRef.current) return;
    const color = activeMeasureTool === "distance" ? "#38bdf8"
      : activeMeasureTool === "area" ? "#86efac"
        : activeMeasureTool === "circle" ? "#c084fc"
          : "#fbbf24";
    renderMeasureLayer(measureLayerRef.current, activeMeasureTool, liveMeasurePoints, circleCenter, circleRadius, gpsTracePoints, color);
  }, [activeMeasureTool, liveMeasurePoints, circleCenter, circleRadius, gpsTracePoints]);

  useEffect(() => {
    if (!savedSessionsRef.current) return;
    savedSessionsRef.current.clearLayers();
    measureSessions.forEach((s, i) => {
      const color = SESSION_COLORS[i % SESSION_COLORS.length] + "aa";
      if (s.tool === "distance" && s.points.length >= 2) {
        L.polyline(s.points, { color, weight: 2, dashArray: "6 3", opacity: 0.6 }).bindPopup(`<b>${s.name}</b>`).addTo(savedSessionsRef.current!);
      } else if ((s.tool === "area" || s.tool === "gps-trace") && s.points.length >= 3) {
        L.polygon(s.points, { color, weight: 1.5, fillColor: color, fillOpacity: 0.08, opacity: 0.6 }).bindPopup(`<b>${s.name}</b>`).addTo(savedSessionsRef.current!);
      } else if (s.tool === "circle" && s.circleCenter && s.circleRadius) {
        L.circle(s.circleCenter, { radius: s.circleRadius, color, weight: 1.5, fillColor: color, fillOpacity: 0.08, opacity: 0.6 }).bindPopup(`<b>${s.name}</b>`).addTo(savedSessionsRef.current!);
      }
    });
  }, [measureSessions]);

  useEffect(() => {
    if (!mapRef.current) return;
    importLayersRef.current.forEach((group, id) => {
      if (!importedLayers.find(l => l.id === id)) { group.remove(); importLayersRef.current.delete(id); }
    });
    importedLayers.forEach(layer => {
      const existing = importLayersRef.current.get(layer.id);
      if (existing) {
        if (!layer.visible) existing.remove();
        else if (!mapRef.current!.hasLayer(existing)) existing.addTo(mapRef.current!);
      } else {
        const group = renderImportedLayer(layer.features, layer.color);
        importLayersRef.current.set(layer.id, group);
        if (layer.visible) group.addTo(mapRef.current!);
      }
    });
  }, [importedLayers]);

  useEffect(() => {
    const handler = (e: DeviceOrientationEvent) => {
      const h = (e as any).webkitCompassHeading ?? (e.alpha != null ? 360 - e.alpha : null);
      if (h != null && !isNaN(h)) { setCompassEnabled(true); setUserHeading(h); }
    };
    const enable = async () => {
      try {
        if (typeof DeviceOrientationEvent !== "undefined" && typeof (DeviceOrientationEvent as any).requestPermission === "function") {
          const p = await (DeviceOrientationEvent as any).requestPermission();
          if (p === "granted") window.addEventListener("deviceorientation", handler, true);
        } else {
          window.addEventListener("deviceorientationabsolute", handler as any, true);
          window.addEventListener("deviceorientation", handler, true);
        }
      } catch { }
    };
    enable();
    return () => { window.removeEventListener("deviceorientationabsolute", handler as any); window.removeEventListener("deviceorientation", handler); };
  }, []);

  const handleLocate = useCallback((track = false) => {
    if (!navigator.geolocation) { showNotification("Geolocation not supported", "error"); return; }
    setIsLocating(true);
    const opts: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 };
    const onPos = (pos: GeolocationPosition) => {
      const c: [number, number] = [pos.coords.latitude, pos.coords.longitude];
      setUserLocation(c); setUserAccuracy(pos.coords.accuracy ?? null); setUserHeading(h => pos.coords.heading ?? h);
      setIsLocating(false);
      if (mapRef.current) mapRef.current.setView(c, Math.max(mapRef.current.getZoom(), 16), { animate: true });
      if (track && !isTracking) showNotification("High-accuracy tracking on", "success");
    };
    const onErr = () => { setIsLocating(false); setIsTracking(false); showNotification("Location error", "error"); if (watchIdRef.current != null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; } };
    if (track) { if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = navigator.geolocation.watchPosition(onPos, onErr, opts); setIsTracking(true); }
    else navigator.geolocation.getCurrentPosition(onPos, onErr, opts);
  }, [isTracking, showNotification]);

  const onSearchAddress = useCallback((coords: [number, number], label: string) => {
    if (mapRef.current) {
      mapRef.current.setView(coords, 16, { animate: true });
      showNotification(`Navigated to ${label}`, "success");
    }
  }, [showNotification]);

  const stopTracking = useCallback(() => { if (watchIdRef.current != null) { navigator.geolocation.clearWatch(watchIdRef.current); watchIdRef.current = null; } setIsTracking(false); showNotification("Tracking stopped", "info"); }, [showNotification]);

  useEffect(() => { handleLocate(); }, [handleLocate]);

  const addWaypoint = useCallback((latlng: L.LatLng, name?: string) => {
    const wp: WaypointType = { id: Date.now().toString(), name: name || `WP ${waypoints.length + 1}`, lat: Number(latlng.lat.toFixed(6)), lng: Number(latlng.lng.toFixed(6)), note: "", color: ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4"][waypoints.length % 7], type: "waypoint", createdAt: new Date().toLocaleTimeString() };
    setWaypoints(prev => [...prev, wp]); showNotification(`${wp.name} added`, "success"); if (navigator.vibrate) navigator.vibrate(10); return wp;
  }, [waypoints.length, showNotification]);
  useEffect(() => { addWaypointRef.current = addWaypoint; }, [addWaypoint]);

  const removeWaypoint = useCallback((id: string) => { setWaypoints(prev => prev.filter(w => w.id !== id)); if (selectedWaypoint?.id === id) setSelectedWaypoint(null); showNotification("Waypoint removed", "info"); }, [selectedWaypoint, showNotification]);

  const createRoute = useCallback(() => {
    if (waypoints.length < 2) { showNotification("Need 2+ waypoints", "error"); return; }
    const totalDist = waypoints.reduce((acc, wp, i) => i ? acc + L.latLng(waypoints[i - 1].lat, waypoints[i - 1].lng).distanceTo(L.latLng(wp.lat, wp.lng)) : acc, 0);
    const route: RouteType = { id: Date.now().toString(), name: `Route ${routes.length + 1}`, waypointIds: waypoints.map(w => w.id), totalDistance: totalDist, color: "#8b5cf6", createdAt: new Date().toLocaleTimeString() };
    setRoutes(prev => [...prev, route]); setActiveRoute(route); showNotification(`Route: ${(totalDist / 1000).toFixed(2)} km`, "success");
  }, [waypoints, routes.length, showNotification]);

  const removeRoute = useCallback((id: string) => {
    setRoutes(prev => prev.filter(r => r.id !== id));
    if (activeRoute?.id === id) setActiveRoute(null);
    showNotification("Route deleted", "info");
  }, [activeRoute, showNotification]);

  const updateRoute = useCallback((id: string, updates: Partial<RouteType>) => {
    setRoutes(prev => prev.map(r => r.id === id ? { ...r, ...updates } : r));
  }, []);

  const exportGPX = useCallback(() => {
    if (waypoints.length === 0 && routes.length === 0 && measureSessions.length === 0) { 
      showNotification("No data available to export to GPX", "error"); 
      return; 
    }
    const gpx = Exporter.generateGPX(waypoints, routes, measureSessions);
    Exporter.download(gpx, `TerraNavPro_${Date.now()}.gpx`, "application/gpx+xml");
    showNotification("GPX Archive exported successfully", "success");
  }, [waypoints, routes, measureSessions, showNotification]);

  const exportKML = useCallback(() => {
    if (waypoints.length === 0 && routes.length === 0 && measureSessions.length === 0) { 
      showNotification("No data available to export to KML", "error"); 
      return; 
    }
    const kml = Exporter.generateKML(waypoints, routes, measureSessions);
    Exporter.download(kml, `TerraNavPro_${Date.now()}.kml`, "application/vnd.google-earth.kml+xml");
    showNotification("KML Layer exported successfully", "success");
  }, [waypoints, routes, measureSessions, showNotification]);

  const exportGeoJSON = useCallback(() => {
    if (waypoints.length === 0 && routes.length === 0 && measureSessions.length === 0 && importedLayers.length === 0) { 
      showNotification("No data available to export to GeoJSON", "error"); 
      return; 
    }
    const geojson = Exporter.generateGeoJSON(waypoints, routes, measureSessions, importedLayers);
    Exporter.download(geojson, `TerraNavPro_${Date.now()}.geojson`, "application/json");
    showNotification("GeoJSON GIS pack exported successfully", "success");
  }, [waypoints, routes, measureSessions, importedLayers, showNotification]);

  const exportCSV = useCallback(() => {
    if (waypoints.length === 0) { 
      showNotification("No waypoints found for CSV export", "error"); 
      return; 
    }
    const csv = Exporter.generateCSV(waypoints);
    Exporter.download(csv, `TerraNavPro_Points_${Date.now()}.csv`, "text/csv");
    showNotification("CSV Point data exported successfully", "success");
  }, [waypoints, showNotification]);

  const installPWA = useCallback(async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); await deferredPrompt.userChoice; setDeferredPrompt(null); setShowInstall(false); }, [deferredPrompt]);

  const setActiveTool = useCallback((tool: MeasureToolType | null) => {
    setActiveMeasureTool(tool); activeMeasureToolRef.current = tool;
    setLiveMeasurePoints([]); pointsRef.current = [];
    setRedoMeasurePoints([]);
    setCircleCenter(null); circleCenterRef.current = null;
    setCircleRadius(null);
    setGpsTracePoints([]);
    if (gpsTraceWatchRef.current != null) { navigator.geolocation.clearWatch(gpsTraceWatchRef.current); gpsTraceWatchRef.current = null; }
    setGpsTraceActive(false);
  }, []);

  const undoMeasurePoint = useCallback(() => {
    if (activeMeasureTool === "circle") { setCircleRadius(null); if (circleRadius == null) setCircleCenter(null); }
    else { setLiveMeasurePoints(prev => { if (prev.length === 0) return prev; setRedoMeasurePoints(rp => [...rp, prev[prev.length - 1]]); return prev.slice(0, -1); }); }
  }, [activeMeasureTool, circleRadius]);

  const redoMeasurePoint = useCallback(() => {
    if (activeMeasureTool === "circle") return;
    setRedoMeasurePoints(prev => { if (prev.length === 0) return prev; const toAdd = prev[prev.length - 1]; setLiveMeasurePoints(lp => [...lp, toAdd]); return prev.slice(0, -1); });
  }, [activeMeasureTool]);

  const clearMeasure = useCallback(() => { setLiveMeasurePoints([]); setRedoMeasurePoints([]); setCircleCenter(null); setCircleRadius(null); setGpsTracePoints([]); }, []);

  const startGpsTrace = useCallback(() => {
    if (!navigator.geolocation) { showNotification("GPS not supported", "error"); return; }
    setGpsTraceActive(true); setGpsTracePoints([]);
    const opts: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 5000 };
    let lastLatLng: L.LatLng | null = null;
    gpsTraceWatchRef.current = navigator.geolocation.watchPosition(
      pos => {
        if (pos.coords.accuracy > 20) return;
        const currentLatLng = L.latLng(pos.coords.latitude, pos.coords.longitude);
        if (lastLatLng) { const d = lastLatLng.distanceTo(currentLatLng); if (d < 1.0 || d > 100) return; }
        lastLatLng = currentLatLng;
        const pt: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setGpsTracePoints(prev => [...prev, pt]);
        if (mapRef.current) mapRef.current.panTo(pt, { animate: true, duration: 0.5 });
      },
      (err) => { if (err.code === err.TIMEOUT) showNotification("Looking for satellites...", "info"); },
      opts,
    );
    showNotification("GPS trace started — walk the boundary", "info");
  }, [showNotification]);

  const stopGpsTrace = useCallback(() => {
    if (gpsTraceWatchRef.current != null) { navigator.geolocation.clearWatch(gpsTraceWatchRef.current); gpsTraceWatchRef.current = null; }
    setGpsTraceActive(false);
    setLiveMeasurePoints(pts => { setGpsTracePoints(gps => { if (gps.length > 0) return gps; return pts; }); return pts; });
    showNotification("GPS trace stopped", "success");
  }, [showNotification]);

  const saveMeasureSession = useCallback((name: string) => {
    if (!activeMeasureTool) return;
    const pts = (activeMeasureTool === "gps-trace" ? gpsTracePoints : liveMeasurePoints);
    const result = computeResult(activeMeasureTool, pts, circleRadius);
    const session: MeasureSession = { id: Date.now().toString(), tool: activeMeasureTool, name, points: pts, circleCenter: circleCenter ?? undefined, circleRadius: circleRadius ?? undefined, result, color: SESSION_COLORS[measureSessions.length % SESSION_COLORS.length], createdAt: new Date().toLocaleTimeString() };
    setMeasureSessions(prev => [...prev, session]);
    showNotification(`"${name}" saved`, "success");
  }, [activeMeasureTool, liveMeasurePoints, gpsTracePoints, circleCenter, circleRadius, measureSessions.length, showNotification]);

  const deleteMeasureSession = useCallback((id: string) => { setMeasureSessions(prev => prev.filter(s => s.id !== id)); }, []);

  const focusMeasureSession = useCallback((s: MeasureSession) => {
    if (!mapRef.current) return;
    if (s.tool === "circle" && s.circleCenter) mapRef.current.setView(s.circleCenter, 15, { animate: true });
    else if (s.points.length > 0) { const bounds = L.latLngBounds(s.points); mapRef.current.fitBounds(bounds, { padding: [40, 40], animate: true }); }
  }, []);

  const handleImport = useCallback((layer: ImportedLayer) => { setImportedLayers(prev => [...prev, layer]); }, []);
  const toggleLayerVisible = useCallback((id: string) => { setImportedLayers(prev => prev.map(l => l.id === id ? { ...l, visible: !l.visible } : l)); }, []);
  const deleteLayer = useCallback((id: string) => { setImportedLayers(prev => prev.filter(l => l.id !== id)); const group = importLayersRef.current.get(id); if (group) { group.remove(); importLayersRef.current.delete(id); } showNotification("Layer removed", "info"); }, [showNotification]);
  const changeLayerColor = useCallback((id: string, color: string) => { setImportedLayers(prev => prev.map(l => l.id === id ? { ...l, color } : l)); const group = importLayersRef.current.get(id); if (group) { group.remove(); importLayersRef.current.delete(id); } }, []);

  const openMeasure = useCallback(() => { setSidebarTab("measure"); setShowSidebar(true); }, []);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("pin")) setIsAddingWaypoint(true);
    if (p.get("measure")) { setSidebarTab("measure"); setShowSidebar(true); }
    if (p.get("locate")) handleLocate();
  }, [handleLocate]);

  const isMeasuring = activeMeasureTool !== null;

  const measureProps = {
    activeTool: activeMeasureTool, setActiveTool,
    livePoints: liveMeasurePoints, circleCenter, circleRadius,
    gpsTraceActive, gpsTracePoints,
    unitSystem, distUnit, areaUnit,
    onUndo: undoMeasurePoint, onRedo: redoMeasurePoint,
    canRedo: redoMeasurePoints.length > 0,
    onClear: clearMeasure, onStartGpsTrace: startGpsTrace, onStopGpsTrace: stopGpsTrace,
    onSave: saveMeasureSession, sessions: measureSessions,
    onDeleteSession: deleteMeasureSession, onFocusSession: focusMeasureSession,
  };

  // ─── Render ───
  return (
    <div className="flex flex-col h-dvh bg-gray-50 dark:bg-gray-950 text-gray-900 dark:text-white overflow-hidden select-none transition-colors">



      {/* Fixed TopBar for PWA Feel */}
      <div className="fixed top-0 inset-x-0 z-[950]" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <TopBar zoom={zoom} center={center} onSearchAddress={onSearchAddress} theme={theme} onToggleTheme={toggleTheme} />
      </div>

      {/* Persistent Bottom Nav (Desktop & Mobile) */}
      <nav
        className="h-16 fixed bottom-0 inset-x-0 z-[900] bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-t border-gray-200 dark:border-gray-800 flex items-center justify-around transition-colors"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)", paddingLeft: "env(safe-area-inset-left, 0px)", paddingRight: "env(safe-area-inset-right, 0px)" }}
      >
        {[
          { label: "Menu", active: showSidebar, click: () => setShowSidebar(v => !v), icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h7" /></svg> },
          { label: isLocating ? "Loading…" : (isTracking ? "Tracking" : "Locate"), active: isTracking || isLocating, click: () => handleLocate(true), icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="3" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2v2m0 16v2M2 12h2m16 0h2" /></svg> },
          { label: "Tools", active: pinMenuOpen || isAddingWaypoint || isMeasuring, click: () => setPinMenuOpen(v => !v), icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg> },
          { label: "More", active: moreMenuOpen || activePage != null, click: () => setMoreMenuOpen(v => !v), icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z" /></svg> },
        ].map(btn => (
          <button key={btn.label} onClick={btn.click} className={`touch-target flex flex-col items-center justify-center gap-0.5 flex-1 py-1 text-[10px] font-medium transition-colors ${btn.active ? "text-blue-600 dark:text-blue-400" : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"}`}>
            {btn.icon}
            <span>{btn.label}</span>
          </button>
        ))}
      </nav>

      <div className="flex flex-1 overflow-hidden relative" style={{ marginTop: "calc(56px + env(safe-area-inset-top, 0px))" }}>
        {showSidebar && (
          <div className="lg:hidden fixed inset-0 z-[799] bg-black/40 backdrop-blur-sm" onClick={() => setShowSidebar(false)} />
        )}
        <div
          className={`
            ${showSidebar ? "translate-x-0" : "-translate-x-full"} 
            transition-all duration-300 ease-out 
            fixed z-[800] 
            w-full sm:w-[380px] lg:w-[400px] xl:w-[420px]
          `}
          style={{ 
            top: "calc(56px + env(safe-area-inset-top, 0px))", 
            bottom: "calc(64px + env(safe-area-inset-bottom, 0px))", 
            left: "env(safe-area-inset-left, 0px)" 
          }}
        >
          <div className="h-full bg-white dark:bg-gray-900 shadow-2xl lg:shadow-none border-r border-gray-200 dark:border-gray-800 pointer-events-auto">
            <Sidebar
              waypoints={waypoints} routes={routes} activeLayer={activeLayer} setActiveLayer={setActiveLayer}
              selectedWaypoint={selectedWaypoint} setSelectedWaypoint={setSelectedWaypoint}
              activeRoute={activeRoute} setActiveRoute={setActiveRoute}
              onRemoveWaypoint={removeWaypoint} onRemoveRoute={removeRoute} onUpdateRoute={updateRoute}
              onCreateRoute={createRoute} onExportGPX={exportGPX} onExportKML={exportKML}
              onExportGeoJSON={exportGeoJSON} onExportCSV={exportCSV}
              sidebarTab={sidebarTab} setSidebarTab={setSidebarTab}
              mapRef={mapRef} setWaypoints={setWaypoints} userLocation={userLocation}
              onClose={() => setShowSidebar(false)} onNotify={showNotification}
              measureProps={measureProps}
              importedLayers={importedLayers} onImport={handleImport}
              onToggleLayerVisible={toggleLayerVisible} onDeleteLayer={deleteLayer} onLayerColorChange={changeLayerColor}
              unitSystem={unitSystem} setUnitSystem={setUnitSystem}
              distUnit={distUnit} setDistUnit={setDistUnit}
              areaUnit={areaUnit} setAreaUnit={setAreaUnit}
            />
          </div>
        </div>

        {/* Map */}
        <div className="relative flex-1 overflow-hidden">
          <div ref={mapContainerRef} className="absolute inset-0 z-0 bg-gray-100 dark:bg-gray-900" />

          {/* North indicator & left controls */}
          <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
            <div className="w-9 h-9 flex flex-col items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full border border-gray-200 dark:border-gray-700 shadow-sm pointer-events-none">
              <svg className="w-4 h-4 ml-[0.5px]" viewBox="0 0 24 24">
                <path d="M12 2L16 12L12 10.5L8 12L12 2Z" fill="#ef4444" />
                <path d="M12 22L16 12L12 10.5L8 12L12 22Z" fill="#9ca3af" />
              </svg>
              <span className="text-[8px] font-bold text-gray-700 dark:text-gray-300 -mt-[1px] leading-none">N</span>
            </div>
            <button onClick={toggleFullscreen} className="touch-target w-9 h-9 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 shadow-sm hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" title="Toggle Fullscreen">
              {isFullscreen ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" /></svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>
              )}
            </button>
            {(activeMeasureTool === "distance" || activeMeasureTool === "area") && liveMeasurePoints.length > 0 && (
              <>
                <button onClick={undoMeasurePoint} className="touch-target w-9 h-9 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 shadow-sm hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" title="Undo last point">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" /></svg>
                </button>
                {redoMeasurePoints.length > 0 && (
                  <button onClick={redoMeasurePoint} className="touch-target w-9 h-9 flex items-center justify-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-sm rounded-full border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 shadow-sm hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors" title="Redo last point">
                    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 10h-10a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" /></svg>
                  </button>
                )}
              </>
            )}
          </div>

          {/* Mode overlays */}
          {isAddingWaypoint && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 text-xs font-medium px-3 py-1.5 rounded-full shadow-xl backdrop-blur-md flex items-center gap-2 whitespace-nowrap max-w-[90vw]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
              Tap map to place pin
            </div>
          )}
          {activeMeasureTool && (
            <div className={`absolute top-3 left-1/2 -translate-x-1/2 z-20 text-xs font-semibold px-4 py-2 rounded-full shadow-2xl backdrop-blur-md whitespace-nowrap max-w-[90vw] flex items-center gap-2 border border-white/20
              ${activeMeasureTool === "distance" ? "bg-sky-500/80 text-white"
                : activeMeasureTool === "area" ? "bg-emerald-500/80 text-white"
                  : activeMeasureTool === "circle" ? "bg-purple-500/80 text-white"
                    : "bg-amber-600/80 text-white"}`}
            >
              {gpsTraceActive && <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse flex-shrink-0" />}
              {activeMeasureTool === "distance" && (
                <><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M3 12h18M3 17h18" /></svg> Polyline · {liveMeasurePoints.length} nodes</>
              )}
              {activeMeasureTool === "area" && (
                <><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4z" /></svg> Polygon · {liveMeasurePoints.length} vertices</>
              )}
              {activeMeasureTool === "circle" && (
                <><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><circle cx="12" cy="12" r="9" /></svg>
                  {!circleCenter ? "Tap to set center point" : circleRadius == null ? "Move and tap for radius" : `Radius set: ${circleRadius.toFixed(1)} m`}</>
              )}
              {activeMeasureTool === "gps-trace" && (
                <><svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" /></svg>
                  {gpsTraceActive ? `Tracing · ${gpsTracePoints.length} pts` : "GPS Trace"}</>
              )}
            </div>
          )}

          {/* Status badges */}
          <div className="absolute right-3 top-3 z-20 flex flex-col gap-2 items-end">
            <div className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono backdrop-blur-sm border transition-colors ${isOnline ? "bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300" : "bg-amber-50 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300"}`}>
              {isOnline ? "ONLINE" : "OFFLINE"}
            </div>
            {isTracking && (
              <button onClick={stopTracking} className="touch-target px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-sky-600/90 hover:bg-sky-600 text-white border border-sky-400/40 shadow">
                Stop Tracking
              </button>
            )}
            {compassEnabled && userHeading != null && (
              <div className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-white/90 dark:bg-gray-900/70 border border-gray-300 dark:border-gray-800 text-gray-800 dark:text-gray-200 transition-colors">HDG {Math.round(userHeading)}°</div>
            )}
            {userAccuracy && (
              <div className="px-2.5 py-1.5 rounded-lg text-[11px] font-mono bg-white/90 dark:bg-gray-900/70 border border-gray-300 dark:border-gray-800 text-gray-700 dark:text-gray-300 transition-colors">±{Math.round(userAccuracy)}m</div>
            )}
          </div>

          <div className="hidden sm:block absolute bottom-3 left-3 z-10 text-[11px] text-gray-600 dark:text-gray-400 bg-white/80 dark:bg-gray-900/60 px-2 py-1 rounded-md border border-gray-200 dark:border-gray-800 transition-colors">
            High-accuracy GPS · Offline tiles
          </div>
        </div>
      </div>

      {/* ─── Pin / Create Drawer ─── */}
      {pinMenuOpen && (
        <>
          <div className="fixed inset-0 z-[950] bg-black/20 dark:bg-black/60 backdrop-blur-sm" onClick={() => setPinMenuOpen(false)} />
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4rem)] lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 inset-x-4 lg:inset-x-auto lg:w-64 z-[960] bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4">
            <div className="p-2 space-y-1">
              {([
                { id: "poi", icon: <IcPin />, label: "Add POI (Drop Pin)", action: () => { setIsAddingWaypoint(true); setActiveMeasureTool(null); setShowSidebar(false); } },
                { id: "dist", icon: <IcRuler />, label: "Measure Distance", action: () => { setIsAddingWaypoint(false); setActiveMeasureTool("distance"); openMeasure(); } },
                { id: "area", icon: <IcArea />, label: "Measure Area", action: () => { setIsAddingWaypoint(false); setActiveMeasureTool("area"); openMeasure(); } },
                { id: "circle", icon: <IcCircle />, label: "Fixed-Point Circle", action: () => { setIsAddingWaypoint(false); setActiveMeasureTool("circle"); openMeasure(); } },
                { id: "gps", icon: <IcGPS />, label: "GPS Trace Boundary", action: () => { setIsAddingWaypoint(false); setActiveMeasureTool("gps-trace"); openMeasure(); } },
              ] as { id: string; icon: React.ReactNode; label: string; action: () => void }[]).map(opt => (
                <button key={opt.id} onClick={() => { opt.action(); setPinMenuOpen(false); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-left">
                  <span className="text-gray-500 dark:text-gray-400">{opt.icon}</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{opt.label}</span>
                  <svg className="w-4 h-4 ml-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ─── More Menu Drawer ─── */}
      {moreMenuOpen && (
        <>
          <div className="fixed inset-0 z-[950] bg-black/20 dark:bg-black/60 backdrop-blur-sm" onClick={() => setMoreMenuOpen(false)} />
          <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4rem)] lg:bottom-4 lg:right-4 inset-x-4 lg:inset-x-auto lg:w-64 z-[960] bg-white dark:bg-gray-900 shadow-2xl border border-gray-200 dark:border-gray-800 rounded-2xl overflow-hidden">
            <div className="p-2 space-y-1">
              {([
                { id: "records", icon: <IcFolder />, label: "My Records" },
                { id: "settings", icon: <IcCog />, label: "Preferences & Units" },
                { id: "about", icon: <IcMapPin />, label: "About TerraNav" },
                { id: "privacy", icon: <IcShield />, label: "Privacy Policy" },
                { id: "feedback", icon: <IcChat />, label: "Send Feedback" },
                { id: "gps_diag", icon: <IcChart />, label: "GPS Diagnostics" },
                { id: "gps", icon: <IcWifi />, label: "External GPS Mod." },
              ] as { id: string; icon: React.ReactNode; label: string }[]).map(opt => (
                <button key={opt.id} onClick={() => { setActivePage(opt.id as any); setMoreMenuOpen(false); }} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors text-left">
                  <span className="text-gray-500 dark:text-gray-400">{opt.icon}</span>
                  <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{opt.label}</span>
                  <svg className="w-4 h-4 ml-auto text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* ─── Page Overlays ─── */}
      {activePage && (
        <div className="fixed inset-0 z-[1000] bg-white dark:bg-gray-950 flex flex-col animate-in fade-in zoom-in-95 duration-200">
          <header className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800" style={{ paddingTop: "max(env(safe-area-inset-top, 0px), 12px)" }}>
            <button onClick={() => setActivePage(null)} className="w-10 h-10 flex items-center justify-center rounded-full bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition-colors">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
            </button>
            <h2 className="font-semibold text-lg text-gray-900 dark:text-white mt-1">
              {activePage === "records" && "My Records"}
              {activePage === "settings" && "Preferences"}
              {activePage === "about" && "About TerraNav"}
              {activePage === "privacy" && "Privacy Policy"}
              {activePage === "feedback" && "Feedback"}
              {activePage === "compass" && "Compass"}
              {activePage === "gps_diag" && "GPS Diagnostics"}
              {activePage === "gps" && "External GPS"}
            </h2>
          </header>
          <div className="flex-1 overflow-y-auto p-6 md:p-10 custom-scrollbar text-gray-800 dark:text-gray-200 max-w-4xl mx-auto w-full">

            {/* Records */}
            {activePage === "records" && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
                <div className="flex flex-col items-center text-center">
                  <div className="w-20 h-20 rounded-3xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shadow-lg mb-4 text-blue-600 dark:text-blue-400">
                    <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
                  </div>
                  <h1 className="text-3xl font-bold">Data Archive</h1>
                  <p className="text-gray-500 mt-2 max-w-md">All your saved points of interest, planned routes, and physical field measurements natively stored on this device.</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
                  {[
                    { icon: <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>, count: waypoints.length, label: "Saved Pins", hover: "hover:border-emerald-500/30" },
                    { icon: <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg>, count: routes.length, label: "Routes", hover: "hover:border-blue-500/30" },
                    { icon: <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>, count: measureSessions.length, label: "Measurements", hover: "hover:border-amber-500/30" },
                  ].map(({ icon, count, label, hover }) => (
                    <div key={label} className={`bg-gray-50 dark:bg-gray-800/50 rounded-2xl p-6 border border-gray-100 dark:border-gray-800 flex flex-col items-center justify-center text-center ${hover} transition-colors`}>
                      <span className="text-gray-400 dark:text-gray-500 mb-3">{icon}</span>
                      <span className="text-3xl font-bold text-gray-900 dark:text-white">{count}</span>
                      <span className="text-sm text-gray-500 font-medium uppercase tracking-wider mt-1">{label}</span>
                    </div>
                  ))}
                </div>
                <div className="bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900 rounded-2xl p-5 mt-6 flex items-start gap-4">
                  <svg className="w-6 h-6 text-blue-500 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  <div>
                    <h3 className="font-semibold text-blue-900 dark:text-blue-300">Accessing Details</h3>
                    <p className="text-sm text-blue-700/80 dark:text-blue-400/80 mt-1">To view specific coordinates, manipulate paths, export GPX traces, or delete entries individually, open the <strong>Menu (Sidebar)</strong> from the bottom navigation bar on the map view.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Settings */}
            {activePage === "settings" && (
              <div className="space-y-6">
                <div className="w-16 h-16 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center shadow-lg mb-6 text-gray-400">
                  <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </div>
                <h1 className="text-3xl font-bold">Preferences</h1>
                <div className="pt-6">
                  <label className="block text-sm font-semibold text-gray-500 uppercase tracking-widest mb-3">Measurement System</label>
                  <div className="grid grid-cols-2 gap-3 max-w-sm">
                    <button onClick={() => setUnitSystem("metric")} className={`py-3 px-4 rounded-xl border font-semibold transition-all ${unitSystem === "metric" ? "bg-blue-600 border-blue-500 text-white shadow-lg" : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-400"}`}>
                      SI / Metric<div className="text-xs font-normal opacity-80 mt-1">m, km, ha</div>
                    </button>
                    <button onClick={() => setUnitSystem("imperial")} className={`py-3 px-4 rounded-xl border font-semibold transition-all ${unitSystem === "imperial" ? "bg-blue-600 border-blue-500 text-white shadow-lg" : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-blue-400"}`}>
                      Imperial<div className="text-xs font-normal opacity-80 mt-1">ft, mi, ac</div>
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg pt-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-500 uppercase tracking-widest mb-2">Distance Unit</label>
                    <select value={distUnit} onChange={(e) => setDistUnit(e.target.value)} className="w-full bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 rounded-xl p-3 outline-none border text-gray-900 dark:text-white transition-colors">
                      {unitSystem === "metric" ? (<><option value="meters">Meters (m)</option><option value="km">Kilometers (km)</option></>) : (<><option value="feet">Feet (ft)</option><option value="miles">Miles (mi)</option><option value="yards">Yards (yd)</option><option value="nmi">Nautical Miles (nmi)</option></>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-500 uppercase tracking-widest mb-2">Area Unit</label>
                    <select value={areaUnit} onChange={(e) => setAreaUnit(e.target.value)} className="w-full bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 rounded-xl p-3 outline-none border text-gray-900 dark:text-white transition-colors">
                      {unitSystem === "metric" ? (<><option value="sqm">Sq. Meters (m²)</option><option value="hectares">Hectares (ha)</option><option value="sqkm">Sq. Kilometers (km²)</option><option value="acres">Acres (ac)</option></>) : (<><option value="sqft">Sq. Feet (ft²)</option><option value="acres">Acres (ac)</option><option value="sqmi">Sq. Miles (mi²)</option></>)}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* About */}
            {activePage === "about" && (
              <div className="space-y-4">
                <div className="relative w-20 h-20 rounded-2xl bg-white dark:bg-gray-800 shadow-xl border border-gray-100 dark:border-gray-700 mb-6 group overflow-hidden">
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full p-1 drop-shadow-sm transition-transform duration-700 group-hover:scale-110" xmlns="http://www.w3.org/2000/svg">
                    <mask id="about-round-corner">
                      <rect x="0" y="0" width="100" height="100" rx="20" fill="white" />
                    </mask>
                    <g mask="url(#about-round-corner)">
                      <rect width="100" height="60" fill="#78C6EF" /> 
                      <path d="M0 60 Q25 45 50 55 T100 50 V100 H0 Z" fill="#4B8D36" />
                      <path d="M0 75 Q30 65 60 85 T100 70 V100 H0 Z" fill="#2E5C1B" />
                      <path d="M42 42 Q50 60 70 65 T90 85" fill="none" stroke="#F58220" strokeWidth="8" strokeLinecap="round" />
                      <path d="M85 85 L95 85 L90 95 Z" fill="#F58220" />
                      <g transform="translate(42, 28)">
                        <path d="M0 14 L-4 5 A8 8 0 1 1 4 5 Z" fill="white" />
                        <circle r="3" fill="#2E5C1B" />
                      </g>
                    </g>
                  </svg>
                </div>
                <h1 className="text-3xl font-bold">TerraNav Pro</h1>
                <p className="text-lg text-gray-600 dark:text-gray-400">Version 5.2.0 • Build XYZ</p>
                <div className="pt-4 space-y-4">
                  <p>TerraNav Pro is an advanced, offline-first GPS mapping toolkit explicitly engineered for field surveyors, geologists, and agricultural planning.</p>
                  <p>Features include precise Haversine distance computations, arbitrary polygon area logic, complete PWA offline tile retention, and universal GIS format imports (KML, GPX, GeoJSON).</p>
                  <p className="text-sm text-gray-500 mt-8">© 2026 TerraNav Geospatial. All rights reserved.</p>
                </div>
              </div>
            )}

            {/* Privacy */}
            {activePage === "privacy" && (
              <div className="space-y-4">
                <h1 className="text-2xl font-bold">Privacy Policy</h1>
                <p><strong>Your location data is yours.</strong></p>
                <p>TerraNav is a fully offline-capable Progressive Web Application. All tracking, distance computations, area calculations, and custom route logic happen exclusively locally on your device within the browser's execution sandbox.</p>
                <p>We do not transmit your live location, waypoints, routes, or uploaded GIS files to any external server.</p>
                <h2 className="text-xl font-semibold mt-6">Third-Party Tile Providers</h2>
                <p>When fetching background map tiles (such as ESRI Satellite, Carto, OpenTopo, or OpenStreetMap), your device IP address is exposed to those respective tile providers. Downloaded tiles are cached locally for up to 7 days for offline usage.</p>
              </div>
            )}

            {/* Feedback */}
            {activePage === "feedback" && (
              <div className="space-y-4">
                <h1 className="text-2xl font-bold">Send Feedback</h1>
                <p className="text-gray-500">Report a bug or request a feature.</p>
                <form className="space-y-4 max-w-md mt-6" onSubmit={e => { e.preventDefault(); alert("Thanks for your feedback!"); setActivePage(null); }}>
                  <div>
                    <label className="block text-sm font-medium mb-1">Feedback Type</label>
                    <select className="w-full bg-gray-50 dark:bg-gray-800 border-gray-300 dark:border-gray-700 rounded-lg p-2.5 outline-none border text-gray-900 dark:text-white transition-colors">
                      <option>Bug Report</option><option>Feature Request</option><option>General Comment</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Message</label>
                    <textarea rows={5} required className="w-full bg-gray-50 dark:bg-gray-800 border-gray-300 dark:border-gray-700 rounded-lg p-3 outline-none border text-gray-900 dark:text-white resize-none transition-colors" placeholder="Describe the issue..."></textarea>
                  </div>
                  <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-semibold py-3 rounded-lg transition-colors">Submit Feedback</button>
                </form>
              </div>
            )}

            {/* Compass */}
            {activePage === "compass" && (
              <div className="flex flex-col items-center justify-center h-full space-y-12">
                {compassEnabled && userHeading != null ? (
                  <>
                    <div className="relative w-72 h-72 rounded-full border-4 border-gray-200 dark:border-gray-800 shadow-2xl flex items-center justify-center p-8 bg-white dark:bg-gray-900">
                      <div className="absolute inset-2 rounded-full border border-gray-100 dark:border-gray-800" />
                      <div className="absolute w-1 h-full py-1 top-0 flex flex-col justify-between"><div className="w-full h-4 bg-red-500" /><div className="w-full h-4 bg-gray-400" /></div>
                      <div className="absolute w-full h-1 px-1 left-0 flex justify-between"><div className="w-4 h-full bg-gray-400" /><div className="w-4 h-full bg-gray-400" /></div>
                      <div className="absolute text-xl font-bold text-red-500 top-8">N</div>
                      <div className="absolute text-xl font-bold text-gray-400 bottom-8">S</div>
                      <div className="absolute text-xl font-bold text-gray-400 right-8">E</div>
                      <div className="absolute text-xl font-bold text-gray-400 left-8">W</div>
                      <div className="w-full h-full rounded-full transition-transform duration-200 ease-out flex flex-col items-center justify-center relative" style={{ transform: `rotate(${-userHeading}deg)` }}>
                        <svg className="w-32 h-32 text-blue-500 drop-shadow-xl" viewBox="0 0 100 100">
                          <path d="M50 10 L80 90 L50 70 L20 90 Z" fill="currentColor" />
                          <path d="M50 10 L80 90 L50 70 Z" fill="rgba(0,0,0,0.2)" />
                        </svg>
                      </div>
                    </div>
                    <div className="text-center space-y-2">
                      <div className="text-5xl font-mono font-bold tracking-tight">{Math.round(userHeading)}°</div>
                      <div className="text-xl text-gray-500 font-medium">True Heading</div>
                    </div>
                  </>
                ) : (
                  <div className="text-center max-w-sm space-y-4">
                    <div className="flex justify-center mb-6 opacity-40">
                      <svg className="w-20 h-20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 2L16 12L12 10.5L8 12L12 2Z" /><path strokeLinecap="round" strokeLinejoin="round" d="M12 22L16 12L12 10.5L8 12L12 22Z" /></svg>
                    </div>
                    <h2 className="text-2xl font-bold">Compass Unavailable</h2>
                    <p className="text-gray-500">Your device does not support compass tracking via the browser, or permissions were denied. Ensure your device has a magnetometer.</p>
                    <button onClick={() => handleLocate(false)} className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-semibold mt-4">Try Requesting Permission</button>
                  </div>
                )}
              </div>
            )}

            {/* GPS Diagnostics */}
            {activePage === "gps_diag" && (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 relative">
                <div className="flex flex-col items-center text-center">
                  <div className={`w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg mb-4 text-white transition-colors duration-500 ${isTracking || userLocation ? "bg-emerald-500 shadow-emerald-500/30" : "bg-gray-400 dark:bg-gray-700 shadow-gray-500/20"}`}>
                    <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" /></svg>
                  </div>
                  <h1 className="text-3xl font-bold">GPS Diagnostics</h1>
                  <p className="text-gray-500 mt-2 max-w-md">Real-time status of your location services and satellite telemetry.</p>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                  <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200 dark:border-gray-800 flex flex-col items-center text-center shadow-sm">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-1.5">Accuracy</span>
                    <span className="text-3xl font-mono text-gray-900 dark:text-white">{userAccuracy ? `±${Math.round(userAccuracy)}` : "—"}<span className="text-lg text-gray-400 ml-1">m</span></span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold mt-2 uppercase ${!userAccuracy ? "bg-gray-100 text-gray-500 dark:bg-gray-800" : userAccuracy <= 5 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400" : userAccuracy <= 15 ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400" : "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400"}`}>
                      {!userAccuracy ? "Unknown" : userAccuracy <= 5 ? "High (RTK/GPS)" : userAccuracy <= 15 ? "Medium (Cell)" : "Low (Network)"}
                    </span>
                  </div>
                  <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200 dark:border-gray-800 flex flex-col items-center text-center shadow-sm">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-1.5">Satellites</span>
                    <span className="text-3xl font-mono text-gray-900 dark:text-white">{userLocation ? "N/A" : "—"}</span>
                    <span className="text-[10px] text-gray-400 mt-2 font-medium leading-tight">Web API Limit<br />(Hidden by browser)</span>
                  </div>
                  <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200 dark:border-gray-800 flex flex-col items-center text-center shadow-sm relative overflow-hidden">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-1.5 z-10">Heading</span>
                    <span className="text-3xl font-mono text-gray-900 dark:text-white z-10">{userHeading != null ? `${Math.round(userHeading)}°` : "—"}</span>
                    <span className="text-[10px] text-gray-400 mt-2 font-medium z-10">True North</span>
                    {userHeading != null && (
                      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-5 pointer-events-none transition-transform duration-200" style={{ transform: `translate(-50%, -50%) rotate(${userHeading}deg)` }}>
                        <svg className="w-24 h-24" viewBox="0 0 100 100"><path d="M50 0 L100 100 L50 75 L0 100 Z" fill="currentColor" /></svg>
                      </div>
                    )}
                  </div>
                  <div className="bg-white dark:bg-gray-900 rounded-2xl p-4 border border-gray-200 dark:border-gray-800 flex flex-col items-center justify-center text-center shadow-sm">
                    <span className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-1.5">Fix Type</span>
                    <span className="text-lg font-bold text-gray-900 dark:text-white mb-1">{isTracking ? "Live Tracking" : userLocation ? "Single Fix" : "No Fix"}</span>
                    <div className="flex gap-1 mt-1">
                      <span className={`w-2 h-2 rounded-full ${userLocation ? "bg-emerald-500 animate-pulse" : "bg-gray-300 dark:bg-gray-700"}`} />
                      <span className={`w-2 h-2 rounded-full ${isTracking ? "bg-emerald-500 animate-pulse" : "bg-gray-300 dark:bg-gray-700"}`} style={{ animationDelay: '150ms' }} />
                      <span className={`w-2 h-2 rounded-full ${isTracking ? "bg-emerald-500 animate-pulse" : "bg-gray-300 dark:bg-gray-700"}`} style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                </div>
                <div className="bg-gray-100 dark:bg-gray-800 rounded-2xl p-4 border border-gray-200 dark:border-gray-700 font-mono text-sm shadow-inner overflow-x-auto">
                  {[["Latitude", userLocation ? userLocation[0].toFixed(8) : "Waiting..."], ["Longitude", userLocation ? userLocation[1].toFixed(8) : "Waiting..."], ["Source", "Internal Web Geolocation API (navigator.geolocation)"], ["Timestamp", userLocation ? new Date().toLocaleTimeString() : "—"]].map(([k, v], i, arr) => (
                    <div key={k} className={`flex ${i < arr.length - 1 ? "border-b border-gray-200 dark:border-gray-700 pb-2 mb-2" : ""}`}>
                      <div className="w-32 text-gray-500 font-semibold">{k}:</div>
                      <div className="text-gray-900 dark:text-gray-100 text-xs pt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* External GPS */}
            {activePage === "gps" && (
              <div className="space-y-6 flex flex-col items-center text-center mt-12 animate-in fade-in slide-in-from-bottom-4">
                <div className="w-24 h-24 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mb-4 text-gray-400">
                  <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" /></svg>
                </div>
                <h1 className="text-3xl font-bold">Connect External GPS</h1>
                <p className="text-gray-600 dark:text-gray-400 max-w-md mx-auto">TerraNav Pro supports connecting to professional RTK GPS modules (like Garmin GLO 2 or Emlid Reach) over Bluetooth to achieve sub-meter surveying accuracy.</p>
                <div className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 p-4 rounded-xl max-w-md w-full text-blue-800 dark:text-blue-300 text-sm mb-6 text-left">
                  <p className="font-semibold mb-1">Status: Web Bluetooth API Supported</p>
                  <p>When connected, the map coordinates will bypass your device's internal GPS and read directly from the NMEA stream of the external module.</p>
                </div>
                <button onClick={() => alert("Web Bluetooth discovery initialized... (Mock)")} className="bg-blue-600 hover:bg-blue-500 text-white px-8 py-3.5 rounded-xl font-bold shadow-lg shadow-blue-500/25 transition-all active:scale-95 flex items-center gap-2">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A13.916 13.916 0 008 11a4 4 0 118 0c0 1.017-.07 2.019-.203 3m-2.118 6.844A21.88 21.88 0 0015.171 17m3.839 1.132c.645-2.266.99-4.659.99-7.132A8 8 0 008 4.07M3 15.364c.64-1.319 1-2.8 1-4.364 0-1.457.39-2.823 1.07-4" /></svg>
                  Pair Bluetooth GPS
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toast */}
      {notification && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[9999] px-4 py-2.5 rounded-xl shadow-2xl text-sm font-medium flex items-center gap-2 pointer-events-none
            ${notification.type === "success" ? "bg-emerald-600 text-white" : ""}
            ${notification.type === "error" ? "bg-red-600 text-white" : ""}
            ${notification.type === "info" ? "bg-sky-600 text-white" : ""}`}
          style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 4.5rem)" }}
        >
          {notification.type === "success" && <IcCheck />}
          {notification.type === "error" && <IcX />}
          {notification.type === "info" && <IcInfo />}
          {notification.msg}
        </div>
      )}

      {!isOnline && (
        <div className="fixed top-16 right-3 z-[900] bg-amber-600 text-black text-xs font-bold px-3 py-1.5 rounded-full shadow-lg">OFFLINE MODE</div>
      )}

      {/* ─── PWA Install Prompt ─── */}
      {showInstall && (
        <div className="fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom,0px)+5rem)] lg:max-w-[280px] lg:left-auto lg:right-4 z-[1000] animate-in slide-in-from-bottom-8 duration-500">
          <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 p-4 flex flex-col items-center text-center">
            <div className="w-12 h-12 rounded-xl bg-white dark:bg-gray-800 shadow-lg mb-3 overflow-hidden border border-gray-100 dark:border-gray-700">
              <img src="/logo.png" alt="TerraNav Logo" className="w-full h-full object-cover" />
            </div>
            <h3 className="text-base font-black tracking-tight text-gray-900 dark:text-white">TerraNav Pro</h3>
            <p className="text-[11px] leading-snug text-gray-500 dark:text-gray-400 mt-1 mb-4 flex-1">Install our mapping suite for offline surveying and RTK support.</p>
            <div className="flex gap-2 w-full">
              <button 
                onClick={() => setShowInstall(false)}
                className="flex-1 px-3 py-2 rounded-lg text-gray-500 dark:text-gray-400 text-xs font-bold hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
              >
                Later
              </button>
              <button 
                onClick={installPWA}
                className="flex-1 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-black shadow-lg shadow-blue-500/30 hover:bg-blue-500 transition-all active:scale-95"
              >
                Install
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── GPS Signal Acquisition Loader ─── */}
      {isLocating && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/5 backdrop-blur-[1px] pointer-events-none">
          <div className="bg-white/95 dark:bg-gray-900/95 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-gray-200 dark:border-gray-800 flex flex-col items-center gap-4 animate-in fade-in zoom-in-95 duration-300">
            <div className="relative w-16 h-16 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-blue-500/40 animate-ping" />
              <div className="absolute inset-2 rounded-full border-2 border-blue-400/50 animate-ping [animation-delay:0.2s]" />
              <div className="absolute inset-4 rounded-full border-2 border-blue-300/60 animate-ping [animation-delay:0.4s]" />
              <svg className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-pulse relative z-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.141 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
              </svg>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-sm font-black tracking-[0.2em] text-gray-900 dark:text-white uppercase">Syncing GPS</span>
              <div className="flex gap-1 mt-1.5">
                {[0, 1, 2].map(i => (
                  <div key={i} className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}