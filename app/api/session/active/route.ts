import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { computeRoundInfo } from "@/lib/round-schedule";

export async function GET() {
  const session = await prisma.session.findFirst({ where: { active: true } });
  if (!session) {
    return NextResponse.json({ session: null, roundInfo: { state: "waiting" } });
  }

  // Az időzítés (intervalMinutes/roundTimestamps) SOSEM kerül ki a résztvevőknek —
  // csak a kiszámolt állapotot kapják, hogy ne lehessen kitalálni a gyakoriságot.
  const roundInfo = session.startedAt
    ? computeRoundInfo(session.roundTimestamps as string[] | null)
    : { state: "waiting" as const };

  return NextResponse.json({
    session: {
      id: session.id,
      title: session.title,
      totalRounds: session.totalRounds,
      active: session.active,
    },
    roundInfo,
  });
}
