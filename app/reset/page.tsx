"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState(""); const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    const r = await fetch("/api/auth/reset-confirm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) });
    if (r.ok) { setMsg("Password updated. You can log in now."); } else setErr((await r.json()).error ?? "Failed");
  }
  return (
    <div className="card">
      <h1 style={{ fontSize: 20, margin: "0 0 16px" }}>Set a new password</h1>
      <form onSubmit={submit}>
        <div className="field"><label>New password (min 8 chars)</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} /></div>
        {err && <p className="neg" style={{ fontSize: 13 }}>{err}</p>}
        {msg && <p style={{ fontSize: 13, color: "var(--profit)" }}>{msg} <a href="/login">Log in</a></p>}
        <button className="primary" style={{ width: "100%" }} type="submit">Update password</button>
      </form>
    </div>
  );
}

export default function Reset() {
  return (
    <div className="wrap" style={{ maxWidth: 380, paddingTop: 60 }}>
      <Suspense fallback={<div className="card">Loading…</div>}>
        <ResetForm />
      </Suspense>
    </div>
  );
}
