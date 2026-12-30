import { useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  Banknote,
  CheckCircle2,
  CreditCard,
  MapPin,
  Navigation,
  Smartphone,
  X,
} from "lucide-react";
import api from "../services/api";
import type { Payment, PaymentMethod, Ride } from "../types";

interface PaymentModalProps {
  ride: Ride;
  existingPayment?: Payment | null;
  onClose: () => void;
  onPaid: (payment: Payment) => void;
}

const METHODS: {
  id: PaymentMethod;
  label: string;
  desc: string;
  icon: typeof Smartphone;
}[] = [
  {
    id: "mock_upi",
    label: "Digital UPI",
    desc: "Instant simulated UPI payment",
    icon: Smartphone,
  },
  {
    id: "mock_card",
    label: "Credit / Debit Card",
    desc: "Mastercard / Visa (demo)",
    icon: CreditCard,
  },
  {
    id: "cash",
    label: "Cash on Payment",
    desc: "Pay cash directly to your driver",
    icon: Banknote,
  },
];

export default function PaymentModal({
  ride,
  existingPayment,
  onClose,
  onPaid,
}: PaymentModalProps) {
  const [method, setMethod] = useState<PaymentMethod>("mock_upi");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<Payment | null>(
    existingPayment || null
  );

  const handlePay = async () => {
    setProcessing(true);
    setError("");

    try {
      const response = await api.post<Payment>("/api/v1/payments/process", {
        ride_id: ride.id,
        method,
      });
      setReceipt(response.data);
      onPaid(response.data);
    } catch (err: any) {
      setError(
        err.response?.data?.detail ||
          "Payment processing failed. Please try again."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <button type="button" className="icon-btn" onClick={onClose}>
            <ArrowLeft size={17} />
          </button>
          <h2>{receipt ? "Payment Receipt" : "Payment System"}</h2>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        {/* Route summary box (Image 7) */}
        <div className="payment-route-box">
          <div className="payment-route-points">
            <div className="payment-route-point">
              <Navigation size={15} />
              <div>
                <small>Pick up</small>
                <strong>{ride.pickup_address}</strong>
              </div>
            </div>
            <div className="payment-route-point">
              <MapPin size={15} />
              <div>
                <small>Destination</small>
                <strong>{ride.destination_address}</strong>
              </div>
            </div>
          </div>
          <ArrowUpDown size={16} color="#64748b" />
        </div>

        {receipt ? (
          <div className="receipt-box">
            <CheckCircle2 size={46} className="success-icon" />
            <h3>Payment Successful</h3>
            <div className="receipt-amount">₹{receipt.amount.toFixed(2)}</div>

            <div className="receipt-details">
              <div>
                <span>Transaction Ref</span>
                <strong>{receipt.transaction_reference || "N/A"}</strong>
              </div>
              <div>
                <span>Method</span>
                <strong>
                  {receipt.method.replace("mock_", "").toUpperCase()}
                </strong>
              </div>
              <div>
                <span>Status</span>
                <strong className="text-success">
                  {receipt.status.toUpperCase()}
                </strong>
              </div>
              <div>
                <span>Date</span>
                <strong>
                  {new Date(receipt.created_at).toLocaleString()}
                </strong>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="primary-btn full-width"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            {/* Visual Golden Card Preview when Card selected (Image 9) */}
            {method === "mock_card" && (
              <div className="golden-card-preview">
                <div className="golden-card-top">
                  <span>RIDEFLOW CARD</span>
                  <span className="mc-dots">
                    <span />
                    <span />
                  </span>
                </div>
                <div className="golden-card-number">
                  4532 &bull;&bull;&bull;&bull; &bull;&bull;&bull;&bull; 8842
                </div>
                <div className="golden-card-bottom">
                  <span>DEMO CARDHOLDER</span>
                  <span>VALID 06/30</span>
                </div>
              </div>
            )}

            <div className="payment-methods">
              {METHODS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`payment-method-card ${
                      method === item.id ? "selected" : ""
                    }`}
                    onClick={() => setMethod(item.id)}
                  >
                    <div className="payment-method-left">
                      <Icon size={20} />
                      <div>
                        <strong>{item.label}</strong>
                        <span>{item.desc}</span>
                      </div>
                    </div>
                    <span className="radio-dot" />
                  </button>
                );
              })}
            </div>

            <div className="payment-summary">
              <span>Total Amount</span>
              <strong>₹{ride.estimated_fare.toFixed(2)}</strong>
            </div>

            <p className="muted-note" style={{ textAlign: "center" }}>
              Simulated payment gateway for safe end-to-end testing.
            </p>

            {error && <p className="alert alert-error">{error}</p>}

            <button
              type="button"
              className={
                method === "mock_card"
                  ? "yellow-btn full-width"
                  : "primary-btn full-width"
              }
              onClick={handlePay}
              disabled={processing}
            >
              {processing
                ? "Processing Payment..."
                : `Pay Now · ₹${ride.estimated_fare.toFixed(2)}`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
