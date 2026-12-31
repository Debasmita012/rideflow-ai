import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Link, Navigate } from "react-router-dom";
import { Car, MapPin, ShieldCheck, Sparkles, Clock } from "lucide-react";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Booking from "./pages/Booking";
import DriverDashboard from "./pages/DriverDashboard";
import RideHistory from "./pages/RideHistory";
import AdminDashboard from "./pages/AdminDashboard";
import WalletSupport from "./pages/WalletSupport";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import { useAuthStore } from "./store/authStore";
import { getRoleHomePath } from "./types";
import "./App.css";

function Home() {
  const { user } = useAuthStore();

  return (
    <main className="home">
      <Navbar />

      <section className="hero">
        <div className="hero-split">
          <div className="hero-copy">
            <span className="tag">
              <Sparkles size={13} /> AI-POWERED RIDE-HAILING PLATFORM
            </span>
            <h1>
              Your journey.
              <br />
              <span>Smarter and faster.</span>
            </h1>
            <p>
              Book rides on a live interactive map, get XGBoost ETA &amp; fare
              estimates, track drivers in real time, pay seamlessly, and manage
              everything from a modern Admin console.
            </p>

            <div className="hero-actions">
              <Link
                className="dark-btn"
                to={user ? getRoleHomePath(user.role) : "/register"}
              >
                {user ? "Open My Dashboard" : "Get Started"}
              </Link>
              {!user && (
                <Link className="secondary-btn" to="/login">
                  Sign In
                </Link>
              )}
            </div>
          </div>

          <div className="hero-preview-card">
            <div className="hero-preview-map">
              <div className="hero-route-line" />
              <span className="hero-eta-pill">5 min</span>
              <span className="hero-car-dot">🚕</span>
            </div>
            <div className="hero-driver-strip">
              <div>
                <strong style={{ display: "block", fontSize: 14 }}>
                  Driver is arriving soon
                </strong>
                <span className="muted-note">RideFlow Go · Live GPS active</span>
              </div>
              <span className="plate-badge">RF-108</span>
            </div>
          </div>
        </div>

        <div className="feature-grid">
          <article className="feature-card">
            <span
              className="feature-icon-box"
              style={{ background: "#eef2ff", color: "#1841d6" }}
            >
              <Sparkles size={19} />
            </span>
            <h3>AI ETA &amp; Fare Engine</h3>
            <p>
              XGBoost predicts journey duration based on distance and peak-hour
              traffic before computing transparent vehicle fares.
            </p>
          </article>

          <article className="feature-card">
            <span
              className="feature-icon-box"
              style={{ background: "#ecfdf5", color: "#10b981" }}
            >
              <MapPin size={19} />
            </span>
            <h3>Live Redis Matching</h3>
            <p>
              Geospatial driver discovery and WebSocket broadcasting keep
              passengers and drivers synchronized throughout the ride.
            </p>
          </article>

          <article className="feature-card">
            <span
              className="feature-icon-box"
              style={{ background: "#fef9c3", color: "#ca8a04" }}
            >
              <Car size={19} />
            </span>
            <h3>Full Driver Workflow</h3>
            <p>
              Drivers go online with live heartbeats, accept compatible rides,
              start trips, broadcast GPS, and track earnings.
            </p>
          </article>

          <article className="feature-card">
            <span
              className="feature-icon-box"
              style={{ background: "#fdf2f8", color: "#ec4899" }}
            >
              <ShieldCheck size={19} />
            </span>
            <h3>Payments &amp; Admin</h3>
            <p>
              Simulated UPI, Card &amp; Cash checkout with receipts plus a
              HerRides-style Admin dashboard for analytics and users.
            </p>
          </article>
        </div>

        <div className="workflow-strip">
          <span>
            <Clock size={14} /> Book
          </span>
          <span className="workflow-arrow">→</span>
          <span>Driver Accepts</span>
          <span className="workflow-arrow">→</span>
          <span>Start Trip</span>
          <span className="workflow-arrow">→</span>
          <span>Live Tracking</span>
          <span className="workflow-arrow">→</span>
          <span>Complete &amp; Pay</span>
        </div>
      </section>
    </main>
  );
}

function AppRoutes() {
  const { fetchProfile, logout } = useAuthStore();

  useEffect(() => {
    fetchProfile();

    const handleUnauthorized = () => {
      logout();
    };

    window.addEventListener("rideflow:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("rideflow:unauthorized", handleUnauthorized);
    };
  }, [fetchProfile, logout]);

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />

      <Route
        path="/booking"
        element={
          <ProtectedRoute allowedRoles={["passenger"]}>
            <Booking />
          </ProtectedRoute>
        }
      />

      <Route
        path="/history"
        element={
          <ProtectedRoute allowedRoles={["passenger"]}>
            <RideHistory />
          </ProtectedRoute>
        }
      />

      <Route path="/wallet" element={<ProtectedRoute allowedRoles={["passenger"]}><WalletSupport /></ProtectedRoute>} />

      <Route
        path="/driver"
        element={
          <ProtectedRoute allowedRoles={["driver"]}>
            <DriverDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
