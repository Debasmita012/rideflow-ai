import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Search,
  Users,
  Zap,
} from "lucide-react";
import api from "../services/api";
import { useAuthStore } from "../store/authStore";
import {
  formatStatusLabel,
  getVehicleLabel,
  type AdminDashboardData,
  type AdminRide,
  type Payment,
  type SOSAlertItem,
  type User,
} from "../types";

type AdminTab = "overview" | "users" | "rides" | "payments";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user: adminUser, logout } = useAuthStore();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [search, setSearch] = useState("");
  const [stats, setStats] = useState<AdminDashboardData | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [rides, setRides] = useState<AdminRide[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SOSAlertItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [resolvingAlertId, setResolvingAlertId] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [statsRes, usersRes, ridesRes, paymentsRes, sosRes] = await Promise.all([
        api.get<AdminDashboardData>("/api/v1/admin/dashboard"),
        api.get<User[]>("/api/v1/admin/users"),
        api.get<AdminRide[]>("/api/v1/admin/rides"),
        api.get<Payment[]>("/api/v1/admin/payments"),
        api.get<{ active_count: number; alerts: SOSAlertItem[] }>(
          "/api/v1/safety/alerts"
        ),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data);
      setRides(ridesRes.data);
      setPayments(paymentsRes.data);
      setSosAlerts(sosRes.data.alerts);
    } catch (err: any) {
      setError(
        err.response?.data?.detail || "Could not load admin dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const resolveAlert = async (alertId: number) => {
    try {
      setResolvingAlertId(alertId);
      await api.post(`/api/v1/safety/alerts/${alertId}/resolve`);
      await loadAll();
    } catch (err: any) {
      setError(
        err.response?.data?.detail || "Could not resolve SOS alert."
      );
    } finally {
      setResolvingAlertId(null);
    }
  };

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleUserStatus = async (user: User) => {
    try {
      setTogglingId(user.id);
      await api.patch(`/api/v1/admin/users/${user.id}/status`, {
        is_active: !user.is_active,
      });
      await loadAll();
    } catch (err: any) {
      setError(
        err.response?.data?.detail || "Could not update user status."
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const q = search.trim().toLowerCase();
  const filteredUsers = q
    ? users.filter(
        (u) =>
          u.full_name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      )
    : users;
  const filteredRides = q
    ? rides.filter(
        (r) =>
          r.pickup.toLowerCase().includes(q) ||
          r.destination.toLowerCase().includes(q) ||
          String(r.id).includes(q)
      )
    : rides;
  const filteredPayments = q
    ? payments.filter(
        (p) =>
          (p.transaction_reference || "").toLowerCase().includes(q) ||
          String(p.ride_id).includes(q)
      )
    : payments;

  const ongoingRides = rides.filter((r) =>
    ["requested", "searching", "driver_assigned", "in_progress"].includes(
      r.status
    )
  );
  const unpaidCompletedCount = Math.max(
    0,
    (stats?.rides.completed || 0) - (stats?.payments.successful_transactions || 0)
  );

  const vehicleEntries = Object.entries(stats?.rides.by_vehicle || {});
  const maxVehicleCount = Math.max(
    1,
    ...vehicleEntries.map(([, c]) => c)
  );

  /* Smooth area chart data derived from real payments (cumulative revenue trend) */
  const sortedPayments = [...payments].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
  const revPoints = sortedPayments.reduce<number[]>((acc, p) => {
    const prev = acc.length ? acc[acc.length - 1] : 0;
    acc.push(prev + p.amount);
    return acc;
  }, []);
  const chartSeries = revPoints.length >= 2 ? revPoints : [0, 0, stats?.payments.total_revenue || 0];
  const maxRev = Math.max(1, ...chartSeries);
  const svgW = 500;
  const svgH = 165;
  const coords = chartSeries.map((val, i) => {
    const x = (i / Math.max(1, chartSeries.length - 1)) * svgW;
    const y = svgH - (val / maxRev) * (svgH - 22) - 8;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${coords.join(" L ")}`;
  const areaPath = `${linePath} L ${svgW},${svgH} L 0,${svgH} Z`;

  return (
    <div className="admin-layout">
      {/* Left Sidebar (HerRides reference Image 8) */}
      <aside className="admin-sidebar">
        <div className="admin-brand">
          <span className="brand-icon">
            <Car size={18} />
          </span>
          <span>RideFlow</span>
        </div>

        <div className="admin-search">
          <Search size={15} />
          <input
            placeholder="Search..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <span className="admin-menu-label">Main Menu</span>
        <nav className="admin-nav-list">
          <button
            type="button"
            className={`admin-nav-item ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            <LayoutDashboard size={17} /> Dashboard
          </button>
          <button
            type="button"
            className={`admin-nav-item ${tab === "users" ? "active" : ""}`}
            onClick={() => setTab("users")}
          >
            <Users size={17} /> User Management
          </button>
          <button
            type="button"
            className={`admin-nav-item ${tab === "rides" ? "active" : ""}`}
            onClick={() => setTab("rides")}
          >
            <Car size={17} /> Rides
          </button>
          <button
            type="button"
            className={`admin-nav-item ${tab === "payments" ? "active" : ""}`}
            onClick={() => setTab("payments")}
          >
            <CreditCard size={17} /> Payments &amp; Revenue
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <div className="muted-note" style={{ padding: "0 8px" }}>
            Signed in as <strong>{adminUser?.full_name || "Admin"}</strong>
          </div>
          <button
            type="button"
            className="secondary-btn small-btn full-width"
            onClick={handleLogout}
          >
            <LogOut size={14} /> Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <strong style={{ fontSize: 16 }}>
              {tab === "overview"
                ? "Dashboard"
                : tab === "users"
                ? "User Management"
                : tab === "rides"
                ? "All Rides"
                : "Payments & Earnings"}
            </strong>
          </div>
          <button
            type="button"
            className="secondary-btn small-btn"
            onClick={loadAll}
            disabled={loading}
          >
            <RefreshCw size={14} /> {loading ? "Syncing..." : "Refresh"}
          </button>
        </header>

        <main className="admin-content">
          {error && <p className="alert alert-error">{error}</p>}

          {stats && tab === "overview" && (
            <>
              {/* 4 KPI cards with pastel icon badges */}
              <section className="stats-grid admin-stats">
                <div className="stat-card">
                  <div className="stat-top">
                    <span className="stat-label">Total Riders</span>
                    <span
                      className="stat-icon-badge"
                      style={{ background: "#fdf2f8", color: "#ec4899" }}
                    >
                      <Users size={17} />
                    </span>
                  </div>
                  <div className="stat-value-row">
                    <strong className="stat-value">
                      {stats.users.passengers}
                    </strong>
                    <span className="trend-chip">
                      {stats.users.total} total users
                    </span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span className="stat-label">Total Drivers</span>
                    <span
                      className="stat-icon-badge"
                      style={{ background: "#eff6ff", color: "#2563eb" }}
                    >
                      <Car size={17} />
                    </span>
                  </div>
                  <div className="stat-value-row">
                    <strong className="stat-value">
                      {stats.users.drivers}
                    </strong>
                    <span className="trend-chip">
                      {stats.users.online_drivers} online
                    </span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span className="stat-label">Total Rides</span>
                    <span
                      className="stat-icon-badge"
                      style={{ background: "#fef9c3", color: "#ca8a04" }}
                    >
                      <Zap size={17} />
                    </span>
                  </div>
                  <div className="stat-value-row">
                    <strong className="stat-value">{stats.rides.total}</strong>
                    <span className="trend-chip">
                      {stats.rides.completed} completed
                    </span>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-top">
                    <span className="stat-label">Total Revenue</span>
                    <span
                      className="stat-icon-badge"
                      style={{ background: "#ecfdf5", color: "#10b981" }}
                    >
                      <CreditCard size={17} />
                    </span>
                  </div>
                  <div className="stat-value-row">
                    <strong className="stat-value">
                      ₹{stats.payments.total_revenue.toFixed(0)}
                    </strong>
                    <span className="trend-chip">
                      {stats.payments.successful_transactions} paid
                    </span>
                  </div>
                </div>
              </section>

              {/* Charts Row */}
              <section className="charts-grid">
                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Revenue Trend</h2>
                      <p className="muted-note">
                        Cumulative verified payments received
                      </p>
                    </div>
                  </div>
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    style={{ width: "100%", height: 190 }}
                  >
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ec4899" stopOpacity="0.42" />
                        <stop offset="100%" stopColor="#ec4899" stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path d={areaPath} fill="url(#revGrad)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#ec4899"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <div>
                      <h2>Rides by Vehicle Category</h2>
                      <p className="muted-note">
                        Distribution across RideFlow tiers
                      </p>
                    </div>
                  </div>
                  {vehicleEntries.length === 0 ? (
                    <div className="empty-state" style={{ padding: 30 }}>
                      <p>No rides booked yet.</p>
                    </div>
                  ) : (
                    <div className="vbar-chart">
                      {vehicleEntries.map(([vehicle, count]) => (
                        <div key={vehicle} className="vbar-col">
                          <span className="vbar-val">{count}</span>
                          <div
                            className="vbar-fill"
                            style={{
                              height: `${Math.max(
                                10,
                                Math.round((count / maxVehicleCount) * 100)
                              )}%`,
                            }}
                          />
                          <span className="vbar-label">
                            {getVehicleLabel(vehicle).replace("RideFlow ", "")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Bottom 3-Column Row (Ongoing / Alerts / Quick Actions) */}
              <section className="admin-bottom-grid">
                <div className="panel">
                  <div className="panel-header">
                    <h2>Ongoing Rides</h2>
                    <button
                      type="button"
                      className="secondary-btn small-btn"
                      onClick={() => setTab("rides")}
                    >
                      View All
                    </button>
                  </div>

                  {ongoingRides.length === 0 ? (
                    <p className="muted-text">No active rides right now.</p>
                  ) : (
                    <div className="ongoing-list">
                      {ongoingRides.slice(0, 4).map((r) => (
                        <div key={r.id} className="ongoing-item">
                          <div className="ongoing-left">
                            <span className="ongoing-avatar">#{r.id}</span>
                            <div>
                              <div className="ongoing-title">
                                Passenger #{r.passenger_id}
                              </div>
                              <div className="ongoing-sub">
                                {r.pickup} → {r.destination}
                              </div>
                            </div>
                          </div>
                          <span className={`status-badge status-${r.status}`}>
                            {formatStatusLabel(r.status)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <h2>Emergency Alerts</h2>
                  </div>
                  {sosAlerts.filter((a) => a.status === "active").length > 0 ? (
                    <div className="ongoing-list">
                      {sosAlerts
                        .filter((a) => a.status === "active")
                        .slice(0, 3)
                        .map((alert) => (
                          <div
                            key={alert.id}
                            className="alert alert-error"
                            style={{ display: "flex", flexDirection: "column", gap: 8 }}
                          >
                            <div>
                              <AlertTriangle
                                size={14}
                                style={{ verticalAlign: "middle", marginRight: 5 }}
                              />
                              <strong>SOS Alert · Ride #{alert.ride_id}</strong>
                            </div>
                            <span style={{ fontSize: 12 }}>
                              {alert.reporter_name} ({alert.reporter_role}):{" "}
                              {alert.note}
                            </span>
                            <button
                              type="button"
                              className="danger-btn small-btn"
                              onClick={() => resolveAlert(alert.id)}
                              disabled={resolvingAlertId === alert.id}
                            >
                              {resolvingAlertId === alert.id
                                ? "Resolving..."
                                : "Resolve Alert"}
                            </button>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <div className="empty-state" style={{ padding: "24px 8px" }}>
                      <CheckCircle2 size={30} color="#10b981" />
                      <strong style={{ fontSize: 14 }}>No active SOS alerts</strong>
                      <span className="muted-note">
                        Emergency triggers from live rides appear here instantly.
                      </span>
                    </div>
                  )}
                </div>

                <div className="panel">
                  <div className="panel-header">
                    <h2>Quick Actions</h2>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div className="quick-action-tile amber">
                      <span>Active Rides in Progress</span>
                      <span className="qa-count">{ongoingRides.length}</span>
                    </div>
                    <div className="quick-action-tile peach">
                      <span>Pending Ride Payments</span>
                      <span className="qa-count">{unpaidCompletedCount}</span>
                    </div>
                    <div className="quick-action-tile blue">
                      <span>Online Drivers Now</span>
                      <span className="qa-count">
                        {stats.users.online_drivers}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="dark-btn full-width"
                      onClick={() => setTab("users")}
                    >
                      Manage Users &amp; Drivers
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === "users" && (
            <section className="panel">
              <h2>Registered Users</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Vehicle</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u) => (
                      <tr key={u.id}>
                        <td>#{u.id}</td>
                        <td>
                          <strong>{u.full_name}</strong>
                        </td>
                        <td>{u.email}</td>
                        <td>
                          <span className={`role-badge role-${u.role}`}>
                            {u.role}
                          </span>
                        </td>
                        <td>
                          {u.vehicle_type
                            ? getVehicleLabel(u.vehicle_type)
                            : "—"}
                        </td>
                        <td>
                          <span
                            className={`status-badge ${
                              u.is_active
                                ? "status-completed"
                                : "status-cancelled"
                            }`}
                          >
                            {u.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td>
                          {u.role !== "admin" ? (
                            <button
                              type="button"
                              className="secondary-btn small-btn"
                              onClick={() => toggleUserStatus(u)}
                              disabled={togglingId === u.id}
                            >
                              {u.is_active ? "Deactivate" : "Activate"}
                            </button>
                          ) : (
                            <span className="muted-note">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tab === "rides" && (
            <section className="panel">
              <h2>All Rides</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Passenger</th>
                      <th>Driver</th>
                      <th>Pickup</th>
                      <th>Destination</th>
                      <th>Vehicle</th>
                      <th>Fare</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRides.map((r) => (
                      <tr key={r.id}>
                        <td>#{r.id}</td>
                        <td>#{r.passenger_id}</td>
                        <td>{r.driver_id ? `#${r.driver_id}` : "—"}</td>
                        <td>{r.pickup}</td>
                        <td>{r.destination}</td>
                        <td>
                          {r.vehicle_type
                            ? getVehicleLabel(r.vehicle_type)
                            : "—"}
                        </td>
                        <td>
                          <strong>₹{r.fare.toFixed(2)}</strong>
                        </td>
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
            </section>
          )}

          {tab === "payments" && (
            <section className="panel">
              <h2>Payments Ledger</h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Ride</th>
                      <th>Passenger</th>
                      <th>Method</th>
                      <th>Amount</th>
                      <th>Reference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPayments.map((p) => (
                      <tr key={p.id}>
                        <td>#{p.id}</td>
                        <td>#{p.ride_id}</td>
                        <td>#{p.passenger_id}</td>
                        <td>{p.method.replace("mock_", "").toUpperCase()}</td>
                        <td>
                          <strong className="text-success">
                            ₹{p.amount.toFixed(2)}
                          </strong>
                        </td>
                        <td>{p.transaction_reference || "—"}</td>
                        <td>
                          <span className={`status-badge status-${p.status}`}>
                            {formatStatusLabel(p.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
