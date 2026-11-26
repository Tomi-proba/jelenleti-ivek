export interface ParsedAttendanceRow {
  name: string;
  email: string | null;
  joinTimeRaw: string | null;
  leaveTimeRaw: string | null;
  durationRaw: string | null;
}

const NAME_HINTS = /^(name|full name|participant|résztvevő|név|attendee)/i;
const EMAIL_HINTS = /^(email|e-mail|user id|upn)/i;
const JOIN_HINTS = /(join|first join|belép|csatlakoz)/i;
const LEAVE_HINTS = /(leave|last leave|kilép|távoz)/i;
const DURATION_HINTS = /(duration|időtartam|in-meeting)/i;

function detectDelimiter(line: string): string {
  const counts: Record<string, number> = {
    "\t": (line.match(/\t/g) ?? []).length,
    ";": (line.match(/;/g) ?? []).length,
    ",": (line.match(/,/g) ?? []).length,
  };
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
}

function splitLine(line: string, delimiter: string): string[] {
  return line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ""));
}

/**
 * A Teams "Jelenléti lista letöltése" export formátuma Teams-verziónként és nyelvi
 * beállítástól függően eltérhet, ezért a fejlécet kulcsszavak alapján, rugalmasan
 * keressük meg, nem fix oszlopsorrend szerint.
 */
export function parseTeamsAttendanceCsv(text: string): {
  rows: ParsedAttendanceRow[];
  warning: string | null;
} {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r\n|\r|\n/)
    .filter((l) => l.trim().length > 0);

  let headerIndex = -1;
  let delimiter = ",";
  let columnIndex: { name: number; email: number; join: number; leave: number; duration: number } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const d = detectDelimiter(lines[i]);
    const cells = splitLine(lines[i], d);
    const nameIdx = cells.findIndex((c) => NAME_HINTS.test(c));
    const joinIdx = cells.findIndex((c) => JOIN_HINTS.test(c));
    if (nameIdx !== -1 && joinIdx !== -1) {
      headerIndex = i;
      delimiter = d;
      columnIndex = {
        name: nameIdx,
        email: cells.findIndex((c) => EMAIL_HINTS.test(c)),
        join: joinIdx,
        leave: cells.findIndex((c) => LEAVE_HINTS.test(c)),
        duration: cells.findIndex((c) => DURATION_HINTS.test(c)),
      };
      break;
    }
  }

  if (headerIndex === -1 || !columnIndex) {
    return {
      rows: [],
      warning:
        "Nem találtam felismerhető fejlécsort (név + belépés időpont oszlopot) a fájlban. Lehet, hogy más formátumú a Teams-exportod — küldd el az első pár sorát, és pontosítjuk a felismerést.",
    };
  }

  const rows: ParsedAttendanceRow[] = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const cells = splitLine(lines[i], delimiter);
    if (cells.length < 2) continue;
    const name = cells[columnIndex.name]?.trim();
    if (!name) continue;
    rows.push({
      name,
      email: columnIndex.email !== -1 ? (cells[columnIndex.email]?.trim() || null) : null,
      joinTimeRaw: columnIndex.join !== -1 ? (cells[columnIndex.join]?.trim() || null) : null,
      leaveTimeRaw: columnIndex.leave !== -1 ? (cells[columnIndex.leave]?.trim() || null) : null,
      durationRaw: columnIndex.duration !== -1 ? (cells[columnIndex.duration]?.trim() || null) : null,
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      warning: "Találtam fejlécet, de egyetlen résztvevő-sort sem sikerült beolvasni belőle.",
    };
  }

  return { rows, warning: null };
}
