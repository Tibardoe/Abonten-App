import { readExploreArea } from "@/utils/exploreArea";

/**
 * The position of the area the visitor last explored (kept in this browser
 * only), for the Sponsored cards of For you, which has no area of its own.
 * Null when none is remembered or it has no position.
 */
export function rememberedAreaPosition(): { lat: number; lng: number } | null {
  const remembered = readExploreArea();
  const query = remembered?.split("?")[1];
  if (!query) return null;
  const params = new URLSearchParams(query);
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  return params.get("lat") &&
    params.get("lng") &&
    Number.isFinite(lat) &&
    Number.isFinite(lng)
    ? { lat, lng }
    : null;
}
