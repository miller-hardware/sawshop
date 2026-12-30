// Talks to Twilio over its web address. Keys are handed in from Secret Manager when a text is sent, and never logged.
const FROM = '+18556994415';
const nap = ms => new Promise(r => setTimeout(r, ms));
function makeTwilio({ accountSid, keySid, keySecret, fetch = globalThis.fetch, wait = 1500, tries = 4 }) {
  const base = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages`;
  const headers = { Authorization: 'Basic ' + Buffer.from(`${keySid}:${keySecret}`).toString('base64') };
  return async function ({ to, body }) {
    let res, j;
    try {
      res = await fetch(base + '.json', { method: 'POST', headers, body: new URLSearchParams({ To: to, From: FROM, Body: body }), signal: AbortSignal.timeout(15000) });
      j = await res.json();
    } catch (e) { return { state: 'unsure' }; }   // it may have gone out before the line dropped
    if (res.status >= 500) return { state: 'unsure' };
    if (!res.ok) return { state: 'failed', code: j.code };
    if (!j.sid) return { state: 'unsure' };
    // Look back a few times: a landline is accepted at first and only fails a moment later.
    for (let i = 0; i < tries; i++) {
      await nap(wait);
      try {
        const s = await (await fetch(`${base}/${j.sid}.json`, { headers, signal: AbortSignal.timeout(5000) })).json();
        if (s.status === 'delivered') return { state: 'sent', sid: j.sid, delivered: true };
        if (s.status === 'failed' || s.status === 'undelivered') return { state: 'failed', sid: j.sid, code: s.error_code || undefined };
      } catch (e) { /* the text is already accepted; this is only the look-back */ }
    }
    return { state: 'sent', sid: j.sid };
  };
}
module.exports = { makeTwilio, FROM };
