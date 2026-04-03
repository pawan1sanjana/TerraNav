import { useState } from "react";
import { MeasureToolType, MeasureSession } from "../types";
import { polygonAreaM2, polylineLengthM } from "../utils/coords";

// ─── Formatting helpers ───
function fmtDist(m: number, unit: string): string {
  switch (unit) {
    case "km": return `${(m / 1000).toFixed(3)} km`;
    case "feet": return `${(m * 3.28084).toFixed(1)} ft`;
    case "miles": return `${(m * 0.000621371).toFixed(3)} mi`;
    case "nmi": return `${(m * 0.000539957).toFixed(3)} nmi`;
    case "yards": return `${(m * 1.09361).toFixed(1)} yd`;
    default: return `${m.toFixed(1)} m`;
  }
}

function fmtArea(m2: number, unit: string): string {
  switch (unit) {
    case "hectares": return `${(m2 / 10000).toFixed(4)} ha`;
    case "sqkm": return `${(m2 / 1000000).toFixed(4)} km²`;
    case "acres": return `${(m2 / 4046.86).toFixed(4)} ac`;
    case "sqft": return `${(m2 * 10.7639).toFixed(2)} ft²`;
    case "sqmi": return `${(m2 * 0.0000003861).toFixed(4)} mi²`;
    default: return `${m2.toFixed(2)} m²`;
  }
}

// ─── SVG Icons ───
const IconRuler = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M3 12h18M3 17h18" />
  </svg>
);

const IconArea = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4z" />
  </svg>
);

const IconCircle = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="12" r="9" />
  </svg>
);

const IconGPS = ({ className = "w-4 h-4" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
    <circle cx="12" cy="9" r="2.5" />
  </svg>
);

const IconSave = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
  </svg>
);

const IconClose = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

const IconUndo = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
  </svg>
);

const IconRedo = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 10H11a8 8 0 00-8 8v2M21 10l-6 6m6-6l-6-6" />
  </svg>
);

// Session result icons
const IconDistResult = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h18M3 12h18M3 17h18" />
  </svg>
);

const IconAreaResult = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4z" />
  </svg>
);

const IconCircleResult = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <circle cx="12" cy="12" r="9" />
  </svg>
);

// Empty state icon
const IconMeasureEmpty = ({ className = "w-10 h-10" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
  </svg>
);
const IconPin = ({ className = "w-3.5 h-3.5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

export interface MeasurePanelProps {
  unitSystem: "metric" | "imperial";
  distUnit: string;
  areaUnit: string;
  activeTool: MeasureToolType | null;
  setActiveTool: (t: MeasureToolType | null) => void;
  livePoints: [number, number][];
  circleCenter: [number, number] | null;
  circleRadius: number | null;
  gpsTraceActive: boolean;
  gpsTracePoints: [number, number][];
  onUndo: () => void;
  onRedo: () => void;
  canRedo: boolean;
  onClear: () => void;
  onStartGpsTrace: () => void;
  onStopGpsTrace: () => void;
  onSave: (name: string) => void;
  sessions: MeasureSession[];
  onDeleteSession: (id: string) => void;
  onFocusSession: (s: MeasureSession) => void;
}

const TOOL_DEFS: {
  id: MeasureToolType;
  icon: React.ReactNode;
  label: string;
  hint: string;
}[] = [
    {
      id: "distance",
      icon: <IconRuler />,
      label: "Distance",
      hint: "Tap points on map to measure line distance.",
    },
    {
      id: "area",
      icon: <IconArea />,
      label: "Area",
      hint: "Tap 3+ points to close a polygon and measure area.",
    },
    {
      id: "circle",
      icon: <IconCircle />,
      label: "Circle",
      hint: "Tap center, then tap edge to set radius.",
    },
    {
      id: "gps-trace",
      icon: <IconGPS />,
      label: "GPS Trace",
      hint: "Start recording — walk the boundary to trace an area.",
    },
  ];

// Map tool id → session result icon
const SESSION_TOOL_ICONS: Record<string, React.ReactNode> = {
  distance: <IconDistResult />,
  area: <IconAreaResult />,
  circle: <IconCircleResult />,
  "gps-trace": <IconGPS className="w-3 h-3" />,
};

const SESSION_COLORS = ["#38bdf8", "#86efac", "#c084fc", "#fbbf24", "#f87171", "#fb923c", "#a78bfa"];

export default function MeasurePanel({
  distUnit,
  areaUnit,
  activeTool, setActiveTool,
  livePoints, circleCenter, circleRadius,
  gpsTraceActive, gpsTracePoints,
  onUndo, onRedo, canRedo, onClear,
  onStartGpsTrace, onStopGpsTrace,
  onSave, sessions, onDeleteSession, onFocusSession,
}: MeasurePanelProps) {
  const [saveName, setSaveName] = useState("");
  const [showSaveInput, setShowSaveInput] = useState(false);

  // ─── Computed live results ───
  const liveDist = (activeTool === "distance") ? polylineLengthM(livePoints) : 0;
  const livePerim = (activeTool === "area" && livePoints.length >= 3)
    ? polylineLengthM([...livePoints, livePoints[0]]) : 0;
  const liveArea = (activeTool === "area" && livePoints.length >= 3)
    ? polygonAreaM2(livePoints)
    : (activeTool === "gps-trace" && gpsTracePoints.length >= 3)
      ? polygonAreaM2(gpsTracePoints) : 0;
  const circleArea = circleRadius != null ? Math.PI * circleRadius ** 2 : 0;
  const circleCirc = circleRadius != null ? 2 * Math.PI * circleRadius : 0;

  const canSave =
    (activeTool === "distance" && livePoints.length >= 2) ||
    (activeTool === "area" && livePoints.length >= 3) ||
    (activeTool === "circle" && circleRadius != null) ||
    (activeTool === "gps-trace" && gpsTracePoints.length >= 3 && !gpsTraceActive);

  const handleSave = () => {
    const name = saveName.trim() || `${activeTool} ${sessions.length + 1}`;
    onSave(name);
    setSaveName("");
    setShowSaveInput(false);
  };

  const toolHint = TOOL_DEFS.find(t => t.id === activeTool)?.hint ?? "Select a tool above to start measuring.";

  return (
    <div className="space-y-3">
      {/* ─── Tool Selector ─── */}
      <div>
        <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mb-2">Tool</p>
        <div className="grid grid-cols-2 gap-1.5">
          {TOOL_DEFS.map(t => (
            <button
              key={t.id}
              onClick={() => { setActiveTool(activeTool === t.id ? null : t.id); onClear(); }}
              className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium border transition-all
                ${activeTool === t.id
                  ? "bg-blue-100 border-blue-500 text-blue-800 dark:bg-blue-900/40 dark:text-blue-100"
                  : "bg-white border-gray-200 text-gray-700 hover:border-gray-300 hover:text-gray-900 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-400 dark:hover:border-gray-500 dark:hover:text-gray-200"
                }`}
            >
              <span className="shrink-0">{t.icon}</span>
              <span>{t.label}</span>
              {activeTool === t.id && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />
              )}
            </button>
          ))}
        </div>
      </div>

      {/* ─── Active Tool Panel ─── */}
      {activeTool && (
        <div className="bg-gray-50 border border-gray-200 dark:bg-gray-800/60 dark:border-gray-700 rounded-xl p-3 space-y-2.5 transition-colors">
          <p className="text-[10px] text-gray-500 leading-relaxed">{toolHint}</p>

          {/* GPS Trace controls */}
          {activeTool === "gps-trace" && (
            <button
              onClick={gpsTraceActive ? onStopGpsTrace : onStartGpsTrace}
              className={`w-full py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 text-white
                ${gpsTraceActive
                  ? "bg-red-600 hover:bg-red-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
                }`}
            >
              {gpsTraceActive ? (
                <><span className="w-2 h-2 bg-white rounded-sm inline-block" />Stop Recording</>
              ) : (
                <><span className="w-2 h-2 bg-white rounded-full inline-block animate-pulse" />Start GPS Trace</>
              )}
            </button>
          )}

          {/* Live results */}
          <div className="space-y-1.5">
            {activeTool === "distance" && livePoints.length >= 2 && (
              <ResultRow label="Total Distance" value={fmtDist(liveDist, distUnit)} accent="sky" />
            )}
            {activeTool === "area" && livePoints.length >= 3 && (
              <>
                <ResultRow label="Area" value={fmtArea(liveArea, areaUnit)} accent="green" />
                <ResultRow label="Perimeter" value={fmtDist(livePerim, distUnit)} accent="green" />
              </>
            )}
            {activeTool === "circle" && (
              <>
                {circleRadius != null && (
                  <>
                    <ResultRow label="Radius" value={fmtDist(circleRadius, distUnit)} accent="purple" />
                    <ResultRow label="Area" value={fmtArea(circleArea, areaUnit)} accent="purple" />
                    <ResultRow label="Circumference" value={fmtDist(circleCirc, distUnit)} accent="purple" />
                  </>
                )}
                {!circleCenter && <p className="text-[11px] text-gray-500">Waiting for center tap…</p>}
                {circleCenter && circleRadius == null && <p className="text-[11px] text-amber-600 dark:text-amber-400">Now tap for radius edge</p>}
              </>
            )}
            {activeTool === "gps-trace" && gpsTracePoints.length >= 3 && (
              <>
                <ResultRow label="Traced Area" value={fmtArea(liveArea, areaUnit)} accent="amber" />
                <ResultRow label="Points Recorded" value={String(gpsTracePoints.length)} accent="amber" />
              </>
            )}
          </div>

          {/* Points count (distance/area) */}
          {(activeTool === "distance" || activeTool === "area") && (
            <p className="text-[11px] text-gray-500">
              {livePoints.length} point{livePoints.length !== 1 ? "s" : ""} placed
            </p>
          )}

          {/* Action buttons */}
          <div className="flex gap-1.5 flex-wrap">
            {(activeTool === "distance" || activeTool === "area") && livePoints.length > 0 && (
              <button
                onClick={onUndo}
                className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-200 text-xs rounded-lg py-1.5 font-medium transition-colors flex items-center justify-center gap-1"
                title="Undo last point"
              >
                <IconUndo />
              </button>
            )}
            {(activeTool === "distance" || activeTool === "area") && canRedo && (
              <button
                onClick={onRedo}
                className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-200 text-xs rounded-lg py-1.5 font-medium transition-colors flex items-center justify-center gap-1"
                title="Redo last point"
              >
                <IconRedo />
              </button>
            )}
            <button
              onClick={() => { onClear(); setSaveName(""); setShowSaveInput(false); }}
              className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-700 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-200 text-xs rounded-lg py-1.5 font-medium transition-colors flex items-center justify-center gap-1"
            >
              <IconClose />
              Clear
            </button>
            {canSave && (
              <button
                onClick={() => setShowSaveInput(v => !v)}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg py-1.5 font-semibold transition-colors flex items-center justify-center gap-1"
              >
                <IconSave />
                Save
              </button>
            )}
          </div>

          {/* Save input */}
          {showSaveInput && (
            <div className="flex gap-1.5">
              <input
                value={saveName}
                onChange={e => setSaveName(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSave()}
                placeholder="Session name…"
                className="flex-1 bg-white text-gray-900 border-gray-300 focus:border-blue-500 dark:bg-gray-700 dark:text-white dark:border-gray-600 dark:focus:border-blue-500 text-xs rounded-lg px-2 py-1.5 outline-none border transition-colors"
              />
              <button
                onClick={handleSave}
                className="bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg px-3 font-medium transition-colors"
              >
                OK
              </button>
            </div>
          )}
        </div>
      )}

      {/* ─── Saved Sessions ─── */}
      {sessions.length > 0 && (
        <div>
          <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mb-2">
            Saved Sessions ({sessions.length})
          </p>
          <div className="space-y-1.5">
            {sessions.map((s, i) => {
              const toolIcon = SESSION_TOOL_ICONS[s.tool] ?? <IconPin />;
              return (
                <div
                  key={s.id}
                  className="bg-white border border-gray-200 hover:border-gray-300 dark:bg-gray-800 dark:border-gray-700 dark:hover:border-gray-600 rounded-xl p-2.5 cursor-pointer transition-all shadow-sm"
                  onClick={() => onFocusSession(s)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: SESSION_COLORS[i % SESSION_COLORS.length] }}
                      />
                      <span className="text-gray-400 dark:text-gray-500 flex-shrink-0">{toolIcon}</span>
                      <span className="text-xs text-gray-900 dark:text-white font-medium truncate">
                        {s.name}
                      </span>
                    </div>
                    <button
                      onClick={e => { e.stopPropagation(); onDeleteSession(s.id); }}
                      className="text-gray-400 hover:text-red-500 dark:text-gray-600 dark:hover:text-red-400 transition-colors flex-shrink-0"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                  <div className="mt-1 ml-4 text-[10px] text-gray-500 space-y-0.5">
                    {s.result.distance != null && (
                      <p className="flex items-center gap-1">
                        <IconDistResult />
                        {fmtDist(s.result.distance, distUnit)}
                      </p>
                    )}
                    {s.result.area != null && (
                      <p className="flex items-center gap-1">
                        <IconAreaResult />
                        {fmtArea(s.result.area, areaUnit)}
                      </p>
                    )}
                    {s.result.radius != null && (
                      <p className="flex items-center gap-1">
                        <IconCircleResult />
                        r={fmtDist(s.result.radius, distUnit)}
                      </p>
                    )}
                    <p className="text-gray-400 dark:text-gray-600">{s.createdAt}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!activeTool && sessions.length === 0 && (
        <div className="text-center py-8 text-gray-400 dark:text-gray-600">
          <div className="flex justify-center mb-2 opacity-40">
            <IconMeasureEmpty />
          </div>
          <p className="text-sm text-gray-500">No measurements yet.</p>
          <p className="text-xs mt-1">Select a tool to begin.</p>
        </div>
      )}
    </div>
  );
}

function ResultRow({ label, value, accent }: { label: string; value: string; accent: string }) {
  const lightColors: Record<string, string> = {
    sky: "text-sky-700",
    green: "text-emerald-700",
    purple: "text-purple-700",
    amber: "text-amber-700",
  };
  const darkColors: Record<string, string> = {
    sky: "dark:text-sky-300",
    green: "dark:text-emerald-300",
    purple: "dark:text-purple-300",
    amber: "dark:text-amber-300",
  };
  return (
    <div className="flex justify-between items-center">
      <span className="text-[11px] text-gray-600 dark:text-gray-400">{label}</span>
      <span className={`text-[11px] font-mono font-semibold ${lightColors[accent] ?? "text-gray-900"} ${darkColors[accent] ?? "dark:text-white"}`}>
        {value}
      </span>
    </div>
  );
}