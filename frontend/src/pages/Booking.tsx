import { useState, useCallback, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  CreditCard,
  MessageSquare,
  Phone,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
  XCircle,
} from "lucide-react";
import api from "../services/api";
import LiveMap from "../components/LiveMap";
import LiveTracking, {
  type TrackingEventPayload,
} from "../components/LiveTracking";
import Navbar from "../components/Navbar";
import PaymentModal from "../components/PaymentModal";
import { KOLKATA_PRESETS, geocodeAddress } from "../constants/locations";
import {
  VEHICLE_OPTIONS,
  formatStatusLabel,
  getVehicleLabel,
  type Fare,
  type Payment,
  type Ride,
  type VehicleType,
} from "../types";

const LIFECYCLE_STEPS = [
  { key: "searching", label: "Finding" },
  { key: "driver_assigned", label: "Assigned" },
  { key: "in_progress", label: "En Route" },
  { key: "completed", label: "Done" },
];

export default function Booking() {
  const [pickup, setPickup] = useState("Esplanade, Kolkata");
  const [destination, setDestination] = useState("Salt Lake Sector V, Kolkata");

  const [pickupCoords, setPickupCoords] = useState<{
    lat: number;
    lon: number;
  }>({ lat: 22.5646, lon: 88.3522 });

  const [destinationCoords, setDestinationCoords] = useState<{
    lat: number;
    lon: number;
  }>({ lat: 22.5735, lon: 88.4331 });

  const [selectedVehicle, setSelectedVehicle] = useState<VehicleType>("go");
  const [fare, setFare] = useState<Fare | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [payment, setPayment] = useState<Payment | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showLiveToast, setShowLiveToast] = useState(true);
  const [driverNote, setDriverNote] = useState("");

  const [driverLocation, setDriverLocation] = useState<{
    latitude: number;
    longitude: number;
    driver_id: number;
  } | null>(null);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "error" | "success">(
    "info"
  );

  const [geocodingField, setGeocodingField] = useState<
    "pickup" | "destination" | null
  >(null);
  const [estimating, setEstimating] = useState(false);
  const [booking, setBooking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);

  const showMessage = (
    text: string,
    type: "info" | "error" | "success" = "info"
  ) => {
    setMessage(text);
    setMessageType(type);
  };

  const refreshRide = useCallback(async (rideId: number) => {
    try {
      const response = await api.get<Ride>(`/api/v1/rides/${rideId}`);
      setRide(response.data);

      if (response.data.pickup_latitude && response.data.pickup_longitude) {
        setPickupCoords({
          lat: response.data.pickup_latitude,
          lon: response.data.pickup_longitude,
        });
      }
      if (
        response.data.destination_latitude &&
        response.data.destination_longitude
      ) {
        setDestinationCoords({
          lat: response.data.destination_latitude,
          lon: response.data.destination_longitude,
        });
      }

      if (response.data.status === "completed") {
        try {
          const payRes = await api.get<Payment | null>(
            `/api/v1/payments/ride/${rideId}`
          );
          if (payRes.data) setPayment(payRes.data);
        } catch {
          // No payment recorded yet.
        }
      }
    } catch {
      // Ignore silent refresh failures.
    }
  }, []);

  useEffect(() => {
    const loadActiveRide = async () => {
      try {
        const res = await api.get<Ride[]>("/api/v1/rides/");
        const active = res.data.find((r) =>
          ["requested", "searching", "driver_assigned", "in_progress"].includes(
            r.status
          )
        );
        if (active) {
          setRide(active);
          setPickup(active.pickup_address);
          setDestination(active.destination_address);
          setSelectedVehicle(active.vehicle_type);
          if (active.pickup_latitude && active.pickup_longitude) {
            setPickupCoords({
              lat: active.pickup_latitude,
              lon: active.pickup_longitude,
            });
          }
          if (active.destination_latitude && active.destination_longitude) {
            setDestinationCoords({
              lat: active.destination_latitude,
              lon: active.destination_longitude,
            });
          }
        }
      } catch {
        // Ignore.
      }
    };

    loadActiveRide();
  }, []);

  useEffect(() => {
    if (!ride || ride.status === "completed" || ride.status === "cancelled") {
      return;
    }

    const timer = window.setInterval(() => {
      refreshRide(ride.id);
    }, 8000);

    return () => window.clearInterval(timer);
  }, [ride?.id, ride?.status, refreshRide]);

  const updateDriverLocation = useCallback(
    (location: { latitude: number; longitude: number; driver_id: number }) => {
      setDriverLocation(location);
    },
    []
  );

  const handleRideEvent = useCallback(
    (event: TrackingEventPayload) => {
      if (event.event === "driver_assigned") {
        setShowLiveToast(true);
        setRide((prev) =>
          prev
            ? {
                ...prev,
                status: "driver_assigned",
                driver_id: event.driver_id ?? prev.driver_id,
                driver_name: event.driver_name ?? prev.driver_name,
                driver_vehicle_type:
                  event.vehicle_type ?? prev.driver_vehicle_type,
              }
            : prev
        );
        showMessage(
          `${event.driver_name || `Driver #${event.driver_id}`} accepted your ride!`,
          "success"
        );
      } else if (event.event === "ride_started") {
        setRide((prev) => (prev ? { ...prev, status: "in_progress" } : prev));
        showMessage("Your trip has started! Have a safe journey.", "success");
      } else if (event.event === "ride_completed") {
        setRide((prev) => (prev ? { ...prev, status: "completed" } : prev));
        showMessage(
          "You have reached your destination! Complete payment below.",
          "success"
        );
        setShowPaymentModal(true);
      } else if (event.event === "ride_cancelled") {
        setRide((prev) => (prev ? { ...prev, status: "cancelled" } : prev));
        showMessage("This ride was cancelled.", "info");
      } else if (
        event.event === "tracking_connected" &&
        event.status &&
        ride &&
        event.status !== ride.status
      ) {
        refreshRide(ride.id);
      }
    },
    [ride, refreshRide]
  );

  const locateAddress = async (field: "pickup" | "destination") => {
    const query = field === "pickup" ? pickup : destination;
    if (!query.trim()) return;

    setGeocodingField(field);
    const result = await geocodeAddress(query);
    setGeocodingField(null);

    if (result) {
      if (field === "pickup") {
        setPickupCoords({ lat: result.lat, lon: result.lon });
      } else {
        setDestinationCoords({ lat: result.lat, lon: result.lon });
      }
      setFare(null);
      showMessage(`Pinned ${field} on map.`, "success");
    } else {
      showMessage(
        "Address not found — choose a quick preset or keep the current pin.",
        "info"
      );
    }
  };

  const applyPreset = (
    field: "pickup" | "destination",
    address: string,
    lat: number,
    lon: number
  ) => {
    if (field === "pickup") {
      setPickup(address);
      setPickupCoords({ lat, lon });
    } else {
      setDestination(address);
      setDestinationCoords({ lat, lon });
    }
    setFare(null);
    setMessage("");
  };

  const getPayload = () => ({
    pickup_address: pickup.trim(),
    destination_address: destination.trim(),
    pickup_latitude: pickupCoords.lat,
    pickup_longitude: pickupCoords.lon,
    destination_latitude: destinationCoords.lat,
    destination_longitude: destinationCoords.lon,
    vehicle_type: selectedVehicle,
  });

  const estimateFare = async () => {
    if (!pickup.trim() || !destination.trim()) {
      showMessage("Please enter both pickup and destination.", "error");
      return;
    }

    try {
      setEstimating(true);
      setMessage("");
      setFare(null);

      const response = await api.post<Fare>("/api/v1/rides/fare", getPayload());
      setFare(response.data);
    } catch (error: any) {
      showMessage(
        error.response?.data?.detail || "Fare calculation failed.",
        "error"
      );
    } finally {
      setEstimating(false);
    }
  };

  const bookRide = async () => {
    if (!fare) {
      showMessage("Please calculate the fare first.", "error");
      return;
    }

    try {
      setBooking(true);
      setMessage("");
      setDriverLocation(null);
      setPayment(null);

      const response = await api.post<Ride>("/api/v1/rides/", getPayload());
      setRide(response.data);
      setFare(null);
      showMessage(
        "Searching for nearby compatible drivers...",
        "info"
      );
    } catch (error: any) {
      showMessage(
        error.response?.data?.detail || "Booking failed. Please try again.",
        "error"
      );
    } finally {
      setBooking(false);
    }
  };

  const cancelRide = async () => {
    if (!ride) return;

    try {
      setCancelling(true);
      const response = await api.post<Ride>(
        `/api/v1/rides/${ride.id}/cancel`
      );
      setRide(response.data);
      setDriverLocation(null);
      showMessage("Your ride has been cancelled.", "info");
    } catch (error: any) {
      showMessage(
        error.response?.data?.detail || "Could not cancel this ride.",
        "error"
      );
    } finally {
      setCancelling(false);
    }
  };

  const resetForNewRide = () => {
    setRide(null);
    setFare(null);
    setPayment(null);
    setDriverLocation(null);
    setMessage("");
  };

  const triggerSos = async () => {
    if (!ride) return;
    const confirmed = window.confirm(
      "Trigger an emergency SOS alert for this ride? This will notify the RideFlow Safety Desk immediately."
    );
    if (!confirmed) return;

    try {
      setSendingSos(true);
      await api.post("/api/v1/safety/sos", {
        ride_id: ride.id,
        latitude: driverLocation?.latitude ?? pickupCoords.lat,
        longitude: driverLocation?.longitude ?? pickupCoords.lon,
        note: "Passenger triggered SOS from live ride screen",
      });
      showMessage(
        "SOS alert sent to RideFlow Safety Desk with your ride details.",
        "error"
      );
    } catch (err: any) {
      showMessage(
        err.response?.data?.detail || "Could not send SOS alert.",
        "error"
      );
    } finally {
      setSendingSos(false);
    }
  };

  const shareTrip = async () => {
    if (!ride) return;
    try {
      const res = await api.get<{ share_text: string }>(
        `/api/v1/safety/share/${ride.id}`
      );
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(res.data.share_text);
        showMessage("Trip safety summary copied to clipboard!", "success");
      } else {
        showMessage(res.data.share_text, "info");
      }
    } catch {
      showMessage("Could not generate share link.", "error");
    }
  };

  const currentStepIndex = ride
    ? ride.status === "requested"
      ? 0
      : LIFECYCLE_STEPS.findIndex((s) => s.key === ride.status)
    : -1;

  const canCancel =
    ride && ["requested", "searching", "driver_assigned"].includes(ride.status);

  const shouldTrack =
    ride && ride.status !== "completed" && ride.status !== "cancelled";

  const token = localStorage.getItem("access_token") || "";
  const mapEta = ride?.estimated_duration_min ?? fare?.estimated_duration_min ?? null;

  const driverInitial = ride?.driver_name
    ? ride.driver_name.charAt(0).toUpperCase()
    : "D";

  return (
    <div className="page-shell">
      <Navbar />

      <main className="map-booking-shell">
        {/* Full-screen interactive light map canvas */}
        <div className="map-bg-layer">
          <LiveMap
            pickup={[pickupCoords.lat, pickupCoords.lon]}
            destination={[destinationCoords.lat, destinationCoords.lon]}
            driver={
              driverLocation
                ? [driverLocation.latitude, driverLocation.longitude]
                : null
            }
            etaMinutes={mapEta}
            height="100%"
          />
        </div>

        {/* Left floating booking / ride card (Image 6 + Image 7) */}
        <aside className="floating-booking-panel">
          <div className="route-dark-header">
            <div className="route-dark-title">
              <h1>{ride ? `Ride #${ride.id}` : "Where are you going?"}</h1>
              {ride && (
                <span className={`status-badge status-${ride.status}`}>
                  {formatStatusLabel(ride.status)}
                </span>
              )}
            </div>

            <div className="route-indicator-list">
              <div className="route-indicator-item">
                <span className="route-dot" />
                {pickup || "Pickup location?"}
              </div>
              <div className="route-indicator-item">
                <span className="route-square" />
                {destination || "Destination?"}
              </div>
            </div>
          </div>

          <div className="floating-panel-body">
            {!ride && (
              <>
                <div className="form-field">
                  <label htmlFor="pickup-input">Pickup location</label>
                  <div className="input-with-action">
                    <input
                      id="pickup-input"
                      placeholder="Add a pickup location"
                      value={pickup}
                      onChange={(e) => {
                        setPickup(e.target.value);
                        setFare(null);
                      }}
                    />
                    <button
                      type="button"
                      className="secondary-btn small-btn"
                      onClick={() => locateAddress("pickup")}
                      disabled={geocodingField === "pickup"}
                      title="Pin on map"
                    >
                      <Search size={14} />
                    </button>
                  </div>
                  <div className="preset-chips">
                    {KOLKATA_PRESETS.slice(0, 4).map((p) => (
                      <button
                        type="button"
                        key={`p-${p.label}`}
                        className="chip"
                        onClick={() =>
                          applyPreset("pickup", p.address, p.lat, p.lon)
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor="dest-input">Destination</label>
                  <div className="input-with-action">
                    <input
                      id="dest-input"
                      placeholder="Enter destination"
                      value={destination}
                      onChange={(e) => {
                        setDestination(e.target.value);
                        setFare(null);
                      }}
                    />
                    <button
                      type="button"
                      className="secondary-btn small-btn"
                      onClick={() => locateAddress("destination")}
                      disabled={geocodingField === "destination"}
                      title="Pin on map"
                    >
                      <Search size={14} />
                    </button>
                  </div>
                  <div className="preset-chips">
                    {KOLKATA_PRESETS.slice(4).map((p) => (
                      <button
                        type="button"
                        key={`d-${p.label}`}
                        className="chip"
                        onClick={() =>
                          applyPreset("destination", p.address, p.lat, p.lon)
                        }
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <span className="section-label">Choose your ride</span>
                <div className="vehicle-grid">
                  {VEHICLE_OPTIONS.map((vehicle) => (
                    <button
                      type="button"
                      key={vehicle.type}
                      className={`vehicle-option ${
                        selectedVehicle === vehicle.type ? "selected" : ""
                      }`}
                      onClick={() => {
                        setSelectedVehicle(vehicle.type);
                        setFare(null);
                      }}
                      disabled={estimating || booking}
                    >
                      <span className="vehicle-icon">{vehicle.icon}</span>
                      <span className="vehicle-name">{vehicle.name}</span>
                      <span className="vehicle-description">
                        {vehicle.seats} seats · {vehicle.description}
                      </span>
                    </button>
                  ))}
                </div>

                {!fare ? (
                  <button
                    type="button"
                    className="dark-btn full-width"
                    onClick={estimateFare}
                    disabled={estimating || booking}
                  >
                    <Sparkles size={16} />
                    {estimating
                      ? "Calculating AI ETA..."
                      : "See Fare & ETA Estimate"}
                  </button>
                ) : (
                  <div className="fare-box">
                    <div className="fare-box-top">
                      <div>
                        <span className="muted-note">Estimated Fare</span>
                        <div className="fare-price">
                          ₹{fare.estimated_fare.toFixed(2)}
                        </div>
                      </div>
                      <span className="ai-badge">
                        <Sparkles size={11} /> AI ETA
                      </span>
                    </div>

                    <div className="meta-row">
                      <span>{getVehicleLabel(fare.vehicle_type)}</span>
                      <span>• {fare.distance_km} km</span>
                      <span>
                        <Clock size={12} /> {fare.estimated_duration_min} min
                      </span>
                    </div>

                    {fare.surge_multiplier && fare.surge_multiplier > 1.0 && (
                      <div className="alert alert-info" style={{ padding: "8px 10px", fontSize: 12 }}>
                        <TrendingUp
                          size={13}
                          style={{ verticalAlign: "middle", marginRight: 5 }}
                        />
                        <strong>
                          {fare.surge_multiplier.toFixed(2)}× {fare.demand_level} Demand
                        </strong>
                        {fare.base_fare ? ` (Base ₹${fare.base_fare.toFixed(2)})` : ""} —{" "}
                        {fare.surge_reason}
                      </div>
                    )}

                    <div className="split-actions">
                      <button
                        type="button"
                        className="primary-btn"
                        onClick={bookRide}
                        disabled={booking}
                      >
                        {booking ? "Booking..." : "Confirm Ride"}
                      </button>
                      <button
                        type="button"
                        className="secondary-btn small-btn"
                        onClick={() => setFare(null)}
                        disabled={booking}
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {ride && (
              <div className="active-ride-panel">
                {ride.status !== "cancelled" && (
                  <div className="stepper">
                    {LIFECYCLE_STEPS.map((step, index) => (
                      <div
                        key={step.key}
                        className={`step ${
                          index < currentStepIndex
                            ? "done"
                            : index === currentStepIndex
                            ? "active"
                            : ""
                        }`}
                      >
                        <div className="step-dot">
                          {index < currentStepIndex ? "✓" : index + 1}
                        </div>
                        <span>{step.label}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="ride-summary-card">
                  <div className="summary-row">
                    <span>Vehicle</span>
                    <strong>{getVehicleLabel(ride.vehicle_type)}</strong>
                  </div>
                  <div className="summary-row">
                    <span>Distance &amp; ETA</span>
                    <strong>
                      {ride.distance_km} km · {ride.estimated_duration_min} min
                    </strong>
                  </div>
                  <div className="summary-row">
                    <span>Fare</span>
                    <strong className="accent-text">
                      ₹{ride.estimated_fare.toFixed(2)}
                    </strong>
                  </div>
                  <div className="summary-row">
                    <span>Driver</span>
                    <strong>
                      {ride.driver_id
                        ? ride.driver_name || `Driver #${ride.driver_id}`
                        : "Finding nearby driver..."}
                    </strong>
                  </div>
                </div>

                {shouldTrack && token && (
                  <LiveTracking
                    rideId={ride.id}
                    token={token}
                    onLocationUpdate={updateDriverLocation}
                    onRideEvent={handleRideEvent}
                  />
                )}

                <div className="action-stack">
                  {canCancel && (
                    <button
                      type="button"
                      className="danger-btn full-width"
                      onClick={cancelRide}
                      disabled={cancelling}
                    >
                      <XCircle size={15} />
                      {cancelling ? "Cancelling..." : "Cancel Ride"}
                    </button>
                  )}

                  {ride.status === "completed" && !payment && (
                    <button
                      type="button"
                      className="primary-btn full-width"
                      onClick={() => setShowPaymentModal(true)}
                    >
                      <CreditCard size={16} />
                      Pay ₹{ride.estimated_fare.toFixed(2)}
                    </button>
                  )}

                  {ride.status === "completed" && payment && (
                    <div className="paid-banner">
                      <CheckCircle2 size={17} />
                      <span>
                        Paid ₹{payment.amount.toFixed(2)} ·{" "}
                        {payment.transaction_reference}
                      </span>
                    </div>
                  )}

                  {(ride.status === "completed" ||
                    ride.status === "cancelled") && (
                    <div className="split-actions">
                      <button
                        type="button"
                        className="dark-btn"
                        onClick={resetForNewRide}
                      >
                        New Ride
                      </button>
                      <Link to="/history" className="secondary-btn">
                        History
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}

            {message && (
              <p className={`alert alert-${messageType}`}>{message}</p>
            )}
          </div>
        </aside>

        {/* Bottom-right floating Uber / Maxim live driver arrival card (Images 1, 2, 3) */}
        {ride && ride.driver_id && ride.status !== "cancelled" && (
          <div className="floating-bottom-area">
            {showLiveToast && ride.status === "driver_assigned" && (
              <div className="dark-live-toast">
                <span>
                  Your live location is shared with{" "}
                  <strong>{ride.driver_name || "your driver"}</strong> to help
                  them find you.
                </span>
                <button
                  type="button"
                  onClick={() => setShowLiveToast(false)}
                  aria-label="Dismiss notification"
                >
                  <X size={15} />
                </button>
              </div>
            )}

            <div className="driver-arrival-sheet">
              <div className="arrival-sheet-top">
                <span className="arrival-eta-title">
                  {ride.status === "completed"
                    ? "Arrived at Destination"
                    : ride.status === "in_progress"
                    ? `${ride.estimated_duration_min} Min to Destination`
                    : `${ride.estimated_duration_min} Min Away`}
                </span>
                <span className="plate-badge">
                  RF-{String(ride.id).padStart(3, "0")}
                </span>
              </div>

              <div className="arrival-driver-row">
                <div className="arrival-driver-info">
                  <div className="driver-avatar-wrap">
                    <div className="driver-avatar-circle">{driverInitial}</div>
                    <span className="rating-chip">4.9 ★</span>
                  </div>
                  <div>
                    <div className="arrival-driver-name">
                      {ride.driver_name || `Driver #${ride.driver_id}`}
                    </div>
                    <div className="arrival-vehicle-sub">
                      {getVehicleLabel(ride.vehicle_type)} · Verified Partner
                    </div>
                  </div>
                </div>

                <div className="arrival-icon-actions">
                  <button
                    type="button"
                    className="yellow-circle-btn"
                    title="Call driver"
                    onClick={() =>
                      showMessage(
                        `Connecting masked call with ${
                          ride.driver_name || "driver"
                        }...`,
                        "info"
                      )
                    }
                  >
                    <Phone size={16} />
                  </button>
                  <button
                    type="button"
                    className="yellow-circle-btn"
                    title="Message driver"
                    onClick={() =>
                      showMessage(
                        "Driver messaging is ready for your pickup notes.",
                        "info"
                      )
                    }
                  >
                    <MessageSquare size={16} />
                  </button>
                </div>
              </div>

              <div className="sheet-message-row">
                <input
                  className="sheet-message-input"
                  placeholder="Send a pickup note..."
                  value={driverNote}
                  onChange={(e) => setDriverNote(e.target.value)}
                />
                {driverNote.trim() && (
                  <button
                    type="button"
                    className="dark-btn small-btn"
                    onClick={() => {
                      showMessage(`Note sent: "${driverNote.trim()}"`, "success");
                      setDriverNote("");
                    }}
                  >
                    Send
                  </button>
                )}
              </div>

              <div className="split-actions">
                <button
                  type="button"
                  className="secondary-btn small-btn"
                  onClick={shareTrip}
                >
                  <Share2 size={14} /> Share Trip
                </button>
                <button
                  type="button"
                  className="danger-btn small-btn"
                  onClick={triggerSos}
                  disabled={sendingSos}
                >
                  <ShieldAlert size={14} />
                  {sendingSos ? "Sending SOS..." : "SOS"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {showPaymentModal && ride && (
        <PaymentModal
          ride={ride}
          existingPayment={payment}
          onClose={() => setShowPaymentModal(false)}
          onPaid={(paid) => setPayment(paid)}
        />
      )}
    </div>
  );
}
