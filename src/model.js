/* Calculator data model and math. No DOM here, so it can be tested on its own. */

export const PRESETS = [
 ['Property',[['home','Home','asset',{sale:1,home:1}],['rental','Rental property','asset',{sale:1}],['land','Land','asset',{sale:1}],['timeshare','Timeshare','asset',{}]]],
 ['Retirement',[['k401','401(k)','asset',{ret:1}],['ira','IRA','asset',{ret:1}],['roth','Roth IRA','asset',{}],['pension','Pension','asset',{ret:1}],['b403','403(b)','asset',{ret:1}],['hsa','HSA','asset',{}]]],
 ['Cash and investments',[['bank','Checking account','asset',{}],['savings','Savings account','asset',{}],['brok','Brokerage account','asset',{inv:1}],['crypto','Crypto','asset',{inv:1}],['stock','Company stock or options','asset',{inv:1}],['life','Life insurance cash value','asset',{}],['biz','Business interest','asset',{}]]],
 ['Things',[['car','Vehicle','asset',{}],['boat','Boat or RV','asset',{}],['house','Furniture and household','asset',{}],['jewel','Jewelry and art','asset',{}],['elec','Electronics','asset',{}]]],
 ['Debts',[['cc','Credit card','debt',{}],['student','Student loan','debt',{}],['ploan','Personal loan','debt',{}],['medical','Medical debt','debt',{}],['taxdebt','Taxes owed','debt',{}],['odebt','Other debt','debt',{}]]]
];
export const PM = {};
PRESETS.forEach(([, l]) => l.forEach(x => PM[x[0]] = x));

const I = 1 / 0;
/* 2026 federal brackets. Update each tax year. */
export const TX = {
 s:{o:[[12400,.10],[50400,.12],[105700,.22],[201775,.24],[256225,.32],[640600,.35],[I,.37]],c:[[49450,0],[545500,.15],[I,.2]],niit:200000,ex:250000},
 j:{o:[[24800,.10],[100800,.12],[211400,.22],[403550,.24],[512450,.32],[768700,.35],[I,.37]],c:[[98900,0],[613700,.15],[I,.2]],niit:250000,ex:500000}
};
const stack = (br, lo, hi) => { let t = 0, prev = 0; for (const [top, r] of br) { const s = Math.max(0, Math.min(hi, top) - Math.max(lo, prev)); t += s * r; prev = top; if (prev >= hi) break } return t };

export const fmt = n => { const r = Math.round(n); return (r < 0 ? '-' : '') + '$' + Math.abs(r).toLocaleString('en-US') };
export const num = s => { const v = parseFloat(String(s).replace(/[^0-9.\-]/g, '')); return isFinite(v) ? v : 0 };
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const pctTxt = p => { const r = Math.round(p * 10) / 10; return (Number.isInteger(r) ? r : r.toFixed(1)) + '%' };
const clampN = (v, lo, hi, d) => { v = +v; return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d };

let uid = Date.now();
export const nid = p => p + (uid++).toString(36);

export const mk = (k, name, kind, d, v) => {
 d = d || {};
 const it = { id: nid('i'), k, name, kind, fmv: 0, owed: 0, p: 50,
  ret: { on: !!d.ret, mode: 'now', yrs: 20, later: 15, qdro: false },
  sale: { on: !!(d.sale || d.inv), cost: d.sale ? 6 : 0, basis: 0, home: !!d.home } };
 if (v) { const { ret, sale, ...r } = v; Object.assign(it, r); if (ret) Object.assign(it.ret, ret); if (sale) Object.assign(it.sale, sale) }
 return it;
};
const party = () => ({ inc: 60000, fs: 's', age: 45, st: 5 });
export const blank = name => ({ name: name || 'New version', names: { a: 'Party A', b: 'Party B' }, tax: { a: party(), b: party() }, basis: 'face', items: [] });
export const sampleState = () => Object.assign(blank('Sample: keep the house'), { sample: true, items: [
 mk('home', 'Family home', 'asset', { sale: 1, home: 1 }, { fmv: 450000, owed: 280000, p: 50, sale: { basis: 300000 } }),
 mk('k401', '401(k)', 'asset', { ret: 1 }, { fmv: 120000, p: 20 }),
 mk('bank', 'Joint checking', 'asset', {}, { fmv: 15000, p: 50 }),
 mk('car', 'SUV', 'asset', {}, { fmv: 22000, owed: 8000, p: 100 }),
 mk('car', 'Sedan', 'asset', {}, { fmv: 9000, p: 0 }),
 mk('cc', 'Credit card', 'debt', {}, { owed: 6000, p: 50 })] });

/* Bring any saved or shared state into the current shape. Never trust stored data. */
export const fix = o => {
 o = o && typeof o === 'object' ? o : {};
 const s = blank(typeof o.name === 'string' ? o.name.slice(0, 50) : 'Version');
 if (o.names) { s.names.a = String(o.names.a || 'Party A').slice(0, 30); s.names.b = String(o.names.b || 'Party B').slice(0, 30) }
 ['a', 'b'].forEach(k => { const t = (o.tax && o.tax[k]) || {}; s.tax[k] = { inc: clampN(t.inc, 0, 1e9, 60000), fs: t.fs === 'j' ? 'j' : 's', age: clampN(t.age, 0, 120, 45), st: clampN(t.st, 0, 20, 5) } });
 s.basis = o.basis === 'net' ? 'net' : 'face'; s.sample = !!o.sample;
 s.items = (Array.isArray(o.items) ? o.items : []).slice(0, 300).map(x => {
  x = x && typeof x === 'object' ? x : {};
  const it = mk(PM[x.k] ? x.k : 'custom', String(x.name ?? 'Item').slice(0, 40), x.kind === 'debt' ? 'debt' : 'asset', {});
  it.fmv = clampN(x.fmv, 0, 1e12, 0); it.owed = clampN(x.owed, 0, 1e12, 0); it.p = clampN(x.p, 0, 100, 50);
  const r = x.ret || {}, w = x.wt || {}, sl = x.sale || {};
  it.ret = { on: !!(r.on ?? w.on), mode: r.mode === 'later' ? 'later' : 'now', yrs: clampN(r.yrs, 0, 60, 20), later: clampN(r.later, 0, 60, 15), qdro: !!r.qdro };
  it.sale = { on: !!sl.on, cost: clampN(sl.cost, 0, 50, 0), basis: clampN(sl.basis, 0, 1e12, 0), home: !!(sl.home || sl.excl > 0) };
  return it;
 });
 return s;
};

/* Tax math */
const ordTax = (t, x) => stack(TX[t.fs].o, t.inc, t.inc + x);
const cgTax = (t, g) => { const b = TX[t.fs]; return stack(b.c, t.inc, t.inc + g) + .038 * Math.max(0, Math.min(g, t.inc + g - b.niit)) };
const retTax = (it, t, w, mode) => {
 const age = mode === 'later' ? t.age + it.ret.yrs : t.age;
 const pen = age < 59.5 && !it.ret.qdro ? .1 * w : 0;
 return (mode === 'later' ? w * it.ret.later / 100 : ordTax(t, w) + w * t.st / 100) + pen;
};
export const face = it => it.kind === 'debt' ? -it.owed : it.fmv - it.owed;
export const frac = (it, pk) => pk === 'a' ? (100 - it.p) / 100 : it.p / 100;
/* After-tax value of one party's share; mode overrides the retirement timing. */
export const netFor = (S, it, pk, f, mode) => {
 const eq = face(it) * f; if (it.kind === 'debt' || f <= 0) return { v: eq, tax: 0 };
 const t = S.tax[pk]; let tax = 0;
 if (it.ret.on) tax += retTax(it, t, Math.max(0, face(it)) * f, mode || it.ret.mode);
 if (it.sale.on) { const c = it.fmv * it.sale.cost / 100; const g = Math.max(0, (it.fmv - c - it.sale.basis) * f - (it.sale.home ? TX[t.fs].ex : 0)); tax += c * f + cgTax(t, g) + g * t.st / 100 }
 return { v: eq - tax, tax };
};
export const share = (S, it, pk) => { const f = frac(it, pk); return S.basis === 'net' ? netFor(S, it, pk, f).v : face(it) * f };
export const totals = S => { let a = 0, b = 0; for (const it of S.items) { a += share(S, it, 'a'); b += share(S, it, 'b') } return { a, b } };

/* Keep items whole where possible; split the largest only as much as needed. Returns the remaining gap. */
export const equalize = S => {
 const diff = () => { const t = totals(S); return t.a - t.b };
 const order = [...S.items].sort((x, y) => Math.abs(face(y)) - Math.abs(face(x)));
 for (const it of order) {
  if (Math.abs(diff()) < 1) break; if (!face(it)) continue;
  it.p = 0; const d0 = diff(); it.p = 100; const d1 = diff();
  if (d0 * d1 > 0) { it.p = Math.abs(d0) <= Math.abs(d1) ? 0 : 100; continue }
  let lo = 0, hi = 100; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; it.p = m; const dm = diff(); if ((dm > 0) === (d0 > 0)) lo = m; else hi = m }
  it.p = Math.round((lo + hi) / 2 * 100) / 100;
 }
 return diff();
};

/* What counts as a real change: everything except the face/after-tax view toggle. */
export const contentKey = S => JSON.stringify({ ...S, basis: undefined, items: S.items.map(({ id, ...r }) => r) });
