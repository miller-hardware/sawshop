// Practice database and pretend logins only.
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path');
const HOST = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(HOST || '')) throw new Error('Refusing to run: set FIREBASE_DATABASE_EMULATOR_HOST to a practice database');
const { initializeApp, deleteApp } = require('firebase-admin/app'), { getDatabase } = require('firebase-admin/database');
const app = initializeApp({ projectId: 'demo', databaseURL: `http://${HOST}?ns=demo-logins` }), db = getDatabase(app);
const { logins, ADMINS } = require('../logins');
const AT = '@millersawshop.local', T0 = 1800000000000, MIN = 60000, boss = { login: 'shawn' + AT, provider: 'password' };
let U, breakIt;
const auth = {
  getUserByEmail: async e => { const u = Object.values(U).find(x => x.email === e); if (!u) throw Object.assign(new Error('x'), { code: 'auth/user-not-found' }); return u; },
  createUser: async o => (U[o.email] = { uid: o.email, metadata: {}, ...o }),
  updateUser: async (id, o) => { if (breakIt) throw new Error('down'); await new Promise(z => setTimeout(z, 15)); U[id].changes = (U[id].changes || 0) + 1; Object.assign(U[id], o); },
  revokeRefreshTokens: async id => { U[id].revoked = true; },
  deleteUser: async id => { delete U[id]; },
  listUsers: async () => ({ users: Object.values(U) })
};
const go = (ask, who = null, now = T0) => logins({ db, auth }, who, ask, now);
async function reset() { breakIt = false; U = {}; await db.ref().set({ login_setup: { owner: 'Owner@example.test' } }); for (const n of ['beck' + AT, 'shawn' + AT, 'jake' + AT, 'owner@example.test']) await auth.createUser({ email: n, password: 'old-' + n.split('@')[0] }); U.anon = { uid: 'anon', metadata: {} }; }
const pw = n => U[n + AT].password;
test.after(() => deleteApp(app));

test('new hire: add, set own password once, then closed', async () => {
  await reset();
  A.equal((await go({ do: 'check', name: 'Kyle' })).code, 'closed');
  const r = await go({ do: 'add', name: ' Kyle ', minutes: 60 }, boss); A.equal(r.ok, true); A.equal(r.until, T0 + 60 * MIN); A.ok(pw('kyle').length >= 30); A.ok(!JSON.stringify(r).includes(pw('kyle')));
  A.equal((await go({ do: 'check', name: 'KYLE' })).open, true);
  A.equal((await go({ do: 'set', name: 'kyle', password: '123456' })).code, 'weak'); A.equal((await go({ do: 'check', name: 'kyle' })).open, true);
  A.equal((await go({ do: 'set', name: 'kyle', password: 'trout77' })).ok, true); A.equal(pw('kyle'), 'trout77'); A.equal(U['kyle' + AT].revoked, true);
  A.equal((await go({ do: 'set', name: 'kyle', password: 'stranger1' })).code, 'closed'); A.equal(pw('kyle'), 'trout77');
  const L = (await go({ do: 'list' }, boss)).people; const k = L.find(p => p.name === 'kyle'); A.equal(k.usedAt, T0); A.equal(k.until, 0); A.equal(L.length, 5); A.deepEqual(L.filter(p => p.admin).map(p => p.name), ['jake', 'owner@example.test', 'shawn']); A.deepEqual(L.filter(p => !p.can).map(p => p.name), ['owner@example.test']);
});
test('forgot: open an existing login, and it runs out on time', async () => {
  await reset(); A.equal((await go({ do: 'open', name: 'beck', minutes: 15 }, boss)).ok, true); A.equal(pw('beck'), 'old-beck');
  A.equal((await go({ do: 'set', name: 'beck', password: 'trout77' }, null, T0 + 15 * MIN)).code, 'closed'); A.equal(pw('beck'), 'old-beck');
  A.equal((await go({ do: 'set', name: 'beck', password: 'trout77' }, null, T0 + 15 * MIN - 1)).ok, true);
  await go({ do: 'open', name: 'beck', minutes: 15 }, boss); A.equal((await go({ do: 'close', name: 'beck' }, boss)).ok, true); A.equal((await go({ do: 'check', name: 'beck' })).code, 'closed');
});
test('delete a login, and its open window goes too', async () => {
  await reset(); await go({ do: 'open', name: 'beck', minutes: 15 }, boss); A.equal((await go({ do: 'remove', name: 'beck' }, boss)).ok, true); A.equal(U['beck' + AT], undefined);
  A.equal((await go({ do: 'check', name: 'beck' })).code, 'closed'); A.equal((await go({ do: 'remove', name: 'beck' }, boss)).code, 'missing');
});
test('ten people at once: one gets it', async () => {
  await reset(); await go({ do: 'open', name: 'beck', minutes: 15 }, boss);
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => go({ do: 'set', name: 'beck', password: 'trout7' + i + 'x' }))); A.equal(r.filter(x => x.ok).length, 1); A.equal(U['beck' + AT].changes, 1);
});
test('if Firebase fails, the window stays open to try again', async () => {
  await reset(); await go({ do: 'open', name: 'beck', minutes: 15 }, boss); breakIt = true; A.equal((await go({ do: 'set', name: 'beck', password: 'trout77' })).code, 'failed');
  breakIt = false; A.equal((await go({ do: 'set', name: 'beck', password: 'trout77' })).ok, true);
});
test('an admin can open another admin, for an hour at most', async () => {
  await reset(); U['jake' + AT].displayName = 'NEW-LOGIN';
  A.equal((await go({ do: 'open', name: 'jake', minutes: 480 }, boss)).until, T0 + 60 * MIN); A.equal((await go({ do: 'open', name: 'beck', minutes: 480 }, boss)).until, T0 + 480 * MIN);
  A.equal((await go({ do: 'set', name: 'jake', password: 'trout77' }, null, T0 + 60 * MIN)).code, 'closed'); A.equal(pw('jake'), 'old-jake');
  A.equal((await go({ do: 'set', name: 'jake', password: 'trout77' }, null, T0 + 59 * MIN)).ok, true); A.equal(pw('jake'), 'trout77'); A.equal(U['jake' + AT].displayName, null);
  A.equal((await go({ do: 'add', name: 'michael', minutes: 480 }, boss)).until, T0 + 60 * MIN); A.equal((await go({ do: 'close', name: 'michael' }, boss)).ok, true); A.equal((await go({ do: 'check', name: 'michael' })).code, 'closed');
});
test('only admins get in, and an admin login can’t be deleted or set while closed', async () => {
  await reset(); const all = ['list', 'add', 'open', 'close', 'remove'];
  for (const who of [null, undefined, {}, { login: 'beck' + AT, provider: 'password' }, { ...boss, provider: 'anonymous' }, { ...boss, provider: 'google.com' }, { login: 'shawn@example.test', provider: 'password' }])
    for (const d of all) A.equal((await go({ do: d, name: 'beck', minutes: 15 }, who)).code, 'not-admin');
  A.equal((await go({ do: 'list' }, { login: 'owner@example.test', provider: 'password' })).ok, true);
  await db.ref('login_setup/owner').remove(); for (const login of ['owner@example.test', '', undefined]) A.equal((await go({ do: 'list' }, { login, provider: 'password' })).code, 'not-admin');
  for (const n of ['shawn', 'Jake', 'michael']) {
    A.equal((await go({ do: 'remove', name: n }, boss)).code, 'admin'); A.equal((await go({ do: 'set', name: n, password: 'trout77' })).code, 'closed'); A.equal((await go({ do: 'check', name: n })).code, 'closed');
  }
  A.equal(pw('shawn'), 'old-shawn');
});
test('odd asks', async () => {
  await reset();
  for (const n of ['', null, {}, 'a/b', '../x', 'a.b', 'x', 'beck@evil.test', 'z'.repeat(40), '1bob']) { A.equal((await go({ do: 'add', name: n, minutes: 15 }, boss)).code, 'name'); A.equal((await go({ do: 'check', name: n })).code, 'closed'); }
  for (const m of [undefined, 0, 99999, '15', Infinity]) A.equal((await go({ do: 'add', name: 'kyle', minutes: m }, boss)).code, 'bad-ask');
  A.equal((await go({ do: 'add', name: 'beck', minutes: 15 }, boss)).code, 'exists'); A.equal((await go({ do: 'open', name: 'kyle', minutes: 15 }, boss)).code, 'missing'); A.equal((await go({ do: 'zap' }, boss)).code, 'bad-ask'); A.equal((await go(null)).code, 'not-admin');
  U['beck' + AT].disabled = true; A.equal((await go({ do: 'open', name: 'beck', minutes: 15 }, boss)).code, 'off');
});
test('a guesser gets slowed down', async () => {
  await reset(); let r; for (let i = 0; i < 31; i++) r = await go({ do: 'check', name: 'beck' }); A.equal(r.code, 'busy'); A.equal((await go({ do: 'check', name: 'beck' }, null, T0 + MIN)).code, 'closed');
});
test('the app and the server name the same saw shop admins', () => {
  for (const f of ['index.html', 'test.html']) { const m = fs.readFileSync(path.join(__dirname, '../..', f), 'utf8').match(/var ADMIN_EMAILS=(\[.*?\]);/)[1]; A.deepEqual([...m.matchAll(/'([a-z]+)@millersawshop\.local'/g)].map(x => x[1]), ADMINS); }
});
