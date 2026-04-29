const state = {
  data: ShiftCore.loadLocalData(),
  calendarDate: new Date(),
  selectedDate: ShiftCore.toDateKey(new Date()),
  periodFilter: "all",
  workplaceFilter: "all",
};

const els = {
  form: document.getElementById("shiftForm"),
  shiftId: document.getElementById("shiftId"),
  date: document.getElementById("dateInput"),
  workplace: document.getElementById("workplaceInput"),
  start: document.getElementById("startInput"),
  end: document.getElementById("endInput"),
  wage: document.getElementById("wageInput"),
  memo: document.getElementById("memoInput"),
  formError: document.getElementById("formError"),
  formTitle: document.getElementById("formTitle"),
  submitButton: document.getElementById("submitButton"),
  cancelEditButton: document.getElementById("cancelEditButton"),
  exportJsonButton: document.getElementById("exportJsonButton"),
  exportCsvButton: document.getElementById("exportCsvButton"),
  importJsonButton: document.getElementById("importJsonButton"),
  copyJsonButton: document.getElementById("copyJsonButton"),
  jsonImportInput: document.getElementById("jsonImportInput"),
  jsonMessage: document.getElementById("jsonMessage"),
  clearAllButton: document.getElementById("clearAllButton"),
  periodFilter: document.getElementById("periodFilter"),
  workplaceFilter: document.getElementById("workplaceFilter"),
  resultCount: document.getElementById("resultCount"),
  shiftList: document.getElementById("shiftList"),
  nextShiftTitle: document.getElementById("nextShiftTitle"),
  nextShiftCountdown: document.getElementById("nextShiftCountdown"),
  monthlyPay: document.getElementById("monthlyPay"),
  monthlyHours: document.getElementById("monthlyHours"),
  monthlyShiftCount: document.getElementById("monthlyShiftCount"),
  monthlyAverage: document.getElementById("monthlyAverage"),
  calendarTitle: document.getElementById("calendarTitle"),
  calendarGrid: document.getElementById("calendarGrid"),
  dayDetail: document.getElementById("dayDetail"),
  prevMonthButton: document.getElementById("prevMonthButton"),
  nextMonthButton: document.getElementById("nextMonthButton"),
};

function init() {
  els.date.value = ShiftCore.toDateKey(new Date());
  bindEvents();
  render();
}

function bindEvents() {
  els.form.addEventListener("submit", handleSubmit);
  els.cancelEditButton.addEventListener("click", resetForm);
  els.exportJsonButton.addEventListener("click", exportJson);
  els.exportCsvButton.addEventListener("click", exportCsv);
  els.importJsonButton.addEventListener("click", importJson);
  els.copyJsonButton.addEventListener("click", showCurrentJson);
  els.clearAllButton.addEventListener("click", clearAllData);
  els.periodFilter.addEventListener("change", (event) => {
    state.periodFilter = event.target.value;
    renderShiftList();
  });
  els.workplaceFilter.addEventListener("change", (event) => {
    state.workplaceFilter = event.target.value;
    renderShiftList();
  });
  els.prevMonthButton.addEventListener("click", () => changeCalendarMonth(-1));
  els.nextMonthButton.addEventListener("click", () => changeCalendarMonth(1));
}

function handleSubmit(event) {
  event.preventDefault();
  const draft = readForm();
  const validation = validateShift(draft);

  if (!validation.ok) {
    showFormError(validation.message);
    return;
  }

  const editingId = els.shiftId.value;
  const existing = getExistingShift(editingId);
  const shift = {
    id: editingId || ShiftCore.createId(),
    date: draft.date,
    start: draft.start,
    end: draft.end,
    workplace: draft.workplace,
    memo: draft.memo,
    wage: Number(draft.wage),
    createdAt: existing?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  if (editingId) {
    state.data.shifts = state.data.shifts.map((item) => item.id === editingId ? shift : item);
  } else {
    state.data.shifts.push(shift);
  }

  persist();
  resetForm();
  state.selectedDate = shift.date;
  state.calendarDate = ShiftCore.parseDateKey(shift.date);
  render();
}

function readForm() {
  return {
    id: els.shiftId.value,
    date: els.date.value,
    start: els.start.value,
    end: els.end.value,
    workplace: els.workplace.value.trim(),
    wage: els.wage.value,
    memo: els.memo.value.trim(),
  };
}

function validateShift(shift) {
  if (!shift.date || !shift.start || !shift.end || !shift.workplace || !shift.wage) {
    return { ok: false, message: "日付、時間、勤務先、時給を入力してください。" };
  }

  if (!ShiftCore.isValidTime(shift.start) || !ShiftCore.isValidTime(shift.end)) {
    return { ok: false, message: "時間の形式が正しくありません。" };
  }

  const wage = Number(shift.wage);
  if (!Number.isFinite(wage) || wage <= 0 || wage > 100000) {
    return { ok: false, message: "時給は1円以上100,000円以下で入力してください。" };
  }

  const duration = ShiftCore.calculateDurationHours(shift.start, shift.end);
  if (duration <= 0 || duration > 24) {
    return { ok: false, message: "勤務時間は24時間以内になるように入力してください。" };
  }

  const overlap = state.data.shifts.some((item) => {
    if (item.id === shift.id) return false;
    return ShiftCore.rangesOverlap(ShiftCore.getShiftRange(item), ShiftCore.getShiftRange(shift));
  });

  if (overlap) {
    return { ok: false, message: "同じ時間帯に登録済みのシフトがあります。" };
  }

  return { ok: true };
}

function persist() {
  state.data = ShiftCore.saveLocalData(ShiftCore.createExportData(state.data.shifts));
}

function render() {
  state.data = ShiftCore.normalizeData(state.data);
  renderDashboard();
  renderFilters();
  renderShiftList();
  renderCalendar();
  renderDayDetail();
}

function renderDashboard() {
  const now = new Date();
  const monthly = state.data.shifts.filter((shift) => {
    const date = ShiftCore.parseDateKey(shift.date);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  const totalHours = monthly.reduce((sum, shift) => sum + ShiftCore.calculateDurationHours(shift.start, shift.end), 0);
  const totalPay = monthly.reduce((sum, shift) => sum + ShiftCore.calculatePay(shift), 0);
  const average = monthly.length ? totalHours / monthly.length : 0;
  const next = ShiftCore.getNextShift(state.data.shifts, now);

  els.monthlyPay.textContent = ShiftCore.formatCurrency(totalPay);
  els.monthlyHours.textContent = `${ShiftCore.formatHours(totalHours)}時間`;
  els.monthlyShiftCount.textContent = `${monthly.length}件のシフト`;
  els.monthlyAverage.textContent = `平均 ${ShiftCore.formatHours(average)}時間 / 回`;

  if (!next) {
    els.nextShiftTitle.textContent = "未登録";
    els.nextShiftCountdown.textContent = "今後のシフトはありません";
    return;
  }

  els.nextShiftTitle.textContent = `${ShiftCore.formatShortDate(next.shift.date)} ${next.shift.start}-${next.shift.end}`;
  els.nextShiftCountdown.textContent = `${next.shift.workplace} / ${ShiftCore.formatCountdown(next.range.start, now)}`;
}

function renderFilters() {
  const workplaces = [...new Set(state.data.shifts.map((shift) => shift.workplace))].sort((a, b) => a.localeCompare(b, "ja"));
  const current = state.workplaceFilter;
  els.workplaceFilter.innerHTML = `<option value="all">勤務先すべて</option>`;

  workplaces.forEach((workplace) => {
    const option = document.createElement("option");
    option.value = workplace;
    option.textContent = workplace;
    els.workplaceFilter.appendChild(option);
  });

  state.workplaceFilter = workplaces.includes(current) ? current : "all";
  els.workplaceFilter.value = state.workplaceFilter;
}

function getFilteredShifts() {
  const today = ShiftCore.startOfDay(new Date());
  const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const nextMonthStart = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  const followingMonthStart = new Date(today.getFullYear(), today.getMonth() + 2, 1);

  return state.data.shifts.filter((shift) => {
    const date = ShiftCore.parseDateKey(shift.date);
    if (state.workplaceFilter !== "all" && shift.workplace !== state.workplaceFilter) return false;
    if (state.periodFilter === "thisMonth") return date >= thisMonthStart && date < nextMonthStart;
    if (state.periodFilter === "nextMonth") return date >= nextMonthStart && date < followingMonthStart;
    if (state.periodFilter === "past") return date < today;
    return true;
  });
}

function renderShiftList() {
  const shifts = getFilteredShifts();
  els.resultCount.textContent = `${shifts.length}件`;
  els.shiftList.innerHTML = "";

  if (!shifts.length) {
    els.shiftList.appendChild(createEmptyState("表示できるシフトがありません。"));
    return;
  }

  shifts.forEach((shift) => els.shiftList.appendChild(createShiftCard(shift, true)));
}

function createShiftCard(shift, editable) {
  const status = ShiftCore.getShiftStatus(shift);
  const duration = ShiftCore.calculateDurationHours(shift.start, shift.end);
  const card = document.createElement("article");
  card.className = `shift-card ${status}`;

  const content = document.createElement("div");
  const topline = document.createElement("div");
  topline.className = "shift-topline";

  const date = document.createElement("span");
  date.className = "shift-date";
  date.textContent = `${ShiftCore.formatLongDate(shift.date)} ${shift.start}-${shift.end}`;
  topline.appendChild(date);

  if (status === "today") topline.appendChild(createBadge("今日", "today-badge"));
  if (ShiftCore.getShiftRange(shift).end.getDate() !== ShiftCore.getShiftRange(shift).start.getDate()) topline.appendChild(createBadge("日付またぎ", ""));
  if (ShiftCore.includesLateNight(shift)) topline.appendChild(createBadge("深夜あり", "late-badge"));

  const meta = document.createElement("div");
  meta.className = "shift-meta";
  meta.innerHTML = `
    <span><strong>${escapeHtml(shift.workplace)}</strong></span>
    <span>${ShiftCore.formatHours(duration)}時間</span>
    <span>${ShiftCore.formatCurrency(ShiftCore.calculatePay(shift))}</span>
    <span>時給 ${ShiftCore.formatCurrency(Number(shift.wage))}</span>
  `;

  content.append(topline, meta);
  if (shift.memo) {
    const memo = document.createElement("p");
    memo.className = "memo";
    memo.textContent = shift.memo;
    content.appendChild(memo);
  }

  card.appendChild(content);

  if (editable) {
    const actions = document.createElement("div");
    actions.className = "shift-actions";
    const edit = document.createElement("button");
    edit.className = "small-button";
    edit.type = "button";
    edit.textContent = "編集";
    edit.addEventListener("click", () => startEdit(shift.id));

    const remove = document.createElement("button");
    remove.className = "small-button delete";
    remove.type = "button";
    remove.textContent = "削除";
    remove.addEventListener("click", () => deleteShift(shift.id));
    actions.append(edit, remove);
    card.appendChild(actions);
  }

  return card;
}

function renderCalendar() {
  const year = state.calendarDate.getFullYear();
  const month = state.calendarDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);
  start.setDate(start.getDate() - start.getDay());

  els.calendarTitle.textContent = `${year}年${month + 1}月`;
  els.calendarGrid.innerHTML = "";

  for (let i = 0; i < 42; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    const dateKey = ShiftCore.toDateKey(date);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day";
    button.textContent = date.getDate();
    button.setAttribute("aria-label", ShiftCore.formatLongDate(dateKey));
    if (date.getMonth() !== month) button.classList.add("other-month");
    if (dateKey === ShiftCore.toDateKey(new Date())) button.classList.add("is-today");
    if (state.selectedDate === dateKey) button.classList.add("selected");
    if (state.data.shifts.some((shift) => shift.date === dateKey)) button.classList.add("has-shift");
    button.addEventListener("click", () => {
      state.selectedDate = dateKey;
      state.calendarDate = new Date(date.getFullYear(), date.getMonth(), 1);
      renderCalendar();
      renderDayDetail();
    });
    els.calendarGrid.appendChild(button);
  }
}

function renderDayDetail() {
  const shifts = state.data.shifts.filter((shift) => shift.date === state.selectedDate);
  els.dayDetail.innerHTML = `<h3>${ShiftCore.formatLongDate(state.selectedDate)}</h3>`;

  if (!shifts.length) {
    els.dayDetail.insertAdjacentHTML("beforeend", `<p>この日のシフトはありません。</p>`);
    return;
  }

  const list = document.createElement("div");
  list.className = "day-detail-list";
  shifts.forEach((shift) => {
    const item = document.createElement("div");
    item.className = "mini-shift";
    item.textContent = `${shift.start}-${shift.end} / ${shift.workplace}`;
    list.appendChild(item);
  });
  els.dayDetail.appendChild(list);
}

function changeCalendarMonth(amount) {
  state.calendarDate = new Date(state.calendarDate.getFullYear(), state.calendarDate.getMonth() + amount, 1);
  renderCalendar();
}

function startEdit(id) {
  const shift = getExistingShift(id);
  if (!shift) return;
  els.shiftId.value = shift.id;
  els.date.value = shift.date;
  els.start.value = shift.start;
  els.end.value = shift.end;
  els.workplace.value = shift.workplace;
  els.wage.value = shift.wage;
  els.memo.value = shift.memo || "";
  els.formTitle.textContent = "シフト編集";
  els.submitButton.textContent = "更新する";
  els.cancelEditButton.classList.remove("hidden");
  showFormError("");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteShift(id) {
  const shift = getExistingShift(id);
  if (!shift) return;
  if (!confirm(`${ShiftCore.formatLongDate(shift.date)} ${shift.workplace} のシフトを削除しますか？`)) return;
  state.data.shifts = state.data.shifts.filter((item) => item.id !== id);
  persist();
  render();
}

function clearAllData() {
  if (!state.data.shifts.length) return;
  if (!confirm("登録済みのシフトをすべて削除しますか？この操作は元に戻せません。")) return;
  state.data = ShiftCore.createEmptyData();
  localStorage.removeItem(ShiftCore.STORAGE_KEY);
  resetForm();
  render();
}

function exportJson() {
  const data = ShiftCore.createExportData(state.data.shifts);
  ShiftCore.downloadText("shifts.json", JSON.stringify(data, null, 2), "application/json;charset=utf-8");
  showJsonMessage("JSONを書き出しました。GitHub Pagesでは data/shifts.json として配置してください。");
}

function showCurrentJson() {
  els.jsonImportInput.value = JSON.stringify(ShiftCore.createExportData(state.data.shifts), null, 2);
  showJsonMessage("現在のJSONを表示しました。");
}

function importJson() {
  try {
    const data = ShiftCore.normalizeData(JSON.parse(els.jsonImportInput.value));
    state.data = ShiftCore.saveLocalData(data);
    state.selectedDate = ShiftCore.toDateKey(new Date());
    render();
    showJsonMessage("JSONを取り込みました。");
  } catch {
    showJsonMessage("JSONの形式を確認してください。");
  }
}

function exportCsv() {
  if (!state.data.shifts.length) {
    alert("エクスポートするシフトがありません。");
    return;
  }

  const rows = [
    ["日付", "開始時間", "終了時間", "勤務先名", "勤務時間", "時給", "予想給与", "メモ"],
    ...state.data.shifts.map((shift) => [
      shift.date,
      shift.start,
      shift.end,
      shift.workplace,
      ShiftCore.formatHours(ShiftCore.calculateDurationHours(shift.start, shift.end)),
      shift.wage,
      ShiftCore.calculatePay(shift),
      shift.memo || "",
    ]),
  ];

  const csv = rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\n");
  ShiftCore.downloadText(`shifts-${ShiftCore.toDateKey(new Date())}.csv`, `\uFEFF${csv}`, "text/csv;charset=utf-8");
}

function resetForm() {
  els.form.reset();
  els.shiftId.value = "";
  els.date.value = ShiftCore.toDateKey(new Date());
  els.formTitle.textContent = "シフト登録";
  els.submitButton.textContent = "登録する";
  els.cancelEditButton.classList.add("hidden");
  showFormError("");
}

function getExistingShift(id) {
  return state.data.shifts.find((shift) => shift.id === id);
}

function createBadge(text, extraClass) {
  const badge = document.createElement("span");
  badge.className = `badge ${extraClass}`.trim();
  badge.textContent = text;
  return badge;
}

function createEmptyState(text) {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  empty.textContent = text;
  return empty;
}

function showFormError(message) {
  els.formError.textContent = message;
}

function showJsonMessage(message) {
  els.jsonMessage.textContent = message;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

init();
