// Port of Sources/SquatsKit/SquatTracker.swift + PoseFrame.swift (rep-counting logic).
// Logic ported 1:1 where practical; see the Swift source for the "ponytail" calibration notes.

export const Phase = { SEARCHING: "searching", CALIBRATING: "calibrating", COUNTING: "counting" };
export const Framing = { GOOD: "good", TOO_CLOSE: "tooClose", TOO_FAR: "tooFar" };

export function defaultTuning() {
  return {
    down: 0.77, up: 0.23, minRepDuration: 0.5, minConfidence: 0.3,
    stillSeconds: 1.0, stillTolerance: 0.15, lostSeconds: 3.0,
    smoothing: 3,
    widthRange: [0.6, 1.6],
    highSeconds: 6.0,
    highShare: 0.12,
    widthAtOneMetre: 0.4875,
    goodWidth: [0.15, 0.46],
    aimWidth: 0.34,
    stepMetres: 0.6,
    roomBelow: null,
  };
}

export const depthRange = [0.3, 1.2];
const depthShare = 0.6;
export const calibrationDown = depthRange[0] / depthShare;
export const calibrationRoom = 1.7;

/** The depth that suits squats which went this deep, in shoulder widths; null without any. */
export function depthFromSquats(peaks) {
  if (peaks.length === 0) return null;
  const min = Math.min(...peaks);
  return Math.min(Math.max(min * depthShare, depthRange[0]), depthRange[1]);
}

/** Judges a standing position: shoulder midpoint height `y` and shoulder `width`, both in image heights. */
export function framing(tuning, y, width, lenient = false) {
  const slack = lenient ? 0.08 : 0;
  const steps = (target) =>
    width > 0
      ? Math.min(9, Math.abs(tuning.widthAtOneMetre / target - tuning.widthAtOneMetre / width) / tuning.stepMetres)
      : 9;
  if (width > tuning.goodWidth[1] * (1 + slack)) return { kind: Framing.TOO_CLOSE, steps: steps(tuning.aimWidth) };
  if (width < tuning.goodWidth[0] * (1 - slack))
    return { kind: Framing.TOO_FAR, steps: steps(tuning.goodWidth[0] * 1.2) };
  const roomBelow = tuning.roomBelow ?? tuning.down + 0.4;
  if (y / width < roomBelow - 2 * slack || y > 0.92 + slack / 2) return { kind: Framing.TOO_CLOSE, steps: 0.5 };
  return { kind: Framing.GOOD };
}

function framingEquals(a, b) {
  if (!a || !b) return a === b;
  return a.kind === b.kind;
}

/** Counts a rep when `drop` rises to `down` and then returns to `up`: once, on the way back up. */
class RepCounter {
  constructor(down, up, minDuration) {
    this.down = down;
    this.up = up;
    this.minDuration = minDuration;
    this.count = 0;
    this.shallow = 0;
    this.armed = false;
    this.lastPeak = 0;
    this.startedAt = null;
    this.peak = 0;
  }

  /** True when this sample completes a rep. */
  add(drop, time) {
    if (drop > this.up) {
      if (this.startedAt === null) this.startedAt = time;
      this.peak = Math.max(this.peak, drop);
      if (drop >= this.down) this.armed = true;
      return false;
    }
    try {
      if (this.startedAt === null || time - this.startedAt < this.minDuration) return false;
      if (!this.armed) {
        if (this.peak >= this.down * 0.6) this.shallow += 1; // more than sway, less than a squat
        return false;
      }
      this.count += 1;
      this.lastPeak = this.peak;
      return true;
    } finally {
      this.abandonRep();
    }
  }

  /** Forget a rep in progress (the person left the frame); the count is kept. */
  abandonRep() {
    this.startedAt = null;
    this.armed = false;
    this.peak = 0;
  }
}

function mean(values) {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function spread(samples) {
  const ys = samples.map((s) => s.y);
  return (ys.length ? Math.max(...ys) : 0) - (ys.length ? Math.min(...ys) : 0);
}

/**
 * Turns pose samples into counted squats: waits for the person to stand still at a good distance,
 * then measures how far the shoulders drop below their recent high point, in shoulder widths.
 */
export class SquatTracker {
  constructor(tuning = defaultTuning()) {
    this.tuning = tuning;
    this.reps = new RepCounter(tuning.down, tuning.up, tuning.minRepDuration);
    this.phase = Phase.SEARCHING;
    this.drop = 0;
    this.idleFor = 0;
    this.unseenFor = 0;
    this.framing = null;
    this.stillProgress = 0;
    this.window = [];
    this.highs = [];
    this.standingY = 0;
    this.baselineWidth = 1;
    this.lastSeen = null;
    this.firstFrameAt = null;
    this.lastActiveAt = null;
  }

  get count() {
    return this.reps.count;
  }
  get isDeepEnough() {
    return this.reps.armed;
  }
  get shallowDips() {
    return this.reps.shallow;
  }
  get lastRepDepth() {
    return this.reps.lastPeak;
  }

  /** `sample`: { time, y, width } from shoulder joints, or null if shoulders are not confident. */
  usableSample(sample) {
    if (!sample) return null;
    if (this.phase === Phase.COUNTING && !this._inWidthRange(sample.width / this.baselineWidth)) return null;
    return sample;
  }

  _inWidthRange(ratio) {
    return ratio >= this.tuning.widthRange[0] && ratio <= this.tuning.widthRange[1];
  }

  /** `sample`: { time, y, width } or null (nobody usable in frame). True when this frame completes a rep. */
  add(sample) {
    const time = sample ? sample.time : this._now();
    if (this.firstFrameAt === null) this.firstFrameAt = time;
    this.idleFor = time - (this.lastActiveAt ?? this.firstFrameAt ?? time);

    const usable = this.usableSample(sample);
    if (!usable) {
      this.unseenFor = time - (this.lastSeen ?? this.firstFrameAt ?? time);
      if (this.phase !== Phase.SEARCHING && this.unseenFor > this.tuning.lostSeconds) {
        this.phase = Phase.SEARCHING;
        this.window = [];
        this.highs = [];
        this.drop = 0;
        this.stillProgress = 0;
        this.framing = null;
        this.reps.abandonRep(); // a squat they walked out of must not complete on return
      }
      return false;
    }

    this.lastSeen = usable.time;
    this.unseenFor = 0;
    this.framing = framing(this.tuning, usable.y, usable.width, framingEquals(this.framing, { kind: Framing.GOOD }));
    this.window.push(usable);

    if (this.phase === Phase.SEARCHING) {
      this.phase = Phase.CALIBRATING;
      return false;
    }

    if (this.phase === Phase.CALIBRATING) {
      if (!this.framing || this.framing.kind !== Framing.GOOD) {
        this.window = [];
        this.stillProgress = 0;
        return false;
      }
      while (spread(this.window) > this.tuning.stillTolerance * mean(this.window.map((s) => s.width))) {
        this.window.shift();
      }
      const stillFor = usable.time - this.window[0].time;
      this.stillProgress = Math.min(1, stillFor / this.tuning.stillSeconds);
      if (stillFor < this.tuning.stillSeconds) return false;
      this.standingY = mean(this.window.map((s) => s.y));
      this.baselineWidth = mean(this.window.map((s) => s.width));
      this.highs = this.window.map((s) => ({ time: s.time, y: s.y }));
      this.phase = Phase.COUNTING;
      this.lastActiveAt = usable.time;
      this.idleFor = 0;
      return false;
    }

    // COUNTING
    this.window = this.window.slice(-this.tuning.smoothing);
    const y = mean(this.window.map((s) => s.y));
    this.highs.push({ time: usable.time, y });
    this.highs = this.highs.filter((h) => h.time >= usable.time - this.tuning.highSeconds);
    const ranked = this.highs.map((h) => h.y).sort((a, b) => b - a);
    const rank = Math.max(4, Math.ceil(ranked.length * this.tuning.highShare));
    const high = ranked[Math.min(rank, ranked.length) - 1];
    if ((this.standingY - high) / this.baselineWidth > this.tuning.up) {
      this.reps.abandonRep();
      this.standingY = high;
    }
    this.drop = (high - y) / this.baselineWidth;
    if (this.drop <= this.tuning.up) this.standingY = high;
    const shallowBefore = this.reps.shallow;
    const completed = this.reps.add(this.drop, usable.time);
    if (completed || this.reps.shallow > shallowBefore) {
      this.lastActiveAt = usable.time;
      this.idleFor = 0;
    }
    return completed;
  }

  _now() {
    return performance.now() / 1000;
  }
}
