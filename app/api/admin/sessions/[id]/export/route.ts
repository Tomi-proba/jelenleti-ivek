import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/require-admin";

function estimatedMinutesFor(
  answeredRounds: number[],
  roundTimestamps: string[] | null,
  startedAt: Date | null
): number {
  if (!roundTimestamps || !startedAt) return 0;
  let total = 0;
  for (const r of answeredRounds) {
    const thisTs = new Date(roundTimestamps[r - 1]).getTime();
    const prevTs = r === 1 ? startedAt.getTime() : new Date(roundTimestamps[r - 2]).getTime();
    total += (thisTs - prevTs) / 60000;
  }
  return Math.round(total);
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await requireAdminApi();
  if (error) return error;

  const { id } = await params;
  const target = await prisma.session.findUnique({ where: { id } });
  if (!target) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const checkIns = await prisma.checkIn.findMany({ where: { sessionId: id }, orderBy: { name: "asc" } });
  const teamsRows = await prisma.teamsAttendance.findMany({ where: { sessionId: id } });

  const roundTimestamps = (target.roundTimestamps as string[] | null) ?? null;

  const teamsByEmail = new Map<string, (typeof teamsRows)[number]>();
  const teamsByName = new Map<string, (typeof teamsRows)[number]>();
  const matchedTeamsIds = new Set<string>();
  for (const t of teamsRows) {
    if (t.email) teamsByEmail.set(t.email.toLowerCase(), t);
    teamsByName.set(t.name.toLowerCase(), t);
  }

  const header = [
    "Név",
    "E-mail",
    "Belépés időpontja (app)",
  ];
  for (let r = 1; r <= target.totalRounds; r++) header.push(`${r}. kör`);
  header.push(
    "Megjelent körök",
    "Arány (%)",
    "Becsült aktív idő (perc)",
    "Teams belépés",
    "Teams kilépés",
    "Teams időtartam"
  );

  const rows = checkIns.map((c) => {
    const rounds = (c.rounds as Record<string, string>) ?? {};
    const answeredRounds: number[] = [];
    const row: (string | number)[] = [c.name, c.email ?? "", new Date(c.createdAt).toLocaleString("hu-HU")];
    for (let r = 1; r <= target.totalRounds; r++) {
      const t = rounds[String(r)];
      if (t) answeredRounds.push(r);
      row.push(t ? new Date(t).toLocaleTimeString("hu-HU", { hour: "2-digit", minute: "2-digit" }) : "");
    }
    const pct = target.totalRounds > 0 ? Math.round((answeredRounds.length / target.totalRounds) * 100) : 0;
    const estMinutes = estimatedMinutesFor(answeredRounds, roundTimestamps, target.startedAt);

    const teamsMatch =
      (c.email && teamsByEmail.get(c.email.toLowerCase())) || teamsByName.get(c.name.toLowerCase());
    if (teamsMatch) matchedTeamsIds.add(teamsMatch.id);

    row.push(
      answeredRounds.length,
      pct,
      estMinutes,
      teamsMatch?.joinTimeRaw ?? "",
      teamsMatch?.leaveTimeRaw ?? "",
      teamsMatch?.durationRaw ?? ""
    );
    return row;
  });

  // Olyan résztvevők, akik a Teams-riport szerint bent voltak, de sosem használták az appot.
  const unmatchedTeamsRows = teamsRows
    .filter((t) => !matchedTeamsIds.has(t.id))
    .map((t) => {
      const row: (string | number)[] = [`${t.name} (csak Teamsben)`, t.email ?? "", ""];
      for (let r = 1; r <= target.totalRounds; r++) row.push("");
      row.push(0, 0, 0, t.joinTimeRaw ?? "", t.leaveTimeRaw ?? "", t.durationRaw ?? "");
      return row;
    });

  const sheetData = [
    [target.title],
    [`Indítva: ${target.startedAt ? new Date(target.startedAt).toLocaleString("hu-HU") : "—"}`],
    [],
    header,
    ...rows,
    ...unmatchedTeamsRows,
  ];
  const ws = XLSX.utils.aoa_to_sheet(sheetData);
  ws["!cols"] = [
    { wch: 24 },
    { wch: 26 },
    { wch: 20 },
    ...Array(target.totalRounds).fill({ wch: 10 }),
    { wch: 16 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Jelenlét");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const body = new Uint8Array(buf);

  const filename = encodeURIComponent(`${target.title || "jelenleti-iv"}.xlsx`);
  return new Response(body, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="jelenleti-iv.xlsx"; filename*=UTF-8''${filename}`,
    },
  });
}
