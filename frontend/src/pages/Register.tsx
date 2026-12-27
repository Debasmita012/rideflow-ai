
import { useState } from "react";
import api from "../services/api";

type VehicleType = "go" | "comfort" | "xl" | "premium";

export default function Register() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "passenger",
    vehicle_type: "" as VehicleType | "",
  });

  const [message, setMessage] = useState("");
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

    if (form.role === "driver" && !form.vehicle_type) {
      setMessage("Please select your vehicle category.");
      setLoading(false);
      return;
    }

    const payload = {
      full_name: form.full_name,
      email: form.email,
      password: form.password,
      role: form.role,
      ...(form.role === "driver"
        ? { vehicle_type: form.vehicle_type }
        : {}),
    };

    try {
      await api.post("/api/v1/auth/register", payload);
      setMessage("Registration successful. You can now log in.");

      setForm({
        full_name: "",
        email: "",
        password: "",
        role: "passenger",
        vehicle_type: "",
      });
    } catch (error: any) {
      setMessage(
        error.response?.data?.detail || "Registration failed"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Join RideFlow AI</h1>
        <p>Create your account</p>

        <input
          name="full_name"
          placeholder="Full Name"
          value={form.full_name}
          onChange={handleChange}
          required
        />

        <input
          name="email"
          type="email"
          placeholder="Email Address"
          value={form.email}
          onChange={handleChange}
          required
        />

        <input
          name="password"
          type="password"
          placeholder="Password"
          value={form.password}
          onChange={handleChange}
          minLength={8}
          required
        />

        <label>Account type</label>
        <select
          name="role"
          value={form.role}
          onChange={handleChange}
        >
          <option value="passenger">Passenger</option>
          <option value="driver">Driver</option>
        </select>

        {form.role === "driver" && (
          <>
            <label>Your vehicle category</label>
            <select
              name="vehicle_type"
              value={form.vehicle_type}
              onChange={handleChange}
              required
            >
              <option value="">Select your vehicle</option>
              <option value="go">RideFlow Go – 4 seats</option>
              <option value="comfort">RideFlow Comfort – 4 seats</option>
              <option value="xl">RideFlow XL – 6 seats</option>
              <option value="premium">RideFlow Premium – 4 seats</option>
            </select>
          </>
        )}

        <button type="submit" disabled={loading}>
          {loading ? "Creating account..." : "Register"}
        </button>

        {message && <p>{message}</p>}
      </form>
    </div>
  );
}
