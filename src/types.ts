// ─── Waypoints & POI ───
export type POICategory = 'general' | 'parking' | 'food' | 'shelter' | 'water' | 'danger' | 'info' | 'photo';

export interface WaypointType {
  id: string;
  name: string;
  lat: number;
  lng: number;
  note: string;
  color: string;
  createdAt: string;
  type: 'waypoint' | 'poi' | 'observation' | 'sample' | 'hazard' | 'photo' | 'custom';
  poiCategory?: POICategory;
  elevation?: number;
  fields?: Record<string, string>;
}

// ─── Routes ───
export interface RouteType {
  id: string;
  name: string;
  waypointIds: string[];
  totalDistance: number;
  color: string;
  createdAt: string;
}

// ─── Map Layers ───
export type MapLayerType = 'street' | 'satellite' | 'terrain' | 'dark' | 'topo' | 'hybrid';

// ─── Measurement ───
export type MeasureToolType = 'distance' | 'area' | 'circle' | 'gps-trace';

export interface MeasureResult {
  distance?: number;    // meters (polyline total)
  area?: number;        // square meters
  radius?: number;      // meters (circle)
  perimeter?: number;   // meters (polygon perimeter or circle circumference)
}

export interface MeasureSession {
  id: string;
  tool: MeasureToolType;
  name: string;
  points: [number, number][];
  circleCenter?: [number, number];
  circleRadius?: number;
  result: MeasureResult;
  color: string;
  createdAt: string;
}

// ─── File Import ───
export type ImportSourceType = 'geojson' | 'kml' | 'gpx';

export interface ImportedFeature {
  id: string;
  name: string;
  description?: string;
  featureType: 'point' | 'linestring' | 'polygon';
  /** Leaflet [lat,lng] convention */
  coordinates: any;
  properties?: Record<string, any>;
}

export interface ImportedLayer {
  id: string;
  name: string;
  sourceType: ImportSourceType;
  features: ImportedFeature[];
  visible: boolean;
  color: string;
  createdAt: string;
}

// ─── Sidebar ───
export type SidebarTabType = 'measure' | 'routes' | 'export' | 'import' | 'layers' | 'info';

// ─── Coord formats (kept for backward compat) ───
export type CoordFormat = 'dd' | 'dms' | 'utm' | 'mgrs';
export type AreaUnit = 'sqm' | 'hectares' | 'acres' | 'sqft' | 'sqkm' | 'sqmi';
export type DistUnit = 'meters' | 'km' | 'feet' | 'miles' | 'nmi' | 'yards';
