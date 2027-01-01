const STORAGE_KEY = "pushup-103k-v1";
const TOTAL_DAYS = 365;
const BASE = 100;
const TOTAL_TARGET = 103295;

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat("en-US");

function localISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function parseISO(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}
function dayDiff(a, b) {
  return Math.round((parseISO(a) - parseISO(b)) / 86400000);
}
function targetForDay(day) {
  if (day < 1 || day > TOTAL_DAYS) return 0;
  return BASE + day;
}
function expectedThrough(day) {
  const clamped = Math.max(0, Math.min(TOTAL_DAYS, day));
  return BASE * clamped + (clamped * (clamped + 1)) / 2;
}

let state = loadState();
let deferredInstallPrompt = null;

function defaultState() {
  return { startDate: "2027-01-01", logs: {} };
}
function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (parsed && typeof parsed === "object" && parsed.logs) {
      return { ...defaultState(), ...parsed };
    }
  } catch (_) {}
  return defaultState();
}
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function todayISO() { return localISO(); }
function currentDay() { return dayDiff(todayISO(), state.startDate) + 1; }
function setsFor(dateISO) { return Array.isArray(state.logs[dateISO]) ? state.logs[dateISO] : []; }
function totalFor(dateISO) { return setsFor(dateISO).reduce((sum, n) => sum + Number(n || 0), 0); }
function allTotal() {
  return Object.values(state.logs).flat().reduce((sum, n) => sum + Number(n || 0), 0);
}
function dateForDay(day) { return localISO(addDays(parseISO(state.startDate), day - 1)); }
function prettyDate(dateISO) {
  return parseISO(dateISO).toLocaleDateString(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric"
  });
}

// The first version converted local midnight to UTC, which put Japan one day
// behind. Move any Day 1 sets saved under 2026-12-31 into 2027-01-01 once.
if (!state.timezoneFixV2) {
  const buggyDate = localISO(addDays(parseISO(state.startDate), -1));
  if (todayISO() === state.startDate && Array.isArray(state.logs[buggyDate]) && state.logs[buggyDate].length) {
    state.logs[state.startDate] = [...setsFor(state.startDate), ...state.logs[buggyDate]];
    delete state.logs[buggyDate];
  }
  state.timezoneFixV2 = true;
  saveState();
}

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2200);
}

function addPushups(amount) {
  const n = Math.floor(Number(amount));
  if (!Number.isFinite(n) || n <= 0) return;
  const today = todayISO();
  if (!state.logs[today]) state.logs[today] = [];
  state.logs[today].push(n);
  saveState();
  render();
  const day = currentDay();
  const target = targetForDay(day);
  const done = totalFor(today);
  toast(done >= target && target ? `Day ${day} complete. ${fmt.format(done)} done.` : `+${n} logged. ${fmt.format(Math.max(0, target - done))} left today.`);
}

function render() {
  const today = todayISO();
  const day = currentDay();
  const displayDay = Math.max(1, Math.min(TOTAL_DAYS, day));
  const target = targetForDay(day);
  const done = totalFor(today);
  const total = allTotal();
  const remaining = Math.max(0, TOTAL_TARGET - total);

  $("dateLabel").textContent = prettyDate(today);
  $("dayNumber").textContent = day < 1 ? "0" : day > TOTAL_DAYS ? "365+" : String(day);
  $("todayDone").textContent = fmt.format(done);
  $("todayTarget").textContent = fmt.format(target || targetForDay(displayDay));
  $("todayBar").style.width = `${target ? Math.min(100, (done / target) * 100) : 100}%`;

  if (day < 1) {
    $("todayMessage").textContent = `Challenge starts ${prettyDate(state.startDate)}. You can still log practice reps.`;
  } else if (day > TOTAL_DAYS) {
    $("todayMessage").textContent = "The year is complete. Reset the start date to run it again.";
  } else if (done >= target) {
    $("todayMessage").textContent = `Done. Day ${day} target smashed${done > target ? ` by ${fmt.format(done - target)}` : ""}.`;
  } else if (done === 0) {
    $("todayMessage").textContent = `Log your first set. ${fmt.format(target)} total today.`;
  } else {
    $("todayMessage").textContent = `${fmt.format(target - done)} left today. Keep the sets clean.`;
  }

  const sets = setsFor(today);
  $("setsToday").textContent = sets.length
    ? `Sets today: ${sets.map((n) => fmt.format(n)).join(" + ")} = ${fmt.format(done)}`
    : "No sets logged yet.";

  let completeDays = 0;
  for (let d = 1; d <= TOTAL_DAYS; d++) {
    if (totalFor(dateForDay(d)) >= targetForDay(d)) completeDays++;
  }

  let streak = 0;
  let cursor = day;
  if (cursor >= 1 && cursor <= TOTAL_DAYS && totalFor(dateForDay(cursor)) < targetForDay(cursor)) cursor--;
  while (cursor >= 1 && totalFor(dateForDay(cursor)) >= targetForDay(cursor)) {
    streak++;
    cursor--;
  }

  $("totalDone").textContent = fmt.format(total);
  $("totalLeft").textContent = fmt.format(remaining);
  $("daysComplete").textContent = fmt.format(completeDays);
  $("streak").textContent = fmt.format(streak);

  const percent = Math.min(100, (total / TOTAL_TARGET) * 100);
  $("yearPercent").textContent = `${percent.toFixed(percent < 1 ? 2 : 1)}%`;
  $("yearBar").style.width = `${percent}%`;

  const expected = expectedThrough(Math.max(0, Math.min(TOTAL_DAYS, day - 1))) + (day >= 1 && day <= TOTAL_DAYS ? Math.min(done, target) : 0);
  const fullExpected = expectedThrough(day);
  $("expectedByNow").textContent = `Full target through today: ${fmt.format(fullExpected)}`;
  const pace = total - fullExpected;
  $("pace").textContent = day < 1 ? "Pace: not started" : pace >= 0 ? `Pace: +${fmt.format(pace)} ahead` : `Pace: ${fmt.format(Math.abs(pace))} behind`;

  const upcoming = [];
  for (let d = Math.max(1, day); d <= Math.min(TOTAL_DAYS, Math.max(1, day) + 6); d++) {
    upcoming.push(`<div><span>Day ${d} · ${prettyDate(dateForDay(d))}</span><strong>${fmt.format(targetForDay(d))}</strong></div>`);
  }
  $("upcoming").innerHTML = upcoming.join("") || "<div><span>Challenge complete</span><strong>103,295</strong></div>";

  const history = [];
  const lastDay = Math.min(TOTAL_DAYS, Math.max(day, 1));
  for (let d = lastDay; d >= Math.max(1, lastDay - 13); d--) {
    const date = dateForDay(d);
    const amount = totalFor(date);
    const goal = targetForDay(d);
    const cls = amount >= goal ? "done" : d < day ? "missed" : "";
    const status = amount >= goal ? "Complete" : d === day ? "Today" : amount ? "Partial" : "Missed";
    history.push(`<div class="${cls}"><span>Day ${d} · ${prettyDate(date)}<br><small class="muted">${status}</small></span><strong>${fmt.format(amount)} / ${fmt.format(goal)}</strong></div>`);
  }
  $("history").innerHTML = history.join("");
  $("startDate").value = state.startDate;
}

document.querySelectorAll("[data-add]").forEach((button) => {
  button.addEventListener("click", () => addPushups(button.dataset.add));
});

$("customForm").addEventListener("submit", (event) => {
  event.preventDefault();
  addPushups($("customInput").value);
  $("customInput").value = "";
});

$("undoBtn").addEventListener("click", () => {
  const today = todayISO();
  const sets = setsFor(today);
  if (!sets.length) return toast("No set to undo today.");
  const removed = sets.pop();
  state.logs[today] = sets;
  saveState();
  render();
  toast(`Removed last set of ${removed}.`);
});

$("completeBtn").addEventListener("click", () => {
  const day = currentDay();
  const target = targetForDay(day);
  const left = target - totalFor(todayISO());
  if (!target) return toast("No target for today.");
  if (left <= 0) return toast("Today is already complete.");
  addPushups(left);
});

$("startDate").addEventListener("change", (event) => {
  if (!event.target.value) return;
  state.startDate = event.target.value;
  saveState();
  render();
  toast("Start date updated.");
});

$("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pushup-103k-backup-${todayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

$("importInput").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || typeof parsed !== "object" || !parsed.logs) throw new Error("Invalid backup");
    state = { ...defaultState(), ...parsed };
    saveState();
    render();
    toast("Backup imported.");
  } catch (_) {
    toast("That backup file is not valid.");
  }
  event.target.value = "";
});

$("resetBtn").addEventListener("click", () => {
  if (!confirm("Reset all push-up data on this device? Export a backup first if you want to keep it.")) return;
  state = defaultState();
  saveState();
  render();
  toast("All data reset.");
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  $("installBtn").hidden = false;
});

$("installBtn").addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("installBtn").hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js"));
}

render();
