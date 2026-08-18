"use client";
import { useEffect, useState } from "react";
import Nav from "./components/Nav";
import PositionCard, { Position } from "./components/PositionCard";
export default function Home() {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true);
    const r = await fetch("/api/positions");
    if (r.status === 401) { window.location.href = "/login"; return; }
    setPositions((await r.json()).positions); setLoading(false);
  }
  useEffect(() => { load(); }, []);
  const groups = positions.reduce<Record<string, Position[]>>((acc, p) => {
    (acc[p.entryDate] ??= []).push(p); return acc; }, {});
  return (
    <div className="wrap">
      <Nav active="log" />
      {loading ? <p style={{ color: "var(--muted)" }}>Loading…</p>
        : positions.length === 0 ? <div className="card"><p style={{ color: "var(--muted)", margin: 0 }}>No trades yet. Tap <b>Add</b> to log your first position.</p></div>
        : Object.keys(groups).map(date => (
          <div key={date} style={{ marginBottom: 18 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: ".05em", margin: "0 0 8px 4px" }}>{date}</div>
            {groups[date].map(p => <PositionCard key={p.id} p={p} onChange={load} />)}
          </div>
        ))}
    </div>
  );
}
