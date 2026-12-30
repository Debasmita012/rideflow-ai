import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useAuthStore } from "../store/authStore";
import { VEHICLE_OPTIONS, type VehicleType } from "../types";

export default function Register() {
  const navigate = useNavigate();
  const register = useAuthStore((state) => state.register);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "passenger" as "passenger" | "driver",
    vehicle_type: "" as VehicleType | "",
  });

  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
      ...(name === "role" && value === "passenger"
        ? { vehicle_type: "" }
        : {}),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");
    setIsError(false);

    if (form.role === "driver" && !form.vehicle_type) {
      setMessage("Please select your vehicle category.");
      setIsError(true);
      setLoading(false);
      return;
    }

    const payload = {
      full_name: form.full_name.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
      ...(form.role === "driver" && form.vehicle_type
        ? { vehicle_type: form.vehicle_type }
        : {}),
    };

    try {
      await register(payload);
      setMessage("Registration successful! Redirecting to login...");
      setIsError(false);

      setTimeout(() => navigate("/login"), 1200);
    } catch (error: any) {
      setMessage(
        error.response?.data?.detail || "Registration failed"
      );
      setIsError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-shell">
      <Navbar />
      <div className="auth-container">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h1>Join RideFlow AI</h1>
          <p>Create a passenger or driver account</p>

          <div className="form-field">
            <label htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              name="full_name"
              placeholder="Your full name"
              value={form.full_name}
              onChange={handleChange}
              minLength={2}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
              name="email"
              type="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              name="password"
              type="password"
              placeholder="Minimum 8 characters"
              value={form.password}
              onChange={handleChange}
              minLength={8}
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="reg-role">Account type</label>
            <select
              id="reg-role"
              name="role"
              value={form.role}
              onChange={handleChange}
            >
              <option value="passenger">Passenger — Book rides</option>
              <option value="driver">Driver — Accept &amp; drive rides</option>
            </select>
          </div>

          {form.role === "driver" && (
            <div className="form-field">
              <label htmlFor="reg-vehicle">Your vehicle category</label>
              <select
                id="reg-vehicle"
                name="vehicle_type"
                value={form.vehicle_type}
                onChange={handleChange}
                required
              >
                <option value="">Select your vehicle</option>
                {VEHICLE_OPTIONS.map((v) => (
                  <option key={v.type} value={v.type}>
                    {v.icon} {v.name} — {v.seats} seats
                  </option>
                ))}
              </select>
            </div>
          )}

          <button type="submit" disabled={loading}>
            {loading ? "Creating account..." : "Create Account"}
          </button>

          {message && (
            <p className={`alert ${isError ? "alert-error" : "alert-success"}`}>
              {message}
            </p>
          )}

          <p className="auth-footer">
            Already have an account?{" "}
            <Link to="/login" className="text-link">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
