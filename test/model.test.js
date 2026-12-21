import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fix, mk, blank, totals, equalize, netFor, contentKey } from '../src/model.js';

const state = () => Object.assign(blank('t'), { items: [
 mk('home', 'Home', 'asset', { sale: 1, home: 1 }, { fmv: 400000, owed: 200000, p: 50 }),
 mk('car', 'Car', 'asset', {}, { fmv: 30000, p: 100 }),
 mk('cc', 'Card', 'debt', {}, { owed: 10000, p: 0 })] });

test('face totals split by slider', () => {
 const { a, b } = totals(state());
 assert.equal(a, 100000 - 10000);
 assert.equal(b, 100000 + 30000);
});

test('equalize evens face totals', () => {
 const s = state(); const gap = equalize(s);
 assert.ok(Math.abs(gap) < 1);
 const { a, b } = totals(s); assert.ok(Math.abs(a - b) < 1);
});

test('retirement cash-out under 59.5 includes 10% penalty unless QDRO', () => {
 const s = blank('t'); s.tax.a = { inc: 0, fs: 's', age: 40, st: 0 };
 const it = mk('k401', '401k', 'asset', { ret: 1 }, { fmv: 10000 });
 const pen = netFor(s, it, 'a', 1).tax; it.ret.qdro = true; const noPen = netFor(s, it, 'a', 1).tax;
 assert.equal(Math.round(pen - noPen), 1000);
});

test('fix cleans bad data and contentKey ignores the view toggle', () => {
 const s = fix({ name: 5, items: [{ fmv: 'x', p: 900, kind: 'debt' }, null], tax: { a: { inc: -5 } } });
 assert.equal(s.items.length, 2); assert.equal(s.items[0].p, 100); assert.equal(s.tax.a.inc, 0);
 const k = contentKey(s); s.basis = 'net'; assert.equal(contentKey(s), k);
});
