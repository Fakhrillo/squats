// Glue: ties the ledger (localStorage), the schedule/pause, the pose camera and tracker,
// and the UI together. Mirrors Sources/Squats/AppModel.swift + SquatWindow.swift, adapted
// to the browser (see README "Web version" section for what had to change and why).

import * as Ledger from "./ledger.js";
import { isActive as scheduleActive, Pause } from "./schedule.js";
import { SquatTracker, defaultTuning, Phase, Framing, depthFromSquats, calibrationDown, calibrationRoom } from "./squatTracker.js";
import { PoseCamera } from "./pose.js";
import { detectLocale, saveLocale, t as translate } from "./locales.js";

const LOCALE_NAMES = { en: "en-US", uz: "uz-UZ", ru: "ru-RU" };

const SETTINGS_KEY = "squats.settings.v1";
const PAUSE_KEY = "squats.pause.v1";
const TICK_SECONDS = 30;
const NOTICE_TAG = "squats-due";
const CALIBRATION_SQUATS = 3;
const ABANDON_AFTER = 60; // seconds of no squat activity before a set auto-closes

const defaultSettings = {
  perSet: 10,
  intervalMinutes: 30,
  maxOwed: 30,
  soundOn: true,
  depth: defaultTuning().down,
  hoursOn: false,
  startHour: 9,
  endHour: 18,
  weekdaysOnly: true,
  idleMinutes: 5,
};

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return { ...defaultSettings, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return { ...defaultSettings };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

class App {
  constructor() {
    this.settings = loadSettings();
    this.ledger = Ledger.loadLedger();
    this.pause = new Pause(Number(localStorage.getItem(PAUSE_KEY)) || null);
    this.sessionOpen = false;
    this.lastInteractionAt = Date.now();
    this.gatePending = false; // NoticeGate, inlined (due/hold/drop -> post)
    this.locale = detectLocale();
    this.els = {};
    this._bindUi();
    this._bindLangSwitch();
    this._renderStatic();
    this._renderSettings();
    this._renderStatus();
    this._trackInteraction();
    this._startTicking();
    this._registerServiceWorker();
  }

  /** @returns {(key: string, vars?: object) => string} */
  t(key, vars) {
    return translate(this.locale, key, vars);
  }

  _bindLangSwitch() {
    this.els.langSwitch = document.getElementById("lang-switch");
    for (const btn of this.els.langSwitch.querySelectorAll("button")) {
      btn.addEventListener("click", () => {
        this.locale = btn.dataset.locale;
        saveLocale(this.locale);
        this._renderStatic();
        this._renderSettings();
        this._renderStatus();
      });
    }
    this._renderLangSwitch();
  }

  _renderLangSwitch() {
    for (const btn of this.els.langSwitch.querySelectorAll("button")) {
      btn.classList.toggle("active", btn.dataset.locale === this.locale);
    }
  }

  _renderStatic() {
    const set = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.textContent = this.t(key);
    };
    set("headline", "headline");
    set("calibrate-btn", "calibrate");
    set("notify-btn", "turnOnReminders");
    set("settings-summary", "settings");
    set("label-perSet", "perSet");
    set("label-interval", "remindEvery");
    set("label-minutes", "minutes");
    set("label-maxOwed", "oweAtMost");
    set("label-squatsWord", "squatsWord");
    set("label-sound", "playSound");
    set("label-hoursOn", "onlyWorkingHours");
    set("label-from", "from");
    set("label-to", "to");
    set("label-hoursHint", "hoursHint");
    set("label-weekdays", "weekdaysOnly");
    set("disclaimer", "disclaimer");
    set("close-session-btn", "close");
    this._renderLangSwitch();
  }

  // --- presence: no system idle-time API in a browser, so "present" means "tab is visible
  // and the user touched it recently" (see README for what this gives up vs. the native app).
  _trackInteraction() {
    const mark = () => {
      this.lastInteractionAt = Date.now();
    };
    for (const type of ["mousemove", "keydown", "mousedown", "touchstart", "wheel"]) {
      window.addEventListener(type, mark, { passive: true });
    }
  }

  _idleSeconds() {
    if (document.hidden) return Infinity; // tab in the background: treat as away
    return (Date.now() - this.lastInteractionAt) / 1000;
  }

  quiet(now = new Date()) {
    if (this.pause.isActive(now.getTime())) return { kind: "paused", until: this.pause.until };
    const schedule = {
      enabled: this.settings.hoursOn,
      startHour: this.settings.startHour,
      endHour: this.settings.endHour,
      weekdaysOnly: this.settings.weekdaysOnly,
    };
    return scheduleActive(schedule, now) ? null : { kind: "outsideHours" };
  }

  _startTicking() {
    this.tick();
    this._timer = setInterval(() => this.tick(), TICK_SECONDS * 1000);
  }

  tick() {
    const quiet = this.quiet() !== null;
    const idleLimit = this.settings.idleMinutes * 60;
    const present = !quiet && (this.sessionOpen || this._idleSeconds() < idleLimit);
    const due = Ledger.tick(this.ledger, {
      seconds: TICK_SECONDS,
      present,
      today: Ledger.dayKey(),
      perSet: this.settings.perSet,
      interval: this.settings.intervalMinutes * 60,
      maxOwed: this.settings.maxOwed,
    });
    Ledger.saveLedger(this.ledger);
    const drop = this.sessionOpen || quiet;
    if (due) this.gatePending = true;
    if (drop) this.gatePending = false;
    if (this.gatePending) {
      this.gatePending = false;
      this._postNotice();
    }
    this._renderStatus();
  }

  _postNotice() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const body = Ledger.noticeText(this.ledger, this.settings.perSet, (k, v) => this.t(k, v));
    const title = this.t("headline");
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready.then((reg) =>
        reg.showNotification(title, { body, tag: NOTICE_TAG, silent: !this.settings.soundOn })
      );
    } else {
      new Notification(title, { body, tag: NOTICE_TAG, silent: !this.settings.soundOn });
    }
  }

  togglePause() {
    if (this.pause.isActive()) this.pause.stop();
    else this.pause.start(Date.now(), 3600);
    localStorage.setItem(PAUSE_KEY, String(this.pause.until ?? ""));
    this._renderStatus();
  }

  async _registerServiceWorker() {
    if ("serviceWorker" in navigator) {
      try {
        await navigator.serviceWorker.register("./sw.js");
      } catch {
        /* PWA install is a nice-to-have; a failed registration should not block the app */
      }
    }
  }

  // --- UI wiring ---

  _bindUi() {
    this.els.status = document.getElementById("status-text");
    this.els.doneToday = document.getElementById("done-today");
    this.els.actionBtn = document.getElementById("action-btn");
    this.els.pauseBtn = document.getElementById("pause-btn");
    this.els.calibrateBtn = document.getElementById("calibrate-btn");
    this.els.notifyBtn = document.getElementById("notify-btn");
    this.els.settingsForm = document.getElementById("settings-form");
    this.els.sessionDialog = document.getElementById("session-dialog");
    this.els.video = document.getElementById("camera-video");
    this.els.canvas = document.getElementById("camera-overlay");
    this.els.sessionStatus = document.getElementById("session-status");
    this.els.sessionCount = document.getElementById("session-count");
    this.els.closeSessionBtn = document.getElementById("close-session-btn");
    this.els.history = document.getElementById("history");

    this.els.actionBtn.addEventListener("click", () => this.openSession(false));
    this.els.calibrateBtn.addEventListener("click", () => this.openSession(true));
    this.els.pauseBtn.addEventListener("click", () => this.togglePause());
    this.els.closeSessionBtn.addEventListener("click", () => this._closeSession());
    this.els.notifyBtn.addEventListener("click", async () => {
      const perm = await Notification.requestPermission();
      this._renderStatus();
      if (perm !== "granted") alert(this.t("notificationsDenied"));
    });

    this.els.settingsForm.addEventListener("change", () => {
      const form = new FormData(this.els.settingsForm);
      this.settings.perSet = Number(form.get("perSet"));
      this.settings.intervalMinutes = Number(form.get("intervalMinutes"));
      this.settings.maxOwed = Number(form.get("maxOwed"));
      this.settings.soundOn = form.get("soundOn") === "on";
      this.settings.hoursOn = form.get("hoursOn") === "on";
      this.settings.startHour = Number(form.get("startHour"));
      this.settings.endHour = Number(form.get("endHour"));
      this.settings.weekdaysOnly = form.get("weekdaysOnly") === "on";
      saveSettings(this.settings);
      this._renderStatus();
    });
  }

  _renderSettings() {
    const f = this.els.settingsForm;
    f.perSet.value = this.settings.perSet;
    f.intervalMinutes.value = this.settings.intervalMinutes;
    f.maxOwed.value = this.settings.maxOwed;
    f.soundOn.checked = this.settings.soundOn;
    f.hoursOn.checked = this.settings.hoursOn;
    f.startHour.value = this.settings.startHour;
    f.endHour.value = this.settings.endHour;
    f.weekdaysOnly.checked = this.settings.weekdaysOnly;
  }

  _renderStatus() {
    const t = (k, v) => this.t(k, v);
    this.els.status.textContent = Ledger.statusText(this.ledger, t);
    this.els.doneToday.textContent = this.t("doneToday", { n: this.ledger.doneToday });
    this.els.actionBtn.textContent = Ledger.actionText(this.ledger, this.settings.perSet, t);
    const q = this.quiet();
    this.els.pauseBtn.textContent = this.pause.isActive() ? this.t("resume") : this.t("pause");
    this.els.notifyBtn.hidden = !("Notification" in window) || Notification.permission === "granted";
    this._renderHistory();
    if (q?.kind === "paused") {
      this.els.status.textContent += ` ${this.t("pausedUntil", { time: new Date(q.until).toLocaleTimeString(LOCALE_NAMES[this.locale]) })}`;
    }
    if (q?.kind === "outsideHours") this.els.status.textContent += ` ${this.t("outsideHours")}`;
  }

  _renderHistory() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = Ledger.dayKey(d);
      days.push({
        key,
        label: d.toLocaleDateString(LOCALE_NAMES[this.locale], { weekday: "short" }),
        count: Ledger.doneOn(this.ledger, key),
      });
    }
    this.els.history.innerHTML = days
      .map((d) => `<div class="day"><span>${d.label}</span><strong>${d.count}</strong></div>`)
      .join("");
  }

  // --- a squat-counting session (one set, or a 3-squat depth calibration) ---

  async openSession(calibrating) {
    this.sessionOpen = true;
    this._renderStatus();
    this.els.sessionDialog.showModal();

    const tuning = defaultTuning();
    if (calibrating) {
      tuning.down = calibrationDown;
      tuning.roomBelow = calibrationRoom;
    } else {
      const depth = this.settings.depth;
      tuning.up *= depth / tuning.down;
      tuning.down = depth;
    }
    const tracker = new SquatTracker(tuning);
    const target = calibrating ? CALIBRATION_SQUATS : Ledger.target(this.ledger, this.settings.perSet);
    const depths = [];
    let lastActivityAt = Date.now();
    let finished = false;

    this.camera = new PoseCamera();
    this.els.sessionStatus.textContent = this.t("startingCamera");
    this.els.sessionCount.textContent = `0 / ${target}`;

    const finish = (reachedTarget) => {
      if (finished) return;
      finished = true;
      this.camera.stop();
      clearInterval(abandonCheck);
      Ledger.sessionEnded(this.ledger, reachedTarget);
      if (calibrating && depths.length) {
        const depth = depthFromSquats(depths);
        if (depth !== null) {
          this.settings.depth = depth;
          saveSettings(this.settings);
        }
      }
      Ledger.saveLedger(this.ledger);
      this.sessionOpen = false;
      this.els.sessionDialog.close();
      this._renderStatus();
    };
    this._closeSession = () => finish(false);

    const abandonCheck = setInterval(() => {
      if ((Date.now() - lastActivityAt) / 1000 > ABANDON_AFTER) finish(false);
    }, 5000);

    this.camera.onFrame = (sample) => {
      const completed = tracker.add(sample);
      if (completed) {
        lastActivityAt = Date.now();
        Ledger.recordSquat(this.ledger);
        depths.push(tracker.lastRepDepth);
        this.els.sessionCount.textContent = `${tracker.count} / ${target}`;
        if (tracker.count >= target) finish(true);
      } else if (sample && tracker.isDeepEnough) {
        lastActivityAt = Date.now();
      }
      this._renderSessionStatus(tracker, calibrating);
    };

    const state = await this.camera.start(this.els.video);
    if (state === "denied") {
      this.els.sessionStatus.textContent = this.t("cameraDenied");
    } else if (state === "noCamera") {
      this.els.sessionStatus.textContent = this.t("noCamera");
    }
  }

  _renderSessionStatus(tracker, calibrating) {
    const s = this.els.sessionStatus;
    switch (tracker.phase) {
      case Phase.SEARCHING:
        s.textContent = this.t("lookingForYou");
        break;
      case Phase.CALIBRATING:
        s.textContent =
          tracker.framing?.kind === Framing.TOO_CLOSE
            ? this.t("stepBack")
            : tracker.framing?.kind === Framing.TOO_FAR
              ? this.t("stepCloser")
              : this.t("holdStill", { pct: Math.round(tracker.stillProgress * 100) });
        break;
      case Phase.COUNTING:
        s.textContent = calibrating ? this.t("calibratingGo") : this.t("go");
        break;
    }
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.squatsApp = new App();
});
