# Sending "ready for pickup" texts: the plan

Status: plan only. Nothing here is built, and nothing sends a text. Michael has to OK each stage.

## How it works

1. A job goes to Ready. The job card and the Call today list show **Send ready text**.
2. Someone taps it. The app sends only the job's id to a Firebase Cloud Function. It never sends a phone number or wording.
3. The function looks everything up itself, runs the checks below, writes the text and hands it to Twilio.
4. The result goes on the job's contact log: sent, delivered or failed.

A tap first, not automatic. A stray tap on Ready must not text a customer. Automatic sending can come later, once the tapped version has been boring for a few weeks.

## Checks inside the function (every one must pass)

- Signed in, and on a staff list the function reads. "Signed in" alone isn't enough.
- The job exists, is Ready, and isn't a shop-owned unit.
- `customers/<id>/textOk.ok` is true and its phone matches the customer's current number. No record means no text, which covers the imported Harrison customers.
- That number hasn't opted out under any customer record (`text_stop/<phone>`), since two records can share a phone.
- No ready text for this job already. A database transaction claims `texts/<orderId>/ready` first, so two people tapping at once send one text.
- Between 8 am and 7 pm Central.
- Under a daily limit (start at 40) so a bug can't run up a bill.

## The wording

> Miller Hardware: Your <brand> <type> is ready for pickup. Please don't reply. Call <store number>. Reply STOP to opt out.

- Store number comes from the job's location (Yellville saw shop or Harrison).
- Plain characters only, and trimmed to stay within one text's length.
- Twilio also expects a one-time confirmation when someone agrees: "Miller Hardware: You're signed up for repair texts. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out." Same function, same checks, sent once per number.

## Keeping keys out

- Twilio Account SID, API key and API key secret live only in Google Secret Manager (`defineSecret`). Michael types them in himself. They never go in the repo, the app, a chat or a screenshot.
- Use a restricted API key that can only send messages, not the main Auth Token. The Auth Token is needed only to check that delivery reports really came from Twilio; it gets stored the same way if we turn those on.

## Blocking real sends from test pages (three locks)

1. **Server switch** `TEXT_MODE`: `off`, `test` or `live`. It ships as `off`.
   - `test`: real sends only to numbers on a short approved list (Michael's own cell). Everything else is logged as "would have sent".
2. **Page check:** the app asks for a real send only when its address is `/sawshop/` or `/sawshop/index.html`. Every test page is a copy at another address, so it always asks for a practice run.
3. **Default is practice:** if the request doesn't clearly say it's real, the function doesn't send.

The page check stops accidents, not a determined person. The staff list, daily limit and fixed wording are what limit misuse.

## Order of work

| Stage | What | Needs from Michael |
|---|---|---|
| 1 | Privacy, terms and consent go live; toll-free form goes in | Read the drafts, OK to publish, OK to submit |
| 2 | Lock down who can create a sign-in; review the database rules | A look at two Firebase screens |
| 3 | Build the function against a practice database and a fake Twilio | Nothing |
| 4 | Deploy with `TEXT_MODE=off`, then `test` | Type the keys in; toll-free approved |
| 5 | Text Michael's phone from a real job; check STOP and START | Ten minutes |
| 6 | Switch to `live` with the button in the everyday app | "Push it" |

## STOP

The carrier blocks further texts to someone who replies STOP, whatever the app thinks. The app has to catch up: when Twilio refuses with error 21610, the function writes `text_stop/<phone>` and the job card says so. A webhook that records STOP right away comes with the later replies phase.

## Still open

- Forward calls to the toll-free number to the saw shop, or play a short "call this number" message?
- Which staff sign-ins may send?
- `need your OK` texts: later, with new wording (today's says "or reply to this text").
