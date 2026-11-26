"use client";

import { useCallback, useEffect, useState } from "react";

type SessionInfo = {
  id: string;
  title: string;
  totalRounds: number;
  active: boolean;
} | null;

type RoundInfo = { state: "waiting" } | { state: "finished" } | { state: "active"; round: number };

function getOrCreateParticipantId(): string {
  try {
    const existing = localStorage.getItem("jiv_participant_id");
    if (existing) return existing;
    const created = crypto.randomUUID().replace(/-/g, "");
    localStorage.setItem("jiv_participant_id", created);
    return created;
  } catch {
    return crypto.randomUUID().replace(/-/g, "");
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

async function subscribeToPush(participantId: string, name: string, email: string | null): Promise<void> {
  try {
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey || !("serviceWorker" in navigator) || !("PushManager" in window)) return;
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
      body: JSON.stringify({ participantId, name, email, subscription: subscription.toJSON() }),
    });
  } catch {
    // értesítés nélkül is működik a lap, csak a háttérbeli felugrás marad ki
  }
}

export default function AttendeeView() {
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [notifStep, setNotifStep] = useState<"pending" | "ask" | "done">("pending");

  const [session, setSession] = useState<SessionInfo>(null);
  const [roundInfo, setRoundInfo] = useState<RoundInfo>({ state: "waiting" });
  const [rounds, setRounds] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setParticipantId(getOrCreateParticipantId());
    try {
      setName(localStorage.getItem("jiv_name") ?? "");
      setEmail(localStorage.getItem("jiv_email"));
    } catch {
      // nincs tárolt adat, a névmezővel kérjük el
    }
  }, []);

  function continueWithTypedInfo() {
    const trimmedName = nameInput.trim();
    const trimmedEmail = emailInput.trim();
    if (!trimmedName || !trimmedEmail) return;
    try {
      localStorage.setItem("jiv_name", trimmedName);
      localStorage.setItem("jiv_email", trimmedEmail);
    } catch {}
    setName(trimmedName);
    setEmail(trimmedEmail);
  }

  useEffect(() => {
    if (!name || typeof Notification === "undefined") return;
    if (Notification.permission === "granted") {
      void subscribeToPush(participantId ?? "", name, email).then(() => setNotifStep("done"));
    } else if (Notification.permission === "denied") {
      setNotifStep("done");
    } else {
      setNotifStep("ask");
    }
  }, [name, email, participantId]);

  async function enableNotifications() {
    try {
      const result = await Notification.requestPermission();
      if (result === "granted") {
        await subscribeToPush(participantId ?? "", name, email);
      }
    } finally {
      setNotifStep("done");
    }
  }

  const refreshSession = useCallback(async () => {
    const res = await fetch("/api/session/active");
    if (!res.ok) return;
    const data = await res.json();
    setSession(data.session);
    setRoundInfo(data.roundInfo ?? { state: "waiting" });
    setLoaded(true);
  }, []);

  const refreshMyCheckIn = useCallback(
    async (sessionId: string) => {
      if (!participantId) return;
      const res = await fetch(`/api/checkin?sessionId=${encodeURIComponent(sessionId)}`, {
        headers: { "x-participant-id": participantId },
      });
      if (!res.ok) return;
      const data = await res.json();
      setRounds((data.checkIn?.rounds as Record<string, string>) ?? {});
    },
    [participantId]
  );

  useEffect(() => {
    if (!name) return;
    void refreshSession();
    const id = setInterval(refreshSession, 15000);
    return () => clearInterval(id);
  }, [name, refreshSession]);

  useEffect(() => {
    if (!session || !name) {
      setRounds({});
      return;
    }
    void refreshMyCheckIn(session.id);
    const id = setInterval(() => refreshMyCheckIn(session.id), 15000);
    return () => clearInterval(id);
  }, [session?.id, name, refreshMyCheckIn]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  if (!participantId) {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Betöltés…</main>;
  }

  if (!name || !email) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-extrabold text-cyan-800">Élő Jelenléti Ív</h1>
          <p className="mt-2 text-sm text-slate-500">
            Add meg a neved és e-mail címed — ez jelenik majd meg a jelenléti íven.
          </p>
          <div className="mt-4 flex flex-col gap-3 text-left">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              Neved
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Kovács Anna"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
                autoFocus
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
              E-mail címed
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="kovacs.anna@pelda.hu"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={continueWithTypedInfo}
            disabled={!nameInput.trim() || !emailInput.trim()}
            className="mt-4 w-full rounded-lg bg-cyan-700 px-4 py-3 text-base font-bold text-white hover:bg-cyan-800 disabled:opacity-50"
          >
            Mehet
          </button>
        </div>
      </main>
    );
  }

  if (notifStep === "ask") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="text-4xl">🔔</div>
          <h1 className="mt-2 text-lg font-extrabold text-slate-900">Engedélyezd az értesítéseket</h1>
          <p className="mt-2 text-sm text-slate-500">
            Erre azért van szükség, hogy a jelenlét-ellenőrzés felugorjon akkor is, ha épp a Teamsben vagy másik
            ablakban vagy — nem kell visszaváltanod erre a fülre. Ezt a böngésző mindig egyszer megkérdezi.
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

  if (!loaded || notifStep === "pending") {
    return <main className="flex min-h-screen items-center justify-center text-slate-500">Betöltés…</main>;
  }

  async function checkIn(round: number) {
    if (!session || !participantId || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-participant-id": participantId },
        body: JSON.stringify({ sessionId: session.id, round, name, email }),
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

  const showModal = roundInfo.state === "active" && !rounds[String(roundInfo.round)];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-xl">
        <h1 className="text-lg font-extrabold text-cyan-800">Élő Jelenléti Ív</h1>

        {!session ? (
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
            <p className="text-sm text-slate-500">{session.title}</p>
            <h2 className="mt-1 text-xl font-extrabold text-slate-900">Szia, {name}!</h2>

            {roundInfo.state === "waiting" && (
              <span className="mt-4 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
                ⏳ Várakozás
              </span>
            )}
            {roundInfo.state === "finished" && (
              <>
                <span className="mt-4 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                  ✓ Befejeződött
                </span>
                <p className="mt-2 text-sm text-slate-500">Köszönjük, ennyi volt a mai jelenlét-ellenőrzés.</p>
              </>
            )}
            {roundInfo.state === "active" && (
              <span className="mt-4 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                ● Élő
              </span>
            )}

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {Array.from({ length: session.totalRounds }, (_, i) => i + 1).map((r) => {
                const answered = Boolean(rounds[String(r)]);
                const isCurrent = roundInfo.state === "active" && roundInfo.round === r;
                const missed =
                  !answered && !isCurrent && (roundInfo.state === "finished" || (roundInfo.state === "active" && r < roundInfo.round));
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

      {showModal && roundInfo.state === "active" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-5">
          <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-2xl">
            <div className="text-4xl">⏰</div>
            <h2 className="mt-2 text-lg font-extrabold text-slate-900">Jelenlét-ellenőrzés</h2>
            <p className="mt-2 text-sm text-slate-500">Kattints, és jelezd, hogy itt vagy.</p>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void checkIn(roundInfo.round)}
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
