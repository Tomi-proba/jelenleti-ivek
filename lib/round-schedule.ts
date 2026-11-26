export type IntervalMode = "fixed" | "random";

export interface ScheduleConfig {
  totalRounds: number;
  intervalMode: IntervalMode;
  intervalMinutes?: number | null;
  minIntervalMinutes?: number | null;
  maxIntervalMinutes?: number | null;
}

/** Egyszeri, indításkor lefuttatott generálás — ettől kezdve mindenki (résztvevő, admin,
 * push-trigger) ugyanazt a rögzített időpont-listát használja, így senki nem tudja utólag
 * kiszámolni vagy megváltoztatni az időzítést. */
export function generateRoundTimestamps(startedAt: Date, config: ScheduleConfig): string[] {
  const timestamps: string[] = [];
  let cursorMs = startedAt.getTime();
  for (let i = 0; i < config.totalRounds; i++) {
    const minutes =
      config.intervalMode === "random"
        ? randomBetween(config.minIntervalMinutes ?? 10, config.maxIntervalMinutes ?? 30)
        : (config.intervalMinutes ?? 20);
    cursorMs += minutes * 60000;
    timestamps.push(new Date(cursorMs).toISOString());
  }
  return timestamps;
}

function randomBetween(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return lo + Math.random() * (hi - lo);
}

export type RoundInfo =
  | { state: "waiting" }
  | { state: "finished" }
  | { state: "active"; round: number };

/** A `roundTimestamps[i]` az (i+1). kör INDULÁSÁNAK időpontja. A kör aktív a saját
 * indulásától a következő kör indulásáig (vagy a végéig, ha ez az utolsó kör). */
export function computeRoundInfo(
  roundTimestamps: string[] | null | undefined,
  now: number = Date.now()
): RoundInfo {
  if (!roundTimestamps || roundTimestamps.length === 0) return { state: "waiting" };

  let current = 0;
  for (let i = 0; i < roundTimestamps.length; i++) {
    if (now >= new Date(roundTimestamps[i]).getTime()) {
      current = i + 1;
    }
  }
  if (current === 0) return { state: "waiting" };
  if (current > roundTimestamps.length) return { state: "finished" };
  return { state: "active", round: current };
}
