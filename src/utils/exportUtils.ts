import { WaypointType, RouteType, MeasureSession, ImportedLayer } from "../types";

/**
 * ─── HELPER: XML ESCAPING ───
 */
function esc(str: string): string {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/**
 * ─── GEOJSON EXPORT ───
 */
export function generateGeoJSON(
  waypoints: WaypointType[],
  routes: RouteType[],
  measurements: MeasureSession[],
  importedLayers: ImportedLayer[]
): string {
  const features: any[] = [];

  // 1. Waypoints
  waypoints.forEach(w => {
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [w.lng, w.lat] },
      properties: { 
        name: w.name, 
        note: w.note, 
        type: "waypoint", 
        color: w.color, 
        createdAt: w.createdAt 
      }
    });
  });

  // 2. Routes
  routes.forEach(r => {
    const coords = waypoints
      .filter(w => r.waypointIds.includes(w.id))
      .map(w => [w.lng, w.lat]);
    
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: coords },
      properties: { 
        name: r.name, 
        type: "route", 
        distance_m: r.totalDistance, 
        color: r.color, 
        createdAt: r.createdAt 
      }
    });
  });

  // 3. Measurements
  measurements.forEach(m => {
    let geometry: any = null;
    if (m.tool === "distance" || m.tool === "gps-trace") {
      geometry = { type: "LineString", coordinates: m.points.map(p => [p[1], p[0]]) };
    } else if (m.tool === "area") {
      const ring = [...m.points, m.points[0]].map(p => [p[1], p[0]]);
      geometry = { type: "Polygon", coordinates: [ring] };
    } else if (m.tool === "circle" && m.circleCenter && m.circleRadius) {
      // Approximation of a circle as a polygon with 64 sides
      const ring: [number, number][] = [];
      const steps = 64;
      const lat = m.circleCenter[0];
      const lng = m.circleCenter[1];
      const radiusDeg = m.circleRadius / 111320; // very rough conversion for export
      for (let i = 0; i <= steps; i++) {
        const angle = (i * 2 * Math.PI) / steps;
        ring.push([
          lng + radiusDeg * Math.cos(angle) / Math.cos(lat * Math.PI / 180),
          lat + radiusDeg * Math.sin(angle)
        ]);
      }
      geometry = { type: "Polygon", coordinates: [ring] };
    }

    if (geometry) {
      features.push({
        type: "Feature",
        geometry,
        properties: { 
          name: m.name, 
          type: `measurement_${m.tool}`, 
          result: m.result, 
          color: m.color, 
          createdAt: m.createdAt 
        }
      });
    }
  });

  // 4. Imported Layers (flatten)
  importedLayers.forEach(layer => {
    layer.features.forEach(feat => {
      features.push({
        type: "Feature",
        geometry: feat.coordinates, // This is already in GeoJSON format in the state
        properties: { 
          ...feat.properties, 
          layerName: layer.name, 
          sourceType: layer.sourceType, 
          originalName: feat.name 
        }
      });
    });
  });

  return JSON.stringify({
    type: "FeatureCollection",
    metadata: {
      generated_by: "TerraNav Pro GIS",
      timestamp: new Date().toISOString()
    },
    features
  }, null, 2);
}

/**
 * ─── KML EXPORT ───
 */
export function generateKML(
  waypoints: WaypointType[],
  routes: RouteType[],
  measurements: MeasureSession[]
): string {
  let kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>TerraNav Pro Export</name>
    <description>GPS Survey Data - Generated ${new Date().toLocaleString()}</description>
`;

  // Waypoints
  waypoints.forEach(w => {
    kml += `    <Placemark>
      <name>${esc(w.name)}</name>
      <description>${esc(w.note)}</description>
      <Point><coordinates>${w.lng},${w.lat},0</coordinates></Point>
    </Placemark>\n`;
  });

  // Routes
  routes.forEach(r => {
    const coords = waypoints
      .filter(w => r.waypointIds.includes(w.id))
      .map(w => `${w.lng},${w.lat},0`).join(" ");
    
    kml += `    <Placemark>
      <name>${esc(r.name)}</name>
      <LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString>
    </Placemark>\n`;
  });

  // Measurements
  measurements.forEach(m => {
    if (m.tool === "distance" || m.tool === "gps-trace") {
      const coords = m.points.map(p => `${p[1]},${p[0]},0`).join(" ");
      kml += `    <Placemark>
        <name>${esc(m.name)}</name>
        <LineString><tessellate>1</tessellate><coordinates>${coords}</coordinates></LineString>
      </Placemark>\n`;
    } else if (m.tool === "area") {
      const coords = [...m.points, m.points[0]].map(p => `${p[1]},${p[0]},0`).join(" ");
      kml += `    <Placemark>
        <name>${esc(m.name)}</name>
        <Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon>
      </Placemark>\n`;
    }
  });

  kml += `  </Document>\n</kml>`;
  return kml;
}

/**
 * ─── GPX EXPORT ───
 */
export function generateGPX(
  waypoints: WaypointType[],
  routes: RouteType[],
  measurements: MeasureSession[]
): string {
  let gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="TerraNav Pro" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>TerraNav Pro Survey</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
`;

  // Waypoints
  waypoints.forEach(w => {
    gpx += `  <wpt lat="${w.lat}" lon="${w.lng}">
    <name>${esc(w.name)}</name>
    <desc>${esc(w.note)}</desc>
    <time>${new Date().toISOString()}</time>
  </wpt>\n`;
  });

  // Routes
  routes.forEach(r => {
    const rWps = waypoints.filter(w => r.waypointIds.includes(w.id));
    if (rWps.length > 0) {
      gpx += `  <trk>
    <name>${esc(r.name)}</name>
    <trkseg>
      ${rWps.map(w => `<trkpt lat="${w.lat}" lon="${w.lng}"><name>${esc(w.name)}</name></trkpt>`).join("\n      ")}
    </trkseg>
  </trk>\n`;
    }
  });

  // Measurements as tracks
  measurements.forEach(m => {
    if (m.points.length > 0) {
      gpx += `  <trk>
    <name>${esc(m.name)}</name>
    <type>${m.tool}</type>
    <trkseg>
      ${m.points.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}"></trkpt>`).join("\n      ")}
    </trkseg>
  </trk>\n`;
    }
  });

  gpx += `</gpx>`;
  return gpx;
}

/**
 * ─── CSV EXPORT ───
 */
export function generateCSV(waypoints: WaypointType[]): string {
  if (waypoints.length === 0) return "";
  const header = "ID,Name,Latitude,Longitude,Note,Color,Timestamp\n";
  const body = waypoints.map(w => 
    `"${w.id}","${esc(w.name)}",${w.lat.toFixed(6)},${w.lng.toFixed(6)},"${esc(w.note)}","${w.color}","${w.createdAt}"`
  ).join("\n");
  return header + body;
}

/**
 * ─── DOWNLOAD ───
 */
export function download(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
