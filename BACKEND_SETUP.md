# Apps Script backend setup

The site calls one Google Apps Script web app for both exam submissions and administrator dashboard requests. The backend source is `Code.gs`. Passwords and configuration belong in Apps Script Script Properties, not in this public repository.

## 1. Create the records spreadsheet

Create a Google spreadsheet for examination records and copy its spreadsheet ID from its URL. The backend creates the records tab and its header row automatically on first use.

## 2. Create and configure the Apps Script project

1. Open [script.google.com](https://script.google.com), create a standalone project, and replace its contents with `Code.gs` from this repository.
2. In **Project Settings → Script properties**, add:
   - `SPREADSHEET_ID`: the spreadsheet ID from step 1.
   - `RECORDS_SHEET_NAME`: `Examination Records` (or your chosen tab name).
   - `PASS_PERCENT`: the institute's approved passing percentage. Set the actual policy; no default is assumed.
   - `ANSWER_KEY_JSON`: a JSON object with all 50 question IDs, the subject, and the zero-based correct option index. Example format only (not real answers): `{"1":{"subject":"Excel","answer":1},"2":{"subject":"HTML","answer":0}}`. Include IDs `1` through `50`; each subject must be `Excel` or `HTML`, and each `answer` must match the option index used by the page (first option is `0`). Do not guess or copy unverified answers.
   - `ADMIN_PASSWORD`: set a new, strong password. Do not reuse the password shared in chat.
3. In the Apps Script editor, run `hashTemporaryAdminPassword` once and approve the requested permissions. This replaces the temporary password property with `ADMIN_PASSWORD_SHA256`. Confirm `ADMIN_PASSWORD` no longer appears in Script Properties.
4. Deploy → **New deployment** → **Web app**. Choose **Execute as: Me**. Set access to **Anyone** if the public examination page needs to submit results without Google sign-in. The endpoint remains publicly reachable, but dashboard records and access are protected by the administrator password. Deploy and authorize spreadsheet and email scopes when prompted.
5. Copy the deployed web app URL (ending in `/exec`).

## 3. Connect the page

In `index.html`, replace the `SCRIPT_URL` placeholder with the deployed `/exec` URL, commit the change, then wait for GitHub Pages to redeploy. Keep the password and answer key out of `index.html` and Git history.

The existing administrator form accepts a password only; the configured administrator email is not used as a login credential. To sign in, open the Administrator Dashboard and enter the newly configured password. The backend will save submissions to the spreadsheet and attempt to email results to the candidate.

## Important checks

- Fill in and verify the full 50-question answer key and approved pass threshold before publishing the web app URL. Without those properties the backend rejects submissions.
- Test with a non-sensitive test candidate, confirm scoring/email/record display, and verify an incorrect admin password is rejected.
- Apps Script web apps execute with the deployer's permissions. Limit spreadsheet sharing, protect the Script project, and redeploy after changing the deployed code.
- Do not store an administrator password or hash in the website. Rotate credentials if they have been disclosed.
