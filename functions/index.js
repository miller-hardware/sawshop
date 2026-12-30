// The one function the app calls. Keys are typed into Secret Manager by Michael, never into this file.
const { onCall } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');
const { logger } = require('firebase-functions');
const { send } = require('./core');
const { makeTwilio } = require('./twilio');

const SID = defineSecret('TWILIO_ACCOUNT_SID'), KEY = defineSecret('TWILIO_KEY_SID'), SECRET = defineSecret('TWILIO_KEY_SECRET');
initializeApp({ databaseURL: 'https://millersawshop-f716a-default-rtdb.firebaseio.com' });

exports.sendText = onCall({ region: 'us-central1', cors: ['https://miller-hardware.github.io'], secrets: [SID, KEY, SECRET], maxInstances: 2, timeoutSeconds: 60 }, async req => {
  const t = req.auth && req.auth.token;
  const who = t && { uid: req.auth.uid, email: t.email, provider: t.firebase && t.firebase.sign_in_provider };
  const twilio = m => makeTwilio({ accountSid: SID.value(), keySid: KEY.value(), keySecret: SECRET.value() })(m);
  const r = await send({ db: getDatabase(), twilio, log: (m, x) => logger.warn(m, x) }, who, req.data);
  logger.info('sendText', { kind: req.data && req.data.kind, sent: r.sent, code: r.code, mode: r.mode });   // no names, numbers or wording in the log
  return r;
});
