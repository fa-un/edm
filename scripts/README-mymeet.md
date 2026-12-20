# MyMeet automation

The target workflow is a deterministic CLI with no runtime LLM: local audio
preflight, Mailcow API alias, MyMeet signup and OTP, upload/processing, then raw
transcript retrieval and local indexing. Internal Python and Node modules are
allowed behind one entrypoint. The live implementation is still incremental:
the registration runner below is usable; upload, processing, transcript-copy
and index-update stages are not yet wired into one command. Do not treat
account registration alone as a completed transcription.

`mymeet_bridge.py` currently receives one raw transcript from a browser-side
caller and writes a new UTF-8 Markdown file locally. It does not download
recordings, call MyMeet, change an account, or save a password. The intended
CLI integration reads clipboard text inside the same Playwright tab context
and posts it directly to the bridge; no system clipboard access is needed.

## Save a transcript

1. In the MyMeet meeting, select **Default Meeting** if processing options are
   shown, open **Transcript**, and click **Copy**. Confirm the copied text
   begins and ends with the transcript currently visible in that meeting.
2. In a terminal at the repository root, start a receiver using a new output
   path that does not already exist:

   ```sh
   python3 scripts/mymeet_bridge.py receive \
     --output /Users/vp/edm/Транскрибации/аудиозаписей/YYYY-MM-DD_HH-MM-SS_MyMeet.md
   ```

   The process prints a short-lived localhost URL and waits up to 120 seconds.
   Do not share that URL; it contains a one-use token. The receiver accepts at
   most 25 MiB and binds only to `127.0.0.1`.
3. Until the Playwright transcript stage is implemented, the legacy manual
   fallback can send the MyMeet tab clipboard from the Codex `cua_repl`
   JavaScript context. Replace the URL below with the one printed by the
   receiver. Do not print or paste transcript text into a shell command.

   ```js
   const tabs = await cua.listTabs({ browser: "iab" });
   const meeting = tabs.find((item) => item.url?.startsWith("https://app.mymeet.ai/"));
   if (!meeting) throw new Error("MyMeet tab not found");
   const tab = await cua.getTab(meeting.id, { browser: "iab" });
   const transcript = await tab.clipboard.readText();
   if (!transcript.trim()) throw new Error("Transcript clipboard is empty");
   const response = await fetch("http://127.0.0.1:PORT/receive/ONE_TIME_TOKEN", {
     method: "POST",
     headers: { "Content-Type": "text/plain; charset=utf-8" },
     body: transcript,
   });
   const receipt = await response.json();
   if (!response.ok || !receipt.ok) throw new Error(receipt.error ?? "Save failed");
   nodeRepl.write(JSON.stringify(receipt));
   ```

4. Verify the returned path, byte count, and SHA-256. The receiver confirms a
   byte-for-byte UTF-8 round trip and creates the destination atomically; it
   refuses an existing destination, empty payload, malformed UTF-8, bad token,
   and oversized request. Then compare the saved file's first/last transcript
   lines and timestamps with MyMeet and record any coverage gap.

The bridge prints only its one-time URL and the final metadata receipt. It does
not log request lines or transcript content. A timeout leaves no transcript
file; rerun the command to obtain a fresh token.

## Passwords and email codes

Create each temporary alias through Mailcow's API helper (Python standard
library only):

```sh
source ~/.config/zsh/api-keys.zsh
python3 scripts/mailcow_create_alias.py
```

The helper defaults to delivery mailbox `admin@iqdoctor.pro`, domain
`iqdoctor.mywire.org`, and a one-year lifetime (`8760` hours). It uses
`MAILCOW_API_KEY` from the environment, creates a timestamp-described alias,
then verifies it with `GET /api/v1/get/time_limited_aliases/{mailbox}` before
printing the address and expiry. The exact API operations and fields are
documented in the [Mailcow OpenAPI specification](https://github.com/mailcow/mailcow-dockerized/blob/master/data/web/api/openapi.yaml).
You can override the delivery mailbox, lifetime, or description with
`--mailbox`, `--validity-hours`, and `--description`; the alias domain is
intentionally restricted to `iqdoctor.mywire.org`.

Keep the key only in `~/.config/zsh/api-keys.zsh` with mode `600`; never put it
in this repository, command arguments, logs, or chat. The key has administrative
read/write access, and Mailcow's **Skip IP check for API** option is enabled
because the VPN egress address can change. Treat it as a high-impact secret and
rotate it if exposed. The request must include a non-empty `description`:
Mailcow may answer HTTP 200 with an empty body and create nothing if it is
omitted. The helper always checks the alias list after POST and never retries
automatically. If verification is ambiguous or fails after POST, inspect the
alias list before another attempt to avoid duplicates.

The UI at <https://mail.iqdoctor.mywire.org/user> is a fallback only when API
access is unavailable. Before using it after an uncertain API attempt, verify
the alias list via GET or in the UI so the same alias is not created twice.
This creates a temporary alias, not a mailbox; messages are delivered to
`admin@iqdoctor.pro`. Use the exact address returned by Mailcow. Do not create
the alias on `@iqdoctor.pro` and then change its domain; that address will not
receive mail.

Read verification messages separately in SOGo at
<https://mail.iqdoctor.mywire.org/SOGo> (Inbox/Junk), signed in as
`admin@iqdoctor.pro`. If the hostname is unavailable, the SOGo-only fallback is
<https://192.248.188.129/SOGo/>; do not use the IP address for mailcow. If the
browser shows a TLS certificate warning, do not bypass it automatically. Hand
control to the user for manual certificate review and continue only after the
user confirms they proceeded.
Mailcow and SOGo are different services with separate login forms, sessions,
and menus; being signed into one does not mean the other is signed in. Check
both URL and page title before acting. Create aliases only in Mailcow and
retrieve mail only in SOGo. After checking MyMeet messages, move all MyMeet mail
from Inbox to the `Inbox/mymeet` subfolder. Leave other mail untouched and
verify both folders.

## MyMeet registration through Playwright

Run the visible Chrome flow from the repository root:

```sh
source ~/.config/zsh/api-keys.zsh
npm run mymeet:register -- --new-alias
```

This creates one Mailcow alias through the API, opens and activates a separate
Google Chrome application window, attaches Playwright over localhost CDP, and
fills the signup email. The remote debugging endpoint stays bound to loopback.
Each alias gets a separate profile under
`~/Library/Application Support/edm-browser/mymeet/<account-id>` with directory
mode `700`; it holds session cookies, not the password. If the alias was already created,
resume with the exact address printed by Mailcow instead of creating another:

```sh
npm run mymeet:register -- --email exact-alias@iqdoctor.mywire.org
```

For uploads through remote Playwright CDP, `chooser.setFiles` has a 50 MB transfer
limit. If the audio-only file exceeds it, re-encode the complete recording as mono
MP3 at 64 kbit/s and 24 kHz, then verify the duration with `ffprobe` and confirm
the result is below 50 MB before uploading. Never trim the recording to fit.

The runner leaves the Terms of Service/data-processing checkbox and any CAPTCHA
to the user in the visible window. It does not opt in to newsletters or solve
CAPTCHA. It opens Chrome in the background (`open -g`, with
`--disable-session-crashed-bubble` to suppress the Restore Pages prompt; `viewport: null`,
scale forced to 1 via `--force-device-scale-factor=1`) and scrolls the reCAPTCHA challenge frame
into view, so a modal challenge is not clipped by a fixed or mismatched
viewport. After the user accepts the displayed terms and continues (and
completes any challenge), the runner detects the OTP screen and resumes
automatically.
Keep routine interaction on the Playwright/CDP connection; do not activate or
raise the Chrome window. After a user completes a required visible step (for
example, CAPTCHA or entering the one-time initial password), wait for the
runner's page-state transition and continue from that state without taking
focus back from the user's current app. If Chrome nevertheless displays
Restore Pages, verify that it is Chrome's recovery UI in this isolated MyMeet
profile, dismiss only that recovery prompt, then verify the current MyMeet URL
and runner state. Do not close unrelated tabs/dialogs or restart alias creation
because of this prompt. If the prompt cannot be identified safely, stop UI
actions and keep the profile available for inspection.
The runner keeps the same Chrome window/profile open when it reports an error
or times out, so the state remains inspectable and can be resumed with
`--email`.
When verifying the expected alias, the runner opens the workspace menu only
when needed, reads the exact signed-in address, then closes that menu with
Escape and waits for the overlay to disappear before navigating. If an overlay
still blocks a control, re-read the page state and dismiss only its known
non-binding prompt; never click through an overlay or repeat an upload blindly.
It reads IMAP from `mail.iqdoctor.mywire.org` using the existing Keychain entry
for `admin@iqdoctor.pro`, searches Inbox/Junk, and accepts only a message from
`hello@mymeet.ai` with the exact alias recipient, the expected subject, and a
six-digit code no older than ten minutes. The code is held in process memory,
submitted to MyMeet, and never written to logs or files.

After OTP, the runner invokes `python3 scripts/password_handoff.py` and waits
while the user copies the temporary one-time password into both MyMeet fields
and submits the form. The runner never reads or logs the password. CAPTCHA and
Terms/data-processing consent also remain user actions. Onboarding automation
matches exact known routes and exact options: `Transcript`, `For myself`, the
previously selected `I don't remember`, and `Education & studies` (university
course instructor). It skips the non-binding B2B offer using `Go to the app`
and selects only the `$0 Free` plan. It does not infer answers from similar
text: an unknown route, changed option, ambiguous control, or unexpected
question stops safely for inspection. Keep separate decisions for terms,
CAPTCHA, and account credentials; those are not onboarding questions to skip.
runner dismisses only the non-binding MyMeet `New feature` dialog when its text
identifies adding audio/video by link and importing from YouTube/cloud drives,
using its `Great!` button. It also dismisses the optional calendar-integration
prompt only when its text matches the automatic meeting-join offer, by clicking
`Close`; it must never click `Connect with one click`, which would grant
calendar access. Other dialogs remain open. This avoids known informational
overlays without accepting permissions or hiding unknown steps.
runner reports `account_ready` only on a known dashboard route where the exact
expected alias appears in a visible account/profile control. The active Chrome
profile is temporary authentication state; keep it private and remove it after
the transcript is validated. Close the isolated Chrome session after the
transcript has been saved through the bridge and its receipt, file hash, and
first/last timestamps have been checked. Keep it open only while processing,
copying, retrying a failed save, or waiting for a user-required step; do not
close it merely because registration finished. Registration/resume and cleanup take an exclusive
per-alias operation lock; profile removal also refuses while Chrome's profile
lock exists. A stale operation lock after forced process termination blocks
further work until you verify no runner is active and remove that exact lock
file. Do not retry
`--new-alias` after an uncertain registration outcome: inspect the exact alias
and account state first.

The bridge requires its existing output directory to be owned by the current
user with mode `0700`. It fails closed if that check fails; it does not change
existing directory permissions. New transcript files and transient staging files
must be mode `0600`.

After the transcript and index entry are verified, remove that account's local
session profile with:

```sh
npm run mymeet:register -- --forget-session --email exact-alias@iqdoctor.mywire.org
```

The older `scripts/sogo_otp_handoff.js` remains a CUA fallback for an already
open SOGo tab; the Playwright runner uses IMAP directly and does not need the
SOGo web UI for OTP retrieval.

Run the deterministic state and error-classification checks with:

```sh
npm --prefix scripts/edm-browser run test:mymeet
```
