import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CreditCard,
  History,
  MapPin,
  Navigation,
  Receipt,
  RefreshCw,
  XCircle,
} from "lucide-react";
import api from "../services/api";
import Navbar from "../components/Navbar";
import PaymentModal from "../components/PaymentModal";
import {
  formatStatusLabel,
  getVehicleLabel,
  type Payment,
  type Ride,
} from "../types";

export default function RideHistory() {
  const [rides, setRides] = useState<Ride[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [activeTab, setActiveTab] = useState<"rides" | "payments">("rides");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"info" | "error" | "success">(
    "info"
  );
  const [selectedRide, setSelectedRide] = useState<Ride | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ridesRes, paymentsRes] = await Promise.all([
        api.get<Ride[]>("/api/v1/rides/"),
        api.get<Payment[]>("/api/v1/payments/my-payments"),
      ]);
      setRides(ridesRes.data);
      setPayments(paymentsRes.data);
    } catch (err: any) {
      setMessage(
        err.response?.data?.detail || "Could not load your ride history."
      );
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const paymentByRideId = new Map(payments.map((p) => [p.ride_id, p]));

  const handleCancel = async (rideId: number) => {
    try {
      setCancellingId(rideId);
      await api.post(`/api/v1/rides/${rideId}/cancel`);
      setMessage(`Ride #${rideId} cancelled.`);
      setMessageType("info");
      await loadData();
    } catch (err: any) {
      setMessage(
        err.response?.data?.detail || "Could not cancel this ride."
      );
      setMessageType("error");
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div className="page-shell">
      <Navbar />

      <main className="dashboard-container">
        <div className="dashboard-header">
          <div>
            <h1>My Rides &amp; Payments</h1>
            <p className="muted-text">
              Track active trips, manage cancellations, pay fares, and view
              receipts.
            </p>
          </div>
          <div className="split-actions">
            <button
              type="button"
              className="ghost-btn"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <Link className="primary-btn" to="/booking">
              Book New Ride
            </Link>
          </div>
        </div>

        <div className="tabs-bar">
          <button
            type="button"
            className={`tab-btn ${activeTab === "rides" ? "active" : ""}`}
            onClick={() => setActiveTab("rides")}
          >
            <History size={15} /> Rides ({rides.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "payments" ? "active" : ""}`}
            onClick={() => setActiveTab("payments")}
          >
            <Receipt size={15} /> Payments ({payments.length})
          </button>
        </div>

        {message && <p className={`alert alert-${messageType}`}>{message}</p>}

        {loading ? (
          <div className="panel empty-state">
            <div className="spinner" />
            <p>Loading your history...</p>
          </div>
        ) : activeTab === "rides" ? (
          rides.length === 0 ? (
            <div className="panel empty-state">
              <History size={38} />
              <h3>No rides yet</h3>
              <p>Book your first ride to see it listed here.</p>
              <Link className="primary-btn" to="/booking">
                Book a Ride
              </Link>
            </div>
          ) : (
            <div className="history-grid">
              {rides.map((ride) => {
                const payment = paymentByRideId.get(ride.id);
                const isActive = [
                  "requested",
                  "searching",
                  "driver_assigned",
                  "in_progress",
                ].includes(ride.status);
                const canCancel = [
                  "requested",
                  "searching",
                  "driver_assigned",
                ].includes(ride.status);

                return (
                  <article key={ride.id} className="panel history-card">
                    <div className="request-top">
                      <div>
                        <strong>Ride #{ride.id}</strong>
                        <span className="muted-note">
                          {" "}
                          · {getVehicleLabel(ride.vehicle_type)}
                        </span>
                      </div>
                      <span className={`status-badge status-${ride.status}`}>
                        {formatStatusLabel(ride.status)}
                      </span>
                    </div>

                    <div className="request-route">
                      <p>
                        <MapPin size={14} /> {ride.pickup_address}
                      </p>
                      <p>
                        <Navigation size={14} /> {ride.destination_address}
                      </p>
                    </div>

                    <div className="meta-row">
                      <span>{ride.distance_km} km</span>
                      <span>{ride.estimated_duration_min} min</span>
                      <strong className="accent-text">
                        ₹{ride.estimated_fare.toFixed(2)}
                      </strong>
                    </div>

                    {ride.driver_id && (
                      <p className="muted-note">
                        Driver: {ride.driver_name || `#${ride.driver_id}`}
                      </p>
                    )}

                    <div className="split-actions">
                      {isActive && (
                        <Link to="/booking" className="primary-btn small-btn">
                          Track Live
                        </Link>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          className="danger-btn small-btn"
                          onClick={() => handleCancel(ride.id)}
                          disabled={cancellingId === ride.id}
                        >
                          <XCircle size={14} />
                          {cancellingId === ride.id ? "Cancelling..." : "Cancel"}
                        </button>
                      )}

                      {ride.status === "completed" && (
                        <button
                          type="button"
                          className={
                            payment ? "ghost-btn small-btn" : "success-btn small-btn"
                          }
                          onClick={() => setSelectedRide(ride)}
                        >
                          {payment ? (
                            <>
                              <Receipt size={14} /> View Receipt
                            </>
                          ) : (
                            <>
                              <CreditCard size={14} /> Pay ₹
                              {ride.estimated_fare.toFixed(2)}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : payments.length === 0 ? (
          <div className="panel empty-state">
            <Receipt size={38} />
            <h3>No payments yet</h3>
            <p>Payments for your completed rides will appear here.</p>
          </div>
        ) : (
          <section className="panel">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Ride</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.transaction_reference || "—"}</td>
                      <td>#{p.ride_id}</td>
                      <td>{p.method.replace("mock_", "").toUpperCase()}</td>
                      <td className="accent-text">₹{p.amount.toFixed(2)}</td>
                      <td>
                        <span className={`status-badge status-${p.status}`}>
                          {formatStatusLabel(p.status)}
                        </span>
                      </td>
                      <td>{new Date(p.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {selectedRide && (
        <PaymentModal
          ride={selectedRide}
          existingPayment={paymentByRideId.get(selectedRide.id) || null}
          onClose={() => setSelectedRide(null)}
          onPaid={(paid) => {
            setPayments((prev) => [
              paid,
              ...prev.filter((item) => item.id !== paid.id),
            ]);
          }}
        />
      )}
    </div>
  );
}
