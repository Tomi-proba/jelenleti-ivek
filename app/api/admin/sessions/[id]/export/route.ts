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

type TeamsRow = {
  id: string;
  name: string;
  email: string | null;
  joinTimeRaw: string | null;
  leaveTimeRaw: string | null;
  durationRaw: string | null;
};

type TeamsGroup = {
  ids: string[];
  segments: TeamsRow[];
};

function groupTeamsRows(rows: TeamsRow[]): { byEmail: Map<string, TeamsGroup>; byName: Map<string, TeamsGroup> } {
  const byEmail = new Map<string, TeamsGroup>();
  const byName = new Map<string, TeamsGroup>();
  for (const row of rows) {
    const nameKey = row.name.toLowerCase();
    const nameGroup = byName.get(nameKey) ?? { ids: [], segments: [] };
    nameGroup.ids.push(row.id);
    nameGroup.segments.push(row);
    byName.set(nameKey, nameGroup);

    if (row.email) {
      const emailKey = row.email.toLowerCase();
      const emailGroup = byEmail.get(emailKey) ?? { ids: [], segments: [] };
      emailGroup.ids.push(row.id);
      emailGroup.segments.push(row);
      byEmail.set(emailKey, emailGroup);
    }
  }
  return { byEmail, byName };
}

function formatTeamsGroup(group: TeamsGroup | undefined): {
  joinLeave: string;
  durations: string;
  segmentCount: number;
} {
  if (!group || group.segments.length === 0) return { joinLeave: "", durations: "", segmentCount: 0 };
  const joinLeave = group.segments
    .map((s) => `${s.joinTimeRaw ?? "?"}–${s.leaveTimeRaw ?? "?"}`)
    .join("; ");
  const durations = group.segments.map((s) => s.durationRaw ?? "").filter(Boolean).join("; ");
  return { joinLeave, durations, segmentCount: group.segments.length };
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
  const { byEmail, byName } = groupTeamsRows(teamsRows);
  const matchedIds = new Set<string>();

  const header = ["Név", "E-mail", "Belépés időpontja (app)"];
  for (let r = 1; r <= target.totalRounds; r++) header.push(`${r}. kör`);
  header.push(
    "Megjelent körök",
    "Arány (%)",
    "Becsült aktív idő (perc)",
    "Teams be-/kilépések (db)",
    "Teams be-/kilépési időpontok",
    "Teams időtartamok"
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

    const group = (c.email && byEmail.get(c.email.toLowerCase())) || byName.get(c.name.toLowerCase());
    if (group) group.ids.forEach((gid) => matchedIds.add(gid));
    const { joinLeave, durations, segmentCount } = formatTeamsGroup(group);

    row.push(answeredRounds.length, pct, estMinutes, segmentCount, joinLeave, durations);
    return row;
  });

  // Olyan résztvevők (vagy olyan plusz Teams be-/kilépési szakaszok), akik a Teams-riport
  // szerint bent voltak, de a fenti sorokhoz még nem lettek hozzárendelve.
  const unmatchedGroups = new Map<string, TeamsGroup>();
  for (const t of teamsRows) {
    if (matchedIds.has(t.id)) continue;
    const key = (t.email ?? t.name).toLowerCase();
    const g = unmatchedGroups.get(key) ?? { ids: [], segments: [] };
    g.ids.push(t.id);
    g.segments.push(t);
    unmatchedGroups.set(key, g);
  }
  const unmatchedTeamsRows = [...unmatchedGroups.values()].map((group) => {
    const { joinLeave, durations, segmentCount } = formatTeamsGroup(group);
    const sample = group.segments[0];
    const row: (string | number)[] = [`${sample.name} (csak Teamsben)`, sample.email ?? "", ""];
    for (let r = 1; r <= target.totalRounds; r++) row.push("");
    row.push(0, 0, 0, segmentCount, joinLeave, durations);
    return row;
  });

  const sheetData = [
    [target.title],
    [`Indítva: ${target.startedAt ? new Date(target.startedAt).toLocaleString("hu-HU") : "—"}`],
    [
      "A \"Teams be-/kilépések (db)\" oszlop 1-nél nagyobb értéke azt jelzi, hogy a résztvevő " +
        "menet közben kilépett és visszalépett a hívásba.",
    ],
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
    { wch: 14 },
    { wch: 30 },
    { wch: 24 },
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
