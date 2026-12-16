
import { useState } from "react";
import api from "../services/api";

export default function Booking() {
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");

  const [fare, setFare] = useState<any>(null);
  const [ride, setRide] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Temporary coordinates for the prototype.
  // These will be replaced with map-selected coordinates.
  const pickupCoords = {
    lat: 22.5726,
    lon: 88.3639
  };

  const destinationCoords = {
    lat: 22.5867,
    lon: 88.4172
  };

  const getPayload = () => ({
    pickup_address: pickup,
    destination_address: destination,
    pickup_latitude: pickupCoords.lat,
    pickup_longitude: pickupCoords.lon,
    destination_latitude: destinationCoords.lat,
    destination_longitude: destinationCoords.lon
  });

  const estimateFare = async () => {
    if (!pickup.trim() || !destination.trim()) {
      setMessage("Enter pickup and destination");
      return;
    }

    try {
      setLoading(true);
      setMessage("");

      const response = await api.post(
        "/api/v1/rides/fare",
        getPayload()
      );

      setFare(response.data);
    } catch (error: any) {
      setMessage(error.response?.data?.detail || "Fare calculation failed");
    } finally {
      setLoading(false);
    }
  };

  const bookRide = async () => {
    try {
      setLoading(true);
      setMessage("");

      const response = await api.post(
        "/api/v1/rides/",
        getPayload()
      );

      setRide(response.data);
      setMessage("Ride booked successfully!");
    } catch (error: any) {
      setMessage(error.response?.data?.detail || "Booking failed");
    } finally {
      setLoading(false);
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
          onChange={(e) => setPickup(e.target.value)}
        />

        <label>Destination</label>
        <input
          placeholder="Enter destination"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        />

        <button onClick={estimateFare} disabled={loading}>
          {loading ? "Calculating..." : "Calculate fare"}
        </button>

        {fare && (
          <div className="fare-box">
            <h2>Estimated Fare</h2>
            <h1>₹{fare.estimated_fare}</h1>
            <p>Distance: {fare.distance_km} km</p>
            <p>Duration: {fare.estimated_duration_min} minutes</p>

            <button onClick={bookRide} disabled={loading}>
              Confirm Booking
            </button>
          </div>
        )}

        {ride && (
          <div className="fare-box">
            <h3>Booking Confirmed</h3>
            <p>Ride ID: {ride.id}</p>
            <p>Status: {ride.status}</p>
          </div>
        )}

        {message && <p>{message}</p>}
      </section>
    </main>
  );
}
