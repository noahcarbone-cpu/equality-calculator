/* Where versions are loaded from and saved to. One store for the mediator, one for a party link. */
import { sb } from './supabase.js';

const must = ({ data, error }) => { if (error) throw error; return data };
export const partyUrl = token => `${location.origin}/#/p/${token}`;

export async function mediatorStore(caseId) {
 const c = must(await sb.from('cases').select('id,title').eq('id', caseId).maybeSingle());
 if (!c) return null;
 const rows = must(await sb.from('versions').select('id,owner,name,state,shared,source_id,updated_at').eq('case_id', caseId).order('updated_at', { ascending: false }));
 const links = must(await sb.from('party_links').select('side,token').eq('case_id', caseId));
 const L = { a: null, b: null };
 links.forEach(l => L[l.side] = partyUrl(l.token));
 const fresh = () => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
 return {
  me: 'mediator', caseTitle: c.title, entries: rows, links: L,
  create: async (state, source) => must(await sb.from('versions').insert({ case_id: caseId, owner: 'mediator', name: state.name, state, source_id: source && !String(source).startsWith('tmp') ? source : null }).select('id,updated_at').single()),
  update: async (id, state) => must(await sb.from('versions').update({ name: state.name, state }).eq('id', id).select('id')),
  remove: async id => must(await sb.from('versions').delete().eq('id', id)),
  setShared: async (id, shared) => must(await sb.from('versions').update({ shared }).eq('id', id).select('id')),
  reissue: async side => {
   const token = fresh();
   must(await sb.from('party_links').upsert({ case_id: caseId, side, token }, { onConflict: 'case_id,side' }));
   L[side] = partyUrl(token);
  }
 };
}

export async function partyStore(token) {
 const d = must(await sb.rpc('party_open', { p_token: token }));
 return {
  me: d.side, caseTitle: d.case.title, entries: d.versions,
  create: async (state, source) => must(await sb.rpc('party_save', { p_token: token, p_id: null, p_name: state.name, p_state: state, p_source: source && !String(source).startsWith('tmp') ? source : null })),
  update: async (id, state) => must(await sb.rpc('party_save', { p_token: token, p_id: id, p_name: state.name, p_state: state })),
  remove: async id => must(await sb.rpc('party_delete', { p_token: token, p_id: id }))
 };
}

/* Mediator dashboard */
export const listCases = async () => must(await sb.from('cases').select('id,title,created_at,updated_at').order('updated_at', { ascending: false }));
export const createCase = async title => {
 const c = must(await sb.from('cases').insert({ title }).select('id').single());
 must(await sb.from('party_links').insert([{ case_id: c.id, side: 'a' }, { case_id: c.id, side: 'b' }]));
 return c.id;
};
export const renameCase = async (id, title) => must(await sb.from('cases').update({ title }).eq('id', id));
export const deleteCase = async id => must(await sb.from('cases').delete().eq('id', id));
