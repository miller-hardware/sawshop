// Staff logins. An admin opens a name for a short time; whoever has that name then picks their own password. Nobody is ever told a password.
// The open windows live in the database under login_setup, which no app sign-in can read or change. The logins themselves are in Firebase sign-in.
const crypto = require('crypto');
const ADMINS = ['jake', 'michael', 'shawn'];   // keep the same as ADMIN_EMAILS in the app. The owner's own address is not in here: it is typed into login_setup/owner.
const AT = '@millersawshop.local', NAME = /^[a-z][a-z0-9-]{1,29}$/, MINUTES = [15, 60, 480], ADMIN_MAX = 60, PER_MINUTE = 30;
const clean = n => typeof n === 'string' ? n.toLowerCase().replace(/\s+/g, '') : '';

function weak(p, name) {
  if (typeof p !== 'string' || p.length < 6) return 'Use at least 6 letters or numbers.';
  if (p.length > 100) return 'That one’s too long.';
  if (p !== p.trim()) return 'Take out the space at the start or end.';
  const l = p.toLowerCase();
  if (/^(.)\1+$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p) || /^(password|qwerty|sawshop|miller|millerhardware)\d*$/.test(l) || l.replace(/[^a-z]/g, '') === name.replace(/[^a-z]/g, '')) return 'That one’s too easy to guess. Try another.';
  return '';
}

async function logins({ db, auth, log = () => {} }, who, ask, now = Date.now()) {
  const no = (code, why) => ({ ok: false, code, why });
  const { do: what, minutes, password } = ask || {}, name = clean(ask && ask.name), login = name + AT, slot = db.ref('login_setup/names/' + (NAME.test(name) ? name : '-'));
  const find = () => auth.getUserByEmail(login).catch(e => { if (e && e.code === 'auth/user-not-found') return null; throw e; });

  // ── Before signing in: anyone on the internet can reach these two, so they are counted and say as little as possible.
  if (what === 'check' || what === 'set') {
    const min = Math.floor(now / 60000);
    const n = await db.ref('login_setup/tries').transaction(c => (c && c.min === min) ? { min, n: c.n + 1 } : { min, n: 1 });
    if (n.snapshot.val().n > PER_MINUTE) return no('busy', 'Too many tries. Wait a minute and try again.');
    const closed = () => no('closed', 'That name isn’t open for a new password. Ask a manager to open it in Settings.');
    if (!NAME.test(name)) return closed();
    const open = c => !!c && c.until > now;
    if (what === 'check') return open((await slot.once('value')).val()) ? { ok: true, open: true } : closed();
    const bad = weak(password, name); if (bad) return no('weak', bad);
    // Claim the window first, so it works once even if two people send at the same moment.
    const id = crypto.randomUUID(); let was = null;
    const got = await slot.transaction(c => { if (!c) return c; if (!open(c)) return; was = c; return { by: c.by, at: c.at, until: 0, usedAt: now, id }; });
    const v = got.snapshot.val();
    if (!got.committed || !v || v.id !== id) return closed();
    try {
      const u = await find(); if (!u || u.disabled) throw new Error('no login');
      await auth.updateUser(u.uid, { password, displayName: null });   // clears NEW-LOGIN too
      await auth.revokeRefreshTokens(u.uid);   // signs the old password's devices out
    } catch (e) {
      log('password not saved', { error: String(e && e.code || 'error') });
      await slot.transaction(c => c && c.id === id ? was : c);
      return no('failed', 'It didn’t save. Try again.');
    }
    return { ok: true };
  }

  // ── Admins only.
  const me = who && who.provider === 'password' ? String(who.login || '').toLowerCase() : '';
  const owner = me ? String((await db.ref('login_setup/owner').once('value')).val() || '').trim().toLowerCase() : '';
  const boss = e => !!e && (e === owner || (e.endsWith(AT) && ADMINS.includes(e.slice(0, -AT.length))));
  if (!boss(me)) return no('not-admin', 'Only an administrator can do that.');
  if (what === 'list') {
    const setup = (await db.ref('login_setup/names').once('value')).val() || {}, out = []; let page;
    do {
      const r = await auth.listUsers(1000, page); page = r.pageToken;
      for (const u of r.users) {
        const e = String(u.email || '').toLowerCase(); if (!e) continue;
        const n = e.endsWith(AT) ? e.slice(0, -AT.length) : e, s = (NAME.test(n) && setup[n]) || {};
        const last = u.metadata && u.metadata.lastSignInTime ? Date.parse(u.metadata.lastSignInTime) : 0;
        out.push({ name: n, admin: boss(e), can: NAME.test(n) && e.endsWith(AT), last, until: s.until > now ? s.until : 0, usedAt: s.usedAt || 0, off: !!u.disabled });
      }
    } while (page);
    return { ok: true, people: out.sort((a, b) => a.name.localeCompare(b.name)) };
  }
  if (!['add', 'open', 'close', 'remove'].includes(what)) return no('bad-ask', 'Something was missing from that request.');
  if (!NAME.test(name)) return no('name', 'Use just a first name: letters and numbers only.');
  if (what === 'remove' && boss(login)) return no('admin', 'That’s an administrator. Those logins can’t be deleted here.');
  if (what === 'close') { await slot.transaction(c => c && c.until ? { ...c, until: 0 } : c); return { ok: true }; }
  let u = await find();
  if (what === 'remove') {
    if (!u) return no('missing', 'There’s no login by that name.');
    await slot.remove(); await auth.deleteUser(u.uid);
    return { ok: true };
  }
  if (!MINUTES.includes(minutes)) return no('bad-ask', 'Pick how long to leave it open.');
  if (what === 'add' && u) return no('exists', 'That name already has a login. If it’s a different person, add a last initial, like ' + name + 'b.');
  if (what === 'open' && !u) return no('missing', 'There’s no login by that name. Add them first.');
  if (u && u.disabled) return no('off', 'That login is turned off in Firebase.');
  if (!u) await auth.createUser({ email: login, password: crypto.randomBytes(24).toString('base64url') });   // nobody knows this one; it only holds the spot
  const until = now + (boss(login) ? Math.min(minutes, ADMIN_MAX) : minutes) * 60000;   // an admin's name never stays open more than an hour
  await slot.set({ until, at: now, by: clean(me.split('@')[0]) });
  return { ok: true, name, until };
}
module.exports = { logins, weak, ADMINS };
