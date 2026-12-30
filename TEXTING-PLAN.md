# Sending "ready for pickup" texts: the plan

Status 2026-12-30: stages 1 to 3 are done, and stage 4 is deployed with the switch `off`. Keys are in Secret Manager. Real texts reached Michael's phone in `test` mode on 2026-12-30. Read rules for `texts` and `text_stop` were added the same day. Before the crew gets the button: done; the STOP test passed. The crew has the button at both stores. What's left of stage 6: Michael flips the switch to `live`. Michael has to OK each stage.

## How it works

1. A job goes to Ready. The job card and the Call today list show **Send ready text**.
2. Someone taps it. The app sends only the job's id to a Firebase Cloud Function. It never sends a phone number or wording.
3. The function looks everything up itself, runs the checks below, writes the text and hands it to Twilio.
4. The result goes on the job's contact log: sent, delivered or failed.

A tap first, not automatic. A stray tap on Ready must not text a customer. Automatic sending can come later, once the tapped version has been boring for a few weeks.

## Checks inside the function (every one must pass)

- Signed in with a saw shop email and password (never anonymous), and allowed by `text_config/staff`.
- The job exists, is Ready, and isn't a shop-owned unit.
- `customers/<id>/textOk.ok` is true and its phone matches the customer's current number. No record means no text, which covers the imported Harrison customers.
- That number hasn't opted out under any customer record (`text_stop/<phone>`), since two records can share a phone.
- No ready text for this job already. A database transaction claims `texts/<orderId>/ready` first, so two people tapping at once send one text.
- Between 8 am and 7 pm Central.
- Under a daily limit so a bug can't run up a bill: 40, or `text_config/dailyLimit` (1 to 500) if set. It counts both stores and sign-up texts.

## The wording

> Miller Hardware: Your <brand> <type> is ready for pickup. Please don't reply. Call <store number>. Reply STOP to opt out.

- Store number comes from the job's location (Yellville saw shop or Harrison).
- Plain characters only, and trimmed to stay within one text's length.
- Twilio also expects a one-time confirmation when someone agrees: "Miller Hardware: You're signed up for repair texts. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out." Same function, same checks, sent once per number.

## Keeping keys out

- Twilio Account SID, API key and API key secret live only in Google Secret Manager (`defineSecret`). Michael types them in himself. They never go in the repo, the app, a chat or a screenshot.
- Use a restricted API key that can only send and read messages, not the main Auth Token. Reading lets the function look back for a few seconds, which catches landlines. The Auth Token is needed only to check that delivery reports really came from Twilio; it gets stored the same way if we turn those on.

## Blocking real sends from test pages (three locks)

1. **Server switch** `text_config/mode` in the database: `off`, `test` or `live`. Missing means `off`. Only the Firebase console can read or change `text_config`, so it also works as an instant off switch. Test numbers live there too, never in this repo. So does who may send: `text_config/staff` is `"all"` (Michael's choice, 2026-12-30: every saw shop login), or a list of sign-in ids. Missing means nobody. With `"all"`, public sign-up has to stay off.
   - `test`: real sends only to numbers on a short approved list (Michael's own cell). Everything else is logged as "would have sent".
2. **Page check:** the app asks for a real send only when its address is `/sawshop/` or `/sawshop/index.html`. Every test page is a copy at another address, so it always asks for a practice run.
3. **Default is practice:** if the request doesn't clearly say it's real, the function doesn't send.

The page check stops accidents, not a determined person. The staff setting, consent check, daily limit and fixed wording are what limit misuse.

## Order of work

| Stage | What | Needs from Michael |
|---|---|---|
| 1 | Privacy, terms and consent go live; toll-free form goes in | Read the drafts, OK to publish, OK to submit |
| 2 | Lock down who can create a sign-in; review the database rules | A look at two Firebase screens |
| 3 | Build the function against a practice database and a fake Twilio | Nothing |
| 4 | Deploy with the switch `off`, then `test`; add read-only database rules for `texts` and `text_stop` | Type the keys in (toll-free approved 2026-12-28) |
| 5 | Text Michael's phone from a real job; check STOP and START | Ten minutes |
| 6 | Switch to `live` with the button in the everyday app | "Push it" |

## When Twilio's answer isn't clear

If the line drops mid-send, the text may or may not have gone out. The job is marked `unsure`, staff are told to call, and it never retries by itself. A clear no (landline, bad number) can be tried again.

## STOP

The carrier blocks further texts to someone who replies STOP, whatever the app thinks. The app has to catch up: when Twilio refuses with error 21610 or 30630, the function writes `text_stop/<phone>` and the job card says so. If the customer says yes again later, the newer yes counts and it tries again. A webhook that records STOP right away comes with the later replies phase.

## Still open

- Forward calls to the toll-free number to the saw shop, or play a short "call this number" message?
- `need your OK` texts: later, with new wording (today's says "or reply to this text").
