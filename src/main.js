import { sb } from './supabase.js';
import { mediatorStore, partyStore, listCases, createCase, renameCase, deleteCase } from './stores.js';
import { startCalculator } from './calc.js';
import { esc, sampleState } from './model.js';

const $ = id => document.getElementById(id);
const show = id => { ['loading', 'vAuth', 'vDash', 'vMsg', 'vCalc'].forEach(v => $(v).hidden = v !== id) };
const message = (t, p) => { $('msgT').textContent = t; $('msgP').textContent = p; show('vMsg') };

/* Routes: #/ (mediator home), #/case/<id> (mediator calculator), #/p/<token> (party link) */
const parse = () => {
 const h = location.hash.replace(/^#\/?/, '');
 if (h.includes('access_token=') || h.includes('error_description=')) return { r: 'home' };
 const [r, arg] = h.split('/');
 if (r === 'case' && arg) return { r: 'case', arg };
 if (r === 'p' && arg) return { r: 'party', arg };
 return { r: 'home' };
};
addEventListener('hashchange', () => location.reload());

async function home(session) {
 if (!session) return authView();
 show('vDash');
 $('dashWho').textContent = 'Signed in as ' + session.user.email;
 $('bOut').onclick = async () => { await sb.auth.signOut(); location.hash = '#/'; location.reload() };
 let armed = null;
 const draw = async () => {
  let cs;
  try { cs = await listCases() } catch (e) { console.error(e); $('cases').innerHTML = '<p class="err">Could not load your cases. Refresh to try again.</p>'; return }
  $('cases').innerHTML = cs.length ? cs.map(c => `<div class="crow" data-c="${esc(c.id)}"><div class="cn">${esc(c.title)}<small>Started ${esc(new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</small></div>
   <button class="pri sm" data-ca="open">Open</button><button class="sm" data-ca="ren">Rename</button><button class="sm" data-ca="del">${armed === c.id ? 'Tap again to delete everything' : 'Delete'}</button></div>`).join('')
   : '<div class="empty">No cases yet. Name one above to start.</div>';
 };
 $('cases').onclick = async e => {
  const b = e.target.closest('[data-ca]'); if (!b) return; const id = b.closest('[data-c]').dataset.c;
  if (b.dataset.ca === 'open') { location.hash = '#/case/' + id; return }
  if (b.dataset.ca === 'ren') { const cur = b.closest('.crow').querySelector('.cn').firstChild.textContent; const t = prompt('Case name', cur); if (t && t.trim()) { await renameCase(id, t.trim().slice(0, 80)); draw() } return }
  if (b.dataset.ca === 'del') { if (armed !== id) { armed = id; draw(); return } armed = null; try { await deleteCase(id) } catch (err) { console.error(err) } draw() }
 };
 $('caseF').onsubmit = async e => {
  e.preventDefault(); const t = $('caseN').value.trim() || 'New case';
  try { const id = await createCase(t.slice(0, 80)); location.hash = '#/case/' + id } catch (err) { console.error(err); alert('Could not create the case. Try again.') }
 };
 draw();
}

function authView() {
 show('vAuth');
 $('authF').onsubmit = async e => {
  e.preventDefault(); const email = $('authE').value.trim(); if (!email) return;
  $('authB').disabled = true; $('authM').textContent = 'Sending…';
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + '/' } });
  $('authB').disabled = false;
  $('authM').textContent = error ? 'That didn\'t go through: ' + error.message : 'Check your email for a sign-in link. You can close this tab.';
 };
}

function crumb(html) { $('crumb').innerHTML = html }

async function mediatorCase(session, id) {
 if (!session) return authView();
 let store;
 try { store = await mediatorStore(id) } catch (e) { console.error(e) }
 if (!store) return message('Case not found', 'It may have been deleted, or it belongs to another account.');
 store.firstState = () => Object.assign(sampleState(), { name: 'Version 1', sample: false, items: [] });
 show('vCalc');
 crumb(`<button id="bHome">&larr; All cases</button><span>Case: <b>${esc(store.caseTitle)}</b></span>`);
 $('bHome').onclick = () => { location.hash = '#/' };
 $('vOtherH').textContent = 'Copies the parties made';
 document.title = store.caseTitle + ' · Asset equalization calculator';
 startCalculator(store);
}

async function party(token) {
 let store;
 try { store = await partyStore(token) } catch (e) { console.error(e) }
 if (!store) return message('This link doesn\'t work', 'It may have been replaced with a new one. Ask your mediator for the current link.');
 show('vCalc');
 crumb(`<span>Case: <b>${esc(store.caseTitle)}</b> · shared by your mediator</span>`);
 $('vOtherH').textContent = 'From the mediator';
 $('footSave').textContent = 'Your changes save to your own copies. The mediator can see your copies, but nobody else can change them.';
 document.title = store.caseTitle + ' · Asset equalization calculator';
 startCalculator(store);
}

(async () => {
 const { data: { session } } = await sb.auth.getSession();
 const { r, arg } = parse();
 if (location.hash.includes('access_token=')) history.replaceState(null, '', location.pathname + '#/');
 if (r === 'party') return party(arg);
 if (r === 'case') return mediatorCase(session, arg);
 return home(session);
})();
