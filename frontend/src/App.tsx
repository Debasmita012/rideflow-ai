
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import "./App.css";

function Home() {
  return (
    <main className="home">
      <nav>
        <h2>RideFlow AI</h2>
        <div>
          <Link to="/login">Login</Link>
          <Link to="/register">Get Started</Link>
        </div>
      </nav>

      <section className="hero">
        <span className="tag">SMART MOBILITY PLATFORM</span>

        <h1>
          Your journey.
          <br />
          <span>Smarter and faster.</span>
        </h1>

        <p>
          Connect with nearby drivers, track your rides
          in real time and experience intelligent mobility.
        </p>

        <Link className="primary-btn" to="/register">
          Get Started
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
      </Routes>
    </BrowserRouter>
  );
}
