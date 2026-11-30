// Port of Sources/SquatsKit/Ledger.swift. The whole reminder model is one number, `owed`.
// Every interval present adds a set, every counted squat subtracts one. A skipped or
// half-done set just stays owed (rolls into the next interval).

const STORAGE_KEY = "squats.ledger.v1";

export function dayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadLedger() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshLedger();
    const parsed = JSON.parse(raw);
    return { owed: 0, doneToday: 0, elapsed: 0, day: "", history: {}, ...parsed };
  } catch {
    return freshLedger();
  }
}

export function saveLedger(ledger) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger));
  } catch {
    // localStorage unavailable (private mode, quota): the ledger just won't persist.
  }
}

function freshLedger() {
  return { owed: 0, doneToday: 0, elapsed: 0, day: "", history: {} };
}

/**
 * Returns true when this tick completed an interval (a set became due).
 * At most one set per tick, however large `seconds` is. Mutates `ledger` in place.
 */
export function tick(ledger, { seconds, present, today, perSet, interval, maxOwed }) {
  if (today !== ledger.day) {
    if (ledger.doneToday > 0 && ledger.day !== "") ledger.history[ledger.day] = ledger.doneToday;
    // The six most recent days with squats: with today, all a seven-day view can show.
    const kept = Object.entries(ledger.history)
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .slice(0, 6);
    ledger.history = Object.fromEntries(kept);
    ledger.day = today;
    ledger.owed = 0;
    ledger.doneToday = ledger.history[today] ?? 0;
    delete ledger.history[today];
    ledger.elapsed = 0;
  }
  if (!present) return false;
  ledger.elapsed += seconds;
  if (ledger.elapsed < interval) return false;
  ledger.elapsed = 0;
  ledger.owed = Math.min(ledger.owed + perSet, maxOwed);
  return true;
}

export function recordSquat(ledger) {
  ledger.owed = Math.max(0, ledger.owed - 1);
  ledger.doneToday += 1;
}

/** A finished set with nothing left owed restarts the countdown. */
export function sessionEnded(ledger, reachedTarget) {
  if (reachedTarget && ledger.owed === 0) ledger.elapsed = 0;
}

export function target(ledger, perSet) {
  return ledger.owed > 0 ? ledger.owed : perSet;
}

/** Squats done on a day, given as "yyyy-MM-dd". */
export function doneOn(ledger, day) {
  return day === ledger.day ? ledger.doneToday : ledger.history[day] ?? 0;
}

/** @param {(key: string, vars?: object) => string} t */
export function statusText(ledger, t) {
  if (ledger.owed === 0) return t("allCaughtUp");
  if (ledger.owed === 1) return t("squatOwed");
  return t("squatsOwed", { n: ledger.owed });
}

export function actionText(ledger, perSet, t) {
  if (ledger.owed === 0) return t("doASet", { n: perSet });
  if (ledger.owed === 1) return t("doOneSquat");
  return t("doSquats", { n: ledger.owed });
}

export function progress(ledger, interval) {
  return interval > 0 ? Math.min(1, Math.max(0, ledger.elapsed / interval)) : 0;
}

export function noticeText(ledger, perSet, t) {
  const carried = ledger.owed - perSet;
  return carried > 0
    ? t("carriedOver", { n: ledger.owed, carried })
    : t("timeForSquats", { n: ledger.owed });
}

/** Decides when a due set may be announced (port of Swift's NoticeGate). */
export class NoticeGate {
  constructor() {
    this.pending = false;
  }

  /** @param {boolean} due @param {boolean} hold @param {boolean} drop */
  shouldPost(due, hold, drop) {
    if (due) this.pending = true;
    if (drop) this.pending = false;
    if (!this.pending || hold) return false;
    this.pending = false;
    return true;
  }
}
