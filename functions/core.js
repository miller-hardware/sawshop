// Decides and sends one text. The database and Twilio are handed in, so tests can use a practice database and a fake Twilio.
// Settings live in the database under text_config, which no app sign-in can read or change (Firebase console only):
//   mode: "off" (or missing), "test" or "live" · testNumbers/<10 digits>: true · dailyLimit: 1 to 500 (missing or odd means 40) · staff: "all" for every email-and-password login, or a list staff/<sign-in id>: true
const R = require('./text-rules');
const STOPPED = [21610, 30630];   // Twilio's two codes for "they replied STOP"
const ID = /^[A-Za-z0-9_-]{1,80}$/;
const val = async (db, p) => (await db.ref(p).once('value')).val();

async function send({ db, twilio, log = () => {} }, who, ask, now = Date.now()) {
  const no = (code, why, x) => ({ ok: false, sent: false, code, why, ...x });
  const { kind, orderId, custId } = ask || {}, ready = kind === 'ready';
  if (!who || !who.uid || !who.email || who.provider !== 'password') return no('sign-in', 'Sign in first.');
  const askId = ready ? orderId : custId;
  if (typeof askId !== 'string' || !ID.test(askId) || (kind !== 'ready' && kind !== 'welcome')) return no('bad-ask', 'Something was missing from that request.');
  const cfg = (await val(db, 'text_config')) || {};
  if (cfg.staff !== 'all' && !(cfg.staff && cfg.staff[who.uid] === true)) return no('not-staff', 'This sign-in isn’t allowed to send texts.');

  let order = ready ? await val(db, 'orders/' + orderId) : null;
  // The page sends back the exact words the person saw. An older page doesn't, so its text goes without a total nobody looked at.
  const saw = typeof ask.see === 'string';
  if (order && !saw) order = { ...order, parts: null };
  const cid = ready ? order && order.custId : custId;
  const cust = cid && ID.test(cid) ? await val(db, 'customers/' + cid) : null;
  const phone = R.digits(cust && cust.phone);
  const slot = ready ? `texts/${orderId}/ready` : `text_welcome/${phone}`;
  const stop = phone ? await val(db, 'text_stop/' + phone) : null;
  const prior = ready || phone ? await val(db, slot) : null;
  const c = R.check({ kind, order, cust, stop, prior, now });
  if (!c.ok) return no(c.code, c.why);
  if (ready && saw && ask.see !== c.body) return no('changed', 'This job changed since you opened the text, so nothing was sent. Close this and tap Send ready text again.');

  // Locks: the page must clearly ask for a real send, the switch must be on, and in "test" the number must be on the short list.
  const mode = cfg.mode === 'live' || cfg.mode === 'test' ? cfg.mode : 'off';
  const listed = !!(cfg.testNumbers && cfg.testNumbers[c.to] === true);
  if (ask.real !== true || mode === 'off' || (mode === 'test' && !listed))
    return { ok: true, sent: false, practice: true, mode, body: c.body, why: ask.real !== true ? 'Practice only. Nothing was sent.' : mode === 'off' ? 'Texting is switched off. Nothing was sent.' : 'Texting is in test mode, and this number isn’t on the test list. Nothing was sent.' };

  // Claim it, so two people tapping at once send one text.
  const by = String(who.email).split('@')[0], me = `${now}-${Math.random().toString(36).slice(2, 10)}`;
  const claim = { state: 'sending', at: now, by, id: me };
  const got = await db.ref(slot).transaction(cur => (cur && cur.state !== 'failed') ? undefined : claim);
  if (!got.committed) return no('already', 'Someone else just sent this text.');
  const limit = Number.isInteger(cfg.dailyLimit) && cfg.dailyLimit >= 1 && cfg.dailyLimit <= 500 ? cfg.dailyLimit : R.DAILY;
  const day = R.central(now).day;
  const n = await db.ref('text_count/' + day).transaction(cur => (cur || 0) >= limit ? undefined : (cur || 0) + 1);
  if (!n.committed) { await db.ref(slot).set(prior); return no('limit', `The daily limit of ${limit} texts is used up. Call instead.`); }

  let r;
  try { r = await twilio({ to: '+1' + c.to, body: c.body }); }
  catch (e) { r = { state: 'unsure' }; log('twilio call broke', { slot, error: String(e && e.name) }); }
  // r.state: sent | failed (Twilio said no, or it bounced) | unsure (no clear answer, so never retry by itself)
  const rec = { state: r.state, at: now, by, body: c.body };
  if (r.sid) rec.sid = r.sid;
  if (r.code) rec.code = r.code;
  await db.ref(slot).set(rec);
  if (STOPPED.includes(r.code)) await db.ref('text_stop/' + c.to).set({ at: now });

  if (r.state === 'failed') {
    const why = STOPPED.includes(r.code) ? 'They replied STOP, so the text was blocked. Call instead.'
      : [30006, 21614].includes(r.code) ? 'That number can’t get texts. It may be a landline. Call instead.'
      : `The text didn’t go through${r.code ? ' (Twilio code ' + r.code + ')' : ''}. Call instead.`;
    return no('failed', why);
  }
  if (r.state === 'unsure') return no('unsure', 'Twilio didn’t answer clearly, so the text may or may not have gone out. Call them to be safe.');
  if (ready) {
    const dt = new Date(now).toLocaleString('sv-SE', { timeZone: 'America/Chicago' }).slice(0, 16).replace(' ', 'T');
    const entry = { type: 'Sent text', note: `Ready-for-pickup text sent by ${by}`, dt, auto: true };
    const list = cur => Array.isArray(cur) ? cur.filter(Boolean) : Object.values(cur || {});
    await db.ref('contactlogs/' + orderId).transaction(cur => [entry, ...list(cur)]);
  }
  return { ok: true, sent: true, body: c.body, why: r.delivered ? 'Delivered.' : 'Sent.' };
}
module.exports = { send };
