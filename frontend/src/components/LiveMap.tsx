import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from "react-leaflet";
import { Crosshair } from "lucide-react";
import L from "leaflet";
import { fetchRoadRoute } from "../constants/locations";

interface LiveMapProps {
  pickup: [number, number];
  destination: [number, number];
  driver?: [number, number] | null;
  etaMinutes?: number | null;
  height?: string;
  darkTiles?: boolean;
}

/* Pulsing blue Uber-style pickup dot */
const pickupIcon = new L.DivIcon({
  className: "rf-marker",
  html: '<div style="width:18px;height:18px;border-radius:50%;background:#1841d6;border:3px solid #fff;box-shadow:0 0 0 7px rgba(24,65,214,0.22),0 2px 6px rgba(0,0,0,0.28);"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

/* Sharp black square destination pin */
const destinationIcon = new L.DivIcon({
  className: "rf-marker",
  html: '<div style="width:18px;height:18px;border-radius:3px;background:#0f172a;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.34);display:flex;align-items:center;justify-content:center;"><div style="width:5px;height:5px;background:#facc15;border-radius:1px;"></div></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

/* Top-down yellow/white cab marker (Uber / Maxim style) */
const driverIcon = new L.DivIcon({
  className: "rf-marker",
  html: '<div style="width:38px;height:38px;border-radius:50%;background:#ffffff;border:2px solid #0f172a;box-shadow:0 4px 14px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;font-size:20px;">🚕</div>',
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

function FitBounds({
  pickup,
  destination,
  driver,
}: {
  pickup: [number, number];
  destination: [number, number];
  driver?: [number, number] | null;
}) {
  const map = useMap();

  useEffect(() => {
    const points: [number, number][] = [pickup, destination];
    if (driver) points.push(driver);

    const bounds = L.latLngBounds(points);
    map.fitBounds(bounds, { padding: [70, 70], maxZoom: 15 });
  }, [
    map,
    pickup[0],
    pickup[1],
    destination[0],
    destination[1],
    driver?.[0],
    driver?.[1],
  ]);

  return null;
}

function RecenterButton({
  pickup,
  destination,
  driver,
}: {
  pickup: [number, number];
  destination: [number, number];
  driver?: [number, number] | null;
}) {
  const map = useMap();

  const handleRecenter = () => {
    const points: [number, number][] = [pickup, destination];
    if (driver) points.push(driver);
    map.fitBounds(L.latLngBounds(points), { padding: [70, 70], maxZoom: 15 });
  };

  return (
    <button
      type="button"
      className="rf-recenter-btn"
      onClick={handleRecenter}
      title="Recenter map"
    >
      <Crosshair size={18} />
    </button>
  );
}

export default function LiveMap({
  pickup,
  destination,
  driver,
  etaMinutes,
  height = "400px",
  darkTiles = false,
}: LiveMapProps) {
  const [roadPath, setRoadPath] = useState<[number, number][] | null>(null);

  useEffect(() => {
    let active = true;
    fetchRoadRoute(pickup, destination).then((coords) => {
      if (active) setRoadPath(coords);
    });
    return () => {
      active = false;
    };
  }, [pickup[0], pickup[1], destination[0], destination[1]]);

  const midpoint: [number, number] = driver
    ? [(driver[0] + pickup[0]) / 2, (driver[1] + pickup[1]) / 2]
    : [(pickup[0] + destination[0]) / 2, (pickup[1] + destination[1]) / 2];

  const etaIcon =
    etaMinutes && etaMinutes > 0
      ? new L.DivIcon({
          className: "rf-marker",
          html: `<div class="rf-eta-pin">${etaMinutes} min</div>`,
          iconSize: [58, 28],
          iconAnchor: [29, 36],
        })
      : null;

  const tileUrl = darkTiles
    ? "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
    : "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

  return (
    <div style={{ position: "relative", height, width: "100%" }}>
      <MapContainer
        center={pickup}
        zoom={13}
        style={{ height: "100%", width: "100%", borderRadius: "14px" }}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url={tileUrl}
        />

        <FitBounds pickup={pickup} destination={destination} driver={driver} />
        <RecenterButton
          pickup={pickup}
          destination={destination}
          driver={driver}
        />

        <Marker position={pickup} icon={pickupIcon}>
          <Popup>Pickup Location</Popup>
        </Marker>

        <Marker position={destination} icon={destinationIcon}>
          <Popup>Destination</Popup>
        </Marker>

        {/* Actual OSRM street route (falls back to straight line) */}
        <Polyline
          positions={roadPath && roadPath.length >= 2 ? roadPath : [pickup, destination]}
          pathOptions={{ color: "#111827", weight: 4.5, opacity: 0.92 }}
        />

        {/* Driver approach path */}
        {driver && (
          <Polyline
            positions={[driver, pickup]}
            pathOptions={{
              color: "#1841d6",
              weight: 3.5,
              dashArray: "7 7",
            }}
          />
        )}

        {etaIcon && (
          <Marker position={midpoint} icon={etaIcon} interactive={false} />
        )}

        {driver && (
          <Marker position={driver} icon={driverIcon}>
            <Popup>Driver Location</Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
}
