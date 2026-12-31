# Saw Shop App: handoff notes for Claude Code

Owner: Michael, manager of Miller Hardware, Yellville, AR (stores in Yellville and Harrison).
He's the decision-maker and wants honest pushback, not yes-man answers. He isn't a coder, so explain in plain words.
Updated 2026-12-26.

## Recent work (newest first)

**Rule:** every session that changes this repo adds a dated line here in the same push, says whether it is live or test only, and updates the sections below if they changed. This repo is public, so no customer details, passwords or private business numbers.

- **2026-12-31, new page:** `practice.html`, a practice copy for outsiders to look around in: no sign-in, made-up customers, nothing sent or saved. It loads the live `index.html`, takes out Firebase and blocks every connection, so it always matches the everyday app. If the Firebase script tags in `index.html` ever change, recheck it.
- **2026-12-31, test only (`test.html`), waiting on Michael's OK:** History, one closed gray line at the bottom of each job card: who changed what and when. Michael wants stamps kept quiet: nothing next to parts or notes, nothing on Shop Load or the printout.
  - Stored at `orders/<id>/log/<key>` as `{a: time, b: who, t: words}`. `histDiff` compares against `SEEN`, the last copy from the database. Any new code that changes a job should call `histPut` or go through `writeOrderFields`.
  - Settings > Deleted Jobs (admins only) reads `deleted_jobs`, which needs its own database rule. Until the rule is in, deletes still work but aren't listed.
- **2026-12-31, live at both stores:** staff pick their own passwords (his design). Michael deployed the server part and tried it on real logins first. An admin opens a name for 15 minutes, 1 hour or 8 hours in Settings > Staff Logins (add, open, close, delete). The person types their first name on the sign-in page, taps "First time, or forgot password?" and picks a password. It works once.
  - Server: `functions/logins.js`, function `staffLogin`, same `texting` codebase. Open names sit in `login_setup`, which no app sign-in can read or change. Tests: `functions/test/logins.test.js`.
  - Admins are listed twice: `ADMIN_EMAILS` in the app and `ADMINS` in `logins.js` (a test checks they match). The owner's own address is typed into `login_setup/owner`, never into the server code.
  - Admins can open each other's names too, for an hour at most (Michael's choice). Admin logins can't be deleted from the app, and the owner's can't be opened. A login named `NEW-LOGIN` (made with a one-time code in Cloud Shell) is asked to pick a password at sign-in.
- **2026-12-30, live:** one more administrator in `ADMIN_EMAILS` (Michael's ask; a second was added and taken back out the same night). Staff logins are `<first name>@millersawshop.local`, made by Michael in Cloud Shell.
- **2026-12-30, live at both stores:** calmer colors (his ask): tech names always on black, with only the job count turning red at 4 or more; muted but still solid stage colors; outlined late tags; black section headings. Also: Copy for Dooey asks for a "draft" (works better than "quote"), and tapping a past part adds it straight to the parts list (it was filling a box that got folded away earlier that day).
- **2026-12-30, live at both stores:** saved prices and a copy button for Dooey.
  - Saved prices: LABOR $100, SHOPLABOR $100, ENVIRO FEE $5 fill in by part number. Edited in Settings, saved as `settings/priceList` `[{pn, desc, price}]`; `PRICE_START` is only the starting list.
  - Copy for Dooey button (`dooeyText`): part numbers, quantities and prices as plain lines to paste to Dooey, Rundoo's assistant. No customer details and no tax. Lines without a Rundoo part number get a reminder.
- **2026-12-30, live at both stores:** parts list as a spreadsheet with prices, tax and total, the total in the ready text, and techs by store.
  - Techs get part numbers from Rundoo, so the list can go back into Rundoo through Dooey. Keep `pn` exactly as typed.
  - Tax: Yellville 9.75%, Harrison 9.5%, by the job's location, on every line including labor and the enviro fee (Michael confirmed both). `noTax` on a job turns it off. `parts[].price` is dollars; blank means not priced, 0 means no charge. The money math is in `functions/text-rules.js`.
  - The text gets a total only when every line has a price and the job isn't marked paid. The app sends the server the words the person saw (`see`), and the server refuses if its own differ. No `see` means no total.
  - Techs' stores: `settings/techStores` `[{name, store}]`; no store means both.
  - A device still running the older version drops prices if someone edits that job's parts there.
- **2026-12-30, live for the crew at both stores:** Send ready text on Ready jobs and the Call today list, for customers who said yes. When the gray line says to ask first, the ask button is beside it. The old Text Customer button is now "Text from Cell Phone" everywhere. Two new Guide answers. `?texts=off` hides sending on one device. Michael flipped the server switch (`text_config/mode`) to `live` the same day, so **customers can get real texts now**, and set the daily limit to 100 (`text_config/dailyLimit`). STOP test passed on his phone.
  - `functions/text-rules.js` holds the wording and the checks, used by both the app and the server. Change them there only. `core.js` decides and sends, `twilio.js` talks to Twilio, `index.js` is the one function (`sendText`).
  - Test it: start the Firebase database emulator, then `FIREBASE_DATABASE_EMULATOR_HOST=127.0.0.1:9000 npm test` in `functions/`. It refuses to run without a practice database.
  - In the app, `TEXT_STORES` lists the stores that have it, and `TEXT_SEND=false` hides all of it. `textReal()` is true only at the everyday address.
- **2026-12-25, live on the website:** `privacy.html` and `terms.html` in the website repo, linked from every page's footer. The printed consent box and Twilio's form point to them, so keep those addresses.
- **2026-12-26, live:** Delivery and Notes apps retired (their pages say so; old code is in their git history, old records stay in Firebase).
- **2026-12-26, Firebase settings:** Storage rules had expired on 2026-05-09, which blocks photo and PDF uploads. New rules were given to Michael (staff logins only, `attachments/<job>/<file>`, images and PDFs under 25 MB). Michael reported a photo saving on a test job afterward. Public sign-up is off, so new staff logins are added in the Firebase console.
- **2026-12-26, live:** asking customers about repair texts. Nothing sends texts.
  - A question with an empty checkbox at intake, an OK-to-text line on job and customer cards, and a consent box to sign on the counter copy. Saved as `customers/<id>/textOk` `{ok, phone, at, by, ver}`. `textOk(cid)` is true only while the phone matches the number they agreed to.
  - `TEXT_PRACTICE` is false in `index.html`. Set it to true on any test page, so a practice "yes" never lands on a real customer.
  - The signed box is on the counter copy. When the repair agreement in `test.html` goes live, make sure the box is on the page the shop keeps, not the customer's. That version's first page also runs slightly past one sheet with the box and a long complaint, so make room.
  - Editing a customer now updates only the form's boxes (`updateCust`), and merging keeps the newest answer for the kept number. Before this, editing an imported Harrison customer also dropped its store and import tag.
  - `TEXTING-PLAN.md`: the plan for the sending function.
- **2026-12-25, live:** new work order in four sections (Customer, Machine, Problem, Finish). "Show it all on one page" is remembered per device; editing a job still shows the whole form. Same fields, same save.
- **2026-12-25, live:** on a new job, pick one of the customer's machines on file, or find it by serial number in the Customer box. A picked machine with no serial on file gets completed instead of saved twice. Both upgrades are in `test.html` too, and two Guide steps were reworded.
- **2026-12-25, notes only:** texting plan changed from Rundoo to Twilio (see Open threads). No app change.
- **2026-12-25, live:** Date Completed fills in with today's date when a job goes to Ready, by any route, only if it is blank. `doneAuto` remembers a date the app filled in, so pulling the job back out of Ready clears that one but never a typed one. Straight to Picked Up is left blank.
- **2026-12-25, live:** code pass over the whole app. Fixed:
  - Adding a machine or a contact-log entry replaced the whole saved list with this device's copy, so it could wipe entries that hadn't loaded yet or that someone else just added. Use `appendEquipment` and `addContactLog` (transactions) to add; never `set` a whole list just to add one thing.
  - Typed text shown without `escHtml`, including a machine type that can come from the public website form. Always `escHtml` anything a person typed.
  - Jobs with no priority mark could land out of order; day counts were one too high after 6 pm; "undefined" could show after a name with no last name.
- **2026-12-25, live:** Rental tab hidden (not deleted: the page, data and search results stay; take `display:none` off the tab to bring it back, and put the Guide's rental answers back). Weekly backup bar gone, since Firebase now backs up daily. Full Backup is still in Settings.
- **2026-12-25, live:** five more:
  - **Call today** on Pickup & Report: `callPlan(o)` works out each Ready job's next contact (day it's ready, 7, 30, then a written final notice at 60). One-tap logging goes to the job's contact log with `quick:true`, with Undo. Shop-owned units are skipped.
  - **My jobs** switch on Shop Load. The tech's name is remembered on the device for each sign-in.
  - **Next step** button on the job card (`nextStep(o)`). The old stage buttons stay.
  - **Bigger stage buttons** on the job card, in the stage colors.
  - **Last week** table by store on Pickup & Report, owner only, at the top on Mondays. It counts jobs closed by tapping Picked Up; the older Settings snapshot only counts ones with a completion date typed in.
- **2026-12-25, live:** Shop Load with less clutter (look-and-feel step 2). Counts sit on one line; the filters, a color key and the old instructions moved into a slide-out tab (Michael's idea: opens on mouse-over, or a tap on phones; a filter in use shows on the tab). A job flashes green with "Saved" once the database confirms this device's save, never on a refused one. Softer stage colors were tried and Michael kept the bold ones.
- **2026-12-25, live:** look-and-feel step 1, bold stage colors (Michael found the first try too subtle and likes the boldness). Each stage has its own strong color, shown as a bar across the top of Shop Load cards and as the stage label elsewhere: Intake blue, Diagnosing purple, Waiting on Customer yellow, In Repair teal, Waiting on Parts orange, Ready green, Picked Up gray. Red stays for priority and late. Small tags are 12px and no longer run off the card. In `test.html` too. The colors are the `.stg` rules in the styles.
- **2026-12-25, live:** Harrison reminder and customer list fix.
- **2026-12-25, live:** save question on every form card and on notes typed in the job view, "didn't save" warning, cards open at the top, phone layout fix. The same edits are in `test.html`.
- **2026-12-24:** added these handoff notes.
- **2026-12-20, live data:** Michael ran the Harrison Fullbay import from the test page.
- **2026-12-18, test only:** Harrison Fullbay import tool.
- **2026-11-22, test only:** repair agreement on printed work orders.
- **2026-11-13, live:** searchable how-to Guide.
- **2026-11-05, live:** search-everything box and Pole Saw type.
- **2026-11-01, live:** intake questions, photos and PDFs on jobs, required brand/model/serial.
- **2026-10-28 and 29, live:** Web Requests tab with alerts, parts and trade-in requests, used units posting to the website, tune-up sign-ups, clearer sign-in error, weekly backup reminder.

Older work is in `git log`.

## What and where

- **Saw Shop app:** repo `miller-hardware/sawshop`, live at https://miller-hardware.github.io/sawshop/
  - One-page app: `index.html` (about 4,600 lines, vanilla JS) plus `intake-trees.js` (intake question trees) and `guide-howto.js` (how-to Guide answers).
  - Firebase Realtime Database + Storage, on the Blaze (pay-as-you-go) plan. Served by GitHub Pages.
- **Website:** repo `miller-hardware/miller-hardware.github.io`.
  - Connected to the app through web service requests, used-equipment listings, the "Track My Repair" status lookup, and shared `intake-trees.js` questions on the contact form.

## How the code is laid out

- **Globals:** `ORDERS`, `CUSTS`, `EQUIPMENT` (`equipment/<custId>` is an array), `PARTORDERS`, `WEBREQS`, `RENTAL_UNITS`, `SIGNATURES`, `SETTINGS`.
  - Each loads with `DB.ref('<node>').on('value')`, so every device downloads every node on open.
- **Helpers:** `escHtml`, `genId`, `today()` (YYYY-MM-DD), `titleCase`, `formatPhone` (xxx-xxx-xxxx), `equipMatchKey`, `dangerConfirm(title,msg,ok,fn)`, `showTab`, `openDet`, `openCustDet`, `hideLogin`.
- **Permissions:**
  - `isAdmin()` is true for the emails in `ADMIN_EMAILS` (Mike's is `mike_millerhardware@outlook.com`).
  - `ALL_STAFF_FULL_ACCESS=true`, so everyone signed in can use settings. Big owner-only tools check `isAdmin()` themselves.
- **Customer record:** `{id, first, last, phone, email, addr, notes}`.
  - `saveCust` rebuilds this object from scratch, so any extra fields are dropped when someone edits a customer.
- **Equipment record:** `{type, brand, year, product, model, serial, engine, date, rectype: sale|service|existing, warrantyLen, warrantyExp, warrantyNotes, notes}`.
- **Equipment types (dropdown):**
  - Chainsaw; Trimmer / Weedeater; Mower — Push; Mower — Riding; Zero Turn Mower; Blower; Generator; Pressure Washer
  - Hedge Trimmer; Pole Saw; Tiller / Cultivator; Edger; Log Splitter; Auger; Other
- **Printing:** `printWO(id)` builds pages into `#print-area`, then calls `window.print()`.

## How we ship changes (always)

1. Start with `git fetch --depth 1 origin main && git reset --hard origin/main`.
2. Make the change, then build `test.html`:
   - a copy of `index.html` with `intake-trees.js` and `guide-howto.js` pasted inline in place of their `<script src>` tags
   - a brown "TEST COPY" banner script added before `</body>`
3. Commit and push **only test.html**. Michael tries it at `/sawshop/test.html`.
   - The test page uses the real database, so a test job is a real job.
4. After he says "push it":
   - copy the changes into `index.html` (and the `.js` files)
   - `git rm test.html`
   - commit and push
5. Commit as `git -c user.name="Claude" -c user.email="noreply@anthropic.com"`. End the message with:
   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   ```
6. Test headless before pushing:
   - Playwright with Chrome at `/usr/bin/google-chrome`, page opened as `file://`, all network routes aborted
   - call `hideLogin()`, then seed the globals and fake `DB`
   - for print checks, render a PDF after forcing `#print-area` visible (wait about 700ms first)

## Waiting on Michael's OK: agreement and import (test.html, not yet in index.html)

When going live, rebuild index.html from test.html by reversing the inlining:
- swap the inlined `intake-trees.js` block back to its script tag
- swap the inlined guide block back to its script tag and save it as the new `guide-howto.js` (42 answers)
- remove the banner script

What's in it:

1. **Repair agreement on printed work orders.** `printWO` now prints three pages:
   - **Customer copy:** keep-this copy with the agreement terms in small print.
   - **Shop copy:** the signed agreement filled in with customer, WO#, equipment, serial, address, signature (`_sig.intake` if captured), and boxes for fee paid / card on file / quick job.
   - **Tech sheet.**

   Supporting pieces:
   - `agreementTermsHTML(o,size)`.
   - Settings card `#agree-card` with fee, pickup days, storage $/day, estimate days, sale days and warranty days, saved to `settings/agreement`. Only the admin can change it.
   - Blank settings print as underlines.
   - The agreement doc is at https://claude.ai/artifact/6vq4j1Kv6GPHiVn6Nu4CLK.
   - Section 4 (lien and sale under Arkansas law) still needs attorney review.
   - Rundoo card-on-file through Stripe is confirmed.
2. **Harrison Fullbay import.** Owner-only Settings card `#fb-import-card` with `fbImportPick`, `fbPlan`, `fbImportApply` and `fbImportUndo`.
   - **Already run by Michael on 2026-12-20:** about 5,214 Harrison customers and about 10,400 machines are in the live database.
   - Imported customer ids are `fb<FullbayCustomerID>` and carry `location:'Harrison'`, `src:'fullbay'`. Imported machines carry `src:'fullbay'`.
   - A phone-and-name match with an existing customer added the machines to that customer instead of creating a new one.
   - Undo removes `fb*` customers with no work orders, plus `src:'fullbay'` machines on other customers.
   - The customers and machines are live data, and these two changes that go with them are live too. Only the import tool and its undo button are still just in `test.html`:
     - `buildReminders` skips `src:'fullbay'` machines until they're serviced here, which prevents a flood of reminders.
     - `renderCustomers` shows 150 at a time.
   - Known data gaps:
     - no work order history in the backup
     - 2,308 machines with no brand
     - about 200 shared phone numbers (they show in the Duplicate Customers card)
     - 190 business names stored in the first-name field
     - almost no emails, and no texting consent
   - The source file `harrison-fullbay.json` came from Fullbay CSVs emailed to Mike on 2026-12-18 ("Fullbay Backup"). It contains personal info, so **never commit it**.

## Already live

- Photo and PDF attachments at intake and at any stage.
- Optional intake question trees, in the app and on the website contact form. Michael: "they are optional if a tech or intake guy knows what he is looking at."
- Brand, model and serial required on repair work orders. Quick jobs are exempt, and there's a "No serial plate / can't read it" checkbox.
- Pole Saw equipment type.
- The omni "search everything" box.
- The searchable how-to Guide.
- **Harrison data handling.** `buildReminders` skips a `src:'fullbay'` machine until that customer has a picked-up job here for that equipment type. The customer list shows 150 at a time; search covers everyone.
- **Save question.** Cancel buttons and the gray area call `askClose(id)`, which asks only if `cardDirty(id)`. `CARD_SAVE` lists the covered cards and each one's save function; add any new form card there. `leaveDet(go)` does the same for a note typed in the job view. A part typed there but not added is not covered.
- **"Didn't save" warning.** `watchSaves(DB)` wraps the Firebase Reference's set/update/remove/transaction, so new saves are covered without extra code. Yellow after 4 seconds, green when caught up, red if refused. `saveIsBackground` lists the automatic writes it ignores.
- **Cards open at the top.** `detShow(key)` opens the shared job/customer view: a new record starts at the top, a redraw of the same one keeps its place.

## Open threads and ideas

- **Scheduling (drop-off appointments, so less equipment sits on hand).** Michael, 2026-12-25: save this for the website work.
  - Michael wanted a questionnaire first: "Saw Shop Scheduling Questions" artifact (https://claude.ai/artifact/3vyNWBvPozLg9Jj1xojxtL), answers in its db `responses/<userId>`.
  - Read the answers before designing.
- **Customer texting: Twilio** (Michael's plan, 2026-12-25; replaces the old Rundoo notes). Consent is live; sending is on trial; see `TEXTING-PLAN.md`.
  - One-way repair status texts, no marketing. Replies in the app are a later phase.
  - One toll-free number with toll-free verification. No A2P 10DLC brand or campaign.
  - Status as of 2026-12-30:
    - Toll-free number bought: 855-699-4415. The local number was released.
    - Business profile is Approved. Auto-recharge is on.
    - Toll-free verification: APPROVED (Twilio's email, 2026-12-28). Leave the approved business profile alone; editing it sends it back through review.
    - Calls to the toll-free number don't forward yet. No messaging webhook is set up.
  - Don't submit anything in Twilio without Michael's OK.
  - Twilio's rules for the form: privacy and terms pages on the website; the exact sentence "All the above categories exclude text messaging originator opt-in data and consent; this information won't be shared with any third parties." in the privacy page; consent boxes never pre-checked; signed paper forms kept on file; a public picture of the blank form.
  - **Never put the Auth Token or API keys in `index.html` or this repo.** Send from a Firebase Cloud Function with stored secrets, and only for signed-in staff.
  - Record text consent at intake. Don't text imported Harrison customers without it.
  - `test.html` and every other test page use the real database, so block real sends while testing.
  - Message ends: "Please don't reply. Call <store number>. Reply STOP to opt out." Use `shopPhoneFor(o.location)`: Harrison jobs have their own number, so don't hard-code Yellville's.
  - Today's Text Customer button (`textCustomer`) only opens the staff phone's own texting app. Its "need your OK" wording says "or reply to this text", which has to go before that wording is sent through Twilio.
- **Pickup call list:** show each Ready job's next contact date. Cadence: day it's ready, +1 week, day 30, day 60 final notice in writing.
- **Look-and-feel pass:** keep it separate from data changes. Goals: snappy, simple enough for an 18-year-old, easy on the eyes.
  - Michael wants it super gradual: one small step at a time, about two weeks apart, each on its own test page first. Anything that moves gets a heads-up to the crew, and the old way stays beside it for a while.
  - Proposed order: 1 labels that fit (done as bold stage colors, live 2026-12-25), 2 less clutter above the jobs (live), 3 calmer color (a pale set was turned down; a muted but solid set is live 2026-12-30), 4 bigger stage buttons (live), 5 next call date on ready jobs (live), 6 "next step" button on the job card (live), 7 fold away rarely used sections, 8 "By stage" switch, 9 fewer tabs, 10 one question at a time at drop-off (done early as the four-section form, live 2026-12-25). Steps 7 to 9 are not approved.
  - Pictures: "Saw Shop slow refresh" artifact (https://claude.ai/artifact/8kbkvU1c1ZqaHHxCiNnaRv).
- **Read a serial plate from a photo:** tabled for later (2026-12-25).
- **Completion date:** live. Jobs already at Ready or Picked Up without a date were not backfilled. Suggested finish dates switch from a flat 7 days to real turnaround once 5 jobs from the last 90 days have dates.
- **Automatic backups:** Firebase's own daily backups. Michael says he set them up on 2026-12-25. Still to confirm: that a backup file showed up the next day. They don't include photos, and nobody has tried a restore.
- **Fullbay parts list** (256 parts with prices): Michael said "not now."
- **Rundoo's future service and repair module:** maybe preload customers from it someday.

## Michael's preferences

- Wants a test page he can play with before anything goes live, and explicit approval before pushing.
- Prefers a PDF over CSV for exports. Printed work orders: one page each with a QR code, plus blank lines for hand notes.
- Phone numbers: Yellville main store 870-449-4255, saw shop direct 870-449-5234.
