import { Link, useLocation, useNavigate } from "react-router-dom";
import { Car, LogOut } from "lucide-react";
import { useAuthStore } from "../store/authStore";
import { getRoleHomePath } from "../types";

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const isActive = (path: string) =>
    location.pathname === path ? "nav-link active" : "nav-link";

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .map((n) => n[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  return (
    <header className="navbar-wrapper">
      <nav className="navbar">
        <div className="navbar-left">
          <Link to={user ? getRoleHomePath(user.role) : "/"} className="brand">
            <span className="brand-icon">
              <Car size={19} />
            </span>
            <span>RideFlow AI</span>
          </Link>

          {user && (
            <div className="nav-greeting">
              <span className="nav-avatar">{initials}</span>
              <span>Hello, {user.full_name.split(" ")[0]}</span>
            </div>
          )}
        </div>

        <div className="nav-links">
          {!user && (
            <>
              <Link className={isActive("/login")} to="/login">
                Login
              </Link>
              <Link className="nav-cta" to="/register">
                Get Started
              </Link>
            </>
          )}

          {user?.role === "passenger" && (
            <>
              <Link className={isActive("/booking")} to="/booking">
                Book Ride
              </Link>
              <Link className={isActive("/history")} to="/history">
                My Rides
              </Link>
              <Link className={isActive("/wallet")} to="/wallet">
                Wallet &amp; Help
              </Link>
            </>
          )}

          {user?.role === "driver" && (
            <Link className={isActive("/driver")} to="/driver">
              Driver Hub
            </Link>
          )}

          {user?.role === "admin" && (
            <Link className={isActive("/admin")} to="/admin">
              Admin Console
            </Link>
          )}

          {user && (
            <button
              type="button"
              className="logout-btn"
              onClick={handleLogout}
              title="Logout"
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
