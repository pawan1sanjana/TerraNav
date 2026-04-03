import { useState } from "react";

interface TopBarProps {
  zoom: number;
  center: [number, number];
  onSearchAddress: (coords: [number, number], label: string) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export default function TopBar({ zoom, center, onSearchAddress, theme, onToggleTheme }: TopBarProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`);
      const data = await res.json();
      setResults(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };
  return (
    <header className="h-14 flex-shrink-0 flex items-center gap-2 px-3 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 z-50 transition-colors">
      {/* Logo Area */}
      <div className="flex items-center gap-3 min-w-fit pr-2">
        <div className="relative w-9 h-9 flex-shrink-0 group cursor-pointer transition-transform hover:scale-105 active:scale-95">
          {/* Logo Background / Border */}
          <div className="absolute inset-0 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700" />
          
          {/* Detailed SVG Reconstruction of the Logo */}
          <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full p-1 drop-shadow-sm" xmlns="http://www.w3.org/2000/svg">
             <mask id="round-corner">
                <rect x="0" y="0" width="100" height="100" rx="20" fill="white" />
             </mask>
             <g mask="url(#round-corner)">
                {/* Sky */}
                <rect width="100" height="60" fill="#78C6EF" /> 
                {/* Far hills */}
                <path d="M0 60 Q25 45 50 55 T100 50 V100 H0 Z" fill="#4B8D36" />
                {/* Near hills */}
                <path d="M0 75 Q30 65 60 85 T100 70 V100 H0 Z" fill="#2E5C1B" />
                {/* The Path */}
                <path d="M42 42 Q50 60 70 65 T90 85" fill="none" stroke="#F58220" strokeWidth="8" strokeLinecap="round" />
                <path d="M85 85 L95 85 L90 95 Z" fill="#F58220" /> {/* Arrow tip */}
                {/* Pin */}
                <g transform="translate(42, 28)">
                  <path d="M0 14 L-4 5 A8 8 0 1 1 4 5 Z" fill="white" />
                  <circle r="3" fill="#2E5C1B" />
                </g>
             </g>
          </svg>
        </div>
        
        <div className="flex flex-col leading-none">
          <span className="font-black text-gray-950 dark:text-white text-base tracking-tighter leading-none transition-colors">TERRANAV</span>
          <span className="text-[8px] font-bold text-emerald-600 dark:text-emerald-400 tracking-[0.2em] mt-0.5 uppercase">GPS TEA MAPPING</span>
        </div>
      </div>

      {/* Coordinate display */}
      <div className="hidden lg:flex items-center gap-3 text-xs text-gray-600 dark:text-gray-400 font-mono bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-1.5 transition-colors">
        <span>Lat: <span className="text-green-600 dark:text-green-400">{center[0].toFixed(4)}</span></span>
        <span>Lng: <span className="text-green-600 dark:text-green-400">{center[1].toFixed(4)}</span></span>
        <span>Z: <span className="text-yellow-600 dark:text-yellow-400">{zoom}</span></span>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-1.5 ml-auto relative">
        <button
          onClick={onToggleTheme}
          className="touch-target flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
          title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
        >
          {theme === "light" ? (
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
            </svg>
          ) : (
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          )}
        </button>

        <button
          onClick={() => setSearchOpen(!searchOpen)}
          className={`touch-target flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${searchOpen ? "bg-blue-100 border-blue-300 text-blue-700 dark:bg-blue-900 dark:border-blue-700 dark:text-blue-300" : "bg-gray-100 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"}`}
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>

        {searchOpen && (
          <>
            <div className="fixed inset-0 z-40 sm:hidden" onClick={() => setSearchOpen(false)} />
            <div className="absolute top-10 right-0 w-72 sm:w-80 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 shadow-2xl rounded-xl p-3 z-50 animate-in fade-in slide-in-from-top-2">
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  autoFocus
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Address, city, POI..."
                  className="flex-1 bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-white border border-gray-300 dark:border-gray-700 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-blue-500 transition-colors"
                />
                <button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg px-3 py-1.5 text-sm font-medium transition-colors">
                  {loading ? "…" : "Go"}
                </button>
              </form>
              
              {results.length > 0 && (
                <div className="mt-3 max-h-64 overflow-y-auto custom-scrollbar flex flex-col gap-1 border-t border-gray-100 dark:border-gray-800 pt-2">
                  {results.map((r, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        const name = r.display_name.split(",")[0];
                        onSearchAddress([parseFloat(r.lat), parseFloat(r.lon)], name);
                        setSearchOpen(false);
                      }}
                      className="text-left px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-lg transition-colors text-xs text-gray-700 dark:text-gray-300 flex items-start gap-2"
                    >
                      <span className="mt-0.5 opacity-50 shrink-0">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                      </span>
                      <span className="line-clamp-2 leading-relaxed">{r.display_name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
