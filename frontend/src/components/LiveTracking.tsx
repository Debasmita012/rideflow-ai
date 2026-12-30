import { useEffect, useRef, useState } from "react";
import { Radio } from "lucide-react";
import { getWsUrl } from "../services/api";
import type { RideStatus } from "../types";

export interface TrackingEventPayload {
  event: string;
  ride_id?: number;
  driver_id?: number | null;
  driver_name?: string | null;
  vehicle_type?: string | null;
  latitude?: number;
  longitude?: number;
  status?: RideStatus;
}

interface LiveTrackingProps {
  rideId: number;
  token: string;
  onLocationUpdate: (location: {
    latitude: number;
    longitude: number;
    driver_id: number;
  }) => void;
  onRideEvent?: (event: TrackingEventPayload) => void;
}

export default function LiveTracking({
  rideId,
  token,
  onLocationUpdate,
  onRideEvent,
}: LiveTrackingProps) {
  const [status, setStatus] = useState("Connecting...");
  const [connected, setConnected] = useState(false);

  const locationCbRef = useRef(onLocationUpdate);
  const eventCbRef = useRef(onRideEvent);

  useEffect(() => {
    locationCbRef.current = onLocationUpdate;
    eventCbRef.current = onRideEvent;
  }, [onLocationUpdate, onRideEvent]);

  useEffect(() => {
    if (!rideId || !token) return;

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let socket: WebSocket | null = null;

    const connect = () => {
      if (cancelled) return;

      const wsUrl = getWsUrl(
        `/ws/rides/${rideId}?token=${encodeURIComponent(token)}`
      );
      socket = new WebSocket(wsUrl);

      socket.onopen = () => {
        if (cancelled) return;
        setConnected(true);
        setStatus("Connected — waiting for updates");

        pingTimer = window.setInterval(() => {
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send("ping");
          }
        }, 25000);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as TrackingEventPayload;

          if (data.event === "pong") return;

          if (data.event === "tracking_connected") {
            setConnected(true);
            setStatus("Live tracking active");
            if (
              typeof data.latitude === "number" &&
              typeof data.longitude === "number" &&
              data.driver_id
            ) {
              locationCbRef.current({
                latitude: data.latitude,
                longitude: data.longitude,
                driver_id: data.driver_id,
              });
            }
            eventCbRef.current?.(data);
          } else if (data.event === "driver_assigned") {
            setStatus(`Driver assigned${data.driver_name ? `: ${data.driver_name}` : ""}`);
            if (
              typeof data.latitude === "number" &&
              typeof data.longitude === "number" &&
              data.driver_id
            ) {
              locationCbRef.current({
                latitude: data.latitude,
                longitude: data.longitude,
                driver_id: data.driver_id,
              });
            }
            eventCbRef.current?.(data);
          } else if (data.event === "driver_location") {
            if (
              typeof data.latitude === "number" &&
              typeof data.longitude === "number" &&
              data.driver_id
            ) {
              setStatus("Receiving live driver GPS");
              locationCbRef.current({
                latitude: data.latitude,
                longitude: data.longitude,
                driver_id: data.driver_id,
              });
            }
          } else if (data.event === "ride_started") {
            setStatus("Trip in progress");
            eventCbRef.current?.(data);
          } else if (data.event === "ride_completed") {
            setStatus("Ride completed");
            eventCbRef.current?.(data);
            cancelled = true;
            socket?.close();
          } else if (data.event === "ride_cancelled") {
            setStatus("Ride cancelled");
            eventCbRef.current?.(data);
            cancelled = true;
            socket?.close();
          } else if (data.event === "sos_alert") {
            setStatus("SOS alert dispatched");
            eventCbRef.current?.(data);
          }
        } catch (error) {
          console.error("WebSocket message error:", error);
        }
      };

      socket.onerror = () => {
        if (!cancelled) {
          setConnected(false);
          setStatus("Reconnecting to live tracking...");
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!cancelled) {
          setStatus("Reconnecting...");
          reconnectTimer = window.setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (socket && socket.readyState <= WebSocket.OPEN) {
        socket.close();
      }
    };
  }, [rideId, token]);

  return (
    <div className={`tracking-pill ${connected ? "online" : "offline"}`}>
      <Radio size={14} />
      <span>{status}</span>
    </div>
  );
}
