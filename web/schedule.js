// Port of Sources/SquatsKit/Schedule.swift. When reminders are allowed to run.
// Off by default: they run whenever the tab is open.

/**
 * @param {{enabled:boolean, startHour:number, endHour:number, weekdaysOnly:boolean}} schedule
 * The start hour is included, the end hour is not. Hours may run past midnight (22 to 6).
 * Equal start and end means all day.
 */
export function isActive(schedule, date = new Date()) {
  if (!schedule.enabled) return true;
  if (schedule.weekdaysOnly) {
    const day = date.getDay(); // 0 = Sunday, 6 = Saturday
    if (day === 0 || day === 6) return false;
  }
  if (schedule.startHour === schedule.endHour) return true;
  const hour = date.getHours();
  return schedule.startHour < schedule.endHour
    ? hour >= schedule.startHour && hour < schedule.endHour
    : hour >= schedule.startHour || hour < schedule.endHour;
}

/** A temporary stop, such as "pause for an hour". */
export class Pause {
  constructor(until = null) {
    this.until = until; // epoch ms, or null
  }

  isActive(now = Date.now()) {
    return this.until !== null && now < this.until;
  }

  start(now, seconds) {
    this.until = now + seconds * 1000;
  }

  stop() {
    this.until = null;
  }
}
