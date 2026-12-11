// Calculations and validation for the pre-lesson data sheet.
// Ported from the Red Arrow data sheet mock (Data Sheet Rev 10 logic).
import {
  FLEET, ENVS, TYPES, FRAT, DOCS, WXCHK, EQD, EQN, INSP,
  WXROWS, COLS, CALCROWS, CALC_TOL,
} from './data';

export type D = Record<string, any>;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;

export const num = (v: unknown): number | null => {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s) return null;
  const n = parseFloat(s.replace(/,/g, ''));
  return isFinite(n) ? n : null;
};
export const fmt = (n: number | null | undefined, d = 0): string =>
  n == null || !isFinite(n) ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const GLYPH: Record<string, string> = { ok: '✓', warn: '!', bad: '✕', none: '·' };
export const pill = (l: string, t: string): string =>
  `<span class="pill ${l}"><i aria-hidden="true">${GLYPH[l] || '·'}</i>${esc(t)}</span>`;
export const pd = (s: unknown): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
export const iso = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const showD = (d: Date | null): string =>
  d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
export const eom = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth() + n + 1, 0);
export const worst = (ls: string[]): string => ['bad', 'warn', 'none', 'ok'].find((l) => ls.includes(l)) || 'ok';

// "22" or "22L" → 220; "045" stays 45.
export function hdg(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = parseInt(s, 10);
  if (!isFinite(n)) return null;
  return s.replace(/[LRC]$/i, '').length <= 2 && n <= 36 ? n * 10 : n;
}
// "SCT045 BKN120" → lowest ceiling in ft; CLR/SKC/FEW/SCT → Infinity (no ceiling).
export function parseCeil(t: unknown): number | undefined {
  if (!t) return undefined;
  const u = String(t).toUpperCase();
  const m = [...u.matchAll(/(BKN|OVC|VV)\s?(\d{3})/g)].map((x) => +x[2] * 100);
  if (m.length) return Math.min(...m);
  if (/CLR|SKC|FEW|SCT|NSC|CAVOK/.test(u)) return Infinity;
  return undefined;
}
// "10SM", "1/2SM", "P6SM" → visibility in sm.
export function parseVis(t: unknown): number | undefined {
  if (!t) return undefined;
  const s = String(t).toUpperCase().replace('SM', '').replace(/^[PM]/, '').replace('+', '').trim();
  if (!s) return undefined;
  let v = 0, ok = false;
  for (const p of s.split(/\s+/)) {
    const f = /^(\d+)\/(\d+)$/.exec(p);
    if (f) { v += +f[1] / +f[2]; ok = true; }
    else { const n = parseFloat(p); if (isFinite(n)) { v += n; ok = true; } }
  }
  return ok ? v : undefined;
}

export function fleetFor(tail: unknown): Fleet0 | null {
  return FLEET.find((f) => f.tail === tail) || null;
}
type Fleet0 = (typeof FLEET)[number];

export function resolveEnv(tail: unknown, fdb: Record<string, Any> = {}): Env0 | null {
  const f = fleetFor(tail);
  if (!f) return null;
  const e: Any = { ...ENVS[f.env] };
  if (f.maxW) e.maxW = f.maxW;
  if (f.utilW) e.utilW = f.utilW;
  const o = fdb[f.tail] || {};
  if (num(o.maxW)) e.maxW = num(o.maxW);
  if (num(o.utilW)) e.utilW = num(o.utilW);
  return e;
}
type Env0 = (typeof ENVS)[string];

export const fwdAt = (e: Env0, w: number): number => {
  const [[x1, w1], [x2, w2]] = e.fwd;
  return w <= w1 ? x1 : x1 + (w - w1) * (x2 - x1) / (w2 - w1);
};
export const inNorm = (e: Env0, w: number, c: number): boolean =>
  w <= e.maxW + 1e-6 && c >= fwdAt(e, w) - 1e-6 && c <= e.aft + 1e-6;
export const inUtil = (e: Env0, w: number, c: number): boolean =>
  w <= e.utilW + 1e-6 && c >= fwdAt(e, w) - 1e-6 && c <= e.utilAft + 1e-6;

export const calcTxt = (x: Any, v: number | null | undefined): string =>
  v == null ? '—' : x.k === 'hw' && v < 0 ? `${fmt(-v)} tail` : fmt(v);

export function calcCheck(D: D, R: Any): Any[] {
  const out: Any[] = [];
  COLS.forEach(([c, cn]) => CALCROWS.forEach(([k, l, u]) => {
    const sv = num(D[`pf_${c}_${k}`]), a = R.wx[c][k];
    if (sv == null && a == null) return;
    out.push({ c, cn, k, l, u, s: sv, a, ok: sv != null && a != null ? Math.abs(sv - (k === 'xw' ? Math.abs(a) : a)) <= CALC_TOL[k] : null });
  }));
  return out;
}

// Each entry: [step, what's missing, element id to jump to]
export function missingList(D: D, R: Any): [string, string, string][] {
  const M: [string, string, string][] = [];
  const blank = (k: string) => D[k] == null || String(D[k]).trim() === '';
  const need = (step: string, k: string, label: string, id?: string) => { if (blank(k)) M.push([step, label, id || 'f-' + k]); };
  need('flight', 'name', 'Your name'); need('flight', 'date', 'Date'); need('flight', 'tail', 'N-number'); need('flight', 'instructor', 'Instructor');
  need('flight', 'lesson', 'Lesson'); need('flight', 'hobbsOut', 'Hobbs out'); need('flight', 'tachOut', 'Tach out');
  [['pm_headwind', 'Personal minimum: headwind'], ['pm_xwind', 'Personal minimum: crosswind'], ['pm_ceiling', 'Personal minimum: ceiling'], ['pm_vis', 'Personal minimum: visibility']]
    .forEach(([k, l]) => need('risk', k, l));
  FRAT.forEach((r) => { if (blank('frat_' + r.k)) M.push(['risk', `Risk: ${r.label}`, 'fl-' + r.k]); });
  if ((R.frat.mod || R.frat.high) && blank('mitigation')) M.push(['risk', 'Risk controls and mitigation (you have moderate or high items)', 'f-mitigation']);
  WXCHK.forEach(([k, l]) => { if (!D['wxc_' + k]) M.push(['weather', `Reviewed: ${l}`, 'f-wxc_' + k]); });
  [['dep', 'Departure'], ['dst', 'Destination']].forEach(([c, cn]) => {
    WXROWS.forEach((r) => { if (r.k === 'wgst' || (r.cols && !r.cols.includes(c))) return; need('weather', `pf_${c}_${r.k}`, `${cn}: ${r.label.toLowerCase()}`); });
    CALCROWS.forEach(([k, l]) => need('weather', `pf_${c}_${k}`, `${cn}: your ${l.toLowerCase()}`));
  });
  DOCS.forEach(([k, l, , opt]) => { if (!opt && !D['doc_' + k]) M.push(['aircraft', `Document: ${l}`, 'f-doc_' + k]); });
  INSP.forEach((i) => { if (!i.ifr) need('aircraft', 'insp_' + i.k, `Inspection: ${i.label} (${i.inLabel.toLowerCase()})`); });
  EQD.forEach(([l, , opt], i) => { if (!opt && !D['eqd_' + i]) M.push(['aircraft', `VFR day equipment: ${l}`, 'f-eqd_' + i]); });
  if (R.night) EQN.forEach(([l, , opt], i) => { if (!opt && !D['eqn_' + i]) M.push(['aircraft', `VFR night equipment: ${l}`, 'f-eqn_' + i]); });
  [['perf_toGr', 'Takeoff ground roll'], ['perf_to50', 'Takeoff over 50 ft'], ['perf_toAvail', 'Departure runway length'],
   ['perf_ldGr', 'Landing ground roll'], ['perf_ld50', 'Landing over 50 ft'], ['perf_ldAvail', 'Destination runway length']]
    .forEach(([k, l]) => need('perf', k, l));
  if (R.T) [['wb_bewW', 'Basic empty weight'], ['wb_bewArm', 'Basic empty weight arm'], ['wb_front', 'Front seat weight'], ['wb_fuelGal', 'Usable fuel'], ['wb_taxi', 'Taxi fuel'], ['wb_burnGal', 'Planned fuel burn']]
    .forEach(([k, l]) => need('wb', k, l));
  else if (!blank('tail')) M.push(['wb', 'Weight & balance', 'f-tail']);
  if (!D.certify) M.push(['review', 'Confirm you completed the sheet yourself', 'f-certify']);
  return M;
}

export function compute(D: D, fdb: Record<string, Any> = {}): Any {
  const R: Any = { issues: [] };
  const f = fleetFor(D.tail); R.f = f;
  const env: Env0 | null = D._env || (f ? resolveEnv(f.tail, fdb) : null); R.env = env;
  const T = f ? TYPES[f.type] : null; R.T = T;
  // weather
  R.wx = {};
  for (const [c] of COLS) {
    const g = (k: string) => D[`pf_${c}_${k}`];
    const elev = num(g('elev')); let alt = num(g('altim')); if (alt != null && alt > 800) alt *= 0.02953;
    const t = num(g('temp'));
    const pa = elev != null && alt != null ? elev + (29.92 - alt) * 1000 : null;
    const da = pa != null && t != null ? pa + 120 * (t - (15 - 2 * pa / 1000)) : null;
    const rh = hdg(g('rwy')); const wdRaw = String(g('wdir') ?? '').trim().toUpperCase(); const wd = num(wdRaw);
    const spd = num(g('wspd')), gst = num(g('wgst')); const use = gst != null && spd != null ? Math.max(spd, gst) : spd;
    let hw: number | null = null, xw: number | null = null;
    if (rh != null && use != null) {
      if (use === 0) { hw = 0; xw = 0; }
      else if (wd != null) { const a = (wd - rh) * Math.PI / 180; hw = (spd ?? use) * Math.cos(a); xw = Math.abs(use * Math.sin(a)); }
      else if (wdRaw.startsWith('V')) { hw = 0; xw = use; }
    }
    R.wx[c] = { pa, da, hw, xw, ceil: parseCeil(g('clouds')), vis: parseVis(g('vis')) };
  }
  const mx = (a: (number | null)[]) => { const v = a.filter((x) => x != null && isFinite(x)) as number[]; return v.length ? Math.max(...v) : null; };
  const mn = (a: (number | undefined)[]) => { const v = a.filter((x) => x !== undefined) as number[]; return v.length ? Math.min(...v) : undefined; };
  const xwMax = mx([R.wx.dep.xw, R.wx.dst.xw]); const daMax = mx([R.wx.dep.da, R.wx.dst.da]);
  const cMin = mn([R.wx.dep.ceil, R.wx.dst.ceil]), vMin = mn([R.wx.dep.vis, R.wx.dst.vis]);
  R.sug = { xwind: xwMax == null ? null : xwMax < 5 ? 0 : xwMax <= 15 ? 1 : 2, da: daMax == null ? null : daMax < 6000 ? 0 : daMax <= 8000 ? 1 : 2, ceilVis: null };
  R.sugVal = { xwind: xwMax, da: daMax, ceil: cMin, vis: vMin };
  if (cMin !== undefined || vMin !== undefined) { const c = cMin ?? Infinity, v = vMin ?? Infinity; R.sug.ceilVis = (c < 1000 || v < 3) ? 2 : (c <= 3000 || v <= 5) ? 1 : 0; }
  R.calc = calcCheck(D, R); R.calcOff = R.calc.filter((x: Any) => x.ok === false);
  // personal minimums
  R.pm = [] as string[];
  const pmx = num(D.pm_xwind), pmh = num(D.pm_headwind), pmc = num(D.pm_ceiling), pmv = num(D.pm_vis);
  const stu = (k: string) => { const v = [num(D['pf_dep_' + k]), num(D['pf_dst_' + k])].filter((x) => x != null) as number[]; return v.length ? Math.max(...v) : null; };
  const sxw = stu('xw'), shw = stu('hw');
  if (pmx != null && sxw != null && sxw > pmx) R.pm.push(`Your crosswind of ${fmt(sxw)} kt is above your ${fmt(pmx)} kt minimum`);
  if (pmh != null && shw != null && shw > pmh) R.pm.push(`Your headwind of ${fmt(shw)} kt is above your ${fmt(pmh)} kt minimum`);
  if (pmc != null && cMin !== undefined && cMin < pmc) R.pm.push(`Ceiling ${fmt(cMin)} ft is below your ${fmt(pmc)} ft minimum`);
  if (pmv != null && vMin !== undefined && vMin < pmv) R.pm.push(`Visibility ${fmt(pmv, 1)} sm is below your ${fmt(pmv, 1)} sm minimum`);
  // FRAT
  let mod = 0, high = 0, ans = 0; const nogo: string[] = [], highs: string[] = [], mods: string[] = [];
  let fl: string, ft: string;
  for (const r of FRAT) { const v = D['frat_' + r.k]; if (v == null || v === '') continue; ans++; const l = +v; if (l === 1) { mod++; mods.push(r.label); } if (l === 2) { high++; highs.push(r.label); if (r.star) nogo.push(r.label); } }
  if (nogo.length) { fl = 'bad'; ft = 'No-go item'; }
  else if (high) { fl = 'bad'; ft = `High risk ×${high}`; }
  else if (ans < FRAT.length) { fl = 'none'; ft = `${ans} of ${FRAT.length} answered`; }
  else if (mod) { fl = 'warn'; ft = `Moderate ×${mod}`; }
  else { fl = 'ok'; ft = 'Low risk'; }
  R.frat = { lvl: fl, text: ft, mod, high, ans, nogo, highs, mods };
  if (nogo.length) R.issues.push(['bad', `Prohibited by policy or regulation: ${nogo.join(', ')}`, 'risk']);
  if (high && !nogo.length) R.issues.push(['bad', `High risk: ${highs.join(', ')}. Consider cancelling or postponing tasks.`, 'risk']);
  else if (highs.length > nogo.length) R.issues.push(['bad', `High risk: ${highs.filter((h) => !nogo.includes(h)).join(', ')}`, 'risk']);
  if (mod >= 3) R.issues.push(['warn', `${mod} moderate risks (${mods.join(', ')}). If they can't be mitigated, consider delaying.`, 'risk']);
  else if (mod) R.issues.push(['warn', `Moderate risk: ${mods.join(', ')}. Note your mitigation.`, 'risk']);
  if ((mod || high) && !String(D.mitigation || '').trim()) R.issues.push(['warn', 'Risk controls and mitigation are blank.', 'risk']);
  if (ans < FRAT.length) R.issues.push(['none', `Risk assessment: ${FRAT.length - ans} item(s) unanswered.`, 'risk']);
  R.pm.forEach((p: string) => R.issues.push(['warn', p, 'risk']));
  // checklists
  const night = String(D.frat_dayNight) === '1'; R.night = night;
  const cnt = (arr: Any[], pre: string, opt: (x: Any) => Any) => {
    let t = 0, c = 0; const miss: string[] = [];
    arr.forEach((it, i) => { const k = pre + (it.key ?? i); const optional = opt(it); if (optional) return; t++; if (D[k]) c++; else miss.push(it.label); });
    return { c, t, miss };
  };
  const docs = cnt(DOCS.map((d) => ({ key: d[0], label: d[1], opt: d[3] })), 'doc_', (x) => x.opt);
  const wxc = cnt(WXCHK.map((d) => ({ key: d[0], label: d[1] })), 'wxc_', () => 0);
  const eqd = cnt(EQD.map((d) => ({ label: d[0], opt: d[2] })), 'eqd_', (x) => x.opt);
  const eqn = night ? cnt(EQN.map((d) => ({ label: d[0], opt: d[2] })), 'eqn_', (x) => x.opt) : { c: 0, t: 0, miss: [] as string[] };
  R.chk = { docs, wxc, eqd, eqn };
  if (wxc.miss.length) R.issues.push(['warn', `Weather not reviewed: ${wxc.miss.join(', ')}`, 'weather']);
  if (docs.miss.length) R.issues.push(['warn', `Documents not confirmed: ${docs.miss.join(', ')}`, 'aircraft']);
  if (eqd.miss.length) R.issues.push(['warn', `VFR day equipment not confirmed: ${eqd.miss.join(', ')}`, 'aircraft']);
  if (eqn.miss.length) R.issues.push(['warn', `VFR night equipment not confirmed: ${eqn.miss.join(', ')}`, 'aircraft']);
  const wxFilled = ['apt', 'wdir', 'wspd', 'temp', 'altim'].every((k) => String(D['pf_dep_' + k] ?? '').trim());
  R.wxLvl = !wxFilled ? 'none' : wxc.miss.length ? 'warn' : 'ok';
  if (!wxFilled) R.issues.push(['none', 'Departure weather is incomplete (airport, wind, temperature, altimeter).', 'weather']);
  // inspections
  const fd = pd(D.date) || new Date();
  R.insp = INSP.map((i) => {
    const v = D['insp_' + i.k]; let due: Date | null = null, dueTxt = '—', lvl = 'none', txt = 'Not entered';
    if (i.rule === 'tach') {
      const last = num(v);
      if (last != null) {
        const nd = last + 100; dueTxt = fmt(nd, 1) + ' tach'; const cur = num(D.tachOut);
        if (cur == null) { lvl = 'none'; txt = 'Enter tach out'; }
        else { const rem = nd - cur; lvl = rem < 0 ? 'bad' : rem <= 10 ? 'warn' : 'ok'; txt = rem < 0 ? `Over by ${fmt(-rem, 1)} hr` : `${fmt(rem, 1)} hr left`; }
      }
    } else {
      const d = pd(v);
      if (d) {
        due = i.rule === 'm12' ? eom(d, 12) : i.rule === 'm24' ? eom(d, 24) : i.rule === 'd30' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 30) : d;
        dueTxt = showD(due); const days = Math.round((due.getTime() - fd.getTime()) / 864e5);
        lvl = days < 0 ? 'bad' : days <= 30 ? 'warn' : 'ok';
        txt = days < 0 ? `Overdue ${-days} d` : days === 0 ? 'Due today' : `${days} d left`;
      }
    }
    if (i.ifr && lvl === 'bad') { lvl = 'warn'; txt = 'Not current · IFR only'; }
    if (i.ifr && lvl === 'none') txt = 'IFR only';
    return { ...i, v, due, dueTxt, lvl, txt };
  });
  const reqI = R.insp.filter((i: Any) => !i.ifr);
  R.inspLvl = reqI.some((i: Any) => i.lvl === 'bad') ? 'bad' : reqI.some((i: Any) => i.lvl === 'none') ? 'none' : R.insp.some((i: Any) => i.lvl === 'warn') ? 'warn' : 'ok';
  R.insp.forEach((i: Any) => {
    if (i.lvl === 'bad') R.issues.push(['bad', `${i.label} inspection is overdue (${i.dueTxt}).`, 'aircraft']);
    else if (i.lvl === 'warn' && !i.ifr) R.issues.push(['warn', `${i.label}: ${i.txt}.`, 'aircraft']);
  });
  if (reqI.some((i: Any) => i.lvl === 'none')) R.issues.push(['none', 'Some required inspection entries are missing.', 'aircraft']);
  // performance
  const ps = (gr: number | null, o: number | null, av: number | null, what: string) => {
    if (av == null || (gr == null && o == null)) return { lvl: 'none', text: 'Incomplete' };
    if (gr != null && gr > av) return { lvl: 'bad', text: `${what} ground roll exceeds runway` };
    if (o != null && o > av) return { lvl: 'warn', text: `50 ft obstacle distance exceeds runway` };
    const need = (o ?? gr) as number;
    return { lvl: 'ok', text: `${fmt(av - need)} ft margin (${fmt((1 - need / av) * 100)}%)` };
  };
  R.perfTo = ps(num(D.perf_toGr), num(D.perf_to50), num(D.perf_toAvail), 'Takeoff');
  R.perfLd = ps(num(D.perf_ldGr), num(D.perf_ld50), num(D.perf_ldAvail), 'Landing');
  R.perfLvl = worst([R.perfTo.lvl, R.perfLd.lvl]);
  [['Takeoff', R.perfTo], ['Landing', R.perfLd]].forEach(([n, p]: Any[]) => {
    if (p.lvl === 'bad' || p.lvl === 'warn') R.issues.push([p.lvl, `${n}: ${p.text}.`, 'perf']);
    else if (p.lvl === 'none') R.issues.push(['none', `${n} performance is incomplete.`, 'perf']);
  });
  // weight & balance
  R.wb = null;
  if (T && env) {
    const W: Any = { rows: [], msgs: [] }; const bw = num(D.wb_bewW), ba = num(D.wb_bewArm);
    W.bew = { w: bw, arm: ba, m: bw != null && ba != null ? bw * ba : null };
    let zw = bw ?? 0, zm = W.bew.m ?? 0;
    T.stations.forEach((s) => {
      const w = num(D['wb_' + s.k]) || 0;
      W.rows.push({ ...s, w, m: w * s.arm }); zw += w; zm += w * s.arm;
      if (s.max && w > s.max) W.msgs.push(['bad', `${s.label} ${fmt(w)} lb is over the ${s.max} lb limit`]);
    });
    if (T.bagCombined) {
      const b = (num(D.wb_bag1) || 0) + (num(D.wb_bag2) || 0);
      if (b > T.bagCombined) W.msgs.push(['bad', `Combined baggage ${fmt(b)} lb is over the ${T.bagCombined} lb limit`]);
    }
    const gal = num(D.wb_fuelGal) || 0, fw = gal * 6, taxi = num(D.wb_taxi) || 0, burn = num(D.wb_burnGal);
    W.zfw = { w: zw, m: zm, cg: zw ? zm / zw : null };
    W.fuel = { gal, w: fw, m: fw * T.fuelArm };
    W.ramp = { w: zw + fw, m: zm + fw * T.fuelArm }; W.ramp.cg = W.ramp.w ? W.ramp.m / W.ramp.w : null;
    W.taxi = { w: taxi, m: taxi * T.fuelArm };
    W.to = { w: W.ramp.w - taxi, m: W.ramp.m - taxi * T.fuelArm }; W.to.cg = W.to.w ? W.to.m / W.to.w : null;
    W.burn = burn;
    W.ldg = burn != null && burn > 0 ? { w: W.to.w - burn * 6, m: W.to.m - burn * 6 * T.fuelArm } : null;
    if (W.ldg) W.ldg.cg = W.ldg.m / W.ldg.w;
    W.complete = bw != null && ba != null && num(D.wb_front) != null && num(D.wb_fuelGal) != null;
    if (!W.complete) { W.lvl = 'none'; W.text = 'Incomplete'; }
    else {
      const chk = (p: Any, n: string) => {
        if (p.w > env.maxW + 1e-6) return `${n} weight ${fmt(p.w)} lb is ${fmt(p.w - env.maxW)} lb over max gross (${fmt(env.maxW)})`;
        if (p.cg < fwdAt(env, p.w) - 1e-6) return `${n} CG ${fmt(p.cg, 2)} in is forward of the ${fmt(fwdAt(env, p.w), 2)} in limit`;
        if (p.cg > env.aft + 1e-6) return `${n} CG ${fmt(p.cg, 2)} in is aft of the ${fmt(env.aft, 1)} in limit`;
        return null;
      };
      [[W.to, 'Takeoff'], [W.zfw, 'Zero-fuel'], [W.ldg, 'Landing']].forEach(([p, n]: Any[]) => { if (p) { const e = chk(p, n); if (e) W.msgs.push(['bad', e]); } });
      W.util = inUtil(env, W.to.w, W.to.cg) && inUtil(env, W.zfw.w, W.zfw.cg);
      if (W.msgs.some((m: Any) => m[0] === 'bad')) { W.lvl = 'bad'; W.text = 'Out of limits'; }
      else { W.lvl = 'ok'; W.text = W.util ? 'In limits · utility OK' : 'In limits · normal only'; }
    }
    R.wb = W;
    W.msgs.forEach((m: Any) => R.issues.push([m[0], m[1] + '.', 'wb']));
    if (!W.complete) R.issues.push(['none', 'Weight & balance is incomplete (empty weight, front seats, fuel).', 'wb']);
  } else R.issues.push(['none', 'Choose the aircraft to run weight & balance.', 'flight']);
  // flight
  R.flightLvl = (String(D.name || '').trim() && D.date && D.tail) ? 'ok' : 'none';
  if (!String(D.name || '').trim()) R.issues.unshift(['none', 'Enter your name on the Flight step.', 'flight']);
  if (String(D.frat_dualSolo) === '1' && !String(D.instructor || '').trim()) R.issues.push(['bad', 'Solo flight: choose the instructor who will authorize it on the Flight step.', 'flight']);
  R.wbLvl = R.wb ? R.wb.lvl : 'none';
  R.riskLvl = fl === 'none' ? 'none' : worst([fl, R.pm.length ? 'warn' : 'ok']);
  R.acLvl = worst([R.inspLvl, (docs.miss.length || eqd.miss.length || eqn.miss.length) ? 'warn' : 'ok']);
  return R;
}

// CG envelope chart (normal + utility outlines, plotted points).
export function cgSvg(env: Env0, pts: Any[]): string {
  const W = 420, H = 310, L = 46, Rr = 14, Tp = 14, B = 36;
  const yMax = Math.ceil((env.maxW + 150) / 100) * 100, yMin = env.minW;
  const [x0, x1] = env.x;
  const sx = (x: number) => L + (Math.min(Math.max(x, x0), x1) - x0) / (x1 - x0) * (W - L - Rr);
  const sy = (w: number) => Tp + (1 - (Math.min(Math.max(w, yMin), yMax) - yMin) / (yMax - yMin)) * (H - Tp - B);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="CG envelope with loading plotted">`;
  for (let x = x0; x <= x1; x += env.step) s += `<line class="g" x1="${sx(x)}" x2="${sx(x)}" y1="${Tp}" y2="${H-B}"/><text x="${sx(x)}" y="${H-B+14}" text-anchor="middle">${x}</text>`;
  for (let w = yMin; w <= yMax; w += 100) s += `<line class="g" x1="${L}" x2="${W-Rr}" y1="${sy(w)}" y2="${sy(w)}"/>${(w - yMin) % 200 === 0 ? `<text x="${L-6}" y="${sy(w)+4}" text-anchor="end">${w}</text>` : ''}`;
  const [[fx, fw]] = env.fwd;
  const norm: [number, number][] = [[env.aft, yMin], [fx, yMin], [fx, fw], [fwdAt(env, env.maxW), env.maxW], [env.aft, env.maxW]];
  const util: [number, number][] = [[fx, yMin], [fx, Math.min(fw, env.utilW)], [fwdAt(env, env.utilW), env.utilW], [env.utilAft, env.utilW], [env.utilAft, yMin]];
  const poly = (a: [number, number][]) => a.map((p) => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(' ');
  s += `<polygon class="norm" points="${poly(norm)}"/><polyline class="util" points="${poly(util)}"/>`;
  s += `<text class="lab" x="${sx((fwdAt(env, env.maxW) + env.aft) / 2)}" y="${sy(env.maxW)+16}" text-anchor="middle">Normal · ${env.maxW} lb</text>`;
  s += `<text class="lab" x="${sx((fx + env.utilAft) / 2)}" y="${sy(env.utilW)-6}" text-anchor="middle">Utility</text>`;
  s += `<text x="${(L + W - Rr) / 2}" y="${H-4}" text-anchor="middle">CG · inches aft of datum</text>`;
  const ok = pts.filter((p) => p && p.w && p.cg != null && isFinite(p.cg));
  if (ok.length > 1) s += `<polyline class="path" points="${ok.map((p) => `${sx(p.cg)},${sy(p.w)}`).join(' ')}"/>`;
  ok.forEach((p) => { s += `<circle class="pt ${p.hollow ? 'hollow' : ''}" cx="${sx(p.cg)}" cy="${sy(p.w)}" r="${p.hollow ? 4.5 : 6}"><title>${p.n}: ${fmt(p.w)} lb @ ${fmt(p.cg, 2)} in</title></circle>`; });
  return s + '</svg>';
}
