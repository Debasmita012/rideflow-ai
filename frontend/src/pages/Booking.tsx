
import { useState, useCallback } from "react";
import api from "../services/api";
import LiveMap from "../components/LiveMap";
import LiveTracking from "../components/LiveTracking";

type VehicleType = "go" | "comfort" | "xl" | "premium";

interface Fare {
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
  vehicle_type: VehicleType;
}

interface Ride {
  id: number;
  status: string;
  driver_id: number | null;
  pickup_address: string;
  destination_address: string;
  vehicle_type: VehicleType;
  estimated_fare: number;
  distance_km: number;
  estimated_duration_min: number;
}

const vehicles: {
  type: VehicleType;
  name: string;
  description: string;
  seats: number;
  icon: string;
}[] = [
  {
    type: "go",
    name: "RideFlow Go",
    description: "Affordable everyday rides",
    seats: 4,
    icon: "🚗",
  },
  {
    type: "comfort",
    name: "RideFlow Comfort",
    description: "Extra comfort for your journey",
    seats: 4,
    icon: "🚘",
  },
  {
    type: "xl",
    name: "RideFlow XL",
    description: "Spacious rides for groups",
    seats: 6,
    icon: "🚙",
  },
  {
    type: "premium",
    name: "RideFlow Premium",
    description: "Luxury travel experience",
    seats: 4,
    icon: "🚖",
  },
];

export default function Booking() {
  const [driverLocation, setDriverLocation] = useState<{
  latitude: number;
  longitude: number;
  driver_id: number;
} | null>(null);

const updateDriverLocation = useCallback((location: {
  latitude: number;
  longitude: number;
  driver_id: number;
}) => {
  setDriverLocation(location);
}, []);
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");

  const [selectedVehicle, setSelectedVehicle] =
    useState<VehicleType>("go");

  const [fare, setFare] = useState<Fare | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [message, setMessage] = useState("");

  const [estimating, setEstimating] = useState(false);
  const [booking, setBooking] = useState(false);

  // Temporary Kolkata coordinates for prototype.
  const pickupCoords = {
    lat: 22.5726,
    lon: 88.3639,
  };

  const destinationCoords = {
    lat: 22.5867,
    lon: 88.4172,
  };

  const getPayload = () => ({
    pickup_address: pickup,
    destination_address: destination,
    pickup_latitude: pickupCoords.lat,
    pickup_longitude: pickupCoords.lon,
    destination_latitude: destinationCoords.lat,
    destination_longitude: destinationCoords.lon,
    vehicle_type: selectedVehicle,
  });

  const estimateFare = async () => {
    if (!pickup.trim() || !destination.trim()) {
      setMessage("Please enter both pickup and destination.");
      return;
    }

    try {
      setEstimating(true);
      setMessage("");
      setFare(null);
      setRide(null);

      const response = await api.post<Fare>(
        "/api/v1/rides/fare",
        getPayload()
      );

      setFare(response.data);
      setMessage("Fare estimated successfully.");
    } catch (error: any) {
      console.error("Fare estimation error:", error.response?.data || error);
      setMessage(
        error.response?.data?.detail || "Fare calculation failed."
      );
    } finally {
      setEstimating(false);
    }
  };

  const bookRide = async () => {
    if (!fare) {
      setMessage("Please calculate the fare first.");
      return;
    }

    try {
      setBooking(true);
      setMessage("");

      const response = await api.post<Ride>(
        "/api/v1/rides/",
        getPayload()
      );

      console.log("Booking response:", response.data);

      setRide(response.data);
      setMessage("Your ride booking request was successful!");
    } catch (error: any) {
      console.error("Booking error:", error.response?.data || error);
      setMessage(
        error.response?.data?.detail || "Booking failed. Please try again."
      );
    } finally {
      setBooking(false);
    }
  };

  const changeVehicle = (type: VehicleType) => {
    setSelectedVehicle(type);
    setFare(null);
    setRide(null);
    setMessage("");
  };

  return (
    <main className="booking-page">
      <section className="booking-card">

        <h1>Book your ride</h1>
        <p>Where would you like to go?</p>

        <label>Pickup location</label>
        <input
          placeholder="Enter pickup location"
          value={pickup}
          onChange={(e) => {
            setPickup(e.target.value);
            setFare(null);
            setRide(null);
            setMessage("");
          }}
        />

        <label>Destination</label>
        <input
          placeholder="Enter destination"
          value={destination}
          onChange={(e) => {
            setDestination(e.target.value);
            setFare(null);
            setRide(null);
            setMessage("");
          }}
        />
        <div className="booking-map">
  <h2>Route Preview</h2>

<LiveMap
  pickup={[22.5726, 88.3639]}
  destination={[22.5867, 88.4172]}
  driver={
    driverLocation
      ? [driverLocation.latitude, driverLocation.longitude]
      : null
  }
/>
{ride?.driver_id && (
  <LiveTracking
    rideId={ride.id}
    token={localStorage.getItem("access_token") || ""}
    onLocationUpdate={updateDriverLocation}
  />
)}
</div>

        <h2 className="vehicle-heading">Choose your ride</h2>

        <div className="vehicle-grid">
          {vehicles.map((vehicle) => (
            <button
              type="button"
              key={vehicle.type}
              className={`vehicle-option ${
                selectedVehicle === vehicle.type ? "selected" : ""
              }`}
              onClick={() => changeVehicle(vehicle.type)}
              disabled={estimating || booking}
            >
              <span className="vehicle-icon">{vehicle.icon}</span>

              <span className="vehicle-name">
                {vehicle.name}
              </span>

              <span className="vehicle-description">
                {vehicle.description}
              </span>

              <span className="vehicle-seats">
                {vehicle.seats} seats
              </span>

              {selectedVehicle === vehicle.type && (
                <span className="vehicle-selected">
                  ✓ Selected
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          onClick={estimateFare}
          disabled={estimating || booking}
        >
          {estimating ? "Calculating fare..." : "Calculate fare"}
        </button>

        {fare && (
          <div className="fare-box">
            <h2>Fare Estimate</h2>

            <h1>₹{fare.estimated_fare.toFixed(2)}</h1>

            <p>
              Vehicle:{" "}
              {vehicles.find((v) => v.type === fare.vehicle_type)?.name}
            </p>

            <p>Distance: {fare.distance_km} km</p>

            <p>
              Duration: {fare.estimated_duration_min} minutes
            </p>

            <button
              onClick={bookRide}
              disabled={booking || estimating}
            >
              {booking ? "Booking your ride..." : "Confirm Booking"}
            </button>
          </div>
        )}

        {ride && (
          <div className="fare-box">
            <h2>Booking Details</h2>

            <p><strong>Ride ID:</strong> {ride.id}</p>
            <p><strong>Status:</strong> {ride.status}</p>
            <p><strong>Pickup:</strong> {ride.pickup_address}</p>
            <p><strong>Destination:</strong> {ride.destination_address}</p>
            <p>
              <strong>Vehicle:</strong>{" "}
              {vehicles.find((v) => v.type === ride.vehicle_type)?.name}
            </p>
            <p>
              <strong>Fare:</strong> ₹{ride.estimated_fare}
            </p>
            <p>
              <strong>Driver ID:</strong>{" "}
              {ride.driver_id ?? "Waiting for driver assignment"}
            </p>
          </div>
        )}
        {ride && ride.driver_id && (
  <LiveTracking
    rideId={ride.id}
    token={localStorage.getItem("access_token") || ""}
    onLocationUpdate={updateDriverLocation}
  />
)}

        {message && <p>{message}</p>}

      </section>
    </main>
  );
}
