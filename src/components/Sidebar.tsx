import { useState } from "react";
import L from "leaflet";
import { WaypointType, RouteType, MapLayerType, ImportedLayer, SidebarTabType } from "../types";
import MeasurePanel, { MeasurePanelProps } from "./MeasurePanel";
import ImportPanel from "./ImportPanel";

const LAYER_OPTIONS = [
  { id: "street" as MapLayerType, label: "Street", desc: "OpenStreetMap standard", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg> },
  { id: "satellite" as MapLayerType, label: "Satellite", desc: "Aerial imagery (ESRI)", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg> },
  { id: "terrain" as MapLayerType, label: "Terrain", desc: "Topographic landscape", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-7l.94-2.06a4.47 4.47 0 00-1.88-1.88L9 9l2.06-.94a4.47 4.47 0 001.88 1.88L14 12z" /></svg> },
  { id: "dark" as MapLayerType, label: "Dark View", desc: "CartoDB night style", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" /></svg> },
  { id: "topo" as MapLayerType, label: "Detailed", desc: "OpenTopo high-res", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 16v1a2 2 0 01-2 2H6a2 2 0 01-2-2V7a2 2 0 012-2h2m10 0h2a2 2 0 012 2v10a2 2 0 01-2 2h-2M8 7h8v10H8V7z" /></svg> },
  { id: "hybrid" as MapLayerType, label: "Google", desc: "Hybrid roads/SAT", icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg> },
];

const COLORS = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];

const TABS: { id: SidebarTabType; icon: React.ReactNode; label: string }[] = [
  { id: "measure", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>, label: "Measure" },
  { id: "routes", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" /></svg>, label: "Routes" },
  { id: "export", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>, label: "Export" },
  { id: "import", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>, label: "Import" },
  { id: "layers", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>, label: "Layers" },
  { id: "info", icon: <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>, label: "Info" },
];

// Reusable small icon components for the Info tab
const IconMap = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
  </svg>
);
const IconCog = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);
const IconChart = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);
const IconUpload = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
  </svg>
);
const IconBook = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
  </svg>
);
const IconPin = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);
const IconPencil = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
  </svg>
);
const IconFolder = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
  </svg>
);
const IconLayers = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
  </svg>
);
const IconDownload = () => (
  <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
  </svg>
);

interface SidebarProps {
  waypoints: WaypointType[];
  routes: RouteType[];
  activeLayer: MapLayerType;
  setActiveLayer: (l: MapLayerType) => void;
  selectedWaypoint: WaypointType | null;
  setSelectedWaypoint: (w: WaypointType | null) => void;
  activeRoute: RouteType | null;
  setActiveRoute: (r: RouteType | null) => void;
  onRemoveWaypoint: (id: string) => void;
  onRemoveRoute: (id: string) => void;
  onUpdateRoute: (id: string, updates: Partial<RouteType>) => void;
  onCreateRoute: () => void;
  onExportGPX: () => void;
  onExportKML: () => void;
  onExportGeoJSON: () => void;
  onExportCSV: () => void;
  sidebarTab: SidebarTabType;
  setSidebarTab: (t: SidebarTabType) => void;
  mapRef: React.MutableRefObject<L.Map | null>;
  setWaypoints: React.Dispatch<React.SetStateAction<WaypointType[]>>;
  userLocation: [number, number] | null;
  onClose?: () => void;
  onNotify: (msg: string, type?: "info" | "success" | "error") => void;
  // Measure props
  measureProps: MeasurePanelProps;
  // Import props
  importedLayers: ImportedLayer[];
  onImport: (layer: ImportedLayer) => void;
  onToggleLayerVisible: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onLayerColorChange: (id: string, color: string) => void;
  // Extra Features
  unitSystem: "metric" | "imperial";
  setUnitSystem: (syst: "metric" | "imperial") => void;
  distUnit: string;
  setDistUnit: (u: string) => void;
  areaUnit: string;
  setAreaUnit: (u: string) => void;
}

export default function Sidebar({
  waypoints, routes, activeLayer, setActiveLayer,
  selectedWaypoint, setSelectedWaypoint, activeRoute, setActiveRoute,
  onRemoveWaypoint, onRemoveRoute, onUpdateRoute, onCreateRoute, onExportGPX, onExportKML, onExportGeoJSON, onExportCSV,
  sidebarTab, setSidebarTab, mapRef, setWaypoints, userLocation,
  onClose, onNotify,
  measureProps,
  importedLayers, onImport, onToggleLayerVisible, onDeleteLayer, onLayerColorChange,
  unitSystem, setUnitSystem, distUnit, setDistUnit, areaUnit, setAreaUnit,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editNote, setEditNote] = useState("");

  const startEdit = (wp: WaypointType) => { setEditingId(wp.id); setEditName(wp.name); setEditNote(wp.note); };
  const saveEdit = () => {
    setWaypoints(prev => prev.map(w => w.id === editingId ? { ...w, name: editName, note: editNote } : w));
    setEditingId(null);
  };
  const flyToWaypoint = (wp: WaypointType) => {
    setSelectedWaypoint(wp);
    if (mapRef.current) mapRef.current.flyTo([wp.lat, wp.lng], 16, { duration: 1.2 });
    onClose?.();
  };
  const updateColor = (id: string, color: string) => {
    setWaypoints(prev => prev.map(w => w.id === id ? { ...w, color } : w));
  };

  return (
    <aside className="w-full flex-shrink-0 bg-white dark:bg-gray-900 border-r border-gray-200 dark:border-gray-800 flex flex-col overflow-hidden h-full transition-colors font-sans">
      {/* ─── Hero Brand Header ─── */}
      <div className="px-4 py-3 bg-gradient-to-br from-blue-600 to-blue-700 dark:from-sky-900/40 dark:to-blue-900/20 border-b border-blue-500/30 transition-colors">
        <h2 className="text-white text-[11px] font-black uppercase tracking-[0.2em] opacity-90">Control Center</h2>
      </div>

      {/* ─── Tile Grid Nav ─── */}
      <div className="grid grid-cols-3 gap-px bg-gray-200 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-800 transition-colors">
        {(TABS as any[]).map(t => {
          const isActive = sidebarTab === t.id;
          const accents: Record<string, string> = {
            measure: "text-blue-600 dark:text-blue-400",
            routes: "text-violet-600 dark:text-violet-400",
            export: "text-amber-600 dark:text-amber-400",
            import: "text-emerald-600 dark:text-emerald-400",
            layers: "text-sky-600 dark:text-sky-400",
            info: "text-slate-600 dark:text-slate-400"
          };
          const bgAccents: Record<string, string> = {
            measure: "bg-blue-50/50 dark:bg-blue-900/10",
            routes: "bg-violet-50/50 dark:bg-violet-900/10",
            export: "bg-amber-50/50 dark:bg-amber-900/10",
            import: "bg-emerald-50/50 dark:bg-emerald-900/10",
            layers: "bg-sky-50/50 dark:bg-sky-900/10",
            info: "bg-slate-50/50 dark:bg-slate-900/10"
          };
          const activeBorder: Record<string, string> = {
            measure: "bg-blue-600",
            routes: "bg-violet-600",
            export: "bg-amber-600",
            import: "bg-emerald-600",
            layers: "bg-sky-600",
            info: "bg-slate-600"
          };

          return (
            <button
              key={t.id}
              onClick={() => setSidebarTab(t.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 transition-all relative overflow-hidden group
                ${isActive
                  ? `bg-white dark:bg-gray-900 ${accents[t.id]} font-bold`
                  : `bg-gray-50 dark:bg-gray-800/40 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 font-medium`
                }`}
            >
              {/* Inactive hover background */}
              {!isActive && <div className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity ${bgAccents[t.id]}`} />}
              
              <div className={`z-10 transition-all duration-300 ${isActive ? "scale-105 drop-shadow-sm" : "group-hover:translate-y-[-1px]"}`}>
                <div className="scale-90">{t.icon}</div>
              </div>
              <span className={`z-10 text-[9px] font-bold tracking-tight uppercase transition-colors ${isActive ? "opacity-100" : "opacity-60"}`}>
                {t.label}
              </span>
              {isActive && (
                <div className={`absolute inset-x-0 bottom-0 h-0.5 ${activeBorder[t.id]}`} />
              )}
            </button>
          );
        })}
      </div>

      {/* ─── Content ─── */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar" style={{ WebkitOverflowScrolling: "touch" }}>

        {/* ── MEASURE & PINS ── */}
        {sidebarTab === "measure" && (
          <>
            <MeasurePanel {...measureProps} />
            <div className="mt-4 border-t border-gray-200 dark:border-gray-800 pt-3">
              <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">Saved Pins ({waypoints.length})</h3>
              <div className="flex items-center justify-between mb-2">
              </div>

              {waypoints.length === 0 && (
                <div className="text-center py-8 text-gray-400 dark:text-gray-600">
                  <div className="flex justify-center mb-2 opacity-40">
                    <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </div>
                  <p className="text-sm text-gray-500">No waypoints yet.</p>
                  <p className="text-xs mt-1">Tap "Add Pin" then tap the map.</p>
                </div>
              )}

              {waypoints.map(wp => (
                <div
                  key={wp.id}
                  className={`bg-white dark:bg-gray-800 border rounded-xl p-3 transition-all cursor-pointer shadow-sm
                  ${selectedWaypoint?.id === wp.id
                      ? "border-blue-500 shadow-blue-500/20 dark:shadow-lg dark:shadow-blue-900/30"
                      : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"}`}
                  onClick={() => flyToWaypoint(wp)}
                >
                  {editingId === wp.id ? (
                    <div onClick={e => e.stopPropagation()} className="space-y-2">
                      <input
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        className="w-full bg-gray-50 text-gray-900 border-gray-300 focus:border-blue-500 dark:bg-gray-700 dark:text-white dark:border-gray-600 dark:focus:border-blue-500 text-sm rounded-lg px-2 py-1.5 outline-none border transition-colors"
                      />
                      <textarea
                        value={editNote}
                        onChange={e => setEditNote(e.target.value)}
                        placeholder="Add note..."
                        rows={2}
                        className="w-full bg-gray-50 text-gray-900 border-gray-300 focus:border-blue-500 dark:bg-gray-700 dark:text-white dark:border-gray-600 dark:focus:border-blue-500 text-xs rounded-lg px-2 py-1.5 outline-none border resize-none transition-colors"
                      />
                      <div className="flex gap-1 flex-wrap">
                        {COLORS.map(c => (
                          <button
                            key={c}
                            onClick={() => updateColor(wp.id, c)}
                            className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-110"
                            style={{ backgroundColor: c, borderColor: wp.color === c ? "currentColor" : "transparent" }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button onClick={saveEdit} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg py-1.5 font-medium transition-colors">Save</button>
                        <button onClick={() => setEditingId(null)} className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-300 text-xs rounded-lg py-1.5 transition-colors">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full flex-shrink-0 mt-0.5" style={{ backgroundColor: wp.color }} />
                          <span className="text-gray-900 dark:text-white text-sm font-medium leading-tight">{wp.name}</span>
                        </div>
                        <div className="flex gap-1 ml-2 flex-shrink-0">
                          <button onClick={e => { e.stopPropagation(); startEdit(wp); }} className="text-gray-400 hover:text-blue-500 dark:text-gray-500 dark:hover:text-blue-400 transition-colors" title="Edit">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                          </button>
                          <button onClick={e => { e.stopPropagation(); onRemoveWaypoint(wp.id); }} className="text-gray-400 hover:text-red-500 dark:text-gray-500 dark:hover:text-red-400 transition-colors" title="Delete">
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                          </button>
                        </div>
                      </div>
                      <div className="mt-1.5 ml-5 space-y-0.5">
                        <p className="text-gray-500 text-xs font-mono">{wp.lat.toFixed(5)}, {wp.lng.toFixed(5)}</p>
                        {wp.note && <p className="text-gray-600 dark:text-gray-400 text-xs italic">{wp.note}</p>}
                        <p className="text-gray-400 dark:text-gray-600 text-xs">{wp.createdAt}</p>
                      </div>
                    </>
                  )}
                </div>
              ))}

              {waypoints.length >= 2 && (
                <button
                  onClick={onCreateRoute}
                  className="w-full mt-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                  </svg>
                  Create Route from Pins
                </button>
              )}
            </div>
          </>
        )}

        {/* ── EXPORT ── */}
        {sidebarTab === "export" && (
          <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col items-center text-center py-6 px-4 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30 rounded-2xl mb-4 transition-colors">
              <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mb-3 text-blue-600 dark:text-blue-400">
                <IconUpload />
              </div>
              <h1 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-wider">Export GIS Data</h1>
              <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1 max-w-[200px]">Download your survey points, routes and field measurements for professional use.</p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {/* GPX */}
              <div className="group relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:border-blue-500/50 transition-all shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 dark:text-blue-400 font-black text-[10px]">GPX</div>
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-white">Standard Archive</h3>
                    <p className="text-[9px] text-gray-400 dark:text-gray-500 font-medium tracking-tight mt-0.5">Compatible with Garmin & GPS Devices</p>
                  </div>
                </div>
                <button
                  onClick={onExportGPX}
                  disabled={waypoints.length === 0 && routes.length === 0}
                  className="w-full bg-gray-50 dark:bg-gray-900 hover:bg-blue-600 dark:hover:bg-blue-600 hover:text-white dark:text-gray-300 text-[10px] font-bold py-2 rounded-xl transition-all border border-gray-200 dark:border-gray-800 hover:border-blue-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Download .gpx
                </button>
              </div>

              {/* KML */}
              <div className="group relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:border-emerald-500/50 transition-all shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400 font-black text-[10px]">KML</div>
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-white">Google Earth Layer</h3>
                    <p className="text-[9px] text-gray-400 dark:text-gray-500 font-medium tracking-tight mt-0.5">Perfect for 3D visualization & ArcGIS</p>
                  </div>
                </div>
                <button
                  onClick={onExportKML}
                  disabled={waypoints.length === 0 && routes.length === 0}
                  className="w-full bg-gray-50 dark:bg-gray-900 hover:bg-emerald-600 dark:hover:bg-emerald-600 hover:text-white dark:text-gray-300 text-[10px] font-bold py-2 rounded-xl transition-all border border-gray-200 dark:border-gray-800 hover:border-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Download .kml
                </button>
              </div>

              {/* GeoJSON */}
              <div className="group relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:border-violet-500/50 transition-all shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-900/40 flex items-center justify-center text-violet-600 dark:text-violet-400 font-black text-[10px]">GIS</div>
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-white">GeoJSON Pack</h3>
                    <p className="text-[9px] text-gray-400 dark:text-gray-500 font-medium tracking-tight mt-0.5">Modern GIS interchange format (ArcGIS Pro)</p>
                  </div>
                </div>
                <button
                  onClick={onExportGeoJSON}
                  disabled={waypoints.length === 0 && routes.length === 0 && importedLayers.length === 0}
                  className="w-full bg-gray-50 dark:bg-gray-900 hover:bg-violet-600 dark:hover:bg-violet-600 hover:text-white dark:text-gray-300 text-[10px] font-bold py-2 rounded-xl transition-all border border-gray-200 dark:border-gray-800 hover:border-violet-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Download .geojson
                </button>
              </div>

              {/* CSV */}
              <div className="group relative bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl p-4 hover:border-amber-500/50 transition-all shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-900/40 flex items-center justify-center text-amber-600 dark:text-amber-400 font-black text-[10px]">CSV</div>
                  <div>
                    <h3 className="text-xs font-bold text-gray-900 dark:text-white">Point Coordinates</h3>
                    <p className="text-[9px] text-gray-400 dark:text-gray-500 font-medium tracking-tight mt-0.5">Simplified sheet for Excel or database import</p>
                  </div>
                </div>
                <button
                  onClick={onExportCSV}
                  disabled={waypoints.length === 0}
                  className="w-full bg-gray-50 dark:bg-gray-900 hover:bg-amber-600 dark:hover:bg-amber-600 hover:text-white dark:text-gray-300 text-[10px] font-bold py-2 rounded-xl transition-all border border-gray-200 dark:border-gray-800 hover:border-amber-500 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Download .csv
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── ROUTES ── */}
        {sidebarTab === "routes" && (
          <div className="space-y-3 pb-4">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-widest px-1">
                Active Routes & Tracks ({routes.length})
              </span>
            </div>
            {routes.length === 0 && (
              <div className="text-center py-12 rounded-2xl bg-gray-50/50 dark:bg-gray-800/30 border border-dashed border-gray-200 dark:border-gray-700 mx-1">
                <div className="flex justify-center mb-4 opacity-40">
                  <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                  </svg>
                </div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">No active routes</p>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 max-w-[160px] mx-auto leading-relaxed">Drop 2+ pins and use the "Create Route" tool below.</p>
              </div>
            )}
            {routes.map(route => {
              const dist = route.totalDistance;
              const rWps = waypoints.filter(w => route.waypointIds.includes(w.id));
              const isEditing = editingId === route.id;

              return (
                <div
                  key={route.id}
                  className={`group relative overflow-hidden bg-white dark:bg-gray-800 border rounded-2xl transition-all shadow-sm
                    ${activeRoute?.id === route.id
                      ? "ring-2 ring-violet-500/50 border-violet-500 shadow-lg"
                      : "border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600"}`}
                  onClick={() => {
                    const next = activeRoute?.id === route.id ? null : route;
                    setActiveRoute(next);
                    if (next && mapRef.current && rWps.length >= 2) {
                      const bounds = L.latLngBounds(rWps.map(w => [w.lat, w.lng]));
                      mapRef.current.fitBounds(bounds, { padding: [50, 50], animate: true });
                    }
                  }}
                >
                  {/* Decorative side bar */}
                  <div className="absolute top-0 left-0 bottom-0 w-1 transition-colors" style={{ backgroundColor: route.color }} />

                  <div className="p-4">
                    {isEditing ? (
                      <div className="space-y-3" onClick={e => e.stopPropagation()}>
                        <div className="flex gap-2 items-center">
                          <div className="w-8 h-8 rounded-lg shrink-0" style={{ backgroundColor: route.color }} />
                          <input
                            value={editName}
                            onChange={e => setEditName(e.target.value)}
                            autoFocus
                            className="flex-1 text-sm bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-1.5 focus:border-violet-500 outline-none print:hidden transition-colors"
                          />
                        </div>
                        <div className="flex gap-1.5 flex-wrap px-1">
                          {COLORS.map(c => (
                            <button
                              key={c}
                              onClick={() => { onUpdateRoute(route.id, { color: c }); }}
                              className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-125"
                              style={{ backgroundColor: c, borderColor: route.color === c ? "currentColor" : "transparent" }}
                            />
                          ))}
                        </div>
                        <div className="flex gap-2 mt-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateRoute(route.id, { name: editName });
                              setEditingId(null);
                            }}
                            className="flex-1 bg-violet-600 hover:bg-violet-700 text-white text-[10px] font-bold py-2 rounded-lg transition-colors shadow-sm"
                          >
                            Apply
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); setEditingId(null); }}
                            className="flex-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 text-[10px] font-bold py-2 rounded-lg transition-colors"
                          >
                            Discard
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="space-y-0.5">
                            <h4 className="text-gray-900 dark:text-white text-sm font-bold truncate max-w-[140px] leading-tight">{route.name}</h4>
                            <div className="flex items-center gap-1.5">
                              <div className="px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-[9px] font-bold uppercase tracking-wide">
                                {dist >= 1000 ? `${(dist / 1000).toFixed(2)} km` : `${dist.toFixed(0)} m`}
                              </div>
                              <span className="text-[10px] text-gray-400 dark:text-gray-500">•</span>
                              <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">{rWps.length} Points</span>
                            </div>
                          </div>

                          <div className="flex gap-1">
                            <button
                              onClick={(e) => { e.stopPropagation(); setEditingId(route.id); setEditName(route.name); }}
                              className="p-2 text-gray-400 hover:text-violet-500 hover:bg-violet-50 dark:hover:bg-violet-950/40 rounded-xl transition-all"
                              title="Edit Route"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                            </button>
                            <button
                              onClick={(e) => { e.stopPropagation(); onRemoveRoute(route.id); }}
                              className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl transition-all"
                              title="Delete Route"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5 border-t border-gray-100 dark:border-gray-700 mt-2 pt-3">
                          {rWps.length >= 2 && (
                            <div className="flex items-center gap-3">
                              <div className="flex flex-col items-center">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                <div className="w-px h-3 bg-gray-200 dark:bg-gray-700" />
                                <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate opacity-80">{rWps[0].name}</div>
                                <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate opacity-80 mt-1">{rWps[rWps.length - 1].name}</div>
                              </div>
                            </div>
                          )}
                          <div className="flex items-center justify-between mt-1 pt-1 opacity-50 group-hover:opacity-100 transition-opacity">
                            <span className="text-[9px] text-gray-400 font-medium">Recorded: {route.createdAt}</span>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── IMPORT ── */}
        {sidebarTab === "import" && (
          <ImportPanel
            layers={importedLayers}
            onImport={onImport}
            onToggleVisible={onToggleLayerVisible}
            onDelete={onDeleteLayer}
            onColorChange={onLayerColorChange}
            onNotify={onNotify}
          />
        )}

        {/* ── LAYERS ── */}
        {sidebarTab === "layers" && (
          <>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium uppercase tracking-wider mb-2">Map Style</p>
            {LAYER_OPTIONS.map(opt => (
              <button
                key={opt.id}
                onClick={() => setActiveLayer(opt.id)}
                className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center gap-4 group
                  ${activeLayer === opt.id
                    ? "bg-blue-50/50 border-blue-500 text-blue-900 dark:bg-blue-900/20 dark:text-white"
                    : "bg-white dark:bg-gray-800/40 border-gray-100 dark:border-gray-800 text-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/60 dark:text-gray-300 dark:hover:border-gray-700"
                  }`}
              >
                <div className={`p-2 rounded-xl transition-colors ${activeLayer === opt.id ? "bg-blue-500 text-white shadow-md shadow-blue-500/30" : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-400 group-hover:bg-gray-200 dark:group-hover:bg-gray-600"}`}>
                  {opt.icon}
                </div>
                <div className="flex-1">
                  <div className="text-[13px] font-bold tracking-tight">{opt.label}</div>
                  <div className="text-[10px] text-gray-500 dark:text-gray-400 font-medium leading-tight mt-0.5">{opt.desc}</div>
                </div>
                {activeLayer === opt.id && (
                  <svg className="w-4 h-4 text-blue-500 dark:text-blue-400 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </button>
            ))}
          </>
        )}

        {/* ── INFO ── */}
        {sidebarTab === "info" && (
          <div className="space-y-3">
            <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors">
              <h3 className="text-gray-900 dark:text-white text-sm font-semibold mb-2 flex items-center gap-1.5">
                <IconMap />
                TerraNav Pro
              </h3>
              <p className="text-gray-600 dark:text-gray-400 text-xs leading-relaxed">
                Advanced GPS mapping with offline tile support. Drop pins, build routes, measure distances and areas, and import KML/GeoJSON/GPX files.
              </p>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors">
              <h3 className="text-gray-900 dark:text-white text-xs font-semibold mb-3 uppercase tracking-wide flex items-center gap-1.5">
                <IconCog />
                Preferences
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="text-[10px] text-gray-500 uppercase font-bold mb-1.5 block">Measurement System</label>
                  <div className="flex bg-white dark:bg-gray-900 p-1 rounded-lg border border-gray-200 dark:border-gray-700">
                    <button
                      onClick={() => setUnitSystem("metric")}
                      className={`flex-1 py-1 text-xs rounded-md transition-all ${unitSystem === "metric" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`}
                    >Metric</button>
                    <button
                      onClick={() => setUnitSystem("imperial")}
                      className={`flex-1 py-1 text-xs rounded-md transition-all ${unitSystem === "imperial" ? "bg-blue-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"}`}
                    >Imperial</button>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-gray-500 uppercase font-bold mb-1.5 block">Distance Unit</label>
                  <select
                    value={distUnit}
                    onChange={(e) => setDistUnit(e.target.value)}
                    className="w-full bg-white dark:bg-gray-900 text-xs border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 outline-none focus:border-blue-500 transition-colors"
                  >
                    {unitSystem === "metric" ? (
                      <>
                        <option value="meters">Meters (m)</option>
                        <option value="km">Kilometers (km)</option>
                      </>
                    ) : (
                      <>
                        <option value="feet">Feet (ft)</option>
                        <option value="miles">Miles (mi)</option>
                        <option value="yards">Yards (yd)</option>
                        <option value="nmi">Nautical Miles (nmi)</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-gray-500 uppercase font-bold mb-1.5 block">Area Unit</label>
                  <select
                    value={areaUnit}
                    onChange={(e) => setAreaUnit(e.target.value)}
                    className="w-full bg-white dark:bg-gray-900 text-xs border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 outline-none focus:border-blue-500 transition-colors"
                  >
                    {unitSystem === "metric" ? (
                      <>
                        <option value="sqm">Sq. Meters (m²)</option>
                        <option value="hectares">Hectares (ha)</option>
                        <option value="sqkm">Sq. Kilometers (km²)</option>
                        <option value="acres">Acres (ac)</option>
                      </>
                    ) : (
                      <>
                        <option value="sqft">Sq. Feet (ft²)</option>
                        <option value="acres">Acres (ac)</option>
                        <option value="sqmi">Sq. Miles (mi²)</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors">
              <h3 className="text-gray-900 dark:text-white text-xs font-semibold mb-2 uppercase tracking-wide flex items-center gap-1.5">
                <IconChart />
                Stats
              </h3>
              <div className="space-y-1.5 text-xs">
                {[
                  ["Waypoints", String(waypoints.length)],
                  ["Routes", String(routes.length)],
                  ["GPS Location", userLocation ? "Active" : "Not set"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between">
                    <span className="text-gray-500 dark:text-gray-400">{k}</span>
                    <span className={`font-mono ${k === "GPS Location" && userLocation ? "text-green-600 dark:text-green-400" : "text-gray-900 dark:text-white"}`}>{v}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors">
              <h3 className="text-gray-900 dark:text-white text-xs font-semibold mb-2 uppercase tracking-wide flex items-center gap-1.5">
                <IconUpload />
                Export Survey Data
              </h3>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mb-3 leading-relaxed">Save your waypoints, routes, and measurements to your device in standardized GIS formats.</p>
              
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onExportGPX}
                  disabled={waypoints.length === 0 && routes.length === 0}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-all group disabled:opacity-50 disabled:grayscale disabled:pointer-events-none shadow-sm"
                >
                  <span className="text-blue-600 dark:text-blue-400 font-bold text-xs uppercase mb-1">GPX</span>
                  <span className="text-[9px] text-gray-400 dark:text-gray-500 font-medium group-hover:text-blue-600">Archive</span>
                </button>

                <button
                  onClick={onExportKML}
                  disabled={waypoints.length === 0 && routes.length === 0}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition-all group disabled:opacity-50 disabled:grayscale disabled:pointer-events-none shadow-sm"
                >
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs uppercase mb-1">KML</span>
                  <span className="text-[9px] text-gray-400 dark:text-gray-500 font-medium group-hover:text-emerald-600">Earth</span>
                </button>

                <button
                  onClick={onExportGeoJSON}
                  disabled={waypoints.length === 0 && routes.length === 0 && importedLayers.length === 0}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-violet-500 hover:bg-violet-50 dark:hover:bg-violet-900/20 transition-all group disabled:opacity-50 disabled:grayscale disabled:pointer-events-none shadow-sm"
                >
                  <span className="text-violet-600 dark:text-violet-400 font-bold text-xs uppercase mb-1">JSON</span>
                  <span className="text-[9px] text-gray-400 dark:text-gray-500 font-medium group-hover:text-violet-600">GIS Pack</span>
                </button>

                <button
                  onClick={onExportCSV}
                  disabled={waypoints.length === 0}
                  className="flex flex-col items-center justify-center p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 hover:border-amber-500 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-all group disabled:opacity-50 disabled:grayscale disabled:pointer-events-none shadow-sm"
                >
                  <span className="text-amber-600 dark:text-amber-400 font-bold text-xs uppercase mb-1">CSV</span>
                  <span className="text-[9px] text-gray-400 dark:text-gray-500 font-medium group-hover:text-amber-600">Points</span>
                </button>
              </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors">
              <h3 className="text-gray-900 dark:text-white text-xs font-semibold mb-2 uppercase tracking-wide flex items-center gap-1.5">
                <IconBook />
                Quick Guide
              </h3>
              <div className="space-y-1.5 text-xs text-gray-500 dark:text-gray-400">
                {([
                  [<IconPin />, "Add Pin", "tap map to place"],
                  [<IconPencil />, "Measure", "distance · area · circle · GPS"],
                  [<IconFolder />, "Import", "KML · GeoJSON · GPX"],
                  [<IconMap />, "Routes", "connect your waypoints"],
                  [<IconLayers />, "Layers", "switch map style"],
                  [<IconDownload />, "GPX", "export your pins"],
                ] as [React.ReactNode, string, string][]).map(([icon, k, v]) => (
                  <p key={k} className="flex items-center gap-1.5">
                    <span className="text-gray-400 dark:text-gray-500 shrink-0">{icon}</span>
                    <span className="font-medium text-gray-700 dark:text-gray-300">{k}</span>
                    <span className="text-gray-400">→</span>
                    <span className="text-gray-600 dark:text-gray-400">{v}</span>
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}