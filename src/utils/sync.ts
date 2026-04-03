import { supabase, isSupabaseConfigured } from "../lib/supabase";
import { WaypointType, RouteType, MeasureSession } from "../types";

/**
 * Pushes waypoints, routes, and measurements to Supabase.
 * This runs in the background. If offline, it simply fails silently,
 * and the next time it runs (when online), it will sync.
 */
export async function syncToCloud(
  waypoints: WaypointType[],
  routes: RouteType[],
  measureSessions: MeasureSession[]
) {
  if (!isSupabaseConfigured || !supabase) return;
  if (!navigator.onLine) return; // Wait until connection is restored

  try {
    // 1. Sync Waypoints
    if (waypoints.length > 0) {
      await supabase.from("waypoints").upsert(
        waypoints.map(w => ({
          id: w.id,
          name: w.name,
          lat: w.lat,
          lng: w.lng,
          color: w.color,
          updated_at: new Date().toISOString()
        }))
      );
    }

    // 2. Sync Routes
    if (routes.length > 0) {
      await supabase.from("routes").upsert(
        routes.map(r => ({
          id: r.id,
          name: r.name,
          color: r.color,
          waypoint_ids: JSON.stringify(r.waypointIds),
          updated_at: new Date().toISOString()
        }))
      );
    }

    // 3. Sync Measurement Sessions
    if (measureSessions.length > 0) {
      await supabase.from("measurements").upsert(
        measureSessions.map(ms => ({
          id: ms.id,
          tool_type: ms.tool,
          name: ms.name,
          points: JSON.stringify(ms.points),
          circle_center: ms.circleCenter ? JSON.stringify(ms.circleCenter) : null,
          circle_radius: ms.circleRadius,
          result: JSON.stringify(ms.result),
          created_at: new Date(ms.createdAt).toISOString()
        }))
      );
    }
    
    console.log("Cloud sync complete.");
  } catch (error) {
    console.error("Cloud sync failed (will retry automatically): ", error);
  }
}
