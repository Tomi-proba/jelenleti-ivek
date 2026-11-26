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

  const subscriptions = await prisma.pushSubscription.findMany();
  if (subscriptions.length > 0) {
    const webpush = getWebPush();

    await Promise.allSettled(
      subscriptions.map(async (sub) => {
        // Egyedi payload résztvevőnként — a service worker ebből veszi a nevet/e-mailt
        // a háttérbeli, kattintás-nélküli "Itt vagyok" jelentkezéshez.
        const payload = JSON.stringify({
          title: "Jelenlét-ellenőrzés",
          body: "Kattints, és jelezd, hogy itt vagy.",
          sessionId: session.id,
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

  await prisma.session.update({ where: { id: session.id }, data: { lastNotifiedRound: round } });
}
