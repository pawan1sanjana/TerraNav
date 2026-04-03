import { useRef } from "react";
import { ImportedLayer } from "../types";
import { parseFile } from "../utils/importFile";

// ─── SVG Icons ───
const IconFolder = () => (
  <svg className="w-8 h-8 text-gray-400 dark:text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
  </svg>
);

const IconPoint = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const IconLine = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 20L20 4" />
  </svg>
);

const IconPolygon = ({ className = "w-3 h-3" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l8 6-3 10H7L4 9l8-6z" />
  </svg>
);

const SOURCE_BADGE: Record<string, string> = {
  geojson: "GeoJSON",
  kml: "KML",
  gpx: "GPX",
};

const PRESET_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4",
];

interface ImportPanelProps {
  layers: ImportedLayer[];
  onImport: (layer: ImportedLayer) => void;
  onToggleVisible: (id: string) => void;
  onDelete: (id: string) => void;
  onColorChange: (id: string, color: string) => void;
  onNotify: (msg: string, type?: "info" | "success" | "error") => void;
}

export default function ImportPanel({
  layers, onImport, onToggleVisible, onDelete, onColorChange, onNotify,
}: ImportPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;
          const layer = parseFile(file.name, text);
          onImport(layer);
          onNotify(`Imported ${layer.features.length} features from ${file.name}`, "success");
        } catch (err: any) {
          onNotify(err.message || "Import failed", "error");
        }
      };
      reader.readAsText(file);
    });
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div className="space-y-3">
      {/* ─── Drop Zone ─── */}
      <div
        onDrop={onDrop}
        onDragOver={e => e.preventDefault()}
        onClick={() => fileRef.current?.click()}
        className="border-2 border-dashed border-gray-300 dark:border-gray-700 hover:border-blue-500 rounded-xl p-5 text-center cursor-pointer transition-colors group bg-gray-50 dark:bg-transparent"
      >
        <div className="flex justify-center mb-1.5">
          <IconFolder />
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 group-hover:text-gray-900 dark:group-hover:text-gray-200 transition-colors font-medium">
          Drop file or tap to browse
        </p>
        <p className="text-[10px] text-gray-400 dark:text-gray-600 mt-1">.geojson · .kml · .gpx</p>
        <input
          ref={fileRef}
          type="file"
          accept=".geojson,.json,.kml,.gpx"
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />
      </div>

      {/* ─── Imported Layers ─── */}
      {layers.length > 0 && (
        <div>
          <p className="text-[10px] text-gray-500 uppercase tracking-widest font-semibold mb-2">
            Layers ({layers.length})
          </p>
          <div className="space-y-2">
            {layers.map((layer) => {
              const pts = layer.features.filter(f => f.featureType === "point").length;
              const lines = layer.features.filter(f => f.featureType === "linestring").length;
              const polys = layer.features.filter(f => f.featureType === "polygon").length;

              return (
                <div
                  key={layer.id}
                  className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 transition-colors"
                >
                  <div className="flex items-start gap-2">
                    {/* Visibility toggle */}
                    <button
                      onClick={() => onToggleVisible(layer.id)}
                      className="mt-0.5 flex-shrink-0"
                      title={layer.visible ? "Hide layer" : "Show layer"}
                    >
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors
                        ${layer.visible ? "bg-blue-500 border-blue-500" : "border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-transparent"}`}>
                        {layer.visible && (
                          <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: layer.color }}
                        />
                        <span className="text-xs text-gray-900 dark:text-white font-medium truncate">{layer.name}</span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-gray-500">
                        <span className="bg-gray-100 dark:bg-gray-700 px-1.5 py-0.5 rounded text-gray-600 dark:text-gray-300">
                          {SOURCE_BADGE[layer.sourceType]}
                        </span>
                        {pts > 0 && (
                          <span className="flex items-center gap-0.5">
                            <IconPoint />
                            {pts}
                          </span>
                        )}
                        {lines > 0 && (
                          <span className="flex items-center gap-0.5">
                            <IconLine />
                            {lines}
                          </span>
                        )}
                        {polys > 0 && (
                          <span className="flex items-center gap-0.5">
                            <IconPolygon />
                            {polys}
                          </span>
                        )}
                        <span className="text-gray-400 dark:text-gray-600">{layer.createdAt}</span>
                      </div>

                      {/* Color picker */}
                      <div className="mt-2 flex gap-1">
                        {PRESET_COLORS.map(c => (
                          <button
                            key={c}
                            onClick={() => onColorChange(layer.id, c)}
                            className="w-4 h-4 rounded-full border-2 transition-transform hover:scale-110 flex-shrink-0"
                            style={{
                              backgroundColor: c,
                              borderColor: layer.color === c ? "currentColor" : "transparent",
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Delete */}
                    <button
                      onClick={() => onDelete(layer.id)}
                      className="text-gray-400 dark:text-gray-600 hover:text-red-500 dark:hover:text-red-400 transition-colors flex-shrink-0"
                      title="Remove layer"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {layers.length === 0 && (
        <div className="text-center py-6 text-gray-500 dark:text-gray-600">
          <p className="text-sm">No layers imported yet.</p>
          <p className="text-xs mt-1">Supports KML, GeoJSON, and GPX files.</p>
        </div>
      )}
    </div>
  );
}