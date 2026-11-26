self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }

  const title = data.title || "Jelenlét-ellenőrzés";
  const options = {
    body: data.body || "Kattints, és jelezd, hogy itt vagy.",
    tag: "jiv-checkin",
    requireInteraction: true,
    data: {
      sessionId: data.sessionId,
      round: data.round,
      participantId: data.participantId,
      name: data.name,
      email: data.email,
    },
    actions: [{ action: "checkin", title: "Itt vagyok ✓" }],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  const { sessionId, round, participantId, name, email } = event.notification.data || {};
  event.notification.close();

  if (event.action === "checkin" && sessionId && round && participantId && name) {
    event.waitUntil(
      fetch("/api/checkin", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "x-participant-id": participantId },
        body: JSON.stringify({ sessionId, round, name, email: email ?? null }),
      }).then(() =>
        self.registration.showNotification("Rögzítve", {
          body: "Jelenlét rögzítve — jó munkát!",
          tag: "jiv-checkin",
        })
      )
    );
    return;
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("/");
    })
  );
});
