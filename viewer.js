const viewerState = {
  data: ShiftCore.createEmptyData(),
  calendarDate: new Date(),
  selectedDate: ShiftCore.toDateKey(new Date()),
};

const viewerEls = {
  lastUpdated: document.getElementById("lastUpdated"),
  todayHero: document.getElementById("todayHero"),
  todayStatus: document.getElementById("todayStatus"),
  todayDetail: document.getElementById("todayDetail"),
  nextShiftTitle: document.getElementById("nextShiftTitle"),
  nextShiftCountdown: document.getElementById("nextShiftCountdown"),
  monthlyShiftCount: document.getElementById("monthlyShiftCount"),
  monthlyHours: document.getElementById("monthlyHours"),
  calendarTitle: document.getElementById("calendarTitle"),
  calendarGrid: document.getElementById("calendarGrid"),
  dayDetail: document.getElementById("dayDetail"),
  upcomingList: document.getElementById("upcomingList"),
  prevMonthButton: document.getElementById("prevMonthButton"),
  nextMonthButton: document.getElementById("nextMonthButton"),
};

async function initViewer() {
  viewerState.data = await ShiftCore.loadPublicData();
  viewerEls.prevMonthButton.addEventListener("click", () => changeViewerMonth(-1));
  viewerEls.nextMonthButton.addEventListener("click", () => changeViewerMonth(1));
  renderViewer();
}

function renderViewer() {
  viewerState.data = ShiftCore.normalizeData(viewerState.data);
  renderUpdatedAt();
  renderTodayHero();
  renderNextShift();
  renderMonthlySummary();
  renderViewerCalendar();
  renderViewerDayDetail();
  renderUpcomingList();
}

function renderUpdatedAt() {
  viewerEls.lastUpdated.textContent = `最終更新 ${ShiftCore.formatUpdatedAt(viewerState.data.updatedAt)}`;
}

function renderTodayHero() {
  const todayShifts = ShiftCore.getTodayShifts(viewerState.data.shifts);
  viewerEls.todayHero.classList.toggle("has-today-shift", todayShifts.length > 0);

  if (!todayShifts.length) {
    viewerEls.todayStatus.textContent = "今日はありません";
    viewerEls.todayDetail.textContent = "今日のバイト予定は登録されていません。";
    return;
  }

  viewerEls.todayStatus.textContent = "今日はバイトあり";
  viewerEls.todayDetail.textContent = todayShifts
    .map((shift) => `${shift.start}-${shift.end} ${shift.workplace}${shift.memo ? ` / ${shift.memo}` : ""}`)
    .join("、");
}

function renderNextShift() {
  const next = ShiftCore.getNextShift(viewerState.data.shifts);
  if (!next) {
    viewerEls.nextShiftTitle.textContent = "予定なし";
    viewerEls.nextShiftCountdown.textContent = "今後のシフトはありません";
    return;
  }

  viewerEls.nextShiftTitle.textContent = `${ShiftCore.formatShortDate(next.shift.date)} ${next.shift.start}-${next.shift.end}`;
  viewerEls.nextShiftCountdown.textContent = `${next.shift.workplace} / ${ShiftCore.formatCountdown(next.range.start)}`;
}

function renderMonthlySummary() {
  const now = new Date();
  const monthly = viewerState.data.shifts.filter((shift) => {
    const date = ShiftCore.parseDateKey(shift.date);
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  });
  const totalHours = monthly.reduce((sum, shift) => sum + ShiftCore.calculateDurationHours(shift.start, shift.end), 0);
  viewerEls.monthlyShiftCount.textContent = `${monthly.length}件`;
  viewerEls.monthlyHours.textContent = `${ShiftCore.formatHours(totalHours)}時間`;
}

function renderViewerCalendar() {
  const year = viewerState.calendarDate.getFullYear();
  const month = viewerState.calendarDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const start = new Date(firstDay);
  start.setDate(start.getDate() - start.getDay());

  viewerEls.calendarTitle.textContent = `${year}年${month + 1}月`;
  viewerEls.calendarGrid.innerHTML = "";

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
    if (viewerState.selectedDate === dateKey) button.classList.add("selected");
    if (viewerState.data.shifts.some((shift) => shift.date === dateKey)) button.classList.add("has-shift");

    button.addEventListener("click", () => {
      viewerState.selectedDate = dateKey;
      viewerState.calendarDate = new Date(date.getFullYear(), date.getMonth(), 1);
      renderViewerCalendar();
      renderViewerDayDetail();
    });

    viewerEls.calendarGrid.appendChild(button);
  }
}

function renderViewerDayDetail() {
  const shifts = viewerState.data.shifts.filter((shift) => shift.date === viewerState.selectedDate);
  viewerEls.dayDetail.innerHTML = `<h3>${ShiftCore.formatLongDate(viewerState.selectedDate)}</h3>`;

  if (!shifts.length) {
    viewerEls.dayDetail.insertAdjacentHTML("beforeend", `<p>この日のシフトはありません。</p>`);
    return;
  }

  const list = document.createElement("div");
  list.className = "day-detail-list";
  shifts.forEach((shift) => list.appendChild(createViewerShiftCard(shift, true)));
  viewerEls.dayDetail.appendChild(list);
}

function renderUpcomingList() {
  const now = new Date();
  const upcoming = viewerState.data.shifts
    .filter((shift) => ShiftCore.getShiftRange(shift).end > now)
    .slice(0, 5);

  viewerEls.upcomingList.innerHTML = "";
  if (!upcoming.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "これからのシフトはありません。";
    viewerEls.upcomingList.appendChild(empty);
    return;
  }

  upcoming.forEach((shift) => viewerEls.upcomingList.appendChild(createViewerShiftCard(shift, false)));
}

function createViewerShiftCard(shift, compact) {
  const card = document.createElement("article");
  card.className = `shift-card viewer-card ${ShiftCore.getShiftStatus(shift)}`;

  const topline = document.createElement("div");
  topline.className = "shift-topline";
  const title = document.createElement("span");
  title.className = "shift-date";
  title.textContent = compact ? `${shift.start}-${shift.end}` : `${ShiftCore.formatLongDate(shift.date)} ${shift.start}-${shift.end}`;
  topline.appendChild(title);

  if (ShiftCore.getShiftStatus(shift) === "today") topline.appendChild(createBadge("今日", "today-badge"));
  if (ShiftCore.getShiftRange(shift).end.getDate() !== ShiftCore.getShiftRange(shift).start.getDate()) topline.appendChild(createBadge("日付またぎ", ""));
  if (ShiftCore.includesLateNight(shift)) topline.appendChild(createBadge("深夜あり", "late-badge"));

  const meta = document.createElement("div");
  meta.className = "shift-meta";
  meta.innerHTML = `<span><strong>${escapeHtml(shift.workplace)}</strong></span><span>${ShiftCore.formatHours(ShiftCore.calculateDurationHours(shift.start, shift.end))}時間</span>`;

  card.append(topline, meta);
  if (shift.memo) {
    const memo = document.createElement("p");
    memo.className = "memo";
    memo.textContent = shift.memo;
    card.appendChild(memo);
  }
  return card;
}

function createBadge(text, extraClass) {
  const badge = document.createElement("span");
  badge.className = `badge ${extraClass}`.trim();
  badge.textContent = text;
  return badge;
}

function changeViewerMonth(amount) {
  viewerState.calendarDate = new Date(viewerState.calendarDate.getFullYear(), viewerState.calendarDate.getMonth() + amount, 1);
  renderViewerCalendar();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

initViewer();
