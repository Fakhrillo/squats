// O'zbek / Rus / Ingliz lug'ati. Tezdukon loyihasidagi uz/ru konvensiyasiga mos, ustiga ingliz qo'shilgan.

const dict = {
  en: {
    headline: "Squats",
    allCaughtUp: "All caught up",
    squatOwed: "1 squat owed",
    squatsOwed: "{n} squats owed",
    doneToday: "{n} done today",
    doASet: "Do a set of {n}",
    doOneSquat: "Do 1 squat",
    doSquats: "Do {n} squats",
    pause: "Pause for an hour",
    resume: "Resume reminders",
    calibrate: "Measure my squat depth",
    turnOnReminders: "Turn on reminders",
    settings: "Settings",
    perSet: "Squats per set",
    remindEvery: "Remind every",
    minutes: "minutes",
    oweAtMost: "Owe at most",
    squatsWord: "squats",
    playSound: "Play a sound",
    onlyWorkingHours: "Only during working hours",
    from: "From",
    to: "to",
    hoursHint: "(24h, local time)",
    weekdaysOnly: "Weekdays only",
    disclaimer:
      "Runs entirely in your browser. The camera is only on while a set is open, and nothing is ever recorded or sent anywhere.",
    startingCamera: "Starting camera…",
    close: "Close",
    pausedUntil: "(paused until {time})",
    outsideHours: "(outside working hours)",
    notificationsDenied: "Notifications were not allowed; the owed-squats banner will not show.",
    cameraDenied: "Camera permission denied — allow camera access and try again.",
    noCamera: "No camera found.",
    lookingForYou: "Looking for you…",
    stepBack: "Step back a little.",
    stepCloser: "Step closer.",
    holdStill: "Hold still… {pct}%",
    go: "Go!",
    calibratingGo: "Squat, holding nothing back — we're measuring your depth.",
    carriedOver: "{n} squats — {carried} carried over",
    timeForSquats: "Time for {n} squats",
  },
  uz: {
    headline: "Mashqlar",
    allCaughtUp: "Hammasi bajarildi",
    squatOwed: "1 ta o'tirib-turish qarz",
    squatsOwed: "{n} ta o'tirib-turish qarz",
    doneToday: "Bugun {n} ta bajarildi",
    doASet: "{n} tadan bir to'plam bajaring",
    doOneSquat: "1 ta o'tirib-turish bajaring",
    doSquats: "{n} ta o'tirib-turish bajaring",
    pause: "Bir soatga to'xtatish",
    resume: "Eslatmalarni davom ettirish",
    calibrate: "Chuqurligimni o'lchash",
    turnOnReminders: "Eslatmalarni yoqish",
    settings: "Sozlamalar",
    perSet: "Bir to'plamdagi miqdor",
    remindEvery: "Har necha daqiqada eslatish",
    minutes: "daqiqa",
    oweAtMost: "Eng ko'p qarzdorlik",
    squatsWord: "ta",
    playSound: "Tovush chalish",
    onlyWorkingHours: "Faqat ish vaqtida",
    from: "Soat",
    to: "dan",
    hoursHint: "(24 soatlik, mahalliy vaqt)",
    weekdaysOnly: "Faqat ish kunlari",
    disclaimer:
      "To'liq brauzeringizda ishlaydi. Kamera faqat to'plam ochiq paytida yoniq, hech narsa yozilmaydi va hech qayerga yuborilmaydi.",
    startingCamera: "Kamera ishga tushmoqda…",
    close: "Yopish",
    pausedUntil: "(to'xtatilgan, {time} gacha)",
    outsideHours: "(ish vaqtidan tashqarida)",
    notificationsDenied: "Bildirishnomalarga ruxsat berilmadi; qarzdorlik haqida banner ko'rinmaydi.",
    cameraDenied: "Kameraga ruxsat berilmadi — ruxsat bering va qayta urinib ko'ring.",
    noCamera: "Kamera topilmadi.",
    lookingForYou: "Sizni qidirmoqda…",
    stepBack: "Biroz orqaga turing.",
    stepCloser: "Yaqinroq turing.",
    holdStill: "Qimirlamang… {pct}%",
    go: "Boshlang!",
    calibratingGo: "To'liq pastga o'tiring — chuqurligingizni o'lchayapmiz.",
    carriedOver: "{n} ta — {carried} tasi o'tgandan qolgan",
    timeForSquats: "{n} ta o'tirib-turish vaqti keldi",
  },
  ru: {
    headline: "Приседания",
    allCaughtUp: "Всё выполнено",
    squatOwed: "Должны 1 приседание",
    squatsOwed: "Должны {n} приседаний",
    doneToday: "Сегодня выполнено: {n}",
    doASet: "Сделать подход из {n}",
    doOneSquat: "Сделать 1 приседание",
    doSquats: "Сделать {n} приседаний",
    pause: "Пауза на час",
    resume: "Возобновить напоминания",
    calibrate: "Измерить глубину приседа",
    turnOnReminders: "Включить напоминания",
    settings: "Настройки",
    perSet: "Приседаний в подходе",
    remindEvery: "Напоминать каждые",
    minutes: "минут",
    oweAtMost: "Максимальный долг",
    squatsWord: "приседаний",
    playSound: "Звуковой сигнал",
    onlyWorkingHours: "Только в рабочее время",
    from: "С",
    to: "до",
    hoursHint: "(24ч, местное время)",
    weekdaysOnly: "Только по будням",
    disclaimer:
      "Работает полностью в браузере. Камера включена только пока открыт подход, ничего не записывается и никуда не отправляется.",
    startingCamera: "Запуск камеры…",
    close: "Закрыть",
    pausedUntil: "(на паузе до {time})",
    outsideHours: "(вне рабочего времени)",
    notificationsDenied: "Уведомления не разрешены; баннер о долге не будет показан.",
    cameraDenied: "Доступ к камере запрещён — разрешите доступ и попробуйте снова.",
    noCamera: "Камера не найдена.",
    lookingForYou: "Ищем вас…",
    stepBack: "Отойдите немного назад.",
    stepCloser: "Подойдите ближе.",
    holdStill: "Замрите… {pct}%",
    go: "Начали!",
    calibratingGo: "Приседайте как обычно — измеряем глубину.",
    carriedOver: "{n} — {carried} перенесено с прошлого раза",
    timeForSquats: "Пора сделать {n} приседаний",
  },
};

const LOCALE_KEY = "squats.locale.v1";

export function detectLocale() {
  try {
    const saved = localStorage.getItem(LOCALE_KEY);
    if (saved && dict[saved]) return saved;
  } catch {
    /* ignore */
  }
  const lang = (navigator.language || "en").slice(0, 2).toLowerCase();
  return dict[lang] ? lang : "en";
}

export function saveLocale(locale) {
  try {
    localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    /* ignore */
  }
}

export function t(locale, key, vars = {}) {
  const template = (dict[locale] && dict[locale][key]) ?? dict.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name) => (name in vars ? String(vars[name]) : `{${name}}`));
}

export const locales = Object.keys(dict);
