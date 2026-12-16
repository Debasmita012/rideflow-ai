import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Booking from "./pages/Booking";
import "./App.css";

function Home() {
  return (
    <main className="home">
      <nav>
        <h2>RideFlow AI</h2>
        <div>
          <Link to="/login">Login</Link>
          <Link to="/register">Register</Link>
          <Link to="/booking">Book a Ride</Link>
        </div>
      </nav>

      <section className="hero">
        <h1>Your journey.<br/><span>Smarter and faster.</span></h1>
        <p>Book rides, estimate fares and experience smarter mobility.</p>
        <Link className="primary-btn" to="/booking">
          Book Your Ride
        </Link>
      </section>
    </main>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/booking" element={<Booking />} />
      </Routes>
    </BrowserRouter>
  );
}