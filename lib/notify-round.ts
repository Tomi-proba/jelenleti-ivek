import { prisma } from "@/lib/prisma";
import { getWebPush } from "@/lib/vapid";

type SessionLike = {
  id: string;
  active: boolean;
  startedAt: Date | null;
  intervalMinutes: number;
  totalRounds: number;
  lastNotifiedRound: number;
};

function computeCurrentRound(session: SessionLike): number | null {
  if (!session.active || !session.startedAt) return null;
  const elapsedMin = (Date.now() - session.startedAt.getTime()) / 60000;
  const round = Math.floor(elapsedMin / session.intervalMinutes) + 1;
  if (round > session.totalRounds) return null;
  return round;
}

/**
 * Called opportunistically whenever the admin's live view polls — there is no
 * background cron on the free Vercel plan, so this is the only reliable place
 * a round transition gets noticed in time to fan out push notifications.
 */
export async function notifyIfNewRound(session: SessionLike): Promise<void> {
  const round = computeCurrentRound(session);
  if (round === null || round <= session.lastNotifiedRound) return;

  const subscriptions = await prisma.pushSubscription.findMany();
  if (subscriptions.length > 0) {
    const webpush = getWebPush();
    const payload = JSON.stringify({
      title: "Jelenlét-ellenőrzés",
      body: `${round}. kör — kattints, és jelezd, hogy itt vagy.`,
      sessionId: session.id,
      round,
    });

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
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

  await prisma.session.update({ where: { id: session.id }, data: { lastNotifiedRound: round } });
}
