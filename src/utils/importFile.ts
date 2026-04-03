import { ImportedLayer, ImportedFeature, ImportSourceType } from "../types";

// ─── Helpers ───

/** Convert KML coordinate string "lng,lat,alt ..." to Leaflet [lat,lng][] */
function parseKMLCoords(text: string): [number, number][] {
  return text
    .trim()
    .split(/\s+/)
    .map((coord) => {
      const parts = coord.split(",").map(Number);
      return [parts[1], parts[0]] as [number, number]; // [lat, lng]
    })
    .filter(([lat, lng]) => !isNaN(lat) && !isNaN(lng));
}

function makeLayer(
  name: string,
  sourceType: ImportSourceType,
  features: ImportedFeature[],
  color: string,
): ImportedLayer {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    sourceType,
    features,
    visible: true,
    color,
    createdAt: new Date().toLocaleTimeString(),
  };
}

// ─── GeoJSON ───

export function parseGeoJSON(text: string, name: string): ImportedLayer {
  const data = JSON.parse(text);
  const features: ImportedFeature[] = [];

  const processGeometry = (geom: any, props: any, index: number) => {
    if (!geom) return;
    let featureType: ImportedFeature["featureType"] | null = null;
    let coordinates: any = null;

    switch (geom.type) {
      case "Point":
        featureType = "point";
        // GeoJSON [lng,lat] → Leaflet [lat,lng]
        coordinates = [geom.coordinates[1], geom.coordinates[0]];
        break;
      case "LineString":
        featureType = "linestring";
        coordinates = geom.coordinates.map((c: number[]) => [c[1], c[0]]);
        break;
      case "MultiLineString":
        featureType = "linestring";
        coordinates = geom.coordinates.flatMap((line: number[][]) =>
          line.map((c) => [c[1], c[0]])
        );
        break;
      case "Polygon":
        featureType = "polygon";
        // Take outer ring only
        coordinates = geom.coordinates[0].map((c: number[]) => [c[1], c[0]]);
        break;
      case "MultiPolygon":
        featureType = "polygon";
        coordinates = geom.coordinates[0][0].map((c: number[]) => [c[1], c[0]]);
        break;
    }

    if (!featureType || !coordinates) return;

    features.push({
      id: `geojson-${Date.now()}-${index}`,
      name:
        props?.name ||
        props?.Name ||
        props?.title ||
        `Feature ${features.length + 1}`,
      description: props?.description || props?.Description || "",
      featureType,
      coordinates,
      properties: props || {},
    });
  };

  if (data.type === "FeatureCollection") {
    data.features?.forEach((f: any, i: number) =>
      processGeometry(f.geometry, f.properties, i)
    );
  } else if (data.type === "Feature") {
    processGeometry(data.geometry, data.properties, 0);
  }

  return makeLayer(name, "geojson", features, "#3b82f6");
}

// ─── KML ───

export function parseKML(text: string, name: string): ImportedLayer {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/xml");
  const features: ImportedFeature[] = [];

  doc.querySelectorAll("Placemark").forEach((pm, index) => {
    const pmName =
      pm.querySelector("name")?.textContent?.trim() || `Feature ${index + 1}`;
    const desc = pm.querySelector("description")?.textContent?.trim();

    const point = pm.querySelector("Point > coordinates");
    if (point) {
      const parts = point.textContent!.trim().split(",").map(Number);
      features.push({
        id: `kml-${Date.now()}-${index}`,
        name: pmName,
        description: desc,
        featureType: "point",
        coordinates: [parts[1], parts[0]], // [lat, lng]
        properties: {},
      });
      return;
    }

    const line = pm.querySelector("LineString > coordinates");
    if (line) {
      features.push({
        id: `kml-${Date.now()}-${index}`,
        name: pmName,
        description: desc,
        featureType: "linestring",
        coordinates: parseKMLCoords(line.textContent!),
        properties: {},
      });
      return;
    }

    const outer = pm.querySelector(
      "Polygon > outerBoundaryIs > LinearRing > coordinates"
    );
    if (outer) {
      features.push({
        id: `kml-${Date.now()}-${index}`,
        name: pmName,
        description: desc,
        featureType: "polygon",
        coordinates: parseKMLCoords(outer.textContent!),
        properties: {},
      });
    }
  });

  return makeLayer(name, "kml", features, "#10b981");
}

// ─── GPX ───

export function parseGPX(text: string, name: string): ImportedLayer {
  const parser = new DOMParser();
  const doc = parser.parseFromString(text, "text/xml");
  const features: ImportedFeature[] = [];

  doc.querySelectorAll("wpt").forEach((wpt, i) => {
    const lat = parseFloat(wpt.getAttribute("lat") || "0");
    const lng = parseFloat(wpt.getAttribute("lon") || "0");
    features.push({
      id: `gpx-wpt-${i}`,
      name: wpt.querySelector("name")?.textContent?.trim() || `WPT ${i + 1}`,
      featureType: "point",
      coordinates: [lat, lng],
      properties: {},
    });
  });

  const addTrackOrRoute = (
    el: Element,
    pointTag: string,
    prefix: string,
    index: number
  ) => {
    const tName =
      el.querySelector("name")?.textContent?.trim() || `${prefix} ${index + 1}`;
    const coords: [number, number][] = [];
    el.querySelectorAll(pointTag).forEach((pt) => {
      const lat = parseFloat(pt.getAttribute("lat") || "0");
      const lng = parseFloat(pt.getAttribute("lon") || "0");
      if (!isNaN(lat) && !isNaN(lng)) coords.push([lat, lng]);
    });
    if (coords.length > 0) {
      features.push({
        id: `gpx-${prefix}-${index}`,
        name: tName,
        featureType: "linestring",
        coordinates: coords,
        properties: {},
      });
    }
  };

  doc.querySelectorAll("trk").forEach((t, i) => addTrackOrRoute(t, "trkpt", "TRK", i));
  doc.querySelectorAll("rte").forEach((r, i) => addTrackOrRoute(r, "rtept", "RTE", i));

  return makeLayer(name, "gpx", features, "#f59e0b");
}

// ─── Dispatcher ───

export function parseFile(filename: string, text: string): ImportedLayer {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".geojson") || lower.endsWith(".json"))
    return parseGeoJSON(text, filename);
  if (lower.endsWith(".kml")) return parseKML(text, filename);
  if (lower.endsWith(".gpx")) return parseGPX(text, filename);
  throw new Error("Unsupported format. Use .geojson, .kml, or .gpx");
}
