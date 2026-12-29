'use strict';
/* ---------- วันที่: เก็บเป็น "YYYY-MM-DD" คำนวณเป็นเลขลำดับวัน (UTC) เพื่อไม่ให้เขตเวลามีผล ---------- */
const DAY = 864e5, MAX_DAYS = 3650;
const toN = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / DAY; };
const toS = n => new Date(n * DAY).toISOString().slice(0, 10);
const todayN = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY; };
const WD = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const MO = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dow = n => new Date(n * DAY).getUTCDay();
const year = n => new Date(n * DAY).getUTCFullYear() + (S.buddhist ? 543 : 0);
const fmt = n => { const d = new Date(n * DAY); return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]} ${year(n)}`; };
const num = n => { const [, m, d] = toS(n).split('-'); return `${d}/${m}/${year(n)}`; }; // รูปแบบที่คัดลอก

/* ---------- คำนวณช่วงงาน ----------
   mode 'start' = date คือวันเริ่ม, mode 'end' = date คือวันเสร็จ (คำนวณย้อนกลับ)
   cfg: countStart นับวันเริ่มเป็นวันที่ 1, skipSat/skipSun ข้ามวันหยุด */
function calc(job, cfg) {
  if (!job.date || !job.phases.length || job.phases.some(p => !(p.days > 0))) return null;
  const work = n => !((cfg.skipSat && dow(n) === 6) || (cfg.skipSun && dow(n) === 0));
  const roll = (n, dir) => { while (!work(n)) n += dir; return n; };
  const move = (n, k, dir) => { while (k-- > 0) n = roll(n + dir, dir); return n; };
  const total = job.phases.reduce((a, p) => a + p.days, 0);
  let start = toN(job.date);
  if (job.mode === 'end') start = move(roll(start, -1), cfg.countStart ? total - 1 : total, -1);
  else if (cfg.countStart) start = roll(start, 1);
  let prev = null;
  const phases = job.phases.map(p => {
    const from = prev === null ? start : roll(prev + 1, 1);
    const to = prev === null ? move(start, cfg.countStart ? p.days - 1 : p.days, 1) : move(prev, p.days, 1);
    prev = to;
    return { from, to };
  });
  return { start, end: prev, total, phases };
}

/* ---------- ข้อมูล ---------- */
const KEY = 'job-planner-v2', OLD_KEY = 'job-planner-v1';
// template = จำนวนวันล่าสุดที่ใช้ งานใหม่จะใส่ให้เอง
const S = { countStart: true, skipSat: false, skipSun: false, buddhist: false, template: [{ days: 3 }, { days: 7 }], jobs: [] };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cleanDays = v => Math.min(MAX_DAYS, Math.max(0, Math.floor(Number(v)) || 0));
const newJob = () => ({ id: uid(), name: '', mode: 'start', date: toS(todayN()), phases: S.template.map(p => ({ days: p.days })) });

function migrate(old) {
  const p = (a, b) => (cleanDays(b) ? [a, b] : [a]).map(d => ({ days: cleanDays(d) }));
  S.countStart = old.countStart !== false;
  if (cleanDays(old.allDays1 || old.allDays)) S.template = p(old.allDays1 || old.allDays, old.allDays2);
  S.jobs = (old.jobs || []).filter(j => j.days1 || j.days || j.days2)
    .map(j => ({ id: uid(), name: '', mode: 'start', date: j.start || '', phases: p(j.days1 || j.days, j.days2) }));
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม'); }
}
function load() {
  try {
    const now = JSON.parse(localStorage.getItem(KEY)), old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (now) for (const k in S) { if (k in now) S[k] = now[k]; }
    else if (old) migrate(old);
  } catch { /* ข้อมูลเสีย เริ่มใหม่ */ }
  S.skipSat = S.skipSun = S.skipSat || S.skipSun; // สวิตช์เดียวคุมทั้งเสาร์และอาทิตย์
}

/* ---------- ตัวช่วย ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let toastTimer, toastAction;
function toast(msg, label, action) {
  const t = $('#toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg;
  b.hidden = !label; b.textContent = label || ''; toastAction = action;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, label ? 6000 : 1800);
}
$('#toast button').onclick = () => { $('#toast').hidden = true; toastAction?.(); };

/* ---------- หน้าจอ ---------- */
const copyBtn = (label, n) => `<button type="button" class="copy" data-copy="${num(n)}" aria-label="คัดลอกวัน${label} ${num(n)}"><small>${label} · ${WD[dow(n)]}</small><strong>${num(n)}</strong></button>`;

function card(j, i) {
  const seg = (m, t) => `<button type="button" data-mode="${m}" aria-pressed="${j.mode === m}">${t}</button>`;
  return `<article class="card" data-id="${j.id}">
    <div class="card-head"><input class="name" maxlength="80" value="${esc(j.name)}" placeholder="งาน ${i + 1}" aria-label="ชื่องาน ${i + 1}" enterkeyhint="done">
      <button type="button" class="remove" aria-label="ลบงาน ${i + 1}">ลบ</button></div>
    <div class="seg" role="group" aria-label="วิธีคำนวณ">${seg('start', 'รู้วันเริ่ม')}${seg('end', 'รู้วันเสร็จ')}</div>
    <div class="datebox">
      <button type="button" class="step" data-shift="-1" aria-label="ถอยหนึ่งวัน">−</button>
      <label class="datepick"><small>${j.mode === 'end' ? 'วันเสร็จ' : 'วันเริ่ม'} · แตะเพื่อเลือก</small><strong></strong><input type="date" aria-label="เลือกวันที่"></label>
      <button type="button" class="step" data-shift="1" aria-label="เดินหน้าหนึ่งวัน">+</button>
    </div>
    ${j.phases.map((p, k) => `<div class="phase" style="--c:var(--p${k % 6})" data-i="${k}"><div class="phase-row">
      <b>${esc(p.name || `ช่วง ${k + 1}`)}</b>
      <button type="button" class="step" data-d="-1" aria-label="ลดวัน ช่วง ${k + 1}">−</button>
      <input class="p-days" type="number" inputmode="numeric" min="1" max="${MAX_DAYS}" value="${p.days || ''}" placeholder="วัน" aria-label="จำนวนวัน ช่วง ${k + 1}" enterkeyhint="done">
      <button type="button" class="step" data-d="1" aria-label="เพิ่มวัน ช่วง ${k + 1}">+</button>
      <button type="button" class="del" aria-label="ลบช่วง ${k + 1}" ${j.phases.length < 2 ? 'hidden' : ''}>✕</button></div><div class="dates"></div></div>`).join('')}
    <button type="button" class="add-phase">+ เพิ่มช่วง</button>
    <div class="total" aria-live="polite"></div>
  </article>`;
}
/* อัปเดตเฉพาะผลลัพธ์ ช่องที่กำลังพิมพ์จะไม่หลุดโฟกัส */
function results(j) {
  const el = $(`.card[data-id="${j.id}"]`), c = calc(j, S);
  el.querySelector('.datepick strong').textContent = j.date ? fmt(toN(j.date)) : 'เลือกวันที่';
  el.querySelector('.datepick input').value = j.date;
  el.querySelectorAll('.phase .dates').forEach((d, i) => {
    d.innerHTML = c ? copyBtn('เริ่ม', c.phases[i].from) + copyBtn('เสร็จ', c.phases[i].to) : '';
  });
  el.querySelector('.total').innerHTML = !c ? '<p>ใส่วันที่และจำนวนวันให้ครบทุกช่วง</p>'
    : j.phases.length > 1 ? `<p>รวมทั้งงาน ${c.total} วัน</p><div class="dates">${copyBtn('เริ่ม', c.start)}${copyBtn('เสร็จ', c.end)}</div>` : '';
}
function render() {
  if (!S.jobs.length) S.jobs = [newJob()];
  document.querySelectorAll('[data-set]').forEach(x => {
    x.checked = { weekend: S.skipSat, start: !S.countStart, buddhist: S.buddhist }[x.dataset.set];
  });
  $('#list').innerHTML = S.jobs.map(card).join('');
  S.jobs.forEach(results);
  $('#clearAll').hidden = S.jobs.length < 2;
  save();
}
const restore = jobs => () => { S.jobs = jobs; render(); };
const find = e => { const el = e.target.closest('.card'); return el && S.jobs.find(j => j.id === el.dataset.id); };
const phaseAt = (e, j) => { const el = e.target.closest('.phase'); return el && j.phases[el.dataset.i]; };
function changed(j) {
  results(j);
  if (j.phases.every(p => p.days)) S.template = j.phases.map(p => ({ days: p.days }));
  save();
}

$('.options').onchange = e => {
  const k = e.target.dataset.set, on = e.target.checked;
  if (k === 'weekend') S.skipSat = S.skipSun = on; else if (k === 'start') S.countStart = !on; else S.buddhist = on;
  S.jobs.forEach(results); save();
};

const list = $('#list');
list.onclick = async e => {
  const j = find(e), b = e.target.closest('button'); if (!j) return;
  if (e.target.type === 'date') { try { e.target.showPicker(); } catch { /* เบราว์เซอร์เปิดปฏิทินเอง */ } return; }
  if (!b) return;
  if (b.dataset.copy) {
    try { await navigator.clipboard.writeText(b.dataset.copy); toast(`คัดลอก ${b.dataset.copy} แล้ว`); } catch { toast('คัดลอกไม่สำเร็จ'); }
  } else if (b.dataset.shift) {
    j.date = toS((j.date ? toN(j.date) : todayN()) + +b.dataset.shift); changed(j);
  } else if (b.dataset.d) {
    const p = phaseAt(e, j); p.days = Math.max(1, cleanDays(p.days + +b.dataset.d));
    b.closest('.phase').querySelector('.p-days').value = p.days; changed(j);
  } else if (b.dataset.mode && b.dataset.mode !== j.mode) {
    const c = calc(j, S); // สลับวิธีโดยวันที่ที่คำนวณไว้ไม่เปลี่ยน
    if (c) j.date = toS(b.dataset.mode === 'end' ? c.end : c.start);
    j.mode = b.dataset.mode; render();
  } else if (b.matches('.del')) {
    j.phases.splice(b.closest('.phase').dataset.i, 1); render(); changed(j);
  } else if (b.matches('.add-phase')) {
    j.phases.push({ days: 0 }); render();
    [...$(`.card[data-id="${j.id}"]`).querySelectorAll('.p-days')].pop().focus();
  } else if (b.matches('.remove')) {
    const before = S.jobs; S.jobs = before.filter(x => x !== j); render(); toast('ลบแล้ว', 'เลิกทำ', restore(before));
  }
};
list.oninput = e => {
  const j = find(e);
  if (e.target.matches('.name')) { j.name = e.target.value.trim(); save(); }
  else if (e.target.matches('.p-days')) { phaseAt(e, j).days = cleanDays(e.target.value); changed(j); }
};
list.onchange = e => {
  if (e.target.type !== 'date') return;
  const j = find(e); if (e.target.value) j.date = e.target.value; changed(j);
};
list.addEventListener('focusin', e => { if (e.target.matches('.p-days')) e.target.select(); });
list.addEventListener('focusout', e => { if (e.target.matches('.p-days')) { const p = phaseAt(e, find(e) || { phases: [] }); if (p) e.target.value = p.days || ''; } });
list.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });

function addJob() {
  S.jobs = [...S.jobs, newJob()]; render();
  list.lastElementChild.scrollIntoView({ block: 'start' });
}
$('#addJob').onclick = addJob;
$('#clearAll').onclick = () => {
  if (!confirm(`ลบทั้งหมด ${S.jobs.length} งานใช่ไหม`)) return;
  const before = S.jobs; S.jobs = []; render(); scrollTo(0, 0); toast(`ลบแล้ว ${before.length} งาน`, 'เลิกทำ', restore(before));
};

/* ---------- ติดตั้ง PWA ---------- */
let installEvent;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; $('#install').hidden = false; });
addEventListener('appinstalled', () => { $('#install').hidden = true; });
$('#install').onclick = async () => { await installEvent.prompt(); $('#install').hidden = true; };

load(); render();
if (new URLSearchParams(location.search).has('new')) { history.replaceState(null, '', './'); addJob(); }
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
