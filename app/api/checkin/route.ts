import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

const bodySchema = z.object({
  sessionId: z.string().min(1),
  round: z.number().int().positive(),
});

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!sessionId) {
    return NextResponse.json({ error: "missing sessionId" }, { status: 400 });
  }
  const checkIn = await prisma.checkIn.findUnique({
    where: { sessionId_userId: { sessionId, userId: session.user.id } },
  });
  return NextResponse.json({ checkIn });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }
  const { sessionId, round } = parsed.data;

  const target = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!target || !target.active) {
    return NextResponse.json({ error: "session not active" }, { status: 409 });
  }

  const existing = await prisma.checkIn.findUnique({
    where: { sessionId_userId: { sessionId, userId: session.user.id } },
  });
  const rounds = { ...((existing?.rounds as Record<string, string>) ?? {}) };
  rounds[String(round)] = new Date().toISOString();

  const checkIn = await prisma.checkIn.upsert({
    where: { sessionId_userId: { sessionId, userId: session.user.id } },
    create: {
      sessionId,
      userId: session.user.id,
      name: session.user.name ?? "Névtelen",
      email: session.user.email,
      rounds,
    },
    update: {
      name: session.user.name ?? "Névtelen",
      email: session.user.email,
      rounds,
    },
  });

  return NextResponse.json({ checkIn });
}
