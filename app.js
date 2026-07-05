const STORAGE_KEY = 'workoutData';

/** @typedef {{id:string, exercise:string, date:string, sets:{weight:number, reps:number}[]}} Session */

// Formats a Date using LOCAL date components (unlike toISOString, which
// converts to UTC and can shift the date by a day in non-UTC timezones).
function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayStr() {
  return toDateStr(new Date());
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSessions(sessions) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

let sessions = loadSessions();
let editingId = null;

// ---------- Tabs ----------
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'progress') renderProgressTab();
    if (btn.dataset.tab === 'bmi') renderBmiTab();
  });
});

// ---------- Set rows ----------
const setsContainer = document.getElementById('sets-container');

function addSetRow(weight = '', reps = '') {
  const row = document.createElement('div');
  row.className = 'set-row';
  row.innerHTML = `
    <span class="set-index"></span>
    <input type="number" step="0.5" min="0" placeholder="Weight (kg)" class="set-weight" value="${weight}">
    <input type="number" step="1" min="0" placeholder="Reps" class="set-reps" value="${reps}">
    <button type="button" class="remove-set-btn" aria-label="Remove set">&times;</button>
  `;
  row.querySelector('.remove-set-btn').addEventListener('click', () => {
    row.remove();
    updateSetIndices();
  });
  setsContainer.appendChild(row);
  updateSetIndices();
}

function updateSetIndices() {
  setsContainer.querySelectorAll('.set-row').forEach((row, i) => {
    row.querySelector('.set-index').textContent = i + 1;
  });
}

document.getElementById('add-set-btn').addEventListener('click', () => addSetRow());

// ---------- Exercise helpers ----------
function getExerciseNames() {
  return [...new Set(sessions.map((s) => s.exercise))].sort();
}

// ---------- Exercise dropdown ----------
const exerciseDropdown = document.getElementById('exercise-dropdown');

function openExerciseDropdown() {
  const query = exerciseInput.value.trim().toLowerCase();
  const names = getExerciseNames().filter((n) => n.toLowerCase().includes(query));

  if (names.length === 0) {
    exerciseDropdown.innerHTML = query
      ? '<div class="exercise-empty">No matching exercises</div>'
      : '';
    exerciseDropdown.classList.toggle('open', !!query);
    return;
  }

  exerciseDropdown.innerHTML = names
    .map((n) => `<div class="exercise-option">${escapeHtml(n)}</div>`)
    .join('');
  exerciseDropdown.classList.add('open');
}

function closeExerciseDropdown() {
  exerciseDropdown.classList.remove('open');
}

exerciseDropdown.addEventListener('mousedown', (e) => {
  const option = e.target.closest('.exercise-option');
  if (!option) return;
  e.preventDefault();
  exerciseInput.value = option.textContent;
  closeExerciseDropdown();
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('.exercise-field')) closeExerciseDropdown();
});

// ---------- Form ----------
const form = document.getElementById('workout-form');
const exerciseInput = document.getElementById('exercise-input');
const dateInput = document.getElementById('date-input');

exerciseInput.addEventListener('focus', openExerciseDropdown);
exerciseInput.addEventListener('click', openExerciseDropdown);
exerciseInput.addEventListener('input', openExerciseDropdown);

function resetForm() {
  form.reset();
  editingId = null;
  setsContainer.innerHTML = '';
  addSetRow();
  dateInput.value = todayStr();
  form.querySelector('.primary-btn').textContent = 'Save Workout';
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const exercise = exerciseInput.value.trim();
  const date = dateInput.value;
  const sets = [...setsContainer.querySelectorAll('.set-row')]
    .map((row) => ({
      weight: parseFloat(row.querySelector('.set-weight').value),
      reps: parseInt(row.querySelector('.set-reps').value, 10),
    }))
    .filter((s) => !isNaN(s.weight) && !isNaN(s.reps));

  if (!exercise || !date || sets.length === 0) {
    alert('Please fill in exercise, date, and at least one complete set.');
    return;
  }

  if (editingId) {
    const idx = sessions.findIndex((s) => s.id === editingId);
    if (idx !== -1) sessions[idx] = { id: editingId, exercise, date, sets };
  } else {
    sessions.push({ id: crypto.randomUUID(), exercise, date, sets });
  }

  saveSessions(sessions);
  resetForm();
  renderRecentList();
  renderProgressTab();
});

function startEdit(id) {
  const session = sessions.find((s) => s.id === id);
  if (!session) return;
  editingId = id;
  exerciseInput.value = session.exercise;
  dateInput.value = session.date;
  setsContainer.innerHTML = '';
  session.sets.forEach((s) => addSetRow(s.weight, s.reps));
  form.querySelector('.primary-btn').textContent = 'Update Workout';
  document.querySelector('.tab-btn[data-tab="log"]').click();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteSession(id) {
  if (!confirm('Delete this session?')) return;
  sessions = sessions.filter((s) => s.id !== id);
  saveSessions(sessions);
  renderRecentList();
  renderProgressTab();
}

// ---------- Rendering: session cards ----------
function sessionVolume(session) {
  return session.sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
}

function previousSessionFor(session) {
  const prior = sessions
    .filter((s) => s.exercise === session.exercise && s.date < session.date)
    .sort((a, b) => b.date.localeCompare(a.date));
  return prior[0];
}

function changeBadgeHtml(session) {
  const previous = previousSessionFor(session);
  if (!previous) return '';

  const prevVolume = sessionVolume(previous);
  if (prevVolume === 0) return '';

  const change = ((sessionVolume(session) - prevVolume) / prevVolume) * 100;
  const rounded = Math.round(change);
  const sign = rounded > 0 ? '+' : '';
  const arrow = rounded > 0 ? '▲' : rounded < 0 ? '▼' : '–';
  const trend = rounded > 0 ? 'positive' : rounded < 0 ? 'negative' : '';
  return `<span class="change-badge ${trend}">${arrow} ${sign}${rounded}% vs previous</span>`;
}

function sessionCardHtml(session, { showChange = false } = {}) {
  const setsHtml = session.sets
    .map((s) => `<span class="set-pill">${s.weight}kg &times; ${s.reps}</span>`)
    .join('');
  return `
    <div class="session-card" data-id="${session.id}">
      <div class="session-card-header">
        <span class="exercise-name">${escapeHtml(session.exercise)}</span>
        <span class="session-date">${formatDate(session.date)}</span>
      </div>
      <div class="session-sets">${setsHtml}</div>
      ${showChange ? changeBadgeHtml(session) : ''}
      <div class="card-actions">
        <button class="edit-btn" data-action="edit">Edit</button>
        <button class="delete-btn" data-action="delete">Delete</button>
      </div>
    </div>
  `;
}

function attachCardActions(container) {
  container.querySelectorAll('.session-card').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('[data-action="edit"]').addEventListener('click', () => startEdit(id));
    card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteSession(id));
  });
}

function renderRecentList() {
  const container = document.getElementById('recent-list');
  const recent = [...sessions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10);
  container.innerHTML = recent.length
    ? recent.map((s) => sessionCardHtml(s, { showChange: true })).join('')
    : '<div class="empty-state">No workouts logged yet.</div>';
  attachCardActions(container);
}

// ---------- Progress tab ----------
function mondayOf(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return toDateStr(d);
}

function renderWeeklyCountChart() {
  const canvas = document.getElementById('chart-weekly-count');
  const uniqueDates = [...new Set(sessions.map((s) => s.date))].sort();
  if (uniqueDates.length === 0) return;

  const weekCounts = {};
  uniqueDates.forEach((date) => {
    const week = mondayOf(date);
    weekCounts[week] = (weekCounts[week] || 0) + 1;
  });

  const firstWeek = mondayOf(uniqueDates[0]);
  const lastWeek = mondayOf(todayStr());

  const weeks = [];
  const cursor = new Date(firstWeek + 'T00:00:00');
  const end = new Date(lastWeek + 'T00:00:00');
  while (cursor <= end) {
    weeks.push(toDateStr(cursor));
    cursor.setDate(cursor.getDate() + 7);
  }

  const counts = weeks.map((w) => weekCounts[w] || 0);
  const labels = weeks.map((w) => formatDate(w));

  drawBarChart(canvas, labels, counts, '#ffffff');
}

function renderProgressTab() {
  const names = [...new Set(sessions.map((s) => s.exercise))].sort();
  const emptyEl = document.getElementById('progress-empty');
  const overviewEl = document.getElementById('progress-overview');
  const container = document.getElementById('progress-exercises');

  if (names.length === 0) {
    emptyEl.style.display = 'block';
    overviewEl.style.display = 'none';
    container.innerHTML = '';
    return;
  }
  emptyEl.style.display = 'none';
  overviewEl.style.display = 'block';
  renderWeeklyCountChart();

  container.innerHTML = names.map((name, i) => exerciseBlockHtml(name, i)).join('');

  names.forEach((name, i) => {
    const exerciseSessions = sessions
      .filter((s) => s.exercise === name)
      .sort((a, b) => a.date.localeCompare(b.date));

    const maxWeights = exerciseSessions.map((s) => Math.max(...s.sets.map((x) => x.weight)));
    const volumes = exerciseSessions.map((s) => s.sets.reduce((sum, x) => sum + x.weight * x.reps, 0));
    const labels = exerciseSessions.map((s) => formatDate(s.date));

    document.getElementById(`stat-best-weight-${i}`).textContent = `${Math.max(...maxWeights)} kg`;
    document.getElementById(`stat-best-volume-${i}`).textContent = `${Math.max(...volumes)} kg`;
    document.getElementById(`stat-sessions-${i}`).textContent = exerciseSessions.length;

    drawLineChart(document.getElementById(`chart-weight-${i}`), labels, maxWeights, '#ffffff', { step: 10, minMax: 100 });

    const historyContainer = document.getElementById(`history-list-${i}`);
    const historyHtml = [...exerciseSessions].reverse().map(sessionCardHtml).join('');
    historyContainer.innerHTML = historyHtml || '<div class="empty-state">No history yet.</div>';
    attachCardActions(historyContainer);
  });
}

function exerciseBlockHtml(name, i) {
  return `
    <div class="exercise-block">
      <h2 class="exercise-block-title">${escapeHtml(name)}</h2>
      <div class="stats-row">
        <div class="stat-card">
          <div class="stat-label">Best Weight</div>
          <div class="stat-value" id="stat-best-weight-${i}">-</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Best Volume</div>
          <div class="stat-value" id="stat-best-volume-${i}">-</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Sessions</div>
          <div class="stat-value" id="stat-sessions-${i}">-</div>
        </div>
      </div>

      <h3 class="chart-title">Max Weight per Session</h3>
      <canvas id="chart-weight-${i}" height="160"></canvas>

      <details class="history-details">
        <summary>History</summary>
        <div id="history-list-${i}" class="card-list"></div>
      </details>
    </div>
  `;
}

// ---------- BMI tab ----------
const BMI_STORAGE_KEY = 'bmiData';

function loadBmiData() {
  try {
    const raw = localStorage.getItem(BMI_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { height: null, entries: [] };
  } catch {
    return { height: null, entries: [] };
  }
}

function saveBmiData(data) {
  localStorage.setItem(BMI_STORAGE_KEY, JSON.stringify(data));
}

let bmiData = loadBmiData();

const heightInput = document.getElementById('height-input');
const bmiForm = document.getElementById('bmi-form');
const bmiDateInput = document.getElementById('bmi-date-input');
const bmiWeightInput = document.getElementById('bmi-weight-input');

function calcBmi(weight, heightCm) {
  const h = heightCm / 100;
  return weight / (h * h);
}

function initBmiForm() {
  if (bmiData.height) heightInput.value = bmiData.height;
  bmiDateInput.value = todayStr();
}

heightInput.addEventListener('change', () => {
  const h = parseFloat(heightInput.value);
  bmiData.height = isNaN(h) ? null : h;
  saveBmiData(bmiData);
  renderBmiTab();
});

bmiForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const date = bmiDateInput.value;
  const weight = parseFloat(bmiWeightInput.value);
  if (!date || isNaN(weight)) return;

  bmiData.entries.push({ id: crypto.randomUUID(), date, weight });
  saveBmiData(bmiData);
  bmiWeightInput.value = '';
  bmiDateInput.value = todayStr();
  renderBmiTab();
});

function deleteBmiEntry(id) {
  if (!confirm('Delete this entry?')) return;
  bmiData.entries = bmiData.entries.filter((e) => e.id !== id);
  saveBmiData(bmiData);
  renderBmiTab();
}

function bmiEntryCardHtml(entry, height) {
  const bmi = calcBmi(entry.weight, height).toFixed(1);
  return `
    <div class="session-card" data-id="${entry.id}">
      <div class="session-card-header">
        <span class="exercise-name">${entry.weight} kg &middot; BMI ${bmi}</span>
        <span class="session-date">${formatDate(entry.date)}</span>
      </div>
      <div class="card-actions">
        <button class="delete-btn" data-action="delete">Delete</button>
      </div>
    </div>
  `;
}

function renderBmiTab() {
  const emptyEl = document.getElementById('bmi-empty');
  const contentEl = document.getElementById('bmi-content');
  const height = bmiData.height;
  const entries = [...bmiData.entries].sort((a, b) => a.date.localeCompare(b.date));

  if (!height || entries.length === 0) {
    emptyEl.style.display = 'block';
    contentEl.style.display = 'none';
    return;
  }
  emptyEl.style.display = 'none';
  contentEl.style.display = 'block';

  const bmis = entries.map((e) => Math.round(calcBmi(e.weight, height) * 10) / 10);
  const labels = entries.map((e) => formatDate(e.date));
  const latest = entries[entries.length - 1];

  document.getElementById('stat-current-bmi').textContent = calcBmi(latest.weight, height).toFixed(1);
  document.getElementById('stat-current-weight').textContent = `${latest.weight} kg`;
  document.getElementById('stat-bmi-entries').textContent = entries.length;

  drawLineChart(document.getElementById('chart-bmi'), labels, bmis, '#ffffff');

  const historyContainer = document.getElementById('bmi-history-list');
  historyContainer.innerHTML = [...entries].reverse().map((e) => bmiEntryCardHtml(e, height)).join('');
  historyContainer.querySelectorAll('.session-card').forEach((card) => {
    const id = card.dataset.id;
    card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteBmiEntry(id));
  });
}

// ---------- Canvas bar chart ----------
function drawBarChart(canvas, labels, values, color) {
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth || canvas.parentElement.clientWidth;
  const cssHeight = canvas.height;
  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  if (values.length === 0) return;

  const padding = { top: 16, right: 16, bottom: 24, left: 30 };
  const w = cssWidth - padding.left - padding.right;
  const h = cssHeight - padding.top - padding.bottom;

  const maxValue = Math.max(...values, 1);
  const niceStep = maxValue <= 5 ? 1 : Math.ceil(maxValue / 5);
  const axisMax = Math.ceil(maxValue / niceStep) * niceStep;

  const yFor = (v) => padding.top + h - (v / axisMax) * h;

  // grid lines + y labels
  ctx.strokeStyle = '#2a2a2a';
  ctx.fillStyle = '#9ca3af';
  ctx.font = '10px sans-serif';
  ctx.lineWidth = 1;
  for (let v = 0; v <= axisMax; v += niceStep) {
    const y = yFor(v);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + w, y);
    ctx.stroke();
    ctx.fillText(v.toString(), 4, y + 3);
  }

  // bars
  const slot = w / values.length;
  const barWidth = Math.max(slot - 8, 3);
  ctx.fillStyle = color;
  values.forEach((v, i) => {
    const x = padding.left + i * slot + (slot - barWidth) / 2;
    const y = yFor(v);
    const barHeight = padding.top + h - y;
    if (barHeight <= 0) return;
    const radius = Math.min(4, barWidth / 2);
    ctx.beginPath();
    ctx.moveTo(x, padding.top + h);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.lineTo(x + barWidth - radius, y);
    ctx.quadraticCurveTo(x + barWidth, y, x + barWidth, y + radius);
    ctx.lineTo(x + barWidth, padding.top + h);
    ctx.closePath();
    ctx.fill();
  });

  // x labels (first, middle, last to avoid crowding)
  ctx.fillStyle = '#9ca3af';
  const idxToShow = new Set([0, values.length - 1, Math.floor((values.length - 1) / 2)]);
  idxToShow.forEach((i) => {
    if (i < 0 || i >= labels.length) return;
    const centerX = padding.left + i * slot + slot / 2;
    ctx.textAlign = i === 0 ? 'left' : i === values.length - 1 ? 'right' : 'center';
    ctx.fillText(labels[i], centerX, padding.top + h + 16);
  });
  ctx.textAlign = 'left';
}

// ---------- Canvas line chart ----------
function drawLineChart(canvas, labels, values, color, opts = {}) {
  const dpr = window.devicePixelRatio || 1;
  const cssWidth = canvas.clientWidth || canvas.parentElement.clientWidth;
  const cssHeight = canvas.height;
  canvas.width = cssWidth * dpr;
  canvas.height = cssHeight * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  if (values.length === 0) return;

  const padding = { top: 16, right: 16, bottom: 24, left: 40 };
  const w = cssWidth - padding.left - padding.right;
  const h = cssHeight - padding.top - padding.bottom;

  const min = 0;
  const step = opts.step;
  const max = step
    ? Math.max(Math.ceil(Math.max(...values) / step) * step, opts.minMax || step)
    : Math.max(...values) * 1.1 || 1;

  const xFor = (i) => padding.left + (values.length === 1 ? w / 2 : (i / (values.length - 1)) * w);
  const yFor = (v) => padding.top + h - ((v - min) / (max - min)) * h;

  // grid lines + y labels
  ctx.strokeStyle = '#2a2a2a';
  ctx.fillStyle = '#9ca3af';
  ctx.font = '10px sans-serif';
  ctx.lineWidth = 1;
  const gridValues = step
    ? Array.from({ length: max / step + 1 }, (_, i) => i * step)
    : Array.from({ length: 5 }, (_, i) => (max / 4) * i);
  gridValues.forEach((v) => {
    const y = yFor(v);
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(padding.left + w, y);
    ctx.stroke();
    ctx.fillText(Math.round(v).toString(), 4, y + 3);
  });

  // line
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  values.forEach((v, i) => {
    const x = xFor(i);
    const y = yFor(v);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // points
  ctx.fillStyle = color;
  values.forEach((v, i) => {
    ctx.beginPath();
    ctx.arc(xFor(i), yFor(v), 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // x labels (first, middle, last to avoid crowding)
  ctx.fillStyle = '#9ca3af';
  const idxToShow = new Set([0, values.length - 1, Math.floor((values.length - 1) / 2)]);
  idxToShow.forEach((i) => {
    if (i < 0 || i >= labels.length) return;
    ctx.textAlign = i === 0 ? 'left' : i === values.length - 1 ? 'right' : 'center';
    ctx.fillText(labels[i], xFor(i), padding.top + h + 16);
  });
  ctx.textAlign = 'left';
}

// ---------- Helpers ----------
function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Init ----------
resetForm();
renderRecentList();
renderProgressTab();
initBmiForm();
renderBmiTab();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
