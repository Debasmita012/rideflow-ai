
import { MapContainer, TileLayer, Marker, Popup, Polyline } from "react-leaflet";
import L from "leaflet";

interface LiveMapProps {
  pickup: [number, number];
  destination: [number, number];
  driver?: [number, number] | null;
}

const pickupIcon = new L.DivIcon({
  className: "map-marker",
  html: '<div style="background:#2563eb;color:white;padding:8px;border-radius:50%;border:2px solid white">P</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const destinationIcon = new L.DivIcon({
  className: "map-marker",
  html: '<div style="background:#dc2626;color:white;padding:8px;border-radius:50%;border:2px solid white">D</div>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

const driverIcon = new L.DivIcon({
  className: "map-marker",
  html: '<div style="background:#16a34a;color:white;padding:8px;border-radius:50%;border:2px solid white">🚗</div>',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

export default function LiveMap({
  pickup,
  destination,
  driver,
}: LiveMapProps) {
  return (
    <MapContainer
      center={pickup}
      zoom={13}
      style={{ height: "450px", width: "100%", borderRadius: "16px" }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      <Marker position={pickup} icon={pickupIcon}>
        <Popup>Pickup Location</Popup>
      </Marker>

      <Marker position={destination} icon={destinationIcon}>
        <Popup>Destination</Popup>
      </Marker>

      <Polyline
        positions={[pickup, destination]}
        pathOptions={{ color: "#2563eb", weight: 5 }}
      />

      {driver && (
        <Marker position={driver} icon={driverIcon}>
          <Popup>Your Driver</Popup>
        </Marker>
      )}
    </MapContainer>
  );
}
