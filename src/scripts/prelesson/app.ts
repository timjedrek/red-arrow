// Student pre-lesson app — 7-step wizard ported from the practice mock,
// wired to the live /api/prelesson endpoint.
import {
  FLEET, TYPES, STEPS, DOCS, WXCHK, EQD, EQN, INSP, FRAT, LV, COLS, WXROWS, CALCROWS,
} from './data';
import {
  num, fmt, esc, pill, pd, iso, showD, compute, cgSvg, missingList, fleetFor,
} from './calc';
import { detailHtml, soloPill, reviewPill, sheetReport } from './detail';

type Any = any;
const $ = (s: string, r: Document | HTMLElement = document): any => r.querySelector(s);
const $$ = (s: string, r: Document | HTMLElement = document): any[] => [...r.querySelectorAll(s)];

// Server-injected context: { instructors: [{uid, name}] }
const PL: Any = JSON.parse((document.getElementById('pl-data') as HTMLScriptElement).textContent || '{}');

/* ---------- tiny storage + toast ---------- */
function store(k: string, v: unknown) { try { v === undefined ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } }
function load(k: string): Any { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; } }
let toastTimer: ReturnType<typeof setTimeout>;
function toast(t: string) {
  const el = $('#toast'); if (!el) return;
  el.textContent = t; el.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidden = true, 2600);
}

/* ---------- state ---------- */
let S: Any = load('ra-sheet-draft') || {};
if (!S.date) S.date = iso(new Date());
if (!S.name && PL.name) S.name = PL.name;
let fleetDb: Record<string, Any> = {};
let step = 'flight';

/* ---------- server API ---------- */
async function api(action: string, p: Any = {}): Promise<Any> {
  const res = await fetch('/api/prelesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...p }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Request failed (${res.status})`);
  return j;
}

/* ---------- build form ---------- */
const chk = (k: string, l: string, s?: string) => `<label class="chk"><input type="checkbox" id="f-${k}" data-k="${k}"><span>${l}${s ? `<small>${esc(s)}</small>` : ''}</span></label>`;

function buildForm() {
  $('#f-tail').innerHTML = '<option value="">Select aircraft</option>' + FLEET.map((f) => `<option value="${f.tail}">${f.tail} · ${f.model}</option>`).join('');
  $('#rail').innerHTML = STEPS.map(([id, l]) => `<button type="button" data-go="${id}"><span class="dot" id="dot-${id}"></span>${l}<span class="cnt" id="cnt-${id}"></span></button>`).join('');
  $('#frat').innerHTML = FRAT.map((r) => `<div class="frow" role="radiogroup" aria-labelledby="fl-${r.k}"><div class="fl" id="fl-${r.k}">${r.label}${r.sub ? `<small>${r.sub}</small>` : ''}</div>
    <div class="seg">${r.o.map((t, i) => t == null ? `<span class="na" aria-hidden="true">—</span>` : `<label class="l${i}"><input type="radio" name="frat_${r.k}" value="${i}" data-k="frat_${r.k}" id="f-frat_${r.k}_${i}"><em>${LV[i]}</em>${esc(t)}</label>`).join('')}</div>
    ${r.auto ? `<div class="auto" id="auto-${r.k}"></div>` : ''}</div>`).join('');
  $('#wxChecks').innerHTML = WXCHK.map(([k, l]) => chk('wxc_' + k, l)).join('');
  $('#docChecks').innerHTML = DOCS.map(([k, l, s, o]) => chk('doc_' + k, `<b>${l[0]}</b>${l.slice(1)}`, s + (o ? ' · optional' : ''))).join('');
  $('#eqDay').innerHTML = EQD.map(([l, s, o], i) => chk('eqd_' + i, l, s)).join('');
  $('#eqNight').innerHTML = EQN.map(([l, s, o], i) => chk('eqn_' + i, l, s)).join('');
  // weather table
  let h = `<thead><tr><th scope="col"></th>${COLS.map((c) => `<th scope="col">${c[1]}</th>`).join('')}</tr></thead><tbody>`;
  WXROWS.forEach((r) => {
    h += `<tr><th scope="row">${r.label}${r.unit ? `<span class="unit">${r.unit}</span>` : ''}</th>`;
    COLS.forEach(([c]) => {
      if (r.cols && !r.cols.includes(c)) { h += '<td class="na">—</td>'; return; }
      const ph = typeof r.ph === 'object' ? ((r.ph as Any)[c] || '') : (r.ph || '');
      const id = `f-pf_${c}_${r.k}`;
      const cn = COLS.find((x) => x[0] === c)![1];
      h += `<td><input type="text" ${r.text ? '' : 'inputmode="decimal"'} class="${r.text ? '' : 'n'}" id="${id}" data-k="pf_${c}_${r.k}" placeholder="${esc(ph)}" aria-label="${cn} ${r.label}"></td>`;
    });
    h += '</tr>';
  });
  h += `<tr class="calc"><th scope="row" colspan="4">Your calculations<span class="unit">work these out yourself</span></th></tr>`;
  CALCROWS.forEach(([k, l, u]) => {
    h += `<tr class="calc"><th scope="row">${l}${k === 'hw' ? ' <span class="unit">− for tailwind</span>' : ''}<span class="unit">${u}</span></th>${COLS.map(([c, cn]) => `<td><input type="text" class="n" ${k === 'hw' ? 'inputmode="text"' : 'inputmode="decimal"'} id="f-pf_${c}_${k}" data-k="pf_${c}_${k}" aria-label="${cn} ${l} (${u})" autocomplete="off"></td>`).join('')}</tr>`;
  });
  $('#wxTable').innerHTML = h + '</tbody>';
  // inspections
  $('#inspTable').innerHTML = `<thead><tr><th scope="col">Inspection</th><th scope="col">Entry</th><th scope="col">Next due</th><th scope="col">Status</th></tr></thead><tbody>` + INSP.map((i) => `<tr><th scope="row">${i.label}<span class="unit">FAR ${i.far}</span></th>
    <td>${i.rule === 'tach' ? `<input class="n" type="text" inputmode="decimal" id="f-insp_${i.k}" data-k="insp_${i.k}" placeholder="tach hrs" aria-label="${i.label} ${i.inLabel}">` : `<input type="date" id="f-insp_${i.k}" data-k="insp_${i.k}" aria-label="${i.label} ${i.inLabel}">`}<div class="hint">${i.inLabel}</div></td>
    <td class="num" id="o-insp-${i.k}-due">—</td><td id="o-insp-${i.k}-st"></td></tr>`).join('') + '</tbody>';
  // instructor select from server data
  const ins = PL.instructors || [];
  $('#f-instructor').innerHTML = '<option value="">Select your instructor</option>' +
    ins.map((i: Any) => `<option value="${esc(i.uid)}">${esc(i.name)}</option>`).join('');
}

function buildWB() {
  const f = fleetFor(S.tail); const T = f && TYPES[f.type];
  $('#wbNoTail').hidden = !!T; $('#wbBody').hidden = !T;
  if (!T) { $('#wbTitle').textContent = 'Weight & balance'; return; }
  $('#wbTitle').textContent = `Weight & balance · ${f.tail}`;
  const inp = (k: string, ph = '') => `<input class="n" type="text" inputmode="decimal" id="f-${k}" data-k="${k}" placeholder="${ph}">`;
  let h = `<thead><tr><th scope="col">Item</th><th scope="col" class="r">Weight lb</th><th scope="col" class="r">Arm in</th><th scope="col" class="r">Moment lb-in</th></tr></thead><tbody>
  <tr><th scope="row">Basic empty weight</th><td>${inp('wb_bewW')}</td><td>${inp('wb_bewArm')}</td><td class="r num" id="o-wb-bew">—</td></tr>`;
  T.stations.forEach((s) => { h += `<tr><th scope="row">${s.label}${s.max ? `<span class="unit">max ${s.max}</span>` : ''}</th><td>${inp('wb_' + s.k, '0')}</td><td class="r num">${s.arm}</td><td class="r num" id="o-wb-${s.k}">—</td></tr>`; });
  h += `<tr class="total"><th scope="row">Zero fuel weight</th><td class="r num" id="o-wb-zfw">—</td><td class="r num" id="o-wb-zfcg">—</td><td class="r num" id="o-wb-zfm">—</td></tr>
  <tr><th scope="row">Usable fuel (+)<span class="unit">gal</span></th><td>${inp('wb_fuelGal', 'gal')}<div class="hint num" id="o-wb-fuelw"></div></td><td class="r num">${T.fuelArm}</td><td class="r num" id="o-wb-fuelm">—</td></tr>
  <tr class="total"><th scope="row">Ramp weight</th><td class="r num" id="o-wb-ramp">—</td><td class="r muted">—</td><td class="r num" id="o-wb-rampm">—</td></tr>
  <tr><th scope="row">Taxi fuel (−)<span class="unit">lb</span></th><td>${inp('wb_taxi', 'lb')}</td><td class="r num">${T.fuelArm}</td><td class="r num" id="o-wb-taxim">—</td></tr>
  <tr class="total"><th scope="row">Takeoff weight</th><td class="r num" id="o-wb-to">—</td><td class="r num" id="o-wb-tocg">—</td><td class="r num" id="o-wb-tom">—</td></tr>
  <tr><th scope="row">Planned fuel burn<span class="unit">gal · optional</span></th><td>${inp('wb_burnGal', 'gal')}</td><td class="r num">${T.fuelArm}</td><td></td></tr>
  <tr class="calc"><th scope="row">Landing weight</th><td class="r num" id="o-wb-ldg">—</td><td class="r num" id="o-wb-ldgcg">—</td><td class="r num" id="o-wb-ldgm">—</td></tr></tbody>`;
  $('#wbTable').innerHTML = h;
  if (S.wb_taxi == null && T.taxi) S.wb_taxi = T.taxi;
  applyState($('#wbTable'));
}

function applyState(root: Document | HTMLElement = document) {
  $$('[data-k]', root).forEach((el: Any) => {
    const v = S[el.dataset.k];
    if (el.type === 'checkbox') el.checked = !!v;
    else if (el.type === 'radio') el.checked = v != null && String(v) === el.value;
    else el.value = v ?? '';
  });
}

/* ---------- missing-field jump ---------- */
let showMissing = false;
function markMissing(M: Any[]) {
  $$('.missing').forEach((e) => e.classList.remove('missing'));
  if (!showMissing) return;
  M.forEach(([, , id]) => {
    const el = document.getElementById(id); if (!el) return;
    const t = el.closest('.frow') || el.closest('.chk') || el;
    t.classList.add('missing');
  });
}
function jumpTo(st: string, id: string) {
  go(st);
  requestAnimationFrame(() => {
    const el = document.getElementById(id); if (!el) return;
    const t = el.closest('.frow') || el.closest('.chk') || el;
    t.scrollIntoView({ block: 'center' });
    const f = (t.matches('input,select,textarea') ? t : t.querySelector('input,select,textarea')) as HTMLElement | null;
    if (f) try { f.focus({ preventScroll: true }); } catch { /* noop */ }
  });
}

/* ---------- paint live form ---------- */
const setT = (id: string, t: string) => { const el = document.getElementById(id); if (el) el.textContent = t; };
const setH = (id: string, h: string) => { const el = document.getElementById(id); if (el) el.innerHTML = h; };

function paint() {
  // auto-fill risk items from weather
  const R0 = compute(S, fleetDb);
  let changed = false;
  for (const k of ['ceilVis']) {
    const sug = R0.sug[k];
    if (!S['fratT_' + k] && sug != null && String(S['frat_' + k]) !== String(sug)) { S['frat_' + k] = String(sug); changed = true; }
  }
  if (changed) applyState($('#frat'));
  const R: Any = changed ? compute(S, fleetDb) : R0;
  const sv = R.sugVal;
  {
    const st = (k: string) => { const v = [num(S['pf_dep_' + k]), num(S['pf_dst_' + k])].filter((x) => x != null) as number[]; return v.length ? Math.max(...v) : null; };
    const x = st('xw'), d = st('da');
    setH('auto-xwind', x != null ? `Your calculated crosswind: <b>${fmt(x)} kt</b>` : 'Work out your crosswind on the Weather step, then pick the matching column.');
    setH('auto-da', d != null ? `Your calculated density altitude: <b>${fmt(d)} ft</b>` : 'Work out density altitude on the Weather step, then pick the matching column.');
  }
  setH('auto-ceilVis', (sv.ceil !== undefined || sv.vis !== undefined) ? `From weather: ceiling <b>${sv.ceil === Infinity || sv.ceil === undefined ? 'none' : fmt(sv.ceil) + ' ft'}</b>, visibility <b>${sv.vis === undefined ? '—' : fmt(sv.vis, 1) + ' sm'}</b>${S.fratT_ceilVis ? ' · you set this row' : ''}` : 'Enter visibility and clouds to calculate.');
  const nb = $('#nogoBanner'); nb.hidden = !R.frat.nogo.length;
  nb.textContent = R.frat.nogo.length ? `No-go: ${R.frat.nogo.join(', ')}. Red Arrow policy or FAA regulation prohibits flight. Talk to your instructor.` : '';
  const pb = $('#pmBanner'); pb.hidden = !R.pm.length;
  pb.textContent = R.pm.join('. ') + (R.pm.length ? '.' : '');
  // inspections
  R.insp.forEach((i: Any) => { setT(`o-insp-${i.k}-due`, i.dueTxt); setH(`o-insp-${i.k}-st`, pill(i.lvl, i.txt)); });
  const fdb = fleetDb[S.tail];
  $('#inspLead').textContent = fdb && fdb.updatedAt ? `Prefilled from fleet records updated ${showD(new Date(fdb.updatedAt))}. Check them against the aircraft logbooks. Next due dates are compared with the flight date.` : 'Enter the most recent entries from the aircraft logbooks. Next due dates are calculated and compared with the flight date.';
  $('#nightHint').textContent = R.night ? 'Night or twilight flight: all items required.' : 'Only required for night or twilight flights.';
  // perf
  setH('perfTo', pill(R.perfTo.lvl, R.perfTo.text)); setH('perfLd', pill(R.perfLd.lvl, R.perfLd.text));
  $('#perfCond').textContent = [S.pf_dep_pa, S.pf_dep_da, S.pf_dep_hw].some((v) => String(v ?? '').trim())
    ? `Your departure numbers: pressure altitude ${S.pf_dep_pa || '—'} ft, density altitude ${S.pf_dep_da || '—'} ft, temperature ${S.pf_dep_temp ?? '—'} °C, headwind ${S.pf_dep_hw || '—'} kt. Use these with the POH charts.`
    : 'Work out pressure altitude, density altitude and headwind on the Weather step, then use them with the POH charts.';
  // W&B
  if (R.wb) {
    const W = R.wb;
    setT('o-wb-bew', fmt(W.bew.m)); W.rows.forEach((r: Any) => setT('o-wb-' + r.k, fmt(r.m)));
    setT('o-wb-zfw', fmt(W.zfw.w)); setT('o-wb-zfcg', W.zfw.cg ? fmt(W.zfw.cg, 2) + ' CG' : '—'); setT('o-wb-zfm', fmt(W.zfw.m));
    setT('o-wb-fuelw', W.fuel.gal ? `= ${fmt(W.fuel.w)} lb` : ''); setT('o-wb-fuelm', fmt(W.fuel.m));
    setT('o-wb-ramp', fmt(W.ramp.w)); setT('o-wb-rampm', fmt(W.ramp.m)); setT('o-wb-taxim', fmt(W.taxi.m));
    setT('o-wb-to', fmt(W.to.w)); setT('o-wb-tocg', W.to.cg ? fmt(W.to.cg, 2) + ' CG' : '—'); setT('o-wb-tom', fmt(W.to.m));
    setT('o-wb-ldg', W.ldg ? fmt(W.ldg.w) : '—'); setT('o-wb-ldgcg', W.ldg ? fmt(W.ldg.cg, 2) + ' CG' : '—'); setT('o-wb-ldgm', W.ldg ? fmt(W.ldg.m) : '—');
    $('#cgChart').innerHTML = cgSvg(R.env, W.complete ? [{ ...W.zfw, n: 'Zero fuel', hollow: 1 }, { ...W.to, n: 'Takeoff' }, W.ldg ? { ...W.ldg, n: 'Landing', hollow: 1 } : null] : []);
    const b = $('#wbBanner'); b.hidden = false;
    b.className = 'banner ' + (W.lvl === 'none' ? 'warn' : W.lvl);
    b.textContent = W.lvl === 'none' ? 'Enter basic empty weight and arm, front seat weight and fuel to check limits.'
      : W.lvl === 'bad' ? W.msgs.map((m: Any) => m[1]).join('. ') + '.'
      : `Takeoff ${fmt(W.to.w)} lb at ${fmt(W.to.cg, 2)} in, within limits (max ${fmt(R.env.maxW)} lb).${W.util ? ' Also within the utility category.' : ' Outside the utility category: no spins or utility maneuvers.'}`;
  } else { $('#wbBanner').hidden = true; }
  // rail dots, chips, review
  const lv: Record<string, string> = { flight: R.flightLvl, risk: R.riskLvl, weather: R.wxLvl, aircraft: R.acLvl, perf: R.perfLvl, wb: R.wbLvl, review: 'none' };
  STEPS.forEach(([id]) => { const el = $('#dot-' + id); if (el) el.className = 'dot ' + (lv[id] === 'none' ? '' : lv[id]); });
  const M = missingList(S, R);
  STEPS.forEach(([id]) => { const n = M.filter((m) => m[0] === id).length; const c = $('#cnt-' + id); if (c) { c.textContent = n ? String(n) : ''; c.title = n ? `${n} still to fill in` : ''; } });
  $('#barChips').innerHTML = (M.length ? pill('bad', `${M.length} to fill in`) : pill('ok', 'All filled in')) + pill(R.frat.lvl, 'Risk: ' + R.frat.text) + pill(R.wbLvl, 'W&B: ' + (R.wb ? R.wb.text : 'No aircraft'));
  $('#needCard').hidden = !M.length; $('#needCount').textContent = M.length ? `${M.length} item${M.length > 1 ? 's' : ''}` : '';
  $('#needList').innerHTML = STEPS.map(([id, l]) => {
    const items = M.filter((m) => m[0] === id);
    return items.length ? `<div><h3>${l}</h3><ul>${items.map(([st, t, fid]) => `<li><button type="button" data-need="${st}|${fid}">${esc(t)}</button></li>`).join('')}</ul></div>` : '';
  }).join('');
  $('#submitBtn').classList.toggle('ghost', !!M.length); markMissing(M);
  $('#summary').innerHTML = [
    ['risk', 'Risk assessment', R.frat.lvl, R.frat.text],
    ['weather', 'Weather', R.wxLvl, `${R.chk.wxc.c}/${R.chk.wxc.t} products reviewed`],
    ['aircraft', 'Inspections', R.inspLvl, R.inspLvl === 'ok' ? 'Current' : R.inspLvl === 'none' ? 'Entries missing' : R.inspLvl === 'bad' ? 'Overdue item' : 'Check items'],
    ['aircraft', 'Documents & equipment', (R.chk.docs.miss.length || R.chk.eqd.miss.length || R.chk.eqn.miss.length) ? 'warn' : 'ok', `${R.chk.docs.c + R.chk.eqd.c + R.chk.eqn.c}/${R.chk.docs.t + R.chk.eqd.t + R.chk.eqn.t} confirmed`],
    ['perf', 'Performance', R.perfLvl, R.perfLvl === 'none' ? 'Incomplete' : R.perfTo.lvl === 'ok' && R.perfLd.lvl === 'ok' ? 'Runways adequate' : 'Check margins'],
    ['wb', 'Weight & balance', R.wbLvl, R.wb ? R.wb.text : 'No aircraft'],
  ].map(([g, t, l, x]) => `<button class="sum" type="button" data-go="${g}"><span class="lbl">${t}</span>${pill(l, x)}</button>`).join('');
  const flagged = R.issues.filter((i: Any) => i[0] !== 'none');
  $('#issues').innerHTML = flagged.length ? flagged.map(([l, t]: Any) => `<li>${pill(l, l === 'bad' ? 'Stop' : 'Check')} ${esc(t)}</li>`).join('') : '<li>Nothing flagged.</li>';
  const isSolo = String(S.frat_dualSolo) === '1';
  $('#soloCard').hidden = !isSolo;
  $('#soloWho').textContent = S.instructorName || 'your instructor';
  $('#submitBtn').textContent = isSolo ? 'Submit and request solo authorization' : 'Submit to instructor';
  const ho = num(S.hobbsOut), hi = num(S.hobbsIn), to = num(S.tachOut), ti = num(S.tachIn);
  $('#timeNote').textContent = [hi != null && ho != null ? `Hobbs ${fmt(hi - ho, 1)} hr` : null, ti != null && to != null ? `Tach ${fmt(ti - to, 1)} hr` : null].filter(Boolean).join(' · ');
  const f = fleetFor(S.tail);
  $('#tailNote').textContent = f ? `${f.model}. ${fleetDb[f.tail] && num(fleetDb[f.tail].bewW) ? 'Empty weight and inspections prefilled from fleet records.' : 'No fleet record yet: enter empty weight and inspections from the aircraft documents.'}` : '';
}

/* ---------- navigation ---------- */
function go(id: string) {
  step = id;
  $$('.step').forEach((s: Any) => s.hidden = s.dataset.step !== id);
  $$('#rail button').forEach((b: Any) => b.setAttribute('aria-current', b.dataset.go === id ? 'step' : 'false'));
  const i = STEPS.findIndex((s) => s[0] === id);
  $('#prevBtn').disabled = i === 0;
  {
    const rl = $('#rail'), a = rl && rl.querySelector('[aria-current="step"]');
    if (a && rl.scrollWidth > rl.clientWidth) rl.scrollLeft = Math.max(0, a.offsetLeft - rl.offsetLeft - 16);
  }
  $('#nextBtn').hidden = i === STEPS.length - 1;
  window.scrollTo({ top: 0 });
  store('ra-step', id);
}
document.addEventListener('click', (e: Any) => {
  const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
  const v = e.target.closest('[data-view]'); if (v) setView(v.dataset.view);
  const n = e.target.closest('[data-need]'); if (n) { const [st, id] = n.dataset.need.split('|'); jumpTo(st, id); }
  const r = e.target.closest('[data-recheck]'); if (r) openMine(r.dataset.recheck, true).then(() => toast('Checked'));
});
$('#prevBtn').onclick = () => { const i = STEPS.findIndex((s) => s[0] === step); if (i > 0) go(STEPS[i - 1][0]); };
$('#nextBtn').onclick = () => { const i = STEPS.findIndex((s) => s[0] === step); if (i < STEPS.length - 1) go(STEPS[i + 1][0]); };
function setView(v: string) {
  if (v === 'mine') loadMine();
  ['sheet', 'mine'].forEach((x) => { $('#view-' + x).hidden = x !== v; $('#v-' + x).setAttribute('aria-current', x === v ? 'true' : 'false'); });
}

/* ---------- input handling ---------- */
let saveT: ReturnType<typeof setTimeout>;
function onField(e: Any) {
  const el = e.target; const k = el.dataset && el.dataset.k; if (!k) return;
  if (el.type === 'checkbox') S[k] = el.checked;
  else if (el.type === 'radio') { if (!el.checked) return; S[k] = el.value; if (k.startsWith('frat_')) S['fratT_' + k.slice(5)] = true; }
  else S[k] = el.value;
  if (k === 'instructor') { const o = el.selectedOptions[0]; S.instructorName = o ? o.textContent : ''; }
  if (k === 'tail' && e.type === 'change') onTail();
  clearTimeout(saveT); saveT = setTimeout(() => store('ra-sheet-draft', S), 300);
  paint();
}
document.addEventListener('input', onField);
document.addEventListener('change', onField);
function onTail() {
  const r = fleetDb[S.tail];
  if (r) prefill(r, true);
  buildWB(); applyState();
}
function prefill(r: Any, overwrite: boolean) {
  const set = (k: string, v: unknown) => { if (v == null || v === '') return; if (overwrite || S[k] == null || S[k] === '') S[k] = String(v); };
  set('wb_bewW', r.bewW); set('wb_bewArm', r.bewArm);
  INSP.forEach((i) => set('insp_' + i.k, r.insp && r.insp[i.k]));
}
let clearArm = false;
$('#clearBtn').onclick = () => {
  const b = $('#clearBtn');
  if (!clearArm) {
    clearArm = true; b.textContent = 'Tap again to clear';
    setTimeout(() => { clearArm = false; b.textContent = 'Clear form'; }, 3500);
    return;
  }
  clearArm = false; b.textContent = 'Clear form';
  newSheet(); toast('Form cleared');
};
function newSheet() {
  showMissing = false;
  const keep: Any = {};
  ['name', 'pm_headwind', 'pm_xwind', 'pm_ceiling', 'pm_vis', 'instructor', 'instructorName'].forEach((k) => keep[k] = S[k]);
  S = { ...keep, date: iso(new Date()) };
  store('ra-sheet-draft', S);
  buildWB(); applyState(); paint(); go('flight');
}

/* ---------- submit ---------- */
$('#submitBtn').onclick = async () => {
  const msg = $('#submitMsg'); const R = compute(S, fleetDb);
  if (!String(S.name || '').trim() || !S.date || !S.tail) { msg.textContent = 'Add your name, the date and the N-number on the Flight step first.'; return; }
  if (String(S.frat_dualSolo) === '1' && !String(S.instructor || '').trim()) { msg.textContent = 'Choose the instructor who will authorize your solo on the Flight step.'; return; }
  const M = missingList(S, R);
  if (M.length) {
    showMissing = true; paint();
    msg.textContent = `Fill in the ${M.length} item${M.length > 1 ? 's' : ''} listed under "Still to fill in" before submitting. Missing fields are outlined in red.`;
    $('#needCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const b = $('#submitBtn'); b.disabled = true; msg.textContent = 'Submitting…';
  try {
    const data: Any = { ...S, _env: R.env, _model: R.f && R.f.model };
    delete data.fratT_; // UX-only flags
    const summary = {
      frat: { lvl: R.frat.lvl, text: R.frat.text },
      wb: { lvl: R.wbLvl, text: R.wb ? R.wb.text : '—' },
      insp: { lvl: R.inspLvl },
      stops: R.issues.filter((i: Any) => i[0] === 'bad').length,
      flags: [
        ...R.issues.filter((i: Any) => i[0] !== 'none').map((i: Any) => i[1]),
      ],
    };
    const res = await api('submit', {
      flightDate: S.date, tail: S.tail,
      instructor: { uid: S.instructor, name: S.instructorName || '' },
      summary, data, report: sheetReport(S, R),
    });
    msg.textContent = ''; toast('Submitted to your instructor');
    newSheet(); setView('mine'); await loadMine(); openMine(res.id);
  } catch (e: Any) {
    msg.textContent = (e.message || 'Submit failed') + ' Your progress is still saved on this device.';
  } finally { b.disabled = false; }
};

/* ---------- student history ---------- */
let mineItems: Any[] | null = [];
async function loadMine() {
  try { const r = await api('mine', {}); mineItems = r.sheets || r.items || []; }
  catch { mineItems = null; }
  renderMine();
}
function renderMine() {
  const el = $('#mineList');
  if (mineItems === null) { el.innerHTML = '<div class="empty">Could not load your sheets. Check your connection and try again.</div>'; return; }
  if (!mineItems.length) { el.innerHTML = '<div class="empty">Sheets you submit appear here, with your instructor\'s review once it\'s done.</div>'; return; }
  el.innerHTML = mineItems.map((it) => `<button class="li" type="button" data-mine="${esc(it.id)}"><span class="li-top"><span class="who">${esc(showD(pd(it.flightDate)))} · ${esc(it.tail)}</span><span class="num">${esc(it.submittedAt ? new Date(it.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')}</span></span><span class="li-pills">${pill(it.summary?.frat?.lvl || 'none', it.summary?.frat?.text || 'Risk')}${pill(it.summary?.wb?.lvl || 'none', 'W&B')}${soloPill(it)}${reviewPill(it.review)}</span></button>`).join('');
}
document.addEventListener('click', (e: Any) => { const b = e.target.closest('[data-mine]'); if (b) openMine(b.dataset.mine); });
let mineOpen: string | null = null, mineTimer: ReturnType<typeof setTimeout>;
async function openMine(id: string, quiet = false) {
  const el = $('#mineDetail'); mineOpen = id; clearTimeout(mineTimer);
  if (!quiet) el.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const r = await api('sheet', { id });
    if (mineOpen !== id) return;
    const prev = quiet && el.dataset.solo;
    el.innerHTML = detailHtml(r.sheet);
    el.dataset.solo = r.sheet.soloStatus || '';
    if (!quiet && window.innerWidth < 860) el.scrollIntoView({ behavior: 'smooth' });
    if (prev === 'requested' && r.sheet.soloStatus && r.sheet.soloStatus !== 'requested') {
      toast(r.sheet.soloStatus === 'authorized' ? 'Your solo is authorized' : 'Your solo was declined');
      loadMine();
    }
    if (r.sheet.soloStatus === 'requested') mineTimer = setTimeout(() => { if (!$('#view-mine').hidden && mineOpen === id) openMine(id, true); }, 30000);
  } catch (e: Any) {
    if (!quiet) el.innerHTML = `<p class="muted">${esc(e.message)}</p>`;
  }
}

/* ---------- fleet records ---------- */
async function loadFleet() {
  try {
    const r = await api('fleet', {});
    const rows: Any = r.fleet || {};
    fleetDb = Array.isArray(rows) ? Object.fromEntries(rows.map((x: Any) => [x.tail, x])) : rows;
    if (S.tail && fleetDb[S.tail]) { prefill(fleetDb[S.tail], false); applyState(); }
    paint();
  } catch { /* fleet is optional prefill */ }
}

/* ---------- boot ---------- */
buildForm(); buildWB(); applyState();
const savedStep = load('ra-step');
go(STEPS.some((s) => s[0] === savedStep) ? savedStep : 'flight');
paint();
loadFleet(); loadMine();
