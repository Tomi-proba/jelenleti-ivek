"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { computeRoundInfo } from "@/lib/round-schedule";

type Session = {
  id: string;
  title: string;
  totalRounds: number;
  intervalMode: "fixed" | "random";
  intervalMinutes: number | null;
  minIntervalMinutes: number | null;
  maxIntervalMinutes: number | null;
  roundTimestamps: string[] | null;
  active: boolean;
  startedAt: string | null;
  createdAt: string;
};

type CheckIn = {
  id: string;
  name: string;
  email: string | null;
  rounds: Record<string, string>;
};

export default function AdminView() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"fixed" | "random">("fixed");
  const [fixedMinutes, setFixedMinutes] = useState(20);
  const [minMinutes, setMinMinutes] = useState(10);
  const [maxMinutes, setMaxMinutes] = useState(30);
  const [rounds, setRounds] = useState(6);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshSessions = useCallback(async () => {
    const res = await fetch("/api/admin/sessions");
    if (!res.ok) return;
    const data = await res.json();
    setSessions(data.sessions ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void refreshSessions();
    const id = setInterval(refreshSessions, 8000);
    return () => clearInterval(id);
  }, [refreshSessions]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(id);
  }, [toast]);

  const active = sessions.find((s) => s.active) ?? null;

  const refreshCheckIns = useCallback(async (sessionId: string) => {
    const res = await fetch(`/api/admin/sessions/${sessionId}/checkins`);
    if (!res.ok) return;
    const data = await res.json();
    setCheckIns(data.checkIns ?? []);
  }, []);

  useEffect(() => {
    if (!active) {
      setCheckIns([]);
      return;
    }
    void refreshCheckIns(active.id);
    const id = setInterval(() => refreshCheckIns(active.id), 5000);
    return () => clearInterval(id);
  }, [active?.id, refreshCheckIns]);

  async function startSession() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      const body =
        mode === "fixed"
          ? { title: title.trim(), totalRounds: rounds, intervalMode: "fixed", intervalMinutes: fixedMinutes }
          : {
              title: title.trim(),
              totalRounds: rounds,
              intervalMode: "random",
              minIntervalMinutes: minMinutes,
              maxIntervalMinutes: maxMinutes,
            };
      const res = await fetch("/api/admin/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setTitle("");
        await refreshSessions();
      }
    } finally {
      setBusy(false);
    }
  }

  async function stopSession(id: string) {
    setBusy(true);
    try {
      await fetch(`/api/admin/sessions/${id}/stop`, { method: "POST" });
      await refreshSessions();
    } finally {
      setBusy(false);
    }
  }

  async function uploadTeamsCsv(sessionId: string, file: File) {
    const csvText = await file.text();
    const res = await fetch(`/api/admin/sessions/${sessionId}/teams-attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setToast(`Teams jelenléti lista importálva: ${data.imported} résztvevő.`);
    } else {
      setToast(data.error ?? "Nem sikerült beolvasni a Teams-exportot.");
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  if (!loaded) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Betöltés…</main>;
  }

  const totalRoundsForActive = active?.totalRounds ?? 0;
  const roundCounts = Array.from({ length: totalRoundsForActive }, (_, i) =>
    checkIns.filter((c) => c.rounds[String(i + 1)]).length
  );
  const currentRoundInfo = active ? computeRoundInfo(active.roundTimestamps) : { state: "waiting" as const };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-lg font-extrabold text-cyan-800">Élő Jelenléti Ív — Admin</h1>
          <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-700">⚙ Admin nézet</span>
        </div>

        {!active ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Munkamenet beállítása</h2>
            <p className="mt-1 text-sm text-slate-500">
              Állítsd be az időzítést, majd indítsd el — ettől kezdve minden bejelentkezett résztvevőnél felugrik a
              jelenlét-ellenőrzés. A résztvevők nem látják, milyen gyakran jön az ellenőrzés.
            </p>

            <label className="mt-4 flex flex-col gap-1 text-sm font-semibold text-slate-600">
              Előadás / webinárium neve
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="pl. Adatbázisok webinárium"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>

            <div className="mt-4 flex gap-4 text-sm font-semibold text-slate-600">
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === "fixed"} onChange={() => setMode("fixed")} />
                Fix időköz
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" checked={mode === "random"} onChange={() => setMode("random")} />
                Véletlenszerű időköz
              </label>
            </div>

            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {mode === "fixed" ? (
                <label className="flex flex-col gap-1 text-sm font-semibold text-slate-600">
                  Gyakoriság (perc)
                  <input
                    type="number"
                    min={1}
                    value={fixedMinutes}
                    onChange={(e) => setFixedMinutes(Number(e.target.value) || 1)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                  />
                </label>
              ) : (
                <>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-slate-600">
                    Min. perc
                    <input
                      type="number"
                      min={1}
                      value={minMinutes}
                      onChange={(e) => setMinMinutes(Number(e.target.value) || 1)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-semibold text-slate-600">
                    Max. perc
                    <input
                      type="number"
                      min={1}
                      value={maxMinutes}
                      onChange={(e) => setMaxMinutes(Number(e.target.value) || 1)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                    />
                  </label>
                </>
              )}
              <label className="flex flex-col gap-1 text-sm font-semibold text-slate-600">
                Körök száma
                <input
                  type="number"
                  min={1}
                  value={rounds}
                  onChange={(e) => setRounds(Number(e.target.value) || 1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={busy || !title.trim()}
              onClick={() => void startSession()}
              className="mt-5 w-full rounded-lg bg-cyan-700 px-4 py-3 text-sm font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
            >
              Munkamenet indítása
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">{active.title}</h2>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">● Élő</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Indítva: {active.startedAt ? new Date(active.startedAt).toLocaleTimeString("hu-HU") : "—"} —{" "}
              {active.intervalMode === "fixed"
                ? `${active.intervalMinutes} percenként`
                : `${active.minIntervalMinutes}–${active.maxIntervalMinutes} perc közötti véletlenszerű időköz`}
              , {active.totalRounds} kör.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] font-bold uppercase text-slate-400">Jelentkezett</div>
                <div className="font-mono text-xl font-bold text-slate-900">{checkIns.length} fő</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] font-bold uppercase text-slate-400">Körök</div>
                <div className="font-mono text-xl font-bold text-slate-900">{active.totalRounds}</div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="text-[11px] font-bold uppercase text-slate-400">Jelenlegi állapot</div>
                <div className="font-mono text-sm font-bold text-slate-900">
                  {currentRoundInfo.state === "active"
                    ? `${currentRoundInfo.round}. kör`
                    : currentRoundInfo.state === "finished"
                      ? "Befejeződött"
                      : "Várakozás"}
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left">Név</th>
                    {Array.from({ length: active.totalRounds }, (_, i) => (
                      <th key={i} className="px-3 py-2 text-center">
                        {i + 1}. kör
                        <br />({roundCounts[i] ?? 0} fő)
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {checkIns.length === 0 ? (
                    <tr>
                      <td colSpan={active.totalRounds + 1} className="px-3 py-6 text-center text-slate-400">
                        Még senki nem jelentkezett.
                      </td>
                    </tr>
                  ) : (
                    checkIns.map((c) => (
                      <tr key={c.id} className="border-t border-slate-100">
                        <td className="px-3 py-2 font-semibold text-slate-800">{c.name}</td>
                        {Array.from({ length: active.totalRounds }, (_, i) => (
                          <td key={i} className="px-3 py-2 text-center">
                            {c.rounds[String(i + 1)] ? (
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-600">
                                ✓
                              </span>
                            ) : (
                              <span className="text-slate-300">–</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href={`/api/admin/sessions/${active.id}/export`}
                className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-bold text-white hover:bg-cyan-800"
              >
                ⬇ Excel export
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => void stopSession(active.id)}
                className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
              >
                Munkamenet leállítása
              </button>
              <label className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                ⬆ Teams jelenléti lista feltöltése (CSV)
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadTeamsCsv(active.id, file);
                  }}
                />
              </label>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              A Teams hívás résztvevői panelén a "⋯" menüben van a "Jelenléti lista letöltése" gomb — az onnan kapott
              CSV-t töltsd fel ide, és az export a valódi Teams-belépési idővel is kiegészül.
            </p>
          </div>
        )}

        {sessions.filter((s) => !s.active).length > 0 && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-700">Korábbi munkamenetek</h3>
            <ul className="mt-3 divide-y divide-slate-100">
              {sessions
                .filter((s) => !s.active)
                .map((s) => (
                  <li key={s.id} className="flex items-center justify-between py-2 text-sm">
                    <span className="text-slate-700">
                      {s.title} <span className="text-slate-400">— {new Date(s.createdAt).toLocaleDateString("hu-HU")}</span>
                    </span>
                    <a href={`/api/admin/sessions/${s.id}/export`} className="font-semibold text-cyan-700 hover:underline">
                      Excel export
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </main>
  );
}
