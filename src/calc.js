/* The calculator screen. Same look and behavior as the single-file version,
   but versions live in Supabase through a store (mediator or party). */
import { PRESETS, PM, fmt, num, esc, pctTxt, nid, mk, blank, fix, face, frac, netFor, share, totals, equalize, contentKey } from './model.js';

const $ = id => document.getElementById(id);

export function startCalculator(store) {
 const me = store.me; // 'mediator', 'a' or 'b'
 const ownerLabel = (o, st) => o === 'mediator' ? 'Mediator' : (st?.names?.[o] || (o === 'a' ? 'Party A' : 'Party B'));

 /* Versions: each entry keeps the server copy apart from the live state. */
 const V = { cur: null, list: [] };
 const toEntry = r => {
  const state = fix(r.state); if (r.name) state.name = String(r.name).slice(0, 50);
  return { id: r.id, owner: r.owner, shared: !!r.shared, source: r.source_id || null, updated: Date.parse(r.updated_at) || Date.now(),
   state, saved: contentKey(state), persisted: true, editable: r.owner === me };
 };
 V.list = store.entries.map(toEntry);
 const curV = () => V.list.find(v => v.id === V.cur);
 let S;

 /* Saving */
 let timer = null, status = '';
 const setStatus = t => { status = t; upTag() };
 const saveEntry = async e => {
  if (!e.editable) return;
  const key = contentKey(e.state);
  if (e.persisted && key === e.saved) return;
  if (e.busy) { e.again = true; return }
  e.busy = true; setStatus('Saving…');
  try {
   if (!e.persisted) {
    const r = await store.create(e.state, e.source);
    const old = e.id; e.id = r.id; e.persisted = true; if (V.cur === old) V.cur = r.id;
   } else await store.update(e.id, e.state);
   e.saved = key; e.updated = Date.now(); setStatus('Saved');
  } catch (err) {
   console.error(err); setStatus('Not saved yet. Will retry.'); e.again = true;
   e.retry = setTimeout(() => saveEntry(e), 5000);
  } finally {
   e.busy = false;
   if (e.again && !e.retry) { e.again = false; saveEntry(e) }
   else if (e.retry) { e.retry = null }
  }
 };
 const flush = () => { clearTimeout(timer); V.list.forEach(saveEntry) };
 addEventListener('pagehide', flush);
 document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush() });

 /* Called after every change. If this version isn't ours, the change becomes our own copy. */
 const save = () => {
  const c = curV(); if (!c) return;
  if (!c.editable) {
   if (contentKey(S) === c.saved) return;
   const edited = S;
   c.state = fix(JSON.parse(c.pristine)); // put the original back untouched
   const base = edited.name.replace(/^(My copy of |Copy of )/, '');
   edited.name = (me === 'mediator' ? 'Copy of ' : 'My copy of ') + base;
   edited.sample = false;
   const e = { id: nid('tmp'), owner: me, shared: false, source: c.id, updated: Date.now(), state: edited, saved: '', persisted: false, editable: true };
   V.list.unshift(e); V.cur = e.id; S = edited;
   $('vName').value = S.name; upRo();
   toast(me === 'mediator' ? 'Saved as your own copy. The party\'s version is unchanged.' : 'Saved as your own copy. The mediator\'s version is unchanged.', false);
  }
  const e = curV(); e.state = S;
  clearTimeout(timer); timer = setTimeout(() => saveEntry(e), 700);
 };

 /* Rendering */
 const card = it => {
  const d = it.kind === 'debt'; const lab = (PM[it.k] || [0, 'Custom'])[1]; const r = it.ret, s = it.sale; return `
<article class="card" data-id="${it.id}">
 <div class="top"><input data-f="name" value="${esc(it.name)}" aria-label="Item name" maxlength="40"><button class="x" data-act="del" aria-label="Remove ${esc(it.name)}">&times;</button></div>
 <div class="cat">${esc(d ? lab + ' (debt)' : lab)}</div>
 <div class="nums${d ? ' debt' : ''}">
  ${d ? '' : `<label class="f">Market value<input data-f="fmv" inputmode="decimal" value="${it.fmv ? fmt(it.fmv) : ''}" placeholder="$0"></label>`}
  <label class="f">${d ? 'Balance owed' : 'Amount owed'}<input data-f="owed" inputmode="decimal" value="${it.owed ? fmt(it.owed) : ''}" placeholder="$0"></label>
  <div class="eq">${d ? 'Net' : 'Equity'}<b data-o="eq"></b></div>
 </div>
 ${d ? '' : `<details${r.on || s.on ? ' open' : ''}><summary>After tax <span data-o="net"></span></summary>
  <div class="adj">
   <label class="chk"><input type="checkbox" data-f="ret.on"${r.on ? ' checked' : ''}>Retirement account taxes</label>
   <div class="sub2" data-g="ret"${r.on ? '' : ' hidden'}>
    <div class="radio full" role="radiogroup" aria-label="When the money is taken out">
     <label><input type="radio" name="m${it.id}" data-f="ret.mode" value="now"${r.mode === 'now' ? ' checked' : ''}>Cashed out now</label>
     <label><input type="radio" name="m${it.id}" data-f="ret.mode" value="later"${r.mode === 'later' ? ' checked' : ''}>Taken in retirement</label>
    </div>
    <label class="f">Years until taken out<input data-f="ret.yrs" inputmode="numeric" value="${r.yrs}"></label>
    <label class="f">Tax rate then %<input data-f="ret.later" inputmode="decimal" value="${r.later}"></label>
    <label class="chk full"><input type="checkbox" data-f="ret.qdro"${r.qdro ? ' checked' : ''}>Paid out by court order (QDRO), no 10% early penalty</label>
   </div>
   <label class="chk"><input type="checkbox" data-f="sale.on"${s.on ? ' checked' : ''}>Costs and capital gains if sold</label>
   <div class="sub2" data-g="sale"${s.on ? '' : ' hidden'}>
    <label class="f">Selling costs %<input data-f="sale.cost" inputmode="decimal" value="${s.cost}"></label>
    <label class="f">Cost basis (price paid plus improvements)<input data-f="sale.basis" inputmode="decimal" value="${s.basis ? fmt(s.basis) : ''}" placeholder="$0"></label>
    <label class="chk full"><input type="checkbox" data-f="sale.home"${s.home ? ' checked' : ''}>Primary home (tax-free exclusion applies)</label>
   </div>
   <div class="bd" data-o="bd"></div>
  </div></details>`}
 <div class="pull">
  <div class="ends"><span class="ea"><span data-o="na"></span><small data-o="sa"></small></span><span class="eb"><span data-o="nb"></span><small data-o="sb"></small></span></div>
  <input type="range" min="0" max="100" step="0.5" data-f="p" value="${it.p}" aria-label="Move ${esc(it.name)} toward a side" style="--p:${100 - it.p}%">
  <div class="quick"><button data-act="pa">All left</button><button data-act="ph">50/50</button><button data-act="pb">All right</button></div>
 </div>
</article>`;
 };

 const render = () => {
  const L = $('list');
  L.innerHTML = S.items.length ? S.items.map(card).join('') : '<div class="empty">Nothing added yet. Tap the + button to add a home, account, vehicle or debt.</div>';
  S.items.forEach(upCard);
  $('sample').hidden = !S.sample || !curV()?.editable;
  upTotals();
 };
 const bdLines = it => {
  if (!it.ret.on && !it.sale.on) return ['Turn on an option above to estimate what this is worth after tax.'];
  const out = [];
  for (const pk of ['a', 'b']) {
   const f = frac(it, pk); if (f <= 0) continue;
   const n = netFor(S, it, pk, f); let line = `${esc(S.names[pk])} keeps <b>${esc(fmt(n.v))}</b> after ${esc(fmt(n.tax))} in tax${it.sale.on && it.sale.cost ? ' and selling costs' : ''}.`;
   if (it.ret.on) { const alt = it.ret.mode === 'now' ? 'later' : 'now'; const m = netFor(S, it, pk, f, alt); line += ` ${alt === 'later' ? 'Taken in retirement' : 'Cashed out now'}: ${esc(fmt(m.v))}.` }
   out.push(line);
  }
  return out;
 };
 const upCard = it => {
  const el = document.querySelector(`[data-id="${it.id}"]`); if (!el) return;
  const o = k => el.querySelector(`[data-o="${k}"]`);
  o('eq').textContent = fmt(face(it)); o('eq').classList.toggle('neg', face(it) < 0);
  if (o('net')) { o('net').textContent = fmt(netFor(S, it, 'a', frac(it, 'a')).v + netFor(S, it, 'b', frac(it, 'b')).v); o('bd').innerHTML = bdLines(it).map(l => `<div>${l}</div>`).join('') }
  o('na').textContent = S.names.a + ' ' + pctTxt(100 - it.p); o('nb').textContent = pctTxt(it.p) + ' ' + S.names.b;
  o('sa').textContent = fmt(share(S, it, 'a')); o('sb').textContent = fmt(share(S, it, 'b'));
  const r = el.querySelector('input[type=range]'); r.style.setProperty('--p', (100 - it.p) + '%'); if (+r.value !== it.p) r.value = it.p;
 };
 const upTotals = () => {
  const { a, b } = totals(S), n = S.names, sum = a + b, net = S.basis === 'net';
  $('totA').textContent = fmt(a); $('totB').textContent = fmt(b);
  const ok = sum > 0 && a >= 0 && b >= 0, pa = ok ? a / sum * 100 : (a >= b ? 100 : 0);
  const lab = ' of ' + (net ? 'after-tax ' : '') + 'total';
  $('pctA').textContent = ok ? pctTxt(pa) + lab : ''; $('pctB').textContent = ok ? pctTxt(100 - pa) + lab : '';
  $('barA').style.width = pa + '%'; $('barB').style.width = (100 - pa) + '%';
  const d = (a - b) / 2, Pp = $('pay');
  if (!S.items.length) Pp.textContent = 'Nothing added yet.';
  else if (Math.abs(d) < 1) Pp.textContent = 'Even split. No payment needed. Total ' + fmt(sum) + '.';
  else { const f = d > 0 ? n.a : n.b, t = d > 0 ? n.b : n.a; Pp.innerHTML = `To even it out, ${esc(f)} pays ${esc(t)} <b>${esc(fmt(Math.abs(d)))}</b>` }
  $('dock').innerHTML = `<span class="da">${esc(n.a)} <b>${esc(fmt(a))}</b></span><span class="db">${esc(n.b)} <b>${esc(fmt(b))}</b></span><span>${Math.abs(d) < 1 ? 'Even' : 'Pay <b>' + esc(fmt(Math.abs(d))) + '</b>'}</span>`;
  $('bFace').setAttribute('aria-pressed', !net); $('bNet').setAttribute('aria-pressed', net);
  save();
 };
 const taxCol = pk => {
  const t = S.tax[pk]; return `<div class="col"><h4 class="t${pk}" data-tn="${pk}">${esc(S.names[pk])}</h4>
 <label class="f">Taxable income per year<input id="t${pk}inc" data-t="${pk}.inc" inputmode="decimal" value="${fmt(t.inc)}"></label>
 <label class="f">Filing status<select id="t${pk}fs" data-t="${pk}.fs"><option value="s"${t.fs === 's' ? ' selected' : ''}>Single</option><option value="j"${t.fs === 'j' ? ' selected' : ''}>Married filing jointly</option></select></label>
 <label class="f">Age<input id="t${pk}age" data-t="${pk}.age" inputmode="numeric" value="${t.age}"></label>
 <label class="f">State income tax %<input id="t${pk}st" data-t="${pk}.st" inputmode="decimal" value="${t.st}"></label></div>`;
 };
 const renderTax = () => { $('taxG').innerHTML = taxCol('a') + taxCol('b') };
 const upRo = () => {
  const c = curV(), ro = $('roNote');
  if (!c || c.editable) { ro.hidden = true; return }
  ro.hidden = false;
  ro.textContent = c.owner === 'mediator'
   ? 'This is the mediator\'s version. Change anything and it saves as your own copy, so theirs stays as it is.'
   : `This is ${ownerLabel(c.owner, c.state)}'s copy. Change anything and it saves as your own copy, so theirs stays as it is.`;
 };
 const syncHead = () => { $('nameA').value = S.names.a; $('nameB').value = S.names.b; $('vName').value = S.name; renderTax(); upTag(); upRo() };
 const showAll = () => { syncHead(); render() };

 /* Undo */
 let undo = [];
 const snap = () => { undo.push(JSON.stringify(S)); if (undo.length > 50) undo.shift(); $('bUndo').disabled = false };
 const doUndo = () => {
  if (!undo.length) return; const prev = fix(JSON.parse(undo.pop())); prev.name = S.name; S = prev;
  $('bUndo').disabled = !undo.length; showAll(); hideToast();
 };
 let tt; const toast = (m, u = true) => { $('toastT').textContent = m; $('toastU').hidden = !u; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(hideToast, 5000) };
 const hideToast = () => { $('toast').hidden = true };
 const find = el => { const c = el.closest('[data-id]'); return c && S.items.find(i => i.id === c.dataset.id) };

 $('list').addEventListener('input', e => {
  const t = e.target, f = t.dataset.f, it = find(t); if (!it || !f) return;
  if (f === 'name') { it.name = t.value; upCard(it); save(); return }
  if (f === 'p') { it.p = +t.value; if (Math.abs(it.p - 50) < 1.5) it.p = 50 }
  else if (f.includes('.')) {
   const [g, k] = f.split('.');
   if (t.type === 'checkbox') { it[g][k] = t.checked; if (k === 'on') t.closest('.adj').querySelector(`[data-g="${g}"]`).hidden = !t.checked }
   else if (t.type === 'radio') it[g][k] = t.value;
   else it[g][k] = Math.abs(num(t.value));
  }
  else it[f] = Math.abs(num(t.value));
  upCard(it); upTotals();
 });
 $('list').addEventListener('change', e => { const t = e.target; if (t.type === 'radio' || t.type === 'checkbox') t.dispatchEvent(new Event('input', { bubbles: true })) });
 $('list').addEventListener('focusin', e => { const t = e.target; if (t.dataset.f && !['range', 'checkbox', 'radio'].includes(t.type)) snap() });
 $('list').addEventListener('pointerdown', e => { if (['range', 'checkbox', 'radio'].includes(e.target.type)) snap() });
 $('list').addEventListener('focusout', e => {
  const t = e.target, f = t.dataset.f, it = find(t); if (!it || !f) return;
  if (f === 'fmv' || f === 'owed') t.value = it[f] ? fmt(it[f]) : ''; if (f === 'sale.basis') t.value = it.sale.basis ? fmt(it.sale.basis) : '';
 });
 $('list').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const it = find(b); if (!it) return; const a = b.dataset.act;
  snap();
  if (a === 'del') { S.items = S.items.filter(i => i !== it); render(); toast('Removed ' + (it.name || 'item')); return }
  it.p = a === 'pa' ? 0 : a === 'pb' ? 100 : 50; upCard(it); upTotals();
 });
 $('taxG').addEventListener('input', e => {
  const t = e.target, k = t.dataset.t; if (!k) return; const [pk, f] = k.split('.');
  S.tax[pk][f] = f === 'fs' ? t.value : Math.abs(num(t.value)); S.items.forEach(upCard); upTotals();
 });
 $('taxG').addEventListener('change', e => { if (e.target.tagName === 'SELECT') e.target.dispatchEvent(new Event('input', { bubbles: true })) });
 $('taxG').addEventListener('focusin', e => { if (e.target.dataset.t) snap() });
 $('taxG').addEventListener('focusout', e => { const t = e.target; if (t.dataset.t && t.dataset.t.endsWith('.inc')) t.value = fmt(num(t.value)) });

 const onName = pk => e => { S.names[pk] = e.target.value || (pk === 'a' ? 'Party A' : 'Party B'); S.items.forEach(upCard); upTotals(); const h = document.querySelector(`[data-tn="${pk}"]`); if (h) h.textContent = S.names[pk] };
 $('nameA').addEventListener('input', onName('a')); $('nameB').addEventListener('input', onName('b'));
 $('vName').addEventListener('input', e => { S.name = e.target.value || 'Untitled version'; save() });
 $('bFace').onclick = () => { S.basis = 'face'; S.items.forEach(upCard); upTotals() };
 $('bNet').onclick = () => { S.basis = 'net'; S.items.forEach(upCard); upTotals() };
 $('bHalf').onclick = () => { if (!S.items.length) return; snap(); S.items.forEach(i => { i.p = 50; upCard(i) }); upTotals(); toast('Every item split down the middle') };
 $('bEq').onclick = () => {
  if (!S.items.length) return; snap();
  const gap = equalize(S);
  S.items.forEach(upCard); upTotals();
  toast(Math.abs(gap) < 2 ? 'Balanced by moving the fewest items' : 'Got as close as the items allow');
 };
 $('bUndo').onclick = doUndo; $('toastU').onclick = doUndo;
 $('bClear').onclick = () => { snap(); S.items = []; S.sample = false; if (S.name.startsWith('Sample')) S.name = 'My version'; showAll(); toast('Cleared the sample items') };
 $('bCopy').onclick = async () => {
  const { a, b } = totals(S), n = S.names, net = S.basis === 'net', d = (a - b) / 2;
  const lines = [S.name + ' (' + (net ? 'after-tax' : 'face value') + ')', ''];
  S.items.forEach(it => { lines.push(`${it.name}: ${n.a} ${fmt(share(S, it, 'a'))} (${pctTxt(100 - it.p)}), ${n.b} ${fmt(share(S, it, 'b'))} (${pctTxt(it.p)})`) });
  lines.push('', `${n.a} total: ${fmt(a)}`, `${n.b} total: ${fmt(b)}`);
  lines.push(Math.abs(d) < 1 ? 'Even split, no payment needed.' : `Equalizing payment: ${d > 0 ? n.a : n.b} pays ${d > 0 ? n.b : n.a} ${fmt(Math.abs(d))}`);
  lines.push('', 'Estimate only. Not legal or tax advice.');
  try { await navigator.clipboard.writeText(lines.join('\n')); toast('Summary copied', false) } catch (e) { toast('Copy was blocked by this browser', false) }
 };

 /* Add sheet */
 const openSheet = () => { $('veil').hidden = false; $('ownN').value = ''; setTimeout(() => $('chips').querySelector('button')?.focus(), 30) };
 const closeSheet = () => { $('veil').hidden = true; $('bAdd').focus() };
 $('chips').innerHTML = PRESETS.map(([g, l]) => `<h3>${g}</h3><div class="chips">${l.map(([k, lab, kind]) => `<button data-k="${k}"${kind === 'debt' ? ' class="d"' : ''}>${lab}</button>`).join('')}</div>`).join('');
 const addItem = it => {
  snap(); if (S.sample) S.sample = false; S.items.push(it); render(); closeSheet();
  const el = document.querySelector(`[data-id="${it.id}"]`);
  if (el) { el.scrollIntoView?.({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); el.querySelector(it.kind === 'debt' ? '[data-f="owed"]' : '[data-f="fmv"]')?.focus({ preventScroll: true }) }
 };
 $('chips').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const [k, lab, kind, d] = PM[b.dataset.k]; addItem(mk(k, lab, kind, d)) });
 $('ownF').addEventListener('submit', e => { e.preventDefault(); const n = $('ownN').value.trim() || 'Custom item'; addItem(mk('custom', n, $('ownK').value, {})) });
 $('bAdd').onclick = openSheet; $('bClose').onclick = closeSheet;
 $('veil').addEventListener('click', e => { if (e.target.id === 'veil') closeSheet() });

 /* Versions sheet */
 let armDel = null;
 const when = t => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
 const upTag = () => {
  const mine = V.list.filter(v => v.owner === me).length;
  $('vTag').textContent = (mine === 1 ? '1 version' : mine + ' versions') + ' of yours' + (status ? ' · ' + status : '');
 };
 const openVersion = id => {
  flush(); V.cur = id; const c = curV();
  if (!c.editable) c.pristine = JSON.stringify(c.state);
  S = c.state; undo = []; $('bUndo').disabled = true; showAll();
 };
 const addVersion = (st, msg, source) => {
  const e = { id: nid('tmp'), owner: me, shared: false, source: source || null, updated: Date.now(), state: st, saved: '', persisted: false, editable: true };
  V.list.unshift(e); openVersion(e.id); saveEntry(e); renderV(); toast(msg, false);
 };
 const row = v => {
  const cur = v.id === V.cur, mine = v.owner === me;
  const by = mine ? '' : `<span class="own2">${esc(v.owner === 'mediator' ? 'From the mediator' : 'Copy by ' + ownerLabel(v.owner, v.state))}</span> · `;
  const shareBtn = mine && me === 'mediator' && v.persisted ? `<button class="sm" data-va="share" aria-pressed="${v.shared}">${v.shared ? 'Shared with parties' : 'Share with parties'}</button>` : '';
  return `<div class="vrow${cur ? ' cur' : ''}" data-v="${esc(v.id)}"><div class="vn">${esc(v.state.name)}<small>${by}${cur ? 'Open now · ' : ''}${v.state.items.length} items · edited ${esc(when(v.updated))}</small></div>
  ${cur ? '' : '<button class="sm" data-va="open">Open</button>'}${shareBtn}${mine ? `<button class="sm" data-va="del">${armDel === v.id ? 'Tap again to delete' : 'Delete'}</button>` : ''}</div>`;
 };
 const renderV = () => {
  const mine = V.list.filter(v => v.owner === me), other = V.list.filter(v => v.owner !== me);
  $('vMine').innerHTML = mine.length ? mine.map(row).join('') : '<p class="fine">None yet. Change anything in a version below and it saves here as your copy.</p>';
  $('vOtherH').hidden = !other.length; $('vOther').innerHTML = other.map(row).join('');
  if (store.links) renderLinks();
 };
 const renderLinks = () => {
  const L = store.links;
  $('vLinksBox').hidden = false;
  $('vLinks').innerHTML = ['a', 'b'].map(k => `<div class="lrow"><div class="ln">Link for ${esc(S.names[k])}<small>${L[k] ? esc(L[k]) : 'No link yet'}</small></div>
   <button class="sm" data-la="copy" data-side="${k}"${L[k] ? '' : ' disabled'}>Copy link</button>
   <button class="sm" data-la="new" data-side="${k}">${armDel === 'link' + k ? 'Tap again: old link stops working' : 'New link'}</button></div>`).join('');
 };
 $('bVers').onclick = () => { armDel = null; renderV(); $('vveil').hidden = false };
 $('vClose').onclick = () => { $('vveil').hidden = true; $('bVers').focus() };
 $('vveil').addEventListener('click', async e => {
  if (e.target.id === 'vveil') { $('vveil').hidden = true; return }
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'vNew') return addVersion(Object.assign(blank('Version ' + (V.list.filter(v => v.owner === me).length + 1)), { names: { ...S.names }, tax: JSON.parse(JSON.stringify(S.tax)) }), 'Started a blank version');
  if (b.id === 'vDup') { const st = fix(JSON.parse(JSON.stringify(S))); st.name = 'Copy of ' + S.name.replace(/^(My copy of |Copy of )/, ''); st.sample = false; return addVersion(st, 'Duplicated', V.cur) }
  if (b.dataset.la) {
   const k = b.dataset.side;
   if (b.dataset.la === 'copy') { try { await navigator.clipboard.writeText(store.links[k]); toast('Link copied. Send it only to ' + S.names[k] + '.', false) } catch (err) { toast('Copy was blocked. Press and hold the link to copy it.', false) } return }
   if (armDel !== 'link' + k && store.links[k]) { armDel = 'link' + k; renderLinks(); return }
   armDel = null; try { await store.reissue(k); toast('New link made for ' + S.names[k], false) } catch (err) { console.error(err); toast('Could not make a new link. Try again.', false) }
   renderLinks(); return;
  }
  const r = b.closest('[data-v]');
  if (r) {
   const id = r.dataset.v, v = V.list.find(x => x.id === id); if (!v) return;
   if (b.dataset.va === 'open') { openVersion(id); $('vveil').hidden = true; return }
   if (b.dataset.va === 'share') {
    try { await store.setShared(id, !v.shared); v.shared = !v.shared; toast(v.shared ? 'Both parties can now see this version' : 'Parties can no longer see this version', false) }
    catch (err) { console.error(err); toast('Could not change sharing. Try again.', false) }
    renderV(); return;
   }
   if (b.dataset.va === 'del') {
    if (armDel !== id) { armDel = id; renderV(); return }
    armDel = null;
    try { if (v.persisted) await store.remove(id) } catch (err) { console.error(err); toast('Could not delete. Try again.', false); return }
    V.list = V.list.filter(x => x !== v);
    if (!V.list.length) { addVersion(blank('My version'), 'Version deleted'); return }
    if (V.cur === id) openVersion(V.list[0].id);
    renderV(); upTag(); toast('Version deleted', false); return;
   }
  }
 });
 document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('veil').hidden) closeSheet(); if (!$('vveil').hidden) $('vveil').hidden = true });

 /* Open the most useful version first: your latest, else the mediator's latest shared one. */
 const first = V.list.filter(v => v.owner === me).sort((x, y) => y.updated - x.updated)[0] || V.list.sort((x, y) => y.updated - x.updated)[0];
 if (first) openVersion(first.id);
 else addVersion(store.firstState ? store.firstState() : blank('Version 1'), me === 'mediator' ? 'Started your first version' : 'Started your own version');
}
