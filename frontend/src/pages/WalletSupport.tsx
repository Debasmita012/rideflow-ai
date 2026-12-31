import { useEffect, useState } from "react";
import { Gift, MessageCircle, Send, WalletCards } from "lucide-react";
import api from "../services/api";
import Navbar from "../components/Navbar";

type WalletData = { balance: number; loyalty_points: number; transactions: { amount: number; points: number; description: string; created_at: string }[] };

export default function WalletSupport() {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [promo, setPromo] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [message, setMessage] = useState("");
  const load = async () => { const response = await api.get<WalletData>("/api/v1/features/wallet"); setWallet(response.data); };
  useEffect(() => { load().catch(() => setMessage("Could not load wallet.")); }, []);
  const redeem = async () => { try { const response = await api.post("/api/v1/features/wallet/promo", { code: promo }); setMessage(response.data.message); setPromo(""); await load(); } catch (error: any) { setMessage(error.response?.data?.detail || "Promo could not be applied."); } };
  const ask = async () => { if (!question.trim()) return; try { const response = await api.post<{ answer: string }>("/api/v1/features/support", { question }); setAnswer(response.data.answer); } catch { setAnswer("I could not verify that request. Please open My Rides and include a ride number."); } };
  return <div className="page-shell"><Navbar /><main className="content-shell"><div className="page-heading"><div><span className="eyebrow">PASSENGER BENEFITS</span><h1>Wallet &amp; support</h1><p className="muted-note">Credits, rewards, and answers grounded in your RideFlow account.</p></div></div><div className="feature-grid"><section className="panel"><WalletCards size={22} /><h2>RideFlow Wallet</h2><div className="wallet-balance">₹{wallet?.balance.toFixed(2) ?? "0.00"}</div><p>{wallet?.loyalty_points ?? 0} loyalty points</p><div className="form-field"><label htmlFor="promo">Promo code</label><div className="input-with-action"><input id="promo" value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="WELCOME10" /><button className="primary-btn" onClick={redeem}><Gift size={15} /> Apply</button></div></div>{message && <p className="alert alert-info">{message}</p>}</section><section className="panel"><MessageCircle size={22} /><h2>Verified ride assistant</h2><p className="muted-note">Ask about booking, payments, cancellation, SOS, or rewards.</p><div className="form-field"><label htmlFor="support-question">Question</label><textarea id="support-question" rows={4} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="How do I pay after my ride?" /></div><button className="dark-btn" onClick={ask}><Send size={15} /> Ask RideFlow</button>{answer && <div className="support-answer">{answer}</div>}</section></div><section className="panel"><h2>Recent wallet activity</h2>{wallet?.transactions.length ? wallet.transactions.map((item, index) => <div className="meta-row" key={`${item.description}-${index}`}><span>{item.description}</span><strong>+₹{item.amount.toFixed(2)} · {item.points} pts</strong></div>) : <p className="muted-note">Promo and ride rewards will appear here.</p>}</section></main></div>;
}
