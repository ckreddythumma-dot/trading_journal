"use client";
import { useState } from "react";
export default function Login() {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState(""); const [mode, setMode] = useState<"login"|"forgot">("login");
  const [msg, setMsg] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    if (mode === "forgot") {
      await fetch("/api/auth/reset-request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
      setMsg("If that email exists, a reset link was sent."); return;
    }
    const r = await fetch("/api/auth/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    if (r.ok) window.location.href = "/"; else setErr((await r.json()).error ?? "Login failed");
  }
  return (
    <div className="wrap" style={{ maxWidth: 380, paddingTop: 60 }}>
      <div className="card">
        <h1 style={{ fontSize: 20, margin: "0 0 16px" }}>Trading Journal</h1>
        <form onSubmit={submit}>
          <div className="field"><label>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
          {mode === "login" && <div className="field"><label>Password</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div>}
          {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
          {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg}</p>}
          <button className="primary" style={{ width: "100%" }} type="submit">
            {mode === "login" ? "Log in" : "Send reset link"}</button>
        </form>
        <button className="link" onClick={() => { setMode(mode === "login" ? "forgot" : "login"); setErr(""); setMsg(""); }}>
          {mode === "login" ? "Forgot password?" : "Back to login"}</button>
      </div>
    </div>
  );
}
