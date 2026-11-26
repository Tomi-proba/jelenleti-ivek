import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { getWebPush } from "@/lib/vapid";
import { computeRoundInfo } from "@/lib/round-schedule";

type SessionLike = {
  id: string;
  active: boolean;
  startedAt: Date | null;
  roundTimestamps: unknown;
  lastNotifiedRound: number;
};

const CHUNK_SIZE = 50;

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function sendPushesForRound(sessionId: string, round: number): Promise<void> {
  const subscriptions = await prisma.pushSubscription.findMany();
  if (subscriptions.length === 0) return;
  const webpush = getWebPush();

  // Kötegelve küldjük (nem mind az 500-600-at egyszerre), hogy nagy résztvevőszámnál se
  // fusson ki a függvény végrehajtási idő- vagy kapcsolatszám-korlátjába.
  for (const batch of chunk(subscriptions, CHUNK_SIZE)) {
    await Promise.allSettled(
      batch.map(async (sub) => {
        const payload = JSON.stringify({
          title: "Jelenlét-ellenőrzés",
          body: "Kattints, és jelezd, hogy itt vagy.",
          sessionId,
          round,
          participantId: sub.participantId,
          name: sub.name,
          email: sub.email,
        });
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload
          );
        } catch (err: unknown) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
          }
        }
      })
    );
  }
}

/**
 * Called opportunistically whenever the admin's live view polls — there is no
 * background cron on the free Vercel plan, so this is the only reliable place
 * a round transition gets noticed in time to fan out push notifications.
 */
export async function notifyIfNewRound(session: SessionLike): Promise<void> {
  if (!session.active || !session.startedAt) return;
  const info = computeRoundInfo(session.roundTimestamps as string[] | null);
  if (info.state !== "active" || info.round <= session.lastNotifiedRound) return;
  const round = info.round;

  // Azonnal jelöljük az új kört "értesítve"-ként, hogy egy lassú/elhúzódó push-szétküldés
  // (sok résztvevőnél) ne okozzon dupla kiküldést a következő admin-lekérdezéskor.
  await prisma.session.update({ where: { id: session.id }, data: { lastNotifiedRound: round } });

  // A tényleges küldést a válasz elküldése UTÁN futtatjuk, hogy sok résztvevőnél se lassítsa
  // vagy időzítse ki az admin élő nézetének lekérdezését.
  after(() => sendPushesForRound(session.id, round));
}
