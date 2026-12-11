// Read-only rendering of a submitted sheet — shared by the student "My sheets"
// detail pane and the instructor console review modal.
import { num, fmt, esc, pill, pd, showD, calcTxt, compute, fwdAt, cgSvg, type Any } from './calc';
import { FRAT, COLS, WXROWS, WXCHK, CALCROWS, CALC_TOL, LV } from './data';

const tstamp = (ms: unknown) => ms ? new Date(ms as number).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

export const isSoloRec = (rec: AnyRec) => !!rec.soloStatus || String((rec.data || {}).frat_dualSolo) === '1';
type AnyRec = Record<string, any>;

export const soloPill = (it: AnyRec) => {
  if (!it.soloStatus) return '';
  return it.soloStatus === 'authorized' ? pill('ok', 'Solo signed') : it.soloStatus === 'declined' ? pill('bad', 'Solo declined') : pill('warn', 'Solo: needs signature');
};
export const reviewPill = (rv: Any) => rv ? pill('ok', 'Reviewed') : pill('none', 'Awaiting review');

export function soloHtml(rec: AnyRec, opts: { review?: boolean; instrPersonal?: boolean; cert?: { c?: string; e?: string } } = {}): string {
  if (!isSoloRec(rec)) return '';
  const D = rec.data || {}, s = rec.solo || {}, st = rec.soloStatus || 'requested';
  if (st === 'authorized') return `<div class="solo ok"><div class="solo-h"><h4>Solo flight authorized</h4>${pill('ok', 'Signed')}</div>
    <div class="kv"><div><span>Authorized by</span>${esc(s.by || '—')}</div><div><span>CFI certificate #</span>${esc(s.cert || '—')}</div><div><span>Certificate expires</span>${esc(s.certExp || '—')}</div><div><span>Signed</span>${esc(tstamp(s.at))}</div><div><span>Aircraft · date</span>${esc(D.tail || '')} · ${esc(showD(pd(D.date)))}</div></div>
    ${s.signature ? `<div class="sigbox"><img alt="Signature of ${esc(s.by || 'instructor')}" src="${esc(s.signature)}"></div>` : ''}
    ${s.note ? `<p><b>Note:</b> ${esc(s.note)}</p>` : ''}</div>`;
  if (st === 'declined') return `<div class="solo bad"><div class="solo-h"><h4>Solo flight not authorized</h4>${pill('bad', 'Declined')}</div>
    <p>${esc(s.by || 'Your instructor')} declined on ${esc(tstamp(s.at))}.${s.note ? ` Reason: ${esc(s.note)}` : ''}</p>${opts.review ? '' : '<p>Do not fly solo. Contact your instructor.</p>'}</div>`;
  if (!opts.review) return `<div class="solo warn"><div class="solo-h"><h4>Waiting for solo authorization</h4><button class="btn sm" type="button" data-recheck="${esc(rec.id)}">Check now</button></div>
    <p>${esc(D.instructor || 'Your instructor')} has been asked to sign. This page checks every 30 seconds${D.studentPhone ? `, and you'll get a text when it's decided` : ''}. Do not fly solo until it shows as authorized.</p></div>`;
  if (!opts.instrPersonal) return `<div class="solo warn"><div class="solo-h"><h4>Solo authorization requested</h4>${pill('warn', 'Needs signature')}</div>
    <p>Requested from <b>${esc(D.instructor || 'an instructor')}</b>. You're signed in with the shared password, which can't sign. Sign out and sign in with your own name and password to authorize.</p></div>`;
  const cert = opts.cert || {};
  return `<div class="solo warn" id="soloSign"><div class="solo-h"><h4>Solo authorization requested</h4>${pill('warn', 'Needs signature')}</div>
    <p>Requested from <b>${esc(D.instructor || 'an instructor')}</b>. Review the sheet below before signing.</p>
    <div class="fields"><div class="field"><label for="so-cert">CFI certificate #</label><input type="text" id="so-cert" value="${esc(cert.c || '')}" autocomplete="off"></div>
      <div class="field"><label for="so-exp">Certificate expires</label><input type="text" id="so-exp" value="${esc(cert.e || '')}" placeholder="MM/YYYY"></div></div>
    <div class="field"><span class="lbl" id="so-siglbl">Signature</span><div class="sigpad"><canvas id="so-sig" width="600" height="190" role="img" aria-labelledby="so-siglbl"></canvas><div class="sigline"></div><div class="sigx">✕</div></div>
      <div class="row"><button class="btn sm ghost" type="button" id="so-clear">Clear signature</button><span class="hint">Sign with your finger or mouse.</span></div></div>
    <label class="chk"><input type="checkbox" id="so-attest"><span>I have reviewed this student's data sheet, risk assessment and weight &amp; balance, and I authorize this solo flight in ${esc(D.tail || 'this aircraft')} on ${esc(showD(pd(D.date)))}.</span></label>
    <div class="field"><label for="so-note">Note to student</label><textarea id="so-note" placeholder="Limits for this flight, or the reason if you decline"></textarea></div>
    <div class="row"><button class="btn primary" type="button" id="so-auth">Authorize and sign</button><button class="btn ghost" type="button" id="so-decl">Decline</button><span class="hint" id="so-msg" role="status"></span></div></div>`;
}

// Full sheet as plain text (for notification emails).
export function sheetReport(D: AnyRec, R: Any): string {
  const L: string[] = [], line = (k: string, v: unknown) => L.push(`${(k + ':').padEnd(22)} ${v == null || v === '' ? '—' : v}`), head = (t: string) => L.push('', t.toUpperCase(), '-'.repeat(t.length));
  const lvl = ['LOW', 'MODERATE', 'HIGH'];
  L.push('PRE-LESSON DATA SHEET · Red Arrow Flight Academy');
  line('Student', D.name); line('Date', D.date); line('Aircraft', `${D.tail || ''} ${R.f ? R.f.model : ''}`.trim()); line('Instructor', D.instructor); line('Lesson', D.lesson);
  line('Hobbs out / in', `${D.hobbsOut || '—'} / ${D.hobbsIn || '—'}`); line('Tach out / in', `${D.tachOut || '—'} / ${D.tachIn || '—'}`);
  if (String(D.frat_dualSolo) === '1') { line('SOLO', 'authorization requested'); if (D.studentPhone) line('Student mobile', D.studentPhone); }
  const fl = R.issues.filter((i: Any) => i[0] !== 'none'); head('Flagged');
  if (fl.length) fl.forEach(([l, t]: Any) => L.push(`${l === 'bad' ? '[STOP] ' : '[CHECK] '}${t}`)); else L.push('Nothing flagged.');
  R.calcOff.forEach((x: Any) => L.push(`[CHECK] Student calculation off: ${x.cn} ${x.l.toLowerCase()} ${calcTxt(x, x.s)} vs ${calcTxt(x, x.a)} ${x.u}`));
  const todo = R.issues.filter((i: Any) => i[0] === 'none');
  if (todo.length) { L.push('Not completed:'); todo.forEach(([, t]: Any) => L.push(`  - ${t}`)); }
  head(`Risk assessment · ${R.frat.text}`);
  FRAT.forEach((r) => { const v = D['frat_' + r.k]; const l = v == null || v === '' ? null : +v; line(r.label, l == null ? 'not answered' : `${r.o[l]} [${lvl[l]}]`); });
  line('Min headwind', D.pm_headwind && D.pm_headwind + ' kt'); line('Min crosswind', D.pm_xwind && D.pm_xwind + ' kt');
  line('Min ceiling', D.pm_ceiling && D.pm_ceiling + ' ft'); line('Min visibility', D.pm_vis && D.pm_vis + ' sm');
  if (D.hazards) line('Other hazards', String(D.hazards).replace(/\s+/g, ' '));
  if (D.mitigation) line('Mitigation', String(D.mitigation).replace(/\s+/g, ' '));
  head('Weather');
  line('Products reviewed', WXCHK.filter(([k]) => D['wxc_' + k]).map((x) => x[1]).join(', ') || 'none');
  COLS.forEach(([c, cn]) => {
    const g = (k: string) => D[`pf_${c}_${k}`];
    if (!['apt', 'rwy', 'elev', 'wdir', 'wspd', 'temp', 'altim', 'vis', 'clouds'].some((k) => String(g(k) ?? '').trim())) return;
    L.push(`${cn}: ${[g('apt'), g('rwy') && (c === 'enr' ? 'course ' + g('rwy') : 'rwy ' + g('rwy')), g('elev') && g('elev') + ' ft'].filter(Boolean).join(' · ')}`);
    L.push(`  Wind ${g('wdir') || '—'}° ${g('wspd') || '—'} kt${g('wgst') ? ' G' + g('wgst') : ''} · Vis ${g('vis') || '—'} · Clouds ${g('clouds') || '—'} · Temp/dew ${g('temp') ?? '—'}/${g('dew') ?? '—'} °C · Altimeter ${g('altim') || '—'}`);
    L.push('  Student calculations (check):');
    R.calc.filter((x: Any) => x.c === c).forEach((x: Any) => L.push(`    ${(x.l + ':').padEnd(19)} ${calcTxt(x, x.s)} ${x.u}${x.a != null ? `  (check ${calcTxt(x, x.a)}${x.ok === false ? '  ✗ OFF' : x.ok ? '  ✓' : ''})` : ''}`));
  });
  head('Aircraft');
  line('Documents', R.chk.docs.miss.length ? `not confirmed: ${R.chk.docs.miss.join(', ')}` : 'all confirmed');
  line('VFR day equipment', R.chk.eqd.miss.length ? `not confirmed: ${R.chk.eqd.miss.join(', ')}` : 'all confirmed');
  if (R.night) line('VFR night equipment', R.chk.eqn.miss.length ? `not confirmed: ${R.chk.eqn.miss.join(', ')}` : 'all confirmed');
  R.insp.forEach((i: Any) => line(i.label, `${i.rule === 'tach' ? (i.v ? 'last at ' + i.v + ' tach' : 'not entered') : (i.v || 'not entered')} · next due ${i.dueTxt} · ${i.txt}`));
  head('Performance');
  line('Takeoff roll / 50 ft', `${fmt(num(D.perf_toGr))} / ${fmt(num(D.perf_to50))} ft · runway ${fmt(num(D.perf_toAvail))} ft · ${R.perfTo.text}`);
  line('Landing roll / 50 ft', `${fmt(num(D.perf_ldGr))} / ${fmt(num(D.perf_ld50))} ft · runway ${fmt(num(D.perf_ldAvail))} ft · ${R.perfLd.text}`);
  const W = R.wb; head(`Weight & balance · ${W ? W.text : 'not done'}`);
  if (W) {
    const row = (n: string, w: unknown, a: unknown, m: unknown) => L.push(`${n.padEnd(22)} ${String(fmt(w as number)).padStart(7)} lb  ${String(a).padStart(7)} in  ${String(fmt(m as number)).padStart(9)}`);
    row('Basic empty', W.bew.w, fmt(W.bew.arm, 2), W.bew.m); W.rows.forEach((r: Any) => row(r.label, r.w, r.arm, r.m));
    row('Zero fuel', W.zfw.w, fmt(W.zfw.cg, 2), W.zfw.m); row(`Fuel ${fmt(W.fuel.gal, 1)} gal`, W.fuel.w, R.T.fuelArm, W.fuel.m);
    row('Taxi fuel (-)', W.taxi.w, R.T.fuelArm, W.taxi.m);
    row('TAKEOFF', W.to.w, fmt(W.to.cg, 2), W.to.m); if (W.ldg) row('Landing', W.ldg.w, fmt(W.ldg.cg, 2), W.ldg.m);
    L.push(`Limits used: max ${fmt(R.env.maxW)} lb, aft CG ${R.env.aft} in, forward CG ${fmt(fwdAt(R.env, W.to.w || R.env.maxW), 2)} in at takeoff weight.`);
    W.msgs.forEach((m: Any) => L.push('[STOP] ' + m[1]));
  }
  return L.join('\n');
}

// Read-only sheet detail.
export function detailHtml(rec: AnyRec, opts: { review?: boolean; instrPersonal?: boolean; cert?: { c?: string; e?: string } } = {}): string {
  const D = rec.data || {}, R = compute(D); const W = R.wb;
  const rv = rec.review;
  let h = `<div class="dhead"><div><h3>${esc(D.name || 'Unnamed')}</h3><div class="muted">${esc(showD(pd(D.date)))} · ${esc(D.tail || '')} ${esc(D._model || '')}${D.lesson ? ' · ' + esc(D.lesson) : ''}</div><div class="hint">Submitted ${esc(new Date(rec.submittedAt).toLocaleString())}${D.instructorName || D.instructor ? ' · Instructor: ' + esc(D.instructorName || D.instructor) : ''}</div></div>
    ${rv ? pill('ok', 'Reviewed') : pill('none', 'Awaiting review')}</div>`;
  h += soloHtml(rec, opts);
  if (rv && rv.notes) h += `<div class="banner ok"><div><b>Instructor note:</b> ${esc(rv.notes)}</div></div>`;
  h += `<div class="sumgrid">${[['Risk', R.frat.lvl, R.frat.text], ['W&B', R.wbLvl, W ? W.text : '—'], ['Inspections', R.inspLvl, R.inspLvl === 'ok' ? 'Current' : R.inspLvl === 'bad' ? 'Overdue' : R.inspLvl === 'none' ? 'Missing entries' : 'Check'], ['Performance', R.perfLvl, R.perfLvl === 'ok' ? 'Adequate' : R.perfLvl === 'none' ? 'Incomplete' : 'Check'], ['Weather', R.wxLvl, `${R.chk.wxc.c}/${R.chk.wxc.t} reviewed`]].map(([t, l, x]) => `<div class="sum"><span class="lbl">${t}</span>${pill(l, x)}</div>`).join('')}</div>`;
  const flagged = R.issues.filter((i: Any) => i[0] !== 'none');
  if (flagged.length) h += `<h4>Flagged</h4><ul class="issues">${flagged.map(([l, t]: Any) => `<li>${pill(l, l === 'bad' ? 'Stop' : 'Check')} ${esc(t)}</li>`).join('')}</ul>`;
  h += `<h4>Risk assessment</h4><div class="tscroll"><table><tbody>${FRAT.map((r) => { const v = D['frat_' + r.k]; const l = v == null || v === '' ? null : +v; return `<tr><th scope="row">${r.label}</th><td>${l == null ? '<span class="muted">Not answered</span>' : esc(r.o[l])}</td><td>${l == null ? '' : pill(['ok', 'warn', 'bad'][l], LV[l])}</td></tr>`; }).join('')}</tbody></table></div>`;
  const pm = [['Headwind', D.pm_headwind, 'kt'], ['Crosswind', D.pm_xwind, 'kt'], ['Ceiling', D.pm_ceiling, 'ft'], ['Visibility', D.pm_vis, 'sm']];
  h += `<div class="kv">${pm.map(([k, v, u]) => `<div><span>Min ${k}</span>${v ? esc(v) + ' ' + u : '—'}</div>`).join('')}</div>`;
  if (D.hazards) h += `<div><div class="lbl">Additional hazards</div><p style="margin:4px 0 0;white-space:pre-wrap">${esc(D.hazards)}</p></div>`;
  if (D.mitigation) h += `<div><div class="lbl">Mitigation</div><p style="margin:4px 0 0;white-space:pre-wrap">${esc(D.mitigation)}</p></div>`;
  h += `<h4>Weather</h4><div class="tscroll"><table class="wx"><thead><tr><th></th>${COLS.map((c) => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${WXROWS.map((r) => `<tr><th scope="row">${r.label}${r.unit ? `<span class="unit">${r.unit}</span>` : ''}</th>${COLS.map(([c]) => r.cols && !r.cols.includes(c) ? '<td class="na">—</td>' : `<td class="num">${esc(D[`pf_${c}_${r.k}`] || '')}</td>`).join('')}</tr>`).join('')}
    ${CALCROWS.map(([k, l, u]) => `<tr class="calc"><th scope="row">${l}<span class="unit">${u}${opts.review ? ' · student / check' : ''}</span></th>${COLS.map(([c]) => { const x = R.calc.find((y: Any) => y.c === c && y.k === k); if (!x) return '<td class="num">—</td>';
      return `<td class="num">${esc(String(D['pf_' + x.c + '_' + x.k] ?? '').trim() || calcTxt(x, x.s))}${opts.review && x.a != null ? `<div>${pill(x.ok === false ? 'bad' : x.ok ? 'ok' : 'none', `check ${calcTxt(x, x.a)}`)}</div>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (opts.review) h += R.calcOff.length ? `<div class="banner warn"><div><b>Calculations to go over:</b> ${R.calcOff.map((x: Any) => `${esc(x.cn)} ${esc(x.l.toLowerCase())}: student ${esc(calcTxt(x, x.s))}, check ${esc(calcTxt(x, x.a))} ${esc(x.u)}`).join('; ')}. Allowed difference: winds ±${CALC_TOL.hw} kt, pressure altitude ±${CALC_TOL.pa} ft, density altitude ±${CALC_TOL.da} ft.</div></div>`
    : (R.calc.some((x: Any) => x.ok) ? `<div class="banner ok"><div>The student's wind and altitude calculations match the check.</div></div>` : '');
  h += `<div class="hint">Reviewed: ${WXCHK.filter(([k]) => D['wxc_' + k]).map((x) => x[1]).join(', ') || 'none'}</div>`;
  if (W) {
    h += `<h4>Weight &amp; balance</h4><div class="wbgrid"><div class="tscroll"><table class="wb"><thead><tr><th>Item</th><th class="r">Weight</th><th class="r">Arm</th><th class="r">Moment</th></tr></thead><tbody>
    <tr><th scope="row">Basic empty</th><td class="r num">${fmt(W.bew.w)}</td><td class="r num">${fmt(W.bew.arm, 2)}</td><td class="r num">${fmt(W.bew.m)}</td></tr>
    ${W.rows.map((r: Any) => `<tr><th scope="row">${r.label}</th><td class="r num">${fmt(r.w)}</td><td class="r num">${r.arm}</td><td class="r num">${fmt(r.m)}</td></tr>`).join('')}
    <tr class="total"><th scope="row">Zero fuel</th><td class="r num">${fmt(W.zfw.w)}</td><td class="r num">${fmt(W.zfw.cg, 2)}</td><td class="r num">${fmt(W.zfw.m)}</td></tr>
    <tr><th scope="row">Fuel ${fmt(W.fuel.gal, 1)} gal</th><td class="r num">${fmt(W.fuel.w)}</td><td class="r num">${R.T.fuelArm}</td><td class="r num">${fmt(W.fuel.m)}</td></tr>
    <tr><th scope="row">Taxi fuel (−)</th><td class="r num">${fmt(W.taxi.w)}</td><td class="r num">${R.T.fuelArm}</td><td class="r num">${fmt(W.taxi.m)}</td></tr>
    <tr class="total"><th scope="row">Takeoff</th><td class="r num">${fmt(W.to.w)}</td><td class="r num">${fmt(W.to.cg, 2)}</td><td class="r num">${fmt(W.to.m)}</td></tr>
    ${W.ldg ? `<tr class="calc"><th scope="row">Landing</th><td class="r num">${fmt(W.ldg.w)}</td><td class="r num">${fmt(W.ldg.cg, 2)}</td><td class="r num">${fmt(W.ldg.m)}</td></tr>` : ''}</tbody></table></div>
    <div class="cg">${cgSvg(R.env, W.complete ? [{ ...W.zfw, n: 'Zero fuel', hollow: 1 }, { ...W.to, n: 'Takeoff' }, W.ldg ? { ...W.ldg, n: 'Landing', hollow: 1 } : null] : [])}</div></div>`;
  }
  h += `<h4>Inspections</h4><div class="tscroll"><table><thead><tr><th>Inspection</th><th>Entry</th><th>Next due</th><th>Status</th></tr></thead><tbody>${R.insp.map((i: Any) => `<tr><th scope="row">${i.label}</th><td class="num">${esc(i.rule === 'tach' ? (i.v || '—') : showD(pd(i.v)))}</td><td class="num">${esc(i.dueTxt)}</td><td>${pill(i.lvl, i.txt)}</td></tr>`).join('')}</tbody></table></div>`;
  h += `<h4>Performance</h4><div class="kv"><div><span>Takeoff roll / 50 ft</span>${fmt(num(D.perf_toGr))} / ${fmt(num(D.perf_to50))} ft</div><div><span>Departure runway</span>${fmt(num(D.perf_toAvail))} ft</div><div><span>Landing roll / 50 ft</span>${fmt(num(D.perf_ldGr))} / ${fmt(num(D.perf_ld50))} ft</div><div><span>Destination runway</span>${fmt(num(D.perf_ldAvail))} ft</div></div>`;
  h += `<h4>Times</h4><div class="kv"><div><span>Hobbs out / in</span>${esc(D.hobbsOut || '—')} / ${esc(D.hobbsIn || '—')}</div><div><span>Tach out / in</span>${esc(D.tachOut || '—')} / ${esc(D.tachIn || '—')}</div></div>`;
  /* Review UI lives in the instructor console (notes field + Mark reviewed);
     the detail here stays read-only. */
  return h;
}
