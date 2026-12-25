
import { useState } from "react";
import api from "../services/api";

interface Fare {
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
}

interface Ride {
  id: number;
  status: string;
  driver_id: number | null;
  pickup_address: string;
  destination_address: string;
  estimated_fare: number;
  distance_km: number;
  estimated_duration_min: number;
}

export default function Booking() {
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");

  const [fare, setFare] = useState<Fare | null>(null);
  const [ride, setRide] = useState<Ride | null>(null);
  const [message, setMessage] = useState("");

  const [estimating, setEstimating] = useState(false);
  const [booking, setBooking] = useState(false);

  // Temporary Kolkata coordinates for the prototype.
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

        <button onClick={estimateFare} disabled={estimating || booking}>
          {estimating ? "Calculating fare..." : "Calculate fare"}
        </button>

        {fare && (
          <div className="fare-box">
            <h2>Estimated Fare</h2>
            <h1>₹{fare.estimated_fare}</h1>
            <p>Distance: {fare.distance_km} km</p>
            <p>Duration: {fare.estimated_duration_min} minutes</p>

            <button onClick={bookRide} disabled={booking || estimating}>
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
            <p><strong>Fare:</strong> ₹{ride.estimated_fare}</p>
            <p>
              <strong>Driver ID:</strong>{" "}
              {ride.driver_id ?? "Waiting for driver assignment"}
            </p>
          </div>
        )}

        {message && <p>{message}</p>}
      </section>
    </main>
  );
}
