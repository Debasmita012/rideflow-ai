export interface LocationPreset {
  label: string;
  address: string;
  lat: number;
  lon: number;
}

export const KOLKATA_PRESETS: LocationPreset[] = [
  {
    label: "Esplanade",
    address: "Esplanade, Kolkata",
    lat: 22.5646,
    lon: 88.3522,
  },
  {
    label: "Park Street",
    address: "Park Street, Kolkata",
    lat: 22.5519,
    lon: 88.3525,
  },
  {
    label: "Salt Lake Sector V",
    address: "Salt Lake Sector V, Kolkata",
    lat: 22.5735,
    lon: 88.4331,
  },
  {
    label: "Howrah Station",
    address: "Howrah Junction Railway Station, Kolkata",
    lat: 22.5839,
    lon: 88.3426,
  },
  {
    label: "Sealdah Station",
    address: "Sealdah Station, Kolkata",
    lat: 22.5668,
    lon: 88.3712,
  },
  {
    label: "New Town",
    address: "New Town Action Area I, Kolkata",
    lat: 22.5867,
    lon: 88.4773,
  },
  {
    label: "Kolkata Airport",
    address: "Netaji Subhas Chandra Bose Airport, Kolkata",
    lat: 22.6547,
    lon: 88.4467,
  },
  {
    label: "Ballygunge",
    address: "Ballygunge, Kolkata",
    lat: 22.528,
    lon: 88.3659,
  },
];

export async function geocodeAddress(
  query: string
): Promise<{ lat: number; lon: number; displayName: string } | null> {
  if (!query.trim()) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
      query
    )}`;
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
    });

    if (!response.ok) return null;

    const results = (await response.json()) as Array<{
      lat: string;
      lon: string;
      display_name: string;
    }>;

    if (!results.length) return null;

    return {
      lat: parseFloat(results[0].lat),
      lon: parseFloat(results[0].lon),
      displayName: results[0].display_name,
    };
  } catch {
    return null;
  }
}

/**
 * Fetch actual street-following route coordinates via public OSRM API.
 * Falls back cleanly to null (straight polyline) if unreachable.
 */
export async function fetchRoadRoute(
  pickup: [number, number],
  destination: [number, number]
): Promise<[number, number][] | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pickup[1]},${pickup[0]};${destination[1]},${destination[0]}?overview=full&geometries=geojson`;
    const response = await fetch(url);
    if (!response.ok) return null;

    const data = (await response.json()) as {
      routes?: Array<{
        geometry?: { coordinates?: [number, number][] };
      }>;
    };

    const coords = data.routes?.[0]?.geometry?.coordinates;
    if (!coords || coords.length < 2) return null;

    // GeoJSON returns [lon, lat]; Leaflet expects [lat, lon].
    return coords.map(([lon, lat]) => [lat, lon]);
  } catch {
    return null;
  }
}
