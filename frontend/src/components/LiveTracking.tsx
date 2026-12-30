
import { useEffect, useState } from "react";

interface DriverLocation {
  latitude: number;
  longitude: number;
  driver_id: number;
}

interface LiveTrackingProps {
  rideId: number;
  token: string;
  onLocationUpdate: (location: DriverLocation) => void;
}

export default function LiveTracking({
  rideId,
  token,
  onLocationUpdate,
}: LiveTrackingProps) {
  const [status, setStatus] = useState("Connecting...");

  useEffect(() => {
    if (!rideId || !token) return;

    const socket = new WebSocket(
      `ws://127.0.0.1:8000/ws/rides/${rideId}?token=${encodeURIComponent(token)}`
    );

    socket.onopen = () => {
      setStatus("Connected to live tracking");
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.event === "tracking_connected") {
          setStatus("Live tracking active");
        }

        if (data.event === "driver_location") {
          onLocationUpdate({
            latitude: data.latitude,
            longitude: data.longitude,
            driver_id: data.driver_id,
          });
        }

        if (data.event === "ride_completed") {
          setStatus("Ride completed");
          socket.close();
        }
      } catch (error) {
        console.error("WebSocket message error:", error);
      }
    };

    socket.onerror = () => {
      setStatus("Tracking connection error");
    };

    socket.onclose = () => {
      setStatus((current) =>
        current === "Ride completed"
          ? current
          : "Tracking disconnected"
      );
    };

    return () => socket.close();
  }, [rideId, token, onLocationUpdate]);

  return (
    <div className="tracking-status">
      <p>Live Tracking: {status}</p>
    </div>
  );
}
