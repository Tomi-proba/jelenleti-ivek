import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { computeRoundInfo } from "@/lib/round-schedule";

const participantIdSchema = z
  .string()
  .min(8)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/);

function getParticipantId(request: Request): string | null {
  const raw = request.headers.get("x-participant-id");
  const parsed = participantIdSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

const postSchema = z.object({
  sessionId: z.string().min(1),
  round: z.number().int().positive(),
  name: z.string().min(1).max(120),
  email: z.string().email().nullable().optional(),
});

export async function GET(request: Request) {
  const participantId = getParticipantId(request);
  if (!participantId) {
    return NextResponse.json({ error: "missing participant id" }, { status: 400 });
  }
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "missing sessionId" }, { status: 400 });
  }
  const checkIn = await prisma.checkIn.findUnique({
    where: { sessionId_userId: { sessionId, userId: participantId } },
  });
  return NextResponse.json({ checkIn });
}

export async function POST(request: Request) {
  const participantId = getParticipantId(request);
  if (!participantId) {
    return NextResponse.json({ error: "missing participant id" }, { status: 400 });
  }

  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const { sessionId, round, name, email } = parsed.data;

  const target = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!target || !target.active || !target.startedAt) {
    return NextResponse.json({ error: "session not active" }, { status: 409 });
  }

  const info = computeRoundInfo(target.roundTimestamps as string[] | null);
  if (info.state !== "active" || info.round !== round) {
    return NextResponse.json({ error: "round not active" }, { status: 409 });
  }

  const existing = await prisma.checkIn.findUnique({
    where: { sessionId_userId: { sessionId, userId: participantId } },
  });
  const rounds = { ...((existing?.rounds as Record<string, string>) ?? {}) };
  rounds[String(round)] = new Date().toISOString();

  // email csak akkor íródik felül, ha ez a kérés ténylegesen küldött egyet — a
  // service worker háttérbeli jelentkezése csak nevet küld, ne törölje a korábban
  // (pl. a résztvevő-listából) már elmentett e-mail címet.
  const resolvedEmail = email === undefined ? (existing?.email ?? null) : email;

  const checkIn = await prisma.checkIn.upsert({
    where: { sessionId_userId: { sessionId, userId: participantId } },
    create: { sessionId, userId: participantId, name, email: resolvedEmail, rounds },
    update: { name, email: resolvedEmail, rounds },
  });

  return NextResponse.json({ checkIn });
}
