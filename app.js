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
const fmt = (n, withYear = true) => {
  const d = new Date(n * DAY);
  return `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}${withYear ? ' ' + year(n) : ''}`;
};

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
const S = { countStart: true, skipSat: false, skipSun: false, buddhist: false, filter: 'open', template: [{ name: '', days: 3 }, { name: '', days: 7 }], jobs: [] };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const cleanDays = v => Math.min(MAX_DAYS, Math.max(0, Math.floor(Number(v)) || 0));

function migrate(old) {
  const p = (a, b) => (cleanDays(b) ? [a, b] : [a]).map(d => ({ name: '', days: cleanDays(d) }));
  S.countStart = old.countStart !== false;
  if (cleanDays(old.allDays1 || old.allDays)) S.template = p(old.allDays1 || old.allDays, old.allDays2);
  let jobs = (old.jobs || []).filter(j => j.start || j.days1 || j.days || j.days2);
  // แอปเดิมสร้างแถวว่างให้เองหนึ่งแถว ไม่ต้องยกมา
  if (jobs.length === 1 && !jobs[0].days1 && !jobs[0].days && !jobs[0].days2) jobs = [];
  S.jobs = jobs.map(j => ({ id: uid(), name: '', mode: 'start', date: j.start || '', phases: p(j.days1 || j.days, j.days2), done: j.done === true }));
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม'); }
}
function load() {
  try {
    const now = JSON.parse(localStorage.getItem(KEY));
    if (now) return void Object.assign(S, now);
    const old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (old) { migrate(old); save(); }
  } catch { /* ข้อมูลเสีย เริ่มใหม่ */ }
}

/* ---------- ตัวช่วย ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const color = i => `--c:var(--p${i % 6})`;
const phaseName = (p, i) => p.name || `ช่วง ${i + 1}`;
const jobName = j => j.name || 'งานไม่มีชื่อ';

let toastTimer, toastAction;
function toast(msg, label, action) {
  const t = $('#toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg;
  b.hidden = !label; b.textContent = label || ''; toastAction = action;
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover(), label ? 6000 : 2200);
}
$('#toast button').onclick = () => { $('#toast').hidePopover(); toastAction?.(); };

/* ---------- หน้ารายการ ---------- */
function status(j, c) {
  if (j.done) return ['เสร็จแล้ว', ''];
  if (!c) return ['ข้อมูลไม่ครบ', 'soon'];
  const t = todayN();
  if (t < c.start) return [c.start - t === 1 ? 'เริ่มพรุ่งนี้' : `เริ่มอีก ${c.start - t} วัน`, ''];
  if (t > c.end) return [`เกินมา ${t - c.end} วัน`, 'late'];
  if (t === c.end) return ['ครบกำหนดวันนี้', 'soon'];
  return [`เหลือ ${c.end - t} วัน`, c.end - t <= 2 ? 'soon' : 'now'];
}
function card(j) {
  const c = calc(j, S), [text, cls] = status(j, c), t = todayN();
  let body = '<p class="hint">แตะเพื่อใส่วันที่และจำนวนวันให้ครบ</p>';
  if (c) {
    // ตำแหน่ง "วันนี้" คิดตามสัดส่วนภายในช่วงที่กำลังทำ
    let before = 0, mark = '';
    j.phases.forEach((p, i) => {
      const f = c.phases[i];
      if (!mark && !j.done && t >= f.from && t <= f.to) mark = `<u style="left:${((before + p.days * (t - f.from + .5) / (f.to - f.from + 1)) / c.total * 100).toFixed(1)}%"></u>`;
      before += p.days;
    });
    body = `<div class="span"><div><small>เริ่ม · ${year(c.start)}</small><strong>${fmt(c.start, false)}</strong></div><div><small>เสร็จ · ${year(c.end)}</small><strong>${fmt(c.end, false)}</strong></div></div>
      <div class="bar" aria-hidden="true">${j.phases.map((p, i) => `<i style="${color(i)};--n:${p.days}"></i>`).join('')}${mark}</div>
      ${j.phases.map((p, i) => `<div class="ph" style="${color(i)}"><span>${esc(phaseName(p, i))} · ${p.days} วัน</span><b>ถึง ${fmt(c.phases[i].to, false)}</b></div>`).join('')}`;
  }
  return `<article class="card${j.done ? ' done' : ''}" data-id="${j.id}">
    <button class="check" role="checkbox" aria-checked="${!!j.done}" aria-label="เสร็จแล้ว: ${esc(jobName(j))}"><i>✓</i></button>
    <button class="open"><div class="line1"><span class="name">${esc(jobName(j))}</span><span class="badge ${cls}">${text}</span></div>${body}</button>
  </article>`;
}
function render() {
  const done = S.jobs.filter(j => j.done).length, n = { all: S.jobs.length, done, open: S.jobs.length - done };
  $('#today').textContent = `วันนี้ ${fmt(todayN())}`;
  document.querySelectorAll('.tabs button').forEach(b => {
    b.setAttribute('aria-pressed', b.dataset.filter === S.filter);
    b.querySelector('b').textContent = n[b.dataset.filter];
  });
  const end = j => calc(j, S)?.end ?? Infinity;
  const show = S.jobs.filter(j => S.filter === 'all' || !!j.done === (S.filter === 'done'))
    .map(j => [j, end(j)]).sort((a, b) => (!!a[0].done - !!b[0].done) || (a[1] === b[1] ? 0 : a[1] - b[1])).map(x => x[0]);
  const none = !S.jobs.length ? ['ยังไม่มีงาน', 'กด “เพิ่มงาน” ด้านล่าง เลือกวันแล้วใส่จำนวนวันของแต่ละช่วง']
    : S.filter === 'done' ? ['ยังไม่มีงานที่เสร็จ', 'แตะวงกลมหน้างานเมื่อทำเสร็จ'] : ['ไม่มีงานค้าง', 'งานที่เสร็จแล้วอยู่ในแท็บ “เสร็จแล้ว”'];
  $('#list').innerHTML = show.length ? show.map(card).join('') : `<div class="empty"><strong>${none[0]}</strong>${none[1]}</div>`;
}
const commit = () => { save(); render(); };
const restore = jobs => () => { S.jobs = jobs; commit(); };

$('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) { S.filter = b.dataset.filter; commit(); scrollTo(0, 0); } };
$('#list').onclick = e => {
  const el = e.target.closest('.card'); if (!el) return;
  const j = S.jobs.find(x => x.id === el.dataset.id);
  if (!e.target.closest('.check')) return openEditor(j);
  j.done = !j.done; commit();
  toast(j.done ? 'ทำเครื่องหมายว่าเสร็จแล้ว' : 'ย้ายกลับไปงานที่ยังไม่เสร็จ', 'เลิกทำ', () => { j.done = !j.done; commit(); });
};

/* ---------- รายการช่วง (ใช้ร่วมกันทั้งหน้าแก้ไขและตั้งค่า) ---------- */
function phaseEditor(box, get, changed) {
  const draw = () => {
    box.innerHTML = get().map((p, i) => `<div class="phase" style="${color(i)}" data-i="${i}"><div class="phase-row">
      <input class="p-name" maxlength="40" value="${esc(p.name)}" placeholder="ช่วง ${i + 1}" aria-label="ชื่อช่วง ${i + 1}" enterkeyhint="done">
      <button type="button" class="step" data-d="-1" aria-label="ลดวัน ช่วง ${i + 1}">−</button>
      <input class="p-days" type="number" inputmode="numeric" min="1" max="${MAX_DAYS}" value="${p.days || ''}" placeholder="วัน" aria-label="จำนวนวัน ช่วง ${i + 1}" enterkeyhint="done">
      <button type="button" class="step" data-d="1" aria-label="เพิ่มวัน ช่วง ${i + 1}">+</button>
      <button type="button" class="del" aria-label="ลบช่วง ${i + 1}" ${get().length < 2 ? 'hidden' : ''}>✕</button></div><output></output></div>`).join('');
    changed();
  };
  const at = e => { const el = e.target.closest('.phase'); return el && [get()[el.dataset.i], el, +el.dataset.i]; };
  box.oninput = e => {
    const [p] = at(e);
    if (e.target.matches('.p-name')) p.name = e.target.value.trim(); else p.days = cleanDays(e.target.value);
    changed();
  };
  box.addEventListener('focusin', e => { if (e.target.matches('.p-days')) e.target.select(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); } });
  box.addEventListener('focusout', e => { if (e.target.matches('.p-days')) e.target.value = at(e)[0].days || ''; });
  box.onclick = e => {
    const hit = at(e); if (!hit) return;
    const [p, el, i] = hit, step = e.target.closest('[data-d]');
    if (step) { p.days = Math.max(1, cleanDays(p.days + +step.dataset.d)); el.querySelector('.p-days').value = p.days; changed(); }
    else if (e.target.closest('.del')) { get().splice(i, 1); draw(); }
  };
  return { draw, add() { get().push({ name: '', days: 0 }); draw(); box.lastElementChild.querySelector('.p-days').focus(); } };
}

/* ---------- เพิ่ม / แก้ไขงาน ---------- */
const ed = $('#editor');
let D, original, isNew;
const edPhases = phaseEditor($('#edPhases'), () => D.phases, () => updateEditor());
const blank = date => ({ id: uid(), name: '', mode: 'start', date: date || toS(todayN()), phases: clone(S.template), done: false });

function openEditor(job, draft) {
  isNew = !S.jobs.some(j => j.id === (draft || job)?.id);
  original = JSON.stringify(job || blank());
  D = draft || JSON.parse(original);
  $('#edTitle').textContent = isNew ? 'เพิ่มงาน' : 'แก้ไขงาน';
  $('#edTools').hidden = isNew; $('#saveNext').hidden = !isNew;
  $('.foot-btns').style.gridTemplateColumns = isNew ? '' : '1fr';
  $('#edName').value = D.name;
  edPhases.draw();
  if (!ed.open) ed.showModal();
  ed.querySelector('.sheet-body').scrollTop = 0;
  document.activeElement?.blur(); // ไม่ให้แป้นพิมพ์เด้งขึ้นเอง
}
function updateEditor() {
  const c = calc(D, S), end = D.mode === 'end';
  ed.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === D.mode));
  $('#anchorLabel').textContent = end ? 'วันเสร็จ · แตะเพื่อเลือก' : 'วันเริ่ม · แตะเพื่อเลือก';
  $('#anchorText').textContent = D.date ? fmt(toN(D.date)) : 'เลือกวันที่';
  $('#edDate').value = D.date;
  $('#edPhases').querySelectorAll('output').forEach((o, i) => {
    o.textContent = c ? `${fmt(c.phases[i].from, false)} – ${fmt(c.phases[i].to, false)}` : D.phases[i].days ? '' : 'ใส่จำนวนวัน';
  });
  $('#edResult').innerHTML = c
    ? `<div><small>เริ่ม · ${year(c.start)}</small><strong>${fmt(c.start, false)}</strong></div><div><small>เสร็จ · ${year(c.end)}</small><strong>${fmt(c.end, false)}</strong></div><div><small>รวม</small><strong>${c.total} วัน</strong></div>`
    : '<p>ใส่วันที่และจำนวนวันให้ครบทุกช่วง</p>';
}
function store() {
  if (!calc(D, S)) {
    toast(D.date ? 'ใส่จำนวนวันให้ครบทุกช่วงก่อน' : 'เลือกวันที่ก่อน');
    [...ed.querySelectorAll('.p-days')].find(x => !x.value)?.focus();
    return false;
  }
  const i = S.jobs.findIndex(j => j.id === D.id);
  if (i < 0) { S.jobs.push(D); if (S.filter === 'done') S.filter = 'open'; } else S.jobs[i] = D;
  commit();
  return true;
}
function dismiss() {
  const draft = D, dirty = JSON.stringify(D) !== original, base = JSON.parse(original);
  ed.close();
  if (dirty) toast('ยังไม่ได้บันทึก', 'แก้ไขต่อ', () => openEditor(base, draft));
}
const setDate = n => { D.date = toS(n); updateEditor(); };

$('#addJob').onclick = () => openEditor();
$('#edForm').onsubmit = e => { e.preventDefault(); if (store()) { ed.close(); toast('บันทึกแล้ว'); } };
$('#saveNext').onclick = () => { const { date, mode, phases } = D; if (store()) { openEditor({ ...blank(date), mode, phases: clone(phases) }); toast('บันทึกแล้ว ใส่งานถัดไปได้เลย'); } };
$('#edName').oninput = e => { D.name = e.target.value.trim(); };
$('#edName').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
$('#edDate').onchange = e => { if (e.target.value) D.date = e.target.value; updateEditor(); };
$('#edDate').onclick = e => { try { e.target.showPicker(); } catch { /* เบราว์เซอร์เปิดปฏิทินเอง */ } };
$('#dayMinus').onclick = () => setDate((D.date ? toN(D.date) : todayN()) - 1);
$('#dayPlus').onclick = () => setDate((D.date ? toN(D.date) : todayN()) + 1);
$('#quick').onclick = e => { const b = e.target.closest('button'); if (b) setDate(todayN() + +b.dataset.add); };
$('#addPhase').onclick = () => edPhases.add();
ed.querySelector('.seg').onclick = e => {
  const m = e.target.closest('button')?.dataset.mode; if (!m || m === D.mode) return;
  const c = calc(D, S); // สลับวิธีโดยวันที่ที่คำนวณไว้ไม่เปลี่ยน
  if (c) D.date = toS(m === 'end' ? c.end : c.start);
  D.mode = m; updateEditor();
};
$('#edDelete').onclick = () => { const before = S.jobs; S.jobs = S.jobs.filter(j => j.id !== D.id); ed.close(); commit(); toast('ลบงานแล้ว', 'เลิกทำ', restore(before)); };
$('#edCopy').onclick = () => { if (!store()) return; openEditor({ ...clone(D), id: uid(), done: false }); toast('ทำซ้ำแล้ว แก้ไขแล้วกดบันทึก'); };
$('#edShare').onclick = async () => {
  const c = calc(D, S); if (!c) return toast('ใส่ข้อมูลให้ครบก่อน');
  const text = [jobName(D), `เริ่ม ${fmt(c.start)}`, ...D.phases.map((p, i) => `${phaseName(p, i)} (${p.days} วัน) เสร็จ ${fmt(c.phases[i].to)}`), `รวม ${c.total} วัน`].join('\n');
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast('คัดลอกแล้ว'); }
  } catch (err) { if (err.name !== 'AbortError') toast('แชร์ไม่สำเร็จ'); }
};

/* ---------- ตั้งค่า ---------- */
const st = $('#settings');
const setPhases = phaseEditor($('#setPhases'), () => S.template, save);
$('#openSettings').onclick = () => {
  st.querySelectorAll('[data-set]').forEach(x => { x.checked = S[x.dataset.set]; });
  setPhases.draw(); st.showModal(); st.querySelector('.sheet-body').scrollTop = 0; document.activeElement?.blur();
};
st.onchange = e => { const k = e.target.dataset.set; if (k) { S[k] = e.target.checked; commit(); } };
$('#setAddPhase').onclick = () => setPhases.add();
$('#applyAll').onclick = () => {
  if (S.template.some(p => !p.days)) return toast('ใส่จำนวนวันให้ครบทุกช่วงก่อน');
  const before = clone(S.jobs), open = S.jobs.filter(j => !j.done);
  open.forEach(j => { j.phases = clone(S.template); });
  st.close(); commit(); toast(`เปลี่ยนแล้ว ${open.length} งาน`, 'เลิกทำ', restore(before));
};
$('#clearAll').onclick = () => { if (!S.jobs.length || !confirm(`ลบงานทั้งหมด ${S.jobs.length} งานใช่ไหม`)) return; const before = S.jobs; S.jobs = []; st.close(); commit(); toast(`ลบแล้ว ${before.length} งาน`, 'เลิกทำ', restore(before)); };
st.addEventListener('close', () => { S.template = S.template.filter(p => p.days > 0); if (!S.template.length) S.template = [{ name: '', days: 1 }]; save(); });

/* ปิดหน้าต่าง: ปุ่ม ✕ แตะพื้นหลัง หรือปุ่มย้อนกลับ */
for (const [d, close] of [[ed, dismiss], [st, () => st.close()]]) {
  d.querySelector('[data-close]').onclick = close;
  d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); close(); } });
  d.addEventListener('pointerdown', e => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) { e.preventDefault(); close(); } });
}

/* ---------- ติดตั้ง PWA ---------- */
let prompt;
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
$('#installHint').textContent = installed ? '' : /iPhone|iPad/.test(navigator.userAgent)
  ? 'ติดตั้งบน iPhone: เปิดใน Safari กดปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”'
  : 'ติดตั้งบน Android: เปิดเมนู ⋮ ของ Chrome แล้วเลือก “ติดตั้งแอป”';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('#install').hidden = false; $('#installHint').hidden = true; });
addEventListener('appinstalled', () => { $('#install').hidden = true; $('#installHint').hidden = true; });
$('#install').onclick = async () => { await prompt.prompt(); $('#install').hidden = true; };

load(); render();
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); }); // ข้ามวันแล้วเปิดใหม่ สถานะต้องอัปเดต
if (new URLSearchParams(location.search).has('new')) { history.replaceState(null, '', './'); openEditor(); }
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
