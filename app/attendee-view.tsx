"use client";

import { useCallback, useEffect, useState } from "react";

type ActiveSession = {
  id: string;
  title: string;
  intervalMinutes: number;
  totalRounds: number;
  active: boolean;
  startedAt: string | null;
};

type RoundInfo =
  | { state: "waiting" }
  | { state: "finished" }
  | { state: "active"; round: number; msLeft: number };

function computeRoundInfo(session: ActiveSession | null): RoundInfo {
  if (!session || !session.startedAt) return { state: "waiting" };
  const startedMs = new Date(session.startedAt).getTime();
  const elapsedMin = (Date.now() - startedMs) / 60000;
  const rawRound = Math.floor(elapsedMin / session.intervalMinutes) + 1;
  if (rawRound > session.totalRounds) return { state: "finished" };
  const msIntoRound = (elapsedMin % session.intervalMinutes) * 60000;
  const msLeft = session.intervalMinutes * 60000 - msIntoRound;
  return { state: "active", round: rawRound, msLeft };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

async function subscribeToPush(name: string): Promise<boolean> {
  try {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return false;
    const registration = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      });
    }
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, subscription: subscription.toJSON() }),
    });
    return true;
  } catch {
    return false;
  }
}

export default function AttendeeView({ name }: { name: string }) {
  const [notifStep, setNotifStep] = useState<"checking" | "ask" | "done">("checking");
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [rounds, setRounds] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (typeof Notification === "undefined") {
      setNotifStep("done");
      return;
    }
    if (Notification.permission === "granted") {
      void subscribeToPush(name).then(() => setNotifStep("done"));
    } else if (Notification.permission === "denied") {
      setNotifStep("done");
    } else {
      setNotifStep("ask");
    }
  }, [name]);

  async function enableNotifications() {
    try {
      const result = await Notification.requestPermission();
      if (result === "granted") {
        await subscribeToPush(name);
      }
    } finally {
      setNotifStep("done");
    }
  }

  const refreshSession = useCallback(async () => {
    const res = await fetch("/api/session/active");
    if (!res.ok) return;
    const data = await res.json();
    setActiveSession(data.session);
    setLoaded(true);
  }, []);

  const refreshMyCheckIn = useCallback(async (sessionId: string) => {
    const res = await fetch(`/api/checkin?sessionId=${encodeURIComponent(sessionId)}`);
    if (!res.ok) return;
    const data = await res.json();
    setRounds((data.checkIn?.rounds as Record<string, string>) ?? {});
  }, []);

  useEffect(() => {
    void refreshSession();
    const id = setInterval(refreshSession, 10000);
    return () => clearInterval(id);
  }, [refreshSession]);

  useEffect(() => {
    if (!activeSession) {
      setRounds({});
      return;
    }
    void refreshMyCheckIn(activeSession.id);
    const id = setInterval(() => refreshMyCheckIn(activeSession.id), 10000);
    return () => clearInterval(id);
  }, [activeSession?.id, refreshMyCheckIn]);

  const [, forceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  if (notifStep === "checking" || !loaded) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Betöltés…</main>;
  }

  if (notifStep === "ask") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl">🔔</div>
          <h1 className="mt-2 text-lg font-extrabold text-slate-900">Engedélyezd az értesítéseket</h1>
          <p className="mt-2 text-sm text-slate-500">
            Erre azért van szükség, hogy a jelenlét-ellenőrzés felugorjon akkor is, ha épp a Teamsben vagy másik
            ablakban vagy — nem kell visszaváltanod erre a fülre. Ezt a böngésző mindig egyszer megkérdezi, ez minden
            weboldalnál így működik.
          </p>
          <button
            type="button"
            onClick={() => void enableNotifications()}
            className="mt-6 w-full rounded-lg bg-cyan-700 px-4 py-3 text-base font-bold text-white hover:bg-cyan-800"
          >
            Engedélyezem az értesítéseket
          </button>
        </div>
      </main>
    );
  }

  const info = computeRoundInfo(activeSession);

  async function checkIn(round: number) {
    if (!activeSession || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: activeSession.id, round }),
      });
      if (res.ok) {
        const data = await res.json();
        setRounds((data.checkIn?.rounds as Record<string, string>) ?? {});
        setToast("Rögzítve — jó munkát!");
      } else {
        setToast("Nem sikerült rögzíteni, próbáld újra.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const showModal = info.state === "active" && !rounds[String(info.round)];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <h1 className="text-lg font-extrabold text-cyan-800">Élő Jelenléti Ív</h1>

        {!activeSession ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <span className="inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
              ⏳ Várakozás
            </span>
            <h2 className="mt-4 text-xl font-extrabold text-slate-900">Szia, {name}!</h2>
            <p className="mt-2 text-sm text-slate-500">
              Az előadó még nem indította el a jelenlét-ellenőrzést. Hagyd nyitva ezt az oldalt.
            </p>
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <p className="text-sm text-slate-500">{activeSession.title}</p>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900">Szia, {name}!</h2>

            {info.state === "finished" ? (
              <>
                <span className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                  ✓ Befejeződött
                </span>
                <p className="mt-2 text-sm text-slate-500">Köszönjük, ennyi volt a mai jelenlét-ellenőrzés.</p>
              </>
            ) : info.state === "active" ? (
              <>
                <span className="mt-4 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  ● Élő — {info.round}. kör
                </span>
                <p className="mt-2 text-sm text-slate-500">
                  Következő ellenőrzés kb. <span className="font-mono">{Math.ceil(info.msLeft / 60000)}</span> perc múlva.
                </p>
              </>
            ) : null}

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {Array.from({ length: activeSession.totalRounds }, (_, i) => i + 1).map((r) => {
                const answered = Boolean(rounds[String(r)]);
                const isCurrent = info.state === "active" && info.round === r;
                const missed = !answered && !isCurrent && (info.state === "finished" || (info.state === "active" && r < info.round));
                const cls = answered
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                  : isCurrent
                    ? "border-cyan-600 text-cyan-700"
                    : missed
                      ? "border-rose-400 bg-rose-50 text-rose-600"
                      : "border-slate-300 text-slate-400";
                return (
                  <div key={r} className={`flex h-9 w-9 items-center justify-center rounded-full border-2 font-mono text-sm font-bold ${cls}`}>
                    {r}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {showModal && info.state === "active" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-2xl">
            <div className="text-4xl">⏰</div>
            <h2 className="mt-2 text-lg font-extrabold text-slate-900">Jelenlét-ellenőrzés</h2>
            <p className="mt-2 text-sm text-slate-500">{info.round}. kör — kattints, és jelezd, hogy itt vagy.</p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void checkIn(info.round)}
              className="mt-6 w-full rounded-lg bg-cyan-700 px-4 py-3 text-base font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
            >
              Itt vagyok ✓
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}
    </main>
  );
}
