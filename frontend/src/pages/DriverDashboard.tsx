
import { useState } from "react";
import api from "../services/api";

export default function DriverDashboard() {
  const [isOnline, setIsOnline] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const toggleAvailability = async () => {
    try {
      setLoading(true);
      setMessage("");

      if (!isOnline) {
        await api.post("/api/v1/drivers/online", {
          latitude: 22.5726,
          longitude: 88.3639,
        });

        setIsOnline(true);
        setMessage("You are now online and available for rides.");
      } else {
        await api.post("/api/v1/drivers/offline");

        setIsOnline(false);
        setMessage("You are now offline.");
      }
    } catch (error: any) {
      setMessage(
        error.response?.data?.detail ||
        "Could not update driver availability."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="driver-dashboard">
      <section className="driver-card">
        <h1>Driver Dashboard</h1>
        <p>Welcome to RideFlow AI Driver Panel</p>

        <div className="driver-status">
          <h2>
            Status: {isOnline ? "Online" : "Offline"}
          </h2>

          <button
            onClick={toggleAvailability}
            disabled={loading}
          >
            {loading
              ? "Updating..."
              : isOnline
              ? "Go Offline"
              : "Go Online"}
          </button>
        </div>

        {message && <p>{message}</p>}
      </section>
    </main>
  );
}
