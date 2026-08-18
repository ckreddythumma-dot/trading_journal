"use client";
import { useEffect, useState } from "react";
import Nav from "../components/Nav";
const LABELS: Record<string, string> = {
  brokerageDeliveryFrac: "Brokerage delivery (fraction)", brokerageIntradayFrac: "Brokerage intraday (fraction)",
  brokerageIntradayCapPaise: "Brokerage intraday cap (paise)", sttDeliveryFrac: "STT delivery (both legs)",
  sttIntradaySellFrac: "STT intraday (sell)", exchDeliveryFrac: "Exchange txn delivery", exchIntradayFrac: "Exchange txn intraday",
  sebiFrac: "SEBI charges", stampDeliveryFrac: "Stamp duty delivery (buy)", stampIntradayFrac: "Stamp duty intraday (buy)",
  gstFrac: "GST", dpDeliverySellPaise: "DP charge delivery sell (paise)",
};
export default function Settings() {
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  const [pw, setPw] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/settings").then(r => { if (r.status === 401) { window.location.href = "/login"; return null; } return r.json(); }).then(d => { if (d) setRates(d.rates); }); }, []);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    const body: { rates?: Record<string, number>; newPassword?: string } = { rates: rates! };
    if (pw) body.newPassword = pw;
    const r = await fetch("/api/settings", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setMsg(r.ok ? "Saved." : "Save failed."); setPw("");
  }
  if (!rates) return <div className="wrap"><Nav active="settings" /><p style={{ color: "var(--muted)" }}>Loading…</p></div>;
  return (
    <div className="wrap"><Nav active="settings" />
      <div className="card"><h2 style={{ marginTop: 0 }}>Groww charge rates</h2>
        <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 0 }}>Fractions are of turnover (0.001 = 0.1%). Defaults match Groww equity; edit if Groww revises them.</p>
        <form onSubmit={save}>
          {Object.keys(LABELS).map(k => (
            <div className="field" key={k}><label>{LABELS[k]}</label>
              <input type="number" step="any" value={rates[k]} onChange={e => setRates({ ...rates, [k]: Number(e.target.value) })} /></div>
          ))}
          <h2>Change password</h2>
          <div className="field"><label>New password (min 8, blank = keep current)</label>
            <input type="password" value={pw} onChange={e => setPw(e.target.value)} minLength={8} /></div>
          {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">Save settings</button>
        </form>
      </div>
    </div>
  );
}
