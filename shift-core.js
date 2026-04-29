const ShiftCore = (() => {
  const STORAGE_KEY = "family-shift-data-v2";
  const DATA_URL = "data/shifts.json";

  function createEmptyData() {
    return {
      version: 1,
      updatedAt: new Date().toISOString(),
      shifts: [],
    };
  }

  function normalizeData(input) {
    const source = Array.isArray(input) ? { shifts: input } : input || {};
    const data = {
      version: Number(source.version) || 1,
      updatedAt: source.updatedAt || new Date().toISOString(),
      shifts: Array.isArray(source.shifts) ? source.shifts.filter(isStoredShift).map(normalizeShift) : [],
    };
    data.shifts.sort((a, b) => getShiftRange(a).start - getShiftRange(b).start);
    return data;
  }

  function normalizeShift(shift) {
    return {
      id: String(shift.id || createId()),
      date: shift.date,
      start: shift.start,
      end: shift.end,
      workplace: String(shift.workplace || "").trim(),
      memo: String(shift.memo || "").trim(),
      wage: Number(shift.wage || 0),
      createdAt: shift.createdAt || new Date().toISOString(),
      updatedAt: shift.updatedAt || new Date().toISOString(),
    };
  }

  function isStoredShift(shift) {
    return shift &&
      typeof shift.date === "string" &&
      typeof shift.start === "string" &&
      typeof shift.end === "string" &&
      typeof shift.workplace === "string" &&
      isValidTime(shift.start) &&
      isValidTime(shift.end) &&
      Number.isFinite(Number(shift.wage));
  }

  function loadLocalData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeData(JSON.parse(raw)) : createEmptyData();
    } catch {
      return createEmptyData();
    }
  }

  function saveLocalData(data) {
    const next = normalizeData({
      ...data,
      updatedAt: new Date().toISOString(),
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  }

  async function loadPublicData() {
    try {
      const response = await fetch(DATA_URL, { cache: "no-store" });
      if (!response.ok) throw new Error("JSONを読み込めませんでした。");
      return normalizeData(await response.json());
    } catch {
      return loadLocalData();
    }
  }

  function createExportData(shifts) {
    return normalizeData({
      version: 1,
      updatedAt: new Date().toISOString(),
      shifts,
    });
  }

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `shift-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function isValidTime(value) {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function getShiftRange(shift) {
    const start = new Date(`${shift.date}T${shift.start}:00`);
    const end = new Date(`${shift.date}T${shift.end}:00`);
    if (end <= start) end.setDate(end.getDate() + 1);
    return { start, end };
  }

  function rangesOverlap(a, b) {
    return a.start < b.end && b.start < a.end;
  }

  function calculateDurationHours(start, end) {
    const [startHour, startMinute] = start.split(":").map(Number);
    const [endHour, endMinute] = end.split(":").map(Number);
    let minutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
    if (minutes <= 0) minutes += 24 * 60;
    return minutes / 60;
  }

  function calculatePay(shift) {
    return Math.round(calculateDurationHours(shift.start, shift.end) * Number(shift.wage));
  }

  function includesLateNight(shift) {
    const range = getShiftRange(shift);
    const cursor = new Date(range.start);
    cursor.setMinutes(0, 0, 0);

    while (cursor < range.end) {
      const hour = cursor.getHours();
      if (hour >= 22 || hour < 5) return true;
      cursor.setHours(cursor.getHours() + 1);
    }
    return false;
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function parseDateKey(dateKey) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function toDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getShiftStatus(shift) {
    const today = toDateKey(new Date());
    if (shift.date === today) return "today";
    if (parseDateKey(shift.date) < startOfDay(new Date())) return "past";
    return "future";
  }

  function getNextShift(shifts, now = new Date()) {
    return shifts
      .map((shift) => ({ shift, range: getShiftRange(shift) }))
      .filter((item) => item.range.end > now)
      .sort((a, b) => a.range.start - b.range.start)[0] || null;
  }

  function getTodayShifts(shifts, today = new Date()) {
    const key = toDateKey(today);
    return shifts.filter((shift) => shift.date === key);
  }

  function formatLongDate(dateKey) {
    return new Intl.DateTimeFormat("ja-JP", {
      month: "numeric",
      day: "numeric",
      weekday: "short",
    }).format(parseDateKey(dateKey));
  }

  function formatShortDate(dateKey) {
    return new Intl.DateTimeFormat("ja-JP", {
      month: "numeric",
      day: "numeric",
    }).format(parseDateKey(dateKey));
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat("ja-JP", {
      style: "currency",
      currency: "JPY",
      maximumFractionDigits: 0,
    }).format(value);
  }

  function formatHours(value) {
    return new Intl.NumberFormat("ja-JP", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);
  }

  function formatCountdown(target, now = new Date()) {
    const diff = target - now;
    if (diff <= 0) return "開始時刻を過ぎています";

    const totalHours = Math.ceil(diff / (1000 * 60 * 60));
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;

    if (days > 0 && hours > 0) return `あと${days}日${hours}時間`;
    if (days > 0) return `あと${days}日`;
    return `あと${hours}時間`;
  }

  function formatUpdatedAt(value) {
    if (!value) return "更新日時なし";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "更新日時なし";
    return new Intl.DateTimeFormat("ja-JP", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date);
  }

  function downloadText(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return {
    STORAGE_KEY,
    createEmptyData,
    normalizeData,
    loadLocalData,
    saveLocalData,
    loadPublicData,
    createExportData,
    createId,
    isValidTime,
    getShiftRange,
    rangesOverlap,
    calculateDurationHours,
    calculatePay,
    includesLateNight,
    startOfDay,
    parseDateKey,
    toDateKey,
    getShiftStatus,
    getNextShift,
    getTodayShifts,
    formatLongDate,
    formatShortDate,
    formatCurrency,
    formatHours,
    formatCountdown,
    formatUpdatedAt,
    downloadText,
  };
})();
