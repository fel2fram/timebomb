// node test/mots.test.mjs
import assert from 'node:assert'; await import('../js/mots.js'); const { code, lire, L } = globalThis.Mots;
assert(L.length > 180 && new Set(L).size === L.length); console.log(L.length, 'mots', L.length * (L.length - 1), 'codes, ex.', code(), code(), code());
for (const a of L) for (const b of L) if (a !== b) { const c = a + '-' + b; assert.equal(lire('#' + c), c); assert.equal(lire(a + b), c, a + b); }
for (const t of ['#Renard Citron', '#renard%20citron', 'RENARDCITRON', '#renar-citron', '#renard-citorn', '#renard_citrons']) assert.equal(lire(t), 'renard-citron', t);
assert.equal(lire('#abc234'), 'abc234'); for (const t of ['', '#', '#general', '#x-y', '#renard-zzzzz', '#a-b-c']) assert.equal(lire(t), '', t);
console.log('mots : ok');
