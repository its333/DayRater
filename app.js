// DayRater — rate each day 1–10. All data stays on this device (localStorage).

const MAX = 10;
const STORAGE_KEY = "dayrater";
const MOODS = ["Awful", "Very bad", "Bad", "Meh", "Okay", "Decent", "Good", "Great", "Amazing", "Perfect"];

/* ---------------- Dates (local calendar days as "YYYY-MM-DD") ---------------- */

const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function parseKey(k) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return keyOf(d) === k ? d : null;
}
function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return keyOf(d);
}
function daysBetween(a, b) {
  const x = parseKey(a), y = parseKey(b);
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5);
}
function dateRange(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

const fmt = (o) => new Intl.DateTimeFormat("en-US", o);
const F = {
  weekday: fmt({ weekday: "long" }),
  long: fmt({ month: "long", day: "numeric", year: "numeric" }),
  medium: fmt({ weekday: "short", month: "short", day: "numeric", year: "numeric" }),
  since: fmt({ month: "short", day: "numeric", year: "numeric" }),
  month: fmt({ month: "long", year: "numeric" }),
  monthDay: fmt({ month: "short", day: "numeric" }),
  monthYear: fmt({ month: "short", year: "numeric" }),
  dow: fmt({ weekday: "short" }),
  narrow: fmt({ weekday: "narrow" }),
};
const f = (name, k) => F[name].format(parseKey(k));
function relative(k) {
  const d = daysBetween(k, today);
  return d === 0 ? "Today" : d === 1 ? "Yesterday" : f("medium", k);
}

/* ---------------- Rating colors: red (1) → amber → green (10) ---------------- */

function ratingRGB(v) {
  const t = Math.min(1, Math.max(0, (v - 1) / (MAX - 1)));
  const h = 4 + t * 128, s = 0.62, val = 0.86;
  const c = val * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = val - c;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : [0, c, x];
  return [r + m, g + m, b + m];
}
const hex = (rgb) => "#" + rgb.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
const ratingColor = (v) => hex(ratingRGB(v));
function onColor(v) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = ratingRGB(v).map(lin);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.42 ? "rgba(0,0,0,.87)" : "#fff";
}
const colorVars = (v) => `--c:${ratingColor(v)};--fg:${onColor(v)}`;
const mood = (v) => MOODS[v - 1] || "";
const label = (e) => (e === null ? "Blank" : `${e}/${MAX} · ${mood(e)}`);

/* ---------------- Store ---------------- */

let today = keyOf(new Date());
const store = { entries: {}, start: today, showRecent: false };

function load() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* first run or corrupt */ }
  for (const [k, v] of Object.entries(saved.entries || {})) {
    if (parseKey(k) && (v === null || (Number.isInteger(v) && v >= 1 && v <= MAX))) store.entries[k] = v;
  }
  store.showRecent = saved.showRecent === true;
  const candidates = [today, ...Object.keys(store.entries)];
  if (parseKey(saved.start)) candidates.push(saved.start);
  store.start = candidates.sort()[0];
  save();
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    toast("Couldn't save — storage is unavailable");
  }
}
function put(k, v) {
  store.entries[k] = v;
  if (k < store.start) store.start = k;
  save();
  changed();
}
const rate = (k, v) => put(k, v);
const blank = (k) => put(k, null);
function clearDay(k) {
  delete store.entries[k];
  save();
  changed();
}
const has = (k) => Object.prototype.hasOwnProperty.call(store.entries, k);

/** Past days (start inclusive, today exclusive) with no rating and not blanked, newest first. */
function missed() {
  const out = [];
  for (let k = addDays(today, -1); k >= store.start; k = addDays(k, -1)) if (!has(k)) out.push(k);
  return out;
}

/** CSV of every recorded day, oldest first: date,rating,status (rating empty for blank days). Same format as the Android app. */
function toCsv() {
  let s = "date,rating,status\n";
  for (const k of Object.keys(store.entries).sort()) {
    const v = store.entries[k];
    s += `${k},${v ?? ""},${v === null ? "blank" : "rated"}\n`;
  }
  return s;
}
function parseCsv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const cols = line.trim().split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    if (!parseKey(cols[0])) continue;
    const rating = cols[1] || "";
    const status = (cols[2] || "").toLowerCase();
    const n = /^\d+$/.test(rating) ? +rating : NaN;
    if (rating === "" && (status === "blank" || status === "")) out[cols[0]] = null;
    else if (n >= 1 && n <= MAX) out[cols[0]] = n;
  }
  return out;
}
function importCsv(text) {
  const parsed = parseCsv(text);
  for (const [k, v] of Object.entries(parsed)) {
    store.entries[k] = v;
    if (k < store.start) store.start = k;
  }
  save();
  changed();
  return Object.keys(parsed).length;
}

/* ---------------- Helpers ---------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const ICON = {
  settings: '<svg viewBox="0 0 24 24"><path d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><path d="M9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm2-7h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M15.41 7.41 14 6l-6 6 6 6 1.41-1.41L10.83 12z"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M10 6 8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z"/></svg>',
};
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const buzz = () => navigator.vibrate?.(12);

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
}

function pickerHTML(selected) {
  let h = '<div class="picker">';
  for (let n = 1; n <= MAX; n++) {
    h += `<button class="tile${n === selected ? " selected" : ""}" data-rate="${n}" aria-label="Rate ${n} out of ${MAX}" aria-pressed="${n === selected}"
      style="${colorVars(n)};--soft:color-mix(in srgb, ${ratingColor(n)} 18%, var(--surface))">${n}</button>`;
  }
  return h + "</div>";
}
function setPicker(root, selected) {
  root.querySelectorAll(".tile").forEach((b) => {
    const on = +b.dataset.rate === selected;
    b.classList.toggle("selected", on);
    b.setAttribute("aria-pressed", on);
  });
}

/* ---------------- Today ---------------- */

const todayEl = $("#today");
let heroKey = null;

function buildToday() {
  todayEl.innerHTML = `
    <div class="today-wrap">
      <div class="today-head">
        <div class="today-top">
          <span class="eyebrow">TODAY</span>
          <button class="icon-btn" data-action="settings" aria-label="Settings">${ICON.settings}</button>
        </div>
        <div class="weekday"></div>
        <div class="longdate"></div>
      </div>
      <div class="today-main">
        <div class="hero"></div>
        <div class="today-picker">${pickerHTML(null)}</div>
        <div class="status"></div>
        <div class="missed-slot"></div>
      </div>
      <div class="today-foot"></div>
    </div>`;
}

function renderToday() {
  const e = store.entries[today];
  const rated = has(today);
  $(".weekday", todayEl).textContent = f("weekday", today);
  $(".longdate", todayEl).textContent = f("long", today);

  if (rated && e !== null) todayEl.style.setProperty("--tint", ratingColor(e) + "4d");
  else todayEl.style.removeProperty("--tint");

  const key = rated ? String(e) : "none";
  if (key !== heroKey) {
    heroKey = key;
    $(".hero", todayEl).innerHTML = !rated
      ? `<div class="hero-q">How was your day?</div><div class="hero-sub">Tap a number — it saves instantly</div>`
      : e === null
        ? `<div class="blank-dash">—</div><div class="blank-label">Left blank</div>`
        : `<div class="score"><span class="score-n">${e}</span><span class="score-of">/${MAX}</span></div>
           <span class="mood" style="${colorVars(e)}">${mood(e)}</span>`;
  }

  setPicker(todayEl, rated ? e : null);

  $(".status", todayEl).innerHTML = rated
    ? `${ICON.check}<span>Saved</span><button class="text-btn" data-action="clear-today">Clear</button>`
    : `<button class="text-btn" data-action="blank-today">Leave today blank</button>`;

  const m = missed();
  const slot = $(".missed-slot", todayEl);
  if (!m.length) slot.innerHTML = "";
  else {
    const title = m.length === 1 ? "1 day needs a rating" : `${m.length} days need a rating`;
    const existing = $(".missed-title", slot);
    if (existing) existing.textContent = title;
    else slot.innerHTML = `
      <div class="missed">
        ${ICON.calendar}
        <div class="missed-text"><div class="missed-title">${title}</div><div class="missed-sub">Rate them or leave them blank</div></div>
        <button class="filled-btn" data-action="catch-up">Catch up</button>
      </div>`;
  }

  $(".today-foot", todayEl).innerHTML = store.showRecent ? pastWeekHTML() : "";
}

function pastWeekHTML() {
  let h = '<div class="week-title">Past week</div><div class="week">';
  for (let i = 7; i >= 1; i--) {
    const k = addDays(today, -i);
    const v = store.entries[k];
    const style = Number.isInteger(v) ? ` style="${colorVars(v)}"` : "";
    h += `<div class="week-day"><div class="week-box"${style}>${Number.isInteger(v) ? v : has(k) ? "–" : "·"}</div>
          <span class="week-label">${f("dow", k)}</span></div>`;
  }
  return h + "</div>";
}

/* ---------------- Graph ---------------- */

const graphEl = $("#graph");
const RANGES = [["1W", 7], ["1M", 30], ["3M", 90], ["1Y", 365], ["All", null]];
let graphRange = "1M";
let calMonth = today.slice(0, 7);
let chartSel = null;
let chart = null; // data for the current chart

const firstDow = (() => {
  try {
    const loc = new Intl.Locale(navigator.language || "en-US");
    const info = loc.getWeekInfo?.() || loc.weekInfo;
    if (info?.firstDay) return info.firstDay % 7; // 1=Mon … 7=Sun → JS 0=Sun
  } catch { /* fall through */ }
  return 0;
})();

function renderGraph() {
  const span = RANGES.find((r) => r[0] === graphRange)[1];
  const start = span ? addDays(today, -(span - 1)) : [store.start, addDays(today, -6)].sort()[0];
  const days = dateRange(start, today);
  const points = days.map((k) => (has(k) ? store.entries[k] : undefined));
  const values = points.filter(Number.isInteger);
  const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  let prevAvg = null;
  if (span) {
    const prev = dateRange(addDays(start, -span), addDays(start, -1)).map((k) => store.entries[k]).filter(Number.isInteger);
    if (prev.length) prevAvg = prev.reduce((a, b) => a + b, 0) / prev.length;
  }
  if (!chart || chart.days[0] !== days[0] || chart.days.length !== days.length) chartSel = null;
  chart = { days, points, avg, weekday: graphRange === "1W" };

  let trend = "", trendColor = "";
  if (avg !== null && prevAvg !== null) {
    const d = avg - prevAvg;
    if (Math.abs(d) < 0.05) trend = "Same as before";
    else {
      trend = `${d > 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(1)} vs before`;
      trendColor = d > 0 ? "var(--up)" : "var(--down)";
    }
  }
  const best = values.length ? Math.max(...values) : null;

  const scroll = graphEl.scrollTop;
  graphEl.innerHTML = `
    <div class="graph-wrap">
      <div class="graph-title">Your days</div>
      <div class="graph-sub">Tracking since ${f("since", store.start)}</div>
      <div class="segmented" role="group" aria-label="Range">
        ${RANGES.map(([l]) => `<button class="${l === graphRange ? "on" : ""}" data-range="${l}" aria-pressed="${l === graphRange}">${l}</button>`).join("")}
      </div>
      <div class="card chart-card">
        <div class="chart-head"></div>
        <div class="chart-box"></div>
      </div>
      <div class="stats">
        ${stat("Average", avg === null ? "–" : avg.toFixed(1), trend, trendColor)}
        ${stat("Best", best ?? "–", best ? mood(best) : "")}
        ${stat("Rated", values.length, `of ${days.length} days`)}
      </div>
      <div class="card cal">${calendarHTML()}</div>
    </div>`;
  graphEl.scrollTop = scroll;
  drawChart();
}

function stat(name, value, sub, color = "") {
  return `<div class="stat"><div class="stat-label">${name}</div><div class="stat-value">${value}</div>
    <div class="stat-sub"${color ? ` style="color:${color}"` : ""}>${sub || "&nbsp;"}</div></div>`;
}

const CH = { left: 24, right: 10, top: 8, bottom: 22, height: 200 };

function drawChart() {
  const box = $(".chart-box", graphEl), head = $(".chart-head", graphEl);
  if (!box || !chart) return;
  const { days, points, avg, weekday } = chart;
  const n = days.length;
  const W = box.clientWidth || 340, H = CH.height;
  const w = W - CH.left - CH.right, h = H - CH.top - CH.bottom, base = CH.top + h;
  const x = (i) => CH.left + (n <= 1 ? w / 2 : (i * w) / (n - 1));
  const y = (v) => CH.top + h * (1 - (v - 1) / (MAX - 1));
  const values = points.map((p) => (Number.isInteger(p) ? p : null));
  const dense = n > 62;
  const line = dense
    ? values.map((_, i) => {
        const win = values.slice(Math.max(0, i - 6), i + 1).filter((v) => v !== null);
        return win.length ? win.reduce((a, b) => a + b, 0) / win.length : null;
      })
    : values;

  let s = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>
    <linearGradient id="fillGrad" gradientUnits="userSpaceOnUse" x1="0" y1="${CH.top}" x2="0" y2="${base}">
      <stop offset="0" style="stop-color:var(--primary);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--primary);stop-opacity:0"/>
    </linearGradient></defs>`;

  for (const t of [1, 4, 7, 10]) {
    const yy = y(t);
    s += `<line x1="${CH.left}" x2="${CH.left + w}" y1="${yy}" y2="${yy}" style="stroke:var(--outline-variant);stroke-opacity:${t === 1 ? 0.9 : 0.4}" stroke-width="1"/>
      <text class="chart-label" x="${CH.left - 8}" y="${yy}" text-anchor="end" dominant-baseline="central">${t}</text>`;
  }

  const xf = weekday ? "dow" : n > 120 ? "monthYear" : "monthDay";
  const idxs = weekday ? days.map((_, i) => i) : [...new Set([0, Math.floor((n - 1) / 2), n - 1])];
  for (const i of idxs) {
    const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle";
    const xx = i === 0 ? CH.left - 4 : i === n - 1 ? W : x(i);
    s += `<text class="chart-label" x="${xx}" y="${H - 3}" text-anchor="${anchor}">${f(xf, days[i])}</text>`;
  }

  // Continuous runs of rated days → soft area + line (gaps break the line).
  const runs = [];
  let cur = [];
  line.forEach((v, i) => {
    if (v !== null) cur.push(i);
    else if (cur.length) { runs.push(cur); cur = []; }
  });
  if (cur.length) runs.push(cur);
  let stroke = "";
  for (const run of runs) {
    const pts = run.map((i) => `${x(i).toFixed(1)},${y(line[i]).toFixed(1)}`);
    if (run.length > 1) s += `<path d="M${x(run[0]).toFixed(1)},${base} L${pts.join(" L")} L${x(run.at(-1)).toFixed(1)},${base} Z" fill="url(#fillGrad)"/>`;
    stroke += `M${pts.join(" L")} `;
  }
  if (stroke) s += `<path d="${stroke}" fill="none" style="stroke:var(--primary)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;

  if (avg !== null) {
    s += `<line x1="${CH.left}" x2="${CH.left + w}" y1="${y(avg)}" y2="${y(avg)}" style="stroke:var(--primary)" stroke-opacity=".5" stroke-width="1.5" stroke-dasharray="6 5"/>`;
  }
  if (chartSel !== null) {
    s += `<line x1="${x(chartSel)}" x2="${x(chartSel)}" y1="${CH.top}" y2="${base}" style="stroke:var(--outline-variant)" stroke-width="1.5"/>`;
  }

  const r = n <= 31 ? 5 : n <= 62 ? 3.5 : 2;
  points.forEach((p, i) => {
    if (Number.isInteger(p)) {
      const rr = i === chartSel ? r * 1.5 + 1 : r;
      if (!dense || i === chartSel) s += `<circle cx="${x(i)}" cy="${y(p)}" r="${rr + 2}" style="fill:var(--surface-container-low)"/>`;
      s += `<circle cx="${x(i)}" cy="${y(p)}" r="${rr}" fill="${ratingColor(p)}" fill-opacity="${dense ? 0.55 : 1}"/>`;
    } else if (p === null && n <= 62) {
      s += `<circle cx="${x(i)}" cy="${base}" r="3" fill="none" style="stroke:var(--outline-variant)" stroke-width="1.5"/>`;
    }
  });
  s += "</svg>";
  if (!values.some((v) => v !== null)) s += `<div class="chart-empty">No ratings in this range yet</div>`;
  box.innerHTML = s;

  if (chartSel !== null) {
    const p = points[chartSel];
    const word = Number.isInteger(p) ? mood(p) : p === null ? "Blank" : "Not rated";
    head.innerHTML = `<span class="big">${Number.isInteger(p) ? p : "–"}</span><span class="muted">${relative(days[chartSel])} · ${word}</span>`;
  } else {
    head.innerHTML = `<span class="muted">${dense ? "7-day average · tap or drag to inspect" : "Tap or drag to inspect a day"}</span>`;
  }
}

function chartIndex(clientX) {
  const box = $(".chart-box", graphEl);
  const rect = box.getBoundingClientRect();
  const n = chart.days.length;
  if (n <= 1) return 0;
  const w = rect.width - CH.left - CH.right;
  return Math.min(n - 1, Math.max(0, Math.round(((clientX - rect.left - CH.left) / w) * (n - 1))));
}

// Tap toggles a day; horizontal drag scrubs. Vertical drags keep scrolling the page.
let drag = null;
graphEl.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".chart-box")) return;
  drag = { x: e.clientX, moved: false, id: e.pointerId };
});
graphEl.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.abs(e.clientX - drag.x) > 6) {
    drag.moved = true;
    e.target.closest(".chart-box")?.setPointerCapture?.(e.pointerId);
  }
  if (drag.moved) {
    const i = chartIndex(e.clientX);
    if (i !== chartSel) { chartSel = i; drawChart(); }
  }
});
graphEl.addEventListener("pointerup", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved) {
    const i = chartIndex(e.clientX);
    chartSel = i === chartSel ? null : i;
    drawChart();
  }
  drag = null;
});
graphEl.addEventListener("pointercancel", () => (drag = null));

function calendarHTML() {
  const [yy, mm] = calMonth.split("-").map(Number);
  const first = new Date(yy, mm - 1, 1);
  const len = new Date(yy, mm, 0).getDate();
  const lead = (first.getDay() - firstDow + 7) % 7;
  const canNext = calMonth < today.slice(0, 7);

  let dows = "";
  const ref = new Date(2024, 0, 7); // a Sunday
  for (let i = 0; i < 7; i++) {
    const d = new Date(ref);
    d.setDate(ref.getDate() + ((firstDow + i) % 7));
    dows += `<span>${F.narrow.format(d)}</span>`;
  }

  let cells = "";
  for (let i = 0; i < lead; i++) cells += `<div class="cal-cell"></div>`;
  for (let day = 1; day <= len; day++) {
    const k = `${calMonth}-${pad(day)}`;
    const v = store.entries[k];
    if (k > today) {
      cells += `<div class="cal-cell"><div class="day future">${day}</div></div>`;
      continue;
    }
    const cls = Number.isInteger(v) ? "rated" : has(k) ? "blank" : "unrated";
    const style = Number.isInteger(v) ? ` style="${colorVars(v)}"` : "";
    const desc = `${f("medium", k)}, ${has(k) ? label(v) : "Not rated"}`;
    cells += `<div class="cal-cell"><button class="day ${cls}${k === today ? " today" : ""}"${style} data-day="${k}" aria-label="${desc}">${day}</button></div>`;
  }

  const ramp = Array.from({ length: MAX }, (_, i) => ratingColor(i + 1)).join(",");
  return `
    <div class="cal-head">
      <button class="icon-btn" data-action="prev-month" aria-label="Previous month">${ICON.left}</button>
      <div class="cal-title">${F.month.format(first)}</div>
      <button class="icon-btn" data-action="next-month" aria-label="Next month"${canNext ? "" : " disabled"}>${ICON.right}</button>
    </div>
    <div class="cal-dows">${dows}</div>
    <div class="cal-grid">${cells}</div>
    <div class="legend">
      <span>1</span><span class="ramp" style="background:linear-gradient(to right,${ramp})"></span><span>10</span>
      <span class="spacer"></span>
      <span class="sq" style="background:var(--surface-container-highest)"></span><span>Blank</span>
      <span class="sq" style="box-shadow:inset 0 0 0 1px var(--outline-variant);margin-left:4px"></span><span>Not rated</span>
    </div>`;
}

/* ---------------- Overlays (sheet + dialog), closable with the back gesture ---------------- */

const overlays = [];
function pushOverlay(close) {
  overlays.push(close);
  history.pushState({ overlay: overlays.length }, "");
}
function closeTop() {
  if (overlays.length) history.back();
}
window.addEventListener("popstate", () => overlays.pop()?.());
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTop(); });

function animateOut(els) {
  els.forEach((el) => {
    el.classList.add("closing");
    setTimeout(() => el.remove(), 260);
  });
}

let sheet = null; // { mode: "edit" | "catchup", date, el, scrim }

function openSheet(mode, date) {
  const root = $("#overlay-root");
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.addEventListener("click", closeTop);
  const el = document.createElement("div");
  el.className = "sheet";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="handle"></div><div class="sheet-body"></div>`;
  root.append(scrim, el);
  sheet = { mode, date, el, scrim };
  renderSheet(false);
  enableSwipeDown(el);
  pushOverlay(() => {
    animateOut([el, scrim]);
    sheet = null;
  });
}

function renderSheet(slide) {
  const { mode, date, el } = sheet;
  const rated = has(date);
  const e = store.entries[date];
  const left = missed().length;
  const rel = relative(date);
  const body = $(".sheet-body", el);
  body.innerHTML = `
    ${mode === "catchup" ? `<div class="sheet-eyebrow">${left <= 1 ? "Last missed day" : `Catching up · ${left} days left`}</div>` : ""}
    <div class="sheet-title">${rel}</div>
    ${rel !== f("medium", date) ? `<div class="muted">${f("medium", date)}</div>` : ""}
    ${pickerHTML(rated ? e : null)}
    <div class="sheet-status">${!rated ? "Not rated yet" : e === null ? "Left blank" : `Rated ${label(e)}`}</div>
    <div class="sheet-actions">
      <button class="outlined-btn" data-action="sheet-blank"${rated && e === null ? " disabled" : ""}>Leave blank</button>
      ${mode === "edit" && rated ? `<button class="text-btn" data-action="sheet-clear">Clear</button>` : ""}
      <span class="spacer"></span>
      ${mode === "catchup" && left > 1 ? `<button class="text-btn" data-action="blank-all">Blank all</button>` : ""}
    </div>`;
  if (slide) {
    body.classList.remove("slide");
    void body.offsetWidth;
    body.classList.add("slide");
  }
}

function sheetDone() {
  if (!sheet) return;
  if (sheet.mode === "edit") return closeTop();
  const next = missed()[0];
  if (!next) return closeTop();
  sheet.date = next;
  renderSheet(true);
}

function enableSwipeDown(el) {
  let startY = null, dy = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    startY = e.clientY;
    dy = 0;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (startY === null) return;
    dy = Math.max(0, e.clientY - startY);
    el.style.transition = "none";
    el.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (startY === null) return;
    startY = null;
    el.style.transition = "transform 0.2s cubic-bezier(0.2,0,0,1)";
    if (dy > 90) {
      el.style.transform = "translateY(100%)";
      closeTop();
    } else el.style.transform = "";
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}

function openSettings() {
  const root = $("#overlay-root");
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.addEventListener("click", closeTop);
  const el = document.createElement("div");
  el.className = "dialog";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Settings");
  el.innerHTML = `
    <h2>Settings</h2>
    <div class="setting-row">
      <div><div class="setting-title">Show past week on Today</div><div class="setting-sub">Off keeps the Today page to just today.</div></div>
      <button class="switch" role="switch" aria-checked="${store.showRecent}" aria-label="Show past week on Today" data-action="toggle-recent"></button>
    </div>
    <div class="data-section">
      <div class="setting-title">Your data</div>
      <div class="setting-sub">Stored only on this phone. Export a CSV to back it up or open it in a spreadsheet; import it to restore.</div>
      <div class="data-buttons">
        <button class="tonal-btn" data-action="export">Export CSV</button>
        <button class="outlined-btn" data-action="import">Import</button>
      </div>
    </div>
    <div class="dialog-actions"><button class="text-btn" data-action="close">Done</button></div>`;
  root.append(scrim, el);
  pushOverlay(() => animateOut([el, scrim]));
}

/* ---------------- Export / import ---------------- */

async function exportCsv() {
  const name = `dayrater-${today}.csv`;
  const count = Object.keys(store.entries).length;
  const file = new File([toCsv()], name, { type: "text/csv" });
  if (isIOS && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      toast(`Exported ${count} days`);
    } catch (e) {
      if (e.name !== "AbortError") toast(`Couldn't export: ${e.message}`);
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast(`Exported ${count} days`);
}

$("#import-file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const n = importCsv(await file.text());
    toast(n === 0 ? "No days found in that file" : `Imported ${n} days`);
  } catch (err) {
    toast(`Couldn't import: ${err.message}`);
  }
});

/* ---------------- Events ---------------- */

document.addEventListener("click", (e) => {
  const t = e.target.closest("button");
  if (!t) return;

  if (t.dataset.rate) {
    const v = +t.dataset.rate;
    buzz();
    if (t.closest(".sheet")) {
      if (!sheet) return;
      rate(sheet.date, v);
      setPicker(sheet.el, v);
      sheetDone();
    } else rate(today, v);
    return;
  }
  if (t.dataset.tab) return switchTab(t.dataset.tab);
  if (t.dataset.range) {
    graphRange = t.dataset.range;
    return renderGraph();
  }
  if (t.dataset.day) return openSheet("edit", t.dataset.day);

  switch (t.dataset.action) {
    case "settings": return openSettings();
    case "clear-today": return clearDay(today);
    case "blank-today": return blank(today);
    case "catch-up": { const m = missed(); if (m.length) openSheet("catchup", m[0]); return; }
    case "sheet-blank": blank(sheet.date); return sheetDone();
    case "sheet-clear": clearDay(sheet.date); return closeTop();
    case "blank-all": missed().forEach((k) => (store.entries[k] = null)); save(); changed(); return closeTop();
    case "prev-month": case "next-month": {
      const [y, m] = calMonth.split("-").map(Number);
      const d = new Date(y, m - 1 + (t.dataset.action === "next-month" ? 1 : -1), 1);
      calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      return renderGraph();
    }
    case "toggle-recent":
      store.showRecent = !store.showRecent;
      t.setAttribute("aria-checked", store.showRecent);
      save();
      return changed();
    case "export": return exportCsv();
    case "import": return $("#import-file").click();
    case "close": return closeTop();
  }
});

function switchTab(tab) {
  document.querySelectorAll(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === tab));
  if (tab === "graph") renderGraph();
}

function changed() {
  renderToday();
  renderGraph();
}

/* ---------------- Day rollover ---------------- */

let midnightTimer;
function refreshDay() {
  const t = keyOf(new Date());
  if (t !== today) {
    today = t;
    calMonth = today.slice(0, 7);
    heroKey = null;
    changed();
  }
  clearTimeout(midnightTimer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  midnightTimer = setTimeout(refreshDay, next - now + 1000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshDay(); });

let resizeTimer;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawChart, 100);
});

/* ---------------- Start ---------------- */

load();
buildToday();
changed();
refreshDay();
navigator.storage?.persist?.();
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

// Exposed for automated tests only.
window.__dayrater = { store, toCsv, parseCsv, missed };
