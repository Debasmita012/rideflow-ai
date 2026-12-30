import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Compass,
  MapPin,
  Moon,
  Navigation,
  Play,
  Power,
  RefreshCw,
  Sun,
  X,
} from "lucide-react";
import api from "../services/api";
import LiveMap from "../components/LiveMap";
import Navbar from "../components/Navbar";
import { useAuthStore } from "../store/authStore";
import {
  formatStatusLabel,
  getVehicleLabel,
  type DriverRequest,
  type DriverRidesResponse,
  type DriverStatusResponse,
  type Ride,
} from "../types";

const DEFAULT_DRIVER_COORDS = {
  lat: 22.5726,
  lon: 88.3639,
};

export default function DriverDashboard() {
  const user = useAuthStore((state) => state.user);

  const [darkMode, setDarkMode] = useState(false);
  const [profileTab, setProfileTab] = useState<"profile" | "position" | "history">(
    "profile"
  );
  const [isOnline, setIsOnline] = useState(false);
  const [coords, setCoords] = useState(DEFAULT_DRIVER_COORDS);
  const coordsRef = useRef(coords);

  const [activeRide, setActiveRide] = useState<Ride | null>(null);
  const [requests, setRequests] = useState<DriverRequest[]>([]);
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);
  const [completedTrips, setCompletedTrips] = useState(0);
  const [totalEarnings, setTotalEarnings] = useState(0);
  const [tripHistory, setTripHistory] = useState<Ride[]>([]);

  const [loadingStatus, setLoadingStatus] = useState(false);
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [actionRideId, setActionRideId] = useState<number | null>(null);
  const [lastHeartbeat, setLastHeartbeat] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "error" | "success">(
    "info"
  );

  useEffect(() => {
    coordsRef.current = coords;
  }, [coords]);

  const notify = (
    text: string,
    type: "info" | "error" | "success" = "info"
  ) => {
    setMessage(text);
    setMessageType(type);
  };

  const loadDriverData = useCallback(async () => {
    try {
      const [statusRes, ridesRes] = await Promise.all([
        api.get<DriverStatusResponse>("/api/v1/drivers/status"),
        api.get<DriverRidesResponse>("/api/v1/drivers/rides"),
      ]);

      setIsOnline(statusRes.data.is_online);
      setActiveRide(statusRes.data.active_ride);
      setCompletedTrips(ridesRes.data.completed_trips);
      setTotalEarnings(ridesRes.data.total_earnings);
      setTripHistory(ridesRes.data.rides);

      if (statusRes.data.location) {
        setCoords({
          lat: statusRes.data.location.latitude,
          lon: statusRes.data.location.longitude,
        });
      }
    } catch (err: any) {
      notify(
        err.response?.data?.detail || "Could not load driver status.",
        "error"
      );
    }
  }, []);

  const fetchRequests = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingRequests(true);
      const res = await api.get<{ count: number; requests: DriverRequest[] }>(
        "/api/v1/drivers/requests"
      );
      setRequests(res.data.requests);
    } catch {
      if (!silent) {
        notify("Could not refresh incoming ride requests.", "error");
      }
    } finally {
      if (!silent) setLoadingRequests(false);
    }
  }, []);

  const sendHeartbeat = useCallback(
    async (lat: number, lon: number, silent = true) => {
      try {
        await api.post("/api/v1/drivers/location", {
          latitude: lat,
          longitude: lon,
        });
        setLastHeartbeat(new Date().toLocaleTimeString());
        if (!silent) {
          notify(
            `GPS updated (${lat.toFixed(4)}, ${lon.toFixed(4)})`,
            "success"
          );
        }
      } catch (err: any) {
        if (err.response?.status === 409) {
          setIsOnline(false);
        }
        if (!silent) {
          notify(
            err.response?.data?.detail || "Could not broadcast location.",
            "error"
          );
        }
      }
    },
    []
  );

  useEffect(() => {
    loadDriverData();
  }, [loadDriverData]);

  useEffect(() => {
    if (!isOnline) return;

    const timer = window.setInterval(() => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const next = {
              lat: pos.coords.latitude,
              lon: pos.coords.longitude,
            };
            setCoords(next);
            sendHeartbeat(next.lat, next.lon, true);
          },
          () => {
            sendHeartbeat(coordsRef.current.lat, coordsRef.current.lon, true);
          },
          { timeout: 5000 }
        );
      } else {
        sendHeartbeat(coordsRef.current.lat, coordsRef.current.lon, true);
      }
    }, 15000);

    return () => window.clearInterval(timer);
  }, [isOnline, sendHeartbeat]);

  useEffect(() => {
    if (!isOnline || activeRide) return;

    fetchRequests(false);
    const timer = window.setInterval(() => {
      fetchRequests(true);
    }, 5000);

    return () => window.clearInterval(timer);
  }, [isOnline, activeRide, fetchRequests]);

  const toggleAvailability = async () => {
    try {
      setLoadingStatus(true);
      setMessage("");

      if (!isOnline) {
        await api.post("/api/v1/drivers/online", {
          latitude: coords.lat,
          longitude: coords.lon,
        });
        setIsOnline(true);
        setLastHeartbeat(new Date().toLocaleTimeString());
        notify(
          "You are now online and ready to receive compatible ride requests.",
          "success"
        );
        await fetchRequests(false);
      } else {
        if (activeRide) {
          notify("Complete your active trip before going offline.", "error");
          return;
        }
        await api.post("/api/v1/drivers/offline");
        setIsOnline(false);
        setRequests([]);
        notify("You are now offline.", "info");
      }
    } catch (error: any) {
      notify(
        error.response?.data?.detail || "Could not update driver availability.",
        "error"
      );
    } finally {
      setLoadingStatus(false);
    }
  };

  const acceptRide = async (rideId: number) => {
    try {
      setActionRideId(rideId);
      setMessage("");
      await api.post(`/api/v1/drivers/rides/${rideId}/accept`);
      notify(`Accepted Ride #${rideId}! Head to pickup.`, "success");
      await loadDriverData();
      setRequests([]);
    } catch (error: any) {
      notify(
        error.response?.data?.detail || "Could not accept this ride.",
        "error"
      );
      await fetchRequests(true);
    } finally {
      setActionRideId(null);
    }
  };

  const startTrip = async () => {
    if (!activeRide) return;
    try {
      setActionRideId(activeRide.id);
      await api.post(`/api/v1/drivers/rides/${activeRide.id}/start`);
      notify(`Trip #${activeRide.id} started! Drive safely.`, "success");
      await loadDriverData();
    } catch (error: any) {
      notify(
        error.response?.data?.detail || "Could not start the trip.",
        "error"
      );
    } finally {
      setActionRideId(null);
    }
  };

  const completeTrip = async () => {
    if (!activeRide) return;
    try {
      setActionRideId(activeRide.id);
      await api.post(`/api/v1/drivers/rides/${activeRide.id}/complete`);
      notify(`Trip #${activeRide.id} completed! Earnings updated.`, "success");
      setActiveRide(null);
      await loadDriverData();
      if (isOnline) await fetchRequests(true);
    } catch (error: any) {
      notify(
        error.response?.data?.detail || "Could not complete the trip.",
        "error"
      );
    } finally {
      setActionRideId(null);
    }
  };

  const simulateMovement = async () => {
    if (!activeRide) return;

    const targetLat =
      activeRide.status === "driver_assigned"
        ? activeRide.pickup_latitude ?? coords.lat
        : activeRide.destination_latitude ?? coords.lat;
    const targetLon =
      activeRide.status === "driver_assigned"
        ? activeRide.pickup_longitude ?? coords.lon
        : activeRide.destination_longitude ?? coords.lon;

    const nextLat = coords.lat + (targetLat - coords.lat) * 0.35;
    const nextLon = coords.lon + (targetLon - coords.lon) * 0.35;
    setCoords({ lat: nextLat, lon: nextLon });
    await sendHeartbeat(nextLat, nextLon, false);
  };

  const visibleRequests = requests.filter(
    (req) => !dismissedIds.includes(req.id)
  );
  const pastRides = tripHistory.filter(
    (r) => r.status === "completed" || r.status === "cancelled"
  );
  const initial = user?.full_name ? user.full_name.charAt(0).toUpperCase() : "D";

  return (
    <div className={`driver-shell ${darkMode ? "driver-dark" : ""}`}>
      <Navbar />

      <main className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <h1>Live Driver Hub</h1>
            <p className="muted-text">
              Manage availability, accept nearby trips, and broadcast live GPS.
            </p>
          </div>

          <div className="split-actions">
            <button
              type="button"
              className="mode-toggle-btn"
              onClick={() => setDarkMode((prev) => !prev)}
            >
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              {darkMode ? "Light Mode" : "Dark Mode"}
            </button>
            <button
              type="button"
              className={isOnline ? "danger-btn" : "success-btn"}
              onClick={toggleAvailability}
              disabled={loadingStatus}
            >
              <Power size={15} />
              {loadingStatus
                ? "Updating..."
                : isOnline
                ? "Go Offline"
                : "Go Online"}
            </button>
          </div>
        </div>

        {message && (
          <p className={`alert alert-${messageType}`}>{message}</p>
        )}

        <section className="driver-hero-grid">
          {/* Sleek Driver Profile Card (Image 5 inspired) */}
          <article className="driver-profile-card">
            <div className="driver-profile-banner">
              <button
                type="button"
                className={`driver-driving-pill ${
                  isOnline ? "online" : "offline"
                }`}
                onClick={toggleAvailability}
                disabled={loadingStatus}
              >
                {activeRide ? "DRIVING" : isOnline ? "ONLINE" : "OFFLINE"}
              </button>
              <div className="driver-large-avatar">{initial}</div>
            </div>

            <div className="driver-profile-body">
              <div>
                <h2 style={{ fontSize: 20 }}>
                  {user?.full_name || "Driver Partner"}
                </h2>
                <p className="muted-text">
                  {getVehicleLabel(user?.vehicle_type)} · Verified Partner
                </p>
              </div>

              <div className="driver-profile-tabs">
                <button
                  type="button"
                  className={`driver-tab-btn ${
                    profileTab === "profile" ? "active" : ""
                  }`}
                  onClick={() => setProfileTab("profile")}
                >
                  Profile
                </button>
                <button
                  type="button"
                  className={`driver-tab-btn ${
                    profileTab === "position" ? "active" : ""
                  }`}
                  onClick={() => setProfileTab("position")}
                >
                  Position
                </button>
                <button
                  type="button"
                  className={`driver-tab-btn ${
                    profileTab === "history" ? "active" : ""
                  }`}
                  onClick={() => setProfileTab("history")}
                >
                  Trips
                </button>
              </div>

              {profileTab === "profile" && (
                <div className="ride-summary-card">
                  <div className="summary-row">
                    <span>Vehicle</span>
                    <strong>{getVehicleLabel(user?.vehicle_type)}</strong>
                  </div>
                  <div className="summary-row">
                    <span>Completed Trips</span>
                    <strong>{completedTrips}</strong>
                  </div>
                  <div className="summary-row">
                    <span>Total Earnings</span>
                    <strong className="accent-text">
                      ₹{totalEarnings.toFixed(2)}
                    </strong>
                  </div>
                  <div className="summary-row">
                    <span>Last GPS Ping</span>
                    <strong>{lastHeartbeat || "—"}</strong>
                  </div>
                </div>
              )}

              {profileTab === "position" && (
                <LiveMap
                  pickup={[coords.lat, coords.lon]}
                  destination={[
                    activeRide?.destination_latitude ?? 22.5867,
                    activeRide?.destination_longitude ?? 88.4172,
                  ]}
                  driver={[coords.lat, coords.lon]}
                  height="210px"
                  darkTiles={darkMode}
                />
              )}

              {profileTab === "history" && (
                <div className="ongoing-list">
                  {pastRides.length === 0 ? (
                    <p className="muted-note">No completed trips yet.</p>
                  ) : (
                    pastRides.slice(0, 4).map((r) => (
                      <div key={r.id} className="ongoing-item">
                        <div>
                          <div className="ongoing-title">Ride #{r.id}</div>
                          <div className="ongoing-sub">
                            {r.destination_address}
                          </div>
                        </div>
                        <strong className="accent-text">
                          ₹{r.estimated_fare.toFixed(0)}
                        </strong>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </article>

          {/* Right Workspace: Active Trip OR Incoming Ride Requests */}
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <section className="stats-grid">
              <div className="stat-card">
                <span className="stat-label">Availability</span>
                <strong className="stat-value">
                  {isOnline ? "Online" : "Offline"}
                </strong>
                <span className="muted-note">
                  {isOnline
                    ? "15s Redis heartbeat active"
                    : "Tap Go Online to receive rides"}
                </span>
              </div>

              <div className="stat-card">
                <span className="stat-label">Completed Trips</span>
                <strong className="stat-value">{completedTrips}</strong>
                <span className="muted-note">Verified RideFlow journeys</span>
              </div>

              <div className="stat-card">
                <span className="stat-label">Earnings</span>
                <strong className="stat-value accent-text">
                  ₹{totalEarnings.toFixed(2)}
                </strong>
                <span className="muted-note">From completed rides</span>
              </div>
            </section>

            {activeRide ? (
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Active Trip #{activeRide.id}</h2>
                    <p className="muted-text">
                      {activeRide.status === "driver_assigned"
                        ? "Head to pickup and start the trip once passenger boards."
                        : "Trip in progress — live GPS is streaming to passenger."}
                    </p>
                  </div>
                  <span className={`status-badge status-${activeRide.status}`}>
                    {formatStatusLabel(activeRide.status)}
                  </span>
                </div>

                <div className="driver-active-split">
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <div className="ride-summary-card">
                      <div className="summary-row">
                        <span>
                          <MapPin size={14} /> Pickup
                        </span>
                        <strong>{activeRide.pickup_address}</strong>
                      </div>
                      <div className="summary-row">
                        <span>
                          <Navigation size={14} /> Drop
                        </span>
                        <strong>{activeRide.destination_address}</strong>
                      </div>
                      <div className="summary-row">
                        <span>Distance</span>
                        <strong>
                          {activeRide.distance_km} km ·{" "}
                          {activeRide.estimated_duration_min} min
                        </strong>
                      </div>
                      <div className="summary-row">
                        <span>Fare</span>
                        <strong className="accent-text">
                          ₹{activeRide.estimated_fare.toFixed(2)}
                        </strong>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="secondary-btn full-width"
                      onClick={simulateMovement}
                    >
                      <Compass size={15} />
                      Update / Simulate Live GPS Move
                    </button>

                    {activeRide.status === "driver_assigned" && (
                      <button
                        type="button"
                        className="primary-btn full-width"
                        onClick={startTrip}
                        disabled={actionRideId === activeRide.id}
                      >
                        <Play size={15} />
                        {actionRideId === activeRide.id
                          ? "Starting..."
                          : "Start Trip"}
                      </button>
                    )}

                    {activeRide.status === "in_progress" && (
                      <button
                        type="button"
                        className="success-btn full-width"
                        onClick={completeTrip}
                        disabled={actionRideId === activeRide.id}
                      >
                        <CheckCircle2 size={15} />
                        {actionRideId === activeRide.id
                          ? "Completing..."
                          : "Complete Trip"}
                      </button>
                    )}
                  </div>

                  <LiveMap
                    pickup={[
                      activeRide.pickup_latitude ?? DEFAULT_DRIVER_COORDS.lat,
                      activeRide.pickup_longitude ?? DEFAULT_DRIVER_COORDS.lon,
                    ]}
                    destination={[
                      activeRide.destination_latitude ?? 22.5867,
                      activeRide.destination_longitude ?? 88.4172,
                    ]}
                    driver={[coords.lat, coords.lon]}
                    etaMinutes={activeRide.estimated_duration_min}
                    height="300px"
                    darkTiles={darkMode}
                  />
                </div>
              </section>
            ) : (
              <section className="panel">
                <div className="panel-header">
                  <div>
                    <h2>Incoming Ride Requests</h2>
                    <p className="muted-text">
                      Compatible{" "}
                      <strong>{getVehicleLabel(user?.vehicle_type)}</strong>{" "}
                      bookings nearby.
                    </p>
                  </div>
                  {isOnline && (
                    <button
                      type="button"
                      className="secondary-btn small-btn"
                      onClick={() => fetchRequests(false)}
                      disabled={loadingRequests}
                    >
                      <RefreshCw size={13} />
                      {loadingRequests ? "..." : "Refresh"}
                    </button>
                  )}
                </div>

                {!isOnline ? (
                  <div className="empty-state">
                    <Power size={34} />
                    <h3>You are currently offline</h3>
                    <p>Go online to start receiving ride requests.</p>
                  </div>
                ) : visibleRequests.length === 0 ? (
                  <div className="empty-state">
                    <Compass size={34} />
                    <h3>Listening for ride requests...</h3>
                    <p>Auto-refreshing every 5 seconds for nearby passengers.</p>
                  </div>
                ) : (
                  <div className="requests-grid">
                    {visibleRequests.map((req) => (
                      <article key={req.id} className="request-card">
                        <div className="request-top">
                          <span className="request-id">Ride #{req.id}</span>
                          <strong className="accent-text">
                            ₹{req.estimated_fare.toFixed(2)}
                          </strong>
                        </div>

                        <div className="request-route">
                          <p>
                            <MapPin size={14} /> {req.pickup_address}
                          </p>
                          <p>
                            <Navigation size={14} /> {req.destination_address}
                          </p>
                        </div>

                        <div className="meta-row">
                          <span>{req.distance_km} km</span>
                          <span>{req.estimated_duration_min} min</span>
                          {req.distance_to_pickup_km !== null &&
                            req.distance_to_pickup_km !== undefined && (
                              <span>{req.distance_to_pickup_km} km away</span>
                            )}
                        </div>

                        <div className="split-actions">
                          <button
                            type="button"
                            className="yellow-btn"
                            onClick={() => acceptRide(req.id)}
                            disabled={actionRideId === req.id}
                          >
                            {actionRideId === req.id
                              ? "Accepting..."
                              : "Accept Ride"}
                          </button>
                          <button
                            type="button"
                            className="secondary-btn small-btn"
                            onClick={() =>
                              setDismissedIds((prev) => [...prev, req.id])
                            }
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2>Recent Completed Trips</h2>
          </div>

          {pastRides.length === 0 ? (
            <p className="muted-text">No completed trips yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ride</th>
                    <th>Pickup</th>
                    <th>Destination</th>
                    <th>Distance</th>
                    <th>Fare</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pastRides.map((r) => (
                    <tr key={r.id}>
                      <td>#{r.id}</td>
                      <td>{r.pickup_address}</td>
                      <td>{r.destination_address}</td>
                      <td>{r.distance_km} km</td>
                      <td>₹{r.estimated_fare.toFixed(2)}</td>
                      <td>
                        <span className={`status-badge status-${r.status}`}>
                          {formatStatusLabel(r.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
