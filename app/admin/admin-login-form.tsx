"use client";

import { useState } from "react";

export default function AdminLoginForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.reload();
      } else {
        setError("Hibás jelszó.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-lg font-extrabold text-cyan-800">Élő Jelenléti Ív</h1>
        <p className="mt-2 text-sm text-slate-500">Admin belépés</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="Admin jelszó"
          className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          autoFocus
        />
        {error && <p className="mt-2 text-sm font-semibold text-rose-600">{error}</p>}
        <button
          type="button"
          onClick={submit}
          disabled={busy || !password}
          className="mt-4 w-full rounded-lg bg-cyan-700 px-4 py-3 text-base font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
        >
          Belépés
        </button>
      </div>
    </main>
  );
}
