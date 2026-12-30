// Runs against a practice database (the Firebase emulator) and a fake Twilio. Start the emulator first; see README.
const test = require('node:test'), A = require('node:assert');
const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(HOST || '')) throw new Error('Refusing to run: set FIREBASE_DATABASE_EMULATOR_HOST to a practice database');
const { initializeApp, deleteApp } = require('firebase-admin/app'), { getDatabase } = require('firebase-admin/database');
const app = initializeApp({ projectId: 'demo', databaseURL: `http://${HOST}?ns=demo-text` }), db = getDatabase(app);
const { send } = require('../core'), { makeTwilio } = require('../twilio'), R = require('../text-rules');
const NOON = Date.parse('2026-12-30T18:00:00Z'), who = { uid: 'u1', email: 'tech@millersawshop.local', provider: 'password' };
const P = '8705550123';
let out; const fake = r => async m => { out.push(m); await new Promise(z => setTimeout(z, 20)); if (r === 'throw') throw new Error('x'); return r || { state: 'sent', sid: 'SM1' }; };
async function set(x = {}) {
  out = [];
  await db.ref().set({
    orders: { o1: { id: 'o1', woNum: 7, custId: 'c1', status: 'Ready', brand: 'Stihl', equipType: 'Chainsaw', location: 'Yellville', ...x.order } },
    customers: { c1: { id: 'c1', first: 'A', phone: '(870) 555-0123', textOk: { ok: true, phone: P, at: 5 }, ...x.cust } },
    text_config: { mode: 'live', staff: { u1: true }, ...x.cfg }, ...x.more });
}
const go = (ask, r, w = who, now = NOON) => send({ db, twilio: fake(r) }, w, { kind: 'ready', orderId: 'o1', real: true, ...ask }, now);
const get = async p => (await db.ref(p).once('value')).val();
test.after(() => deleteApp(app));

test('a good one sends once, with the right words, and logs the contact', async () => {
  await set({ more: { contactlogs: { o1: [{ type: 'Left voicemail', dt: '2026-12-29T10:00' }] } } });
  const r = await go();
  A.equal(r.sent, true); A.deepEqual(out, [{ to: '+1' + P, body: "Miller Hardware: Your Stihl chainsaw is ready for pickup. Please don't reply. Call 870-449-5234. Reply STOP to opt out." }]);
  const L = await get('contactlogs/o1'); A.equal(L.length, 2); A.equal(L[0].type, 'Sent text'); A.equal(L[0].dt, '2026-12-30T12:00'); A.equal(L[1].type, 'Left voicemail');
  A.equal((await go()).code, 'already'); A.equal(out.length, 1);
});
test('ten taps at once send one text', async () => {
  await set(); const rs = await Promise.all(Array.from({ length: 10 }, () => go()));
  A.equal(out.length, 1); A.equal(rs.filter(r => r.sent).length, 1); A.equal(await get('text_count/2026-12-30'), 1);
});
test('locks: nothing real unless everything says so', async () => {
  for (const [cfg, ask] of [[{ mode: 'off' }], [{ mode: null }], [{ mode: 'LIVE' }], [{ mode: 'test' }], [{ mode: 'test', testNumbers: { 8705550199: true } }], [{}, { real: undefined }], [{}, { real: 'true' }], [{}, { real: 1 }]]) {
    await set({ cfg }); const r = await go(ask); A.equal(r.practice, true); A.equal(r.sent, false); A.equal(out.length, 0); A.equal(await get('texts'), null); A.equal(await get('contactlogs'), null);
  }
  await set({ cfg: { mode: 'test', testNumbers: { [P]: true } } }); A.equal((await go()).sent, true);
});
test('who may send', async () => {
  await set();
  A.equal((await go({}, null, null)).code, 'sign-in'); A.equal((await go({}, null, { ...who, provider: 'anonymous' })).code, 'sign-in'); A.equal((await go({}, null, { ...who, uid: 'u2' })).code, 'not-staff');
  await set({ cfg: { staff: 'all' } }); A.equal((await go({}, null, { ...who, provider: 'anonymous' })).code, 'sign-in'); A.equal((await go({}, null, { ...who, provider: 'google.com' })).code, 'sign-in'); A.equal((await go({}, null, { ...who, uid: 'u2' })).sent, true); out = [];
  for (const staff of ['ALL', true, 'u1']) { await set({ cfg: { staff } }); A.equal((await go()).code, 'not-staff'); }
  await set({ cfg: { staff: null } }); A.equal((await go()).code, 'not-staff'); A.equal(out.length, 0);
});
test('who may be texted', async () => {
  const T = [['not-asked', { cust: { textOk: null } }], ['said-no', { cust: { textOk: { ok: false, phone: P, at: 5 } } }], ['said-no', { cust: { textOk: { ok: 'true', phone: P } } }], ['phone-changed', { cust: { phone: '870-555-0199' } }], ['phone', { cust: { phone: '555-0123' } }],
    ['not-ready', { order: { status: 'In Repair' } }], ['stock', { order: { stock: true } }], ['no-customer', { order: { custId: 'zz' } }], ['no-customer', { order: { custId: '../x' } }], ['stopped', { more: { text_stop: { [P]: { at: 9 } } } }]];
  for (const [code, x] of T) { await set(x); A.equal((await go()).code, code, code); A.equal(out.length, 0); }
  await set({ more: { text_stop: { [P]: { at: 3 } } } }); A.equal((await go()).sent, true, 'a newer yes counts after a STOP');
  for (const id of ['', 'a/b', '..', null, {}, 'x'.repeat(99)]) A.equal((await go({ orderId: id })).code, 'bad-ask');
  A.equal((await go({ kind: 'sale' })).code, 'bad-ask'); A.equal((await go({ orderId: 'nope' })).code, 'no-job');
});
test('hours and daily limit', async () => {
  await set();
  A.equal((await go({}, null, who, Date.parse('2026-12-30T13:59:00Z'))).code, 'hours'); A.equal((await go({}, null, who, Date.parse('2026-12-31T01:00:00Z'))).code, 'hours');
  A.equal((await go({}, null, who, Date.parse('2026-07-01T13:01:00Z'))).sent, true, 'summer time');
  await set({ more: { text_count: { '2026-12-30': 40 } } }); A.equal((await go()).code, 'limit'); A.equal(await get('texts'), null); A.equal(out.length, 0);
  const at = async (dailyLimit, n) => { await set({ cfg: { dailyLimit }, more: { text_count: { '2026-12-30': n } } }); return (await go()).code || 'sent'; };
  A.equal(await at(100, 99), 'sent'); A.equal(await at(100, 100), 'limit');
  for (const odd of ['100', 0, -5, 9999, 2.5, true]) { A.equal(await at(odd, 39), 'sent'); A.equal(await at(odd, 40), 'limit'); }
});
test('Twilio says no, or says nothing', async () => {
  await set(); let r = await go({}, { state: 'failed', code: 30006 }); A.match(r.why, /landline/); A.equal(await get('contactlogs'), null); A.equal((await go()).sent, true, 'can try again after a clear no');
  for (const code of [21610, 30630]) {
    await set(); r = await go({}, { state: 'failed', code }); A.match(r.why, /STOP/); A.equal((await go()).code, 'stopped');
    await db.ref('customers/c1/textOk/at').set(NOON + 1); A.equal((await go()).sent, true, 'asking again after a STOP lets the same job retry');
  }
  for (const x of ['throw', { state: 'unsure' }]) { await set(); r = await go({}, x); A.equal(r.code, 'unsure'); out = []; A.equal((await go()).code, 'unsure', 'never retries a maybe'); A.equal(out.length, 0); }
});
test('sign-up text goes once per number', async () => {
  await set(); const w = { kind: 'welcome', custId: 'c1', orderId: undefined };
  A.equal((await go(w)).sent, true); A.match(out[0].body, /signed up/); A.equal((await go(w)).code, 'already'); A.equal(await get('contactlogs'), null); A.equal((await go()).sent, true);
});
test('wording: plain, one text long, right store', () => {
  const m = (brand, equipType, location) => R.message('ready', { brand, equipType, location });
  A.match(m('Husqvarna', 'Mower — Push', 'Harrison'), /Your Husqvarna push mower is ready.*870-741-3493/); A.match(m('Echo', 'Trimmer / Weedeater'), /Your Echo trimmer is/); A.match(m('', 'Other'), /Your equipment is/); A.match(m(undefined, undefined), /Your equipment is/);
  for (const s of [m('Ünï😀çødé “quoted”', 'Pole Saw 🔧'), m('B'.repeat(200), 'Generator'), m('B'.repeat(200), 'T'.repeat(200)), R.message('welcome')]) { A.ok(s.length <= 160, s); A.match(s, /^[\x20-\x7e]+$/); }
});
test('the part that talks to Twilio', async () => {
  const calls = []; const f = (...rs) => async (u, o) => { calls.push([u, o]); const r = rs.shift(); if (!r) throw new Error('down'); return { ok: r[0] < 400, status: r[0], json: async () => r[1] }; };
  const T = (...rs) => makeTwilio({ accountSid: 'ACx', keySid: 'SKx', keySecret: 's', wait: 0, tries: 2, fetch: f(...rs) })({ to: '+1' + P, body: 'hi' });
  A.deepEqual(await T([201, { sid: 'SM1' }], [200, { status: 'delivered' }]), { state: 'sent', sid: 'SM1', delivered: true });
  A.equal(calls[0][0], 'https://api.twilio.com/2010-04-01/Accounts/ACx/Messages.json'); A.equal(String(calls[0][1].body), 'To=%2B18705550123&From=%2B18556994415&Body=hi');
  A.deepEqual(await T([201, { sid: 'SM1' }], [200, { status: 'sent' }], [200, { status: 'undelivered', error_code: 30006 }]), { state: 'failed', sid: 'SM1', code: 30006 });
  A.deepEqual(await T([201, { sid: 'SM1' }]), { state: 'sent', sid: 'SM1' }); A.deepEqual(await T([400, { code: 21610 }]), { state: 'failed', code: 21610 });
  A.deepEqual(await T([503, {}]), { state: 'unsure' }); A.deepEqual(await T(), { state: 'unsure' });
});
test('totals: only the words the person saw, by the job\'s store', async () => {
  const order = { parts: [{ desc: 'Chain', qty: 1, price: 24.99 }, { desc: 'Labor', qty: 1.5, price: 60 }] };
  const words = (h, t) => `Miller Hardware: Your Stihl chainsaw is ready for pickup.${t} Please don't reply. Call ${h ? '870-741-3493' : '870-449-5234'}. Reply STOP to opt out.`;
  await set({ order }); A.equal((await go({ see: words(0, ' Total $126.20 with tax.') })).sent, true); A.equal(out[0].body, words(0, ' Total $126.20 with tax.'));
  await set({ order: { ...order, location: 'Harrison' } }); A.equal((await go({ see: words(1, ' Total $125.91 with tax.') })).sent, true);
  await set({ order }); const r = await go({ see: words(0, ' Total $99.00 with tax.') }); A.equal(r.code, 'changed'); A.equal(out.length, 0); A.equal(await get('texts'), null); A.equal(await get('text_count'), null);
  await set({ order }); A.equal((await go()).sent, true); A.equal(out[0].body, words(0, ''));   // an older page shows no total, so none is sent
  for (const x of [{ paid: true }, { parts: [{ desc: 'a' }, { desc: 'b', price: 5 }] }, { parts: [] }]) A.equal(R.message('ready', { brand: 'Stihl', equipType: 'Chainsaw', ...order, ...x }), words(0, ''));
  for (const location of ['Yellville', 'Harrison']) for (const deposit of [false, true]) A.ok(R.message('ready', { brand: 'Husqvarna', equipType: 'Mower — Riding', location, deposit, parts: [{ desc: 'x', price: 98765.43 }] }).length <= 160);
  A.deepEqual(['$1,200', '.5', '0', '', 'abc', '1,2', 12.5].map(R.cents), [120000, 50, 0, null, null, null, 1250]);
});
