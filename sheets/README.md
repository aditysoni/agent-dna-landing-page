# Form submissions → Google Sheet

The Get a demo and Contact forms (`demo.js`), the Security Health Check (`healthcheck.js`) and the vulnerability report
form (`vuln.js`) send each submission to a Google Sheet, one tab per form. The sending code and the URL are in `site.js`.
This folder is setup only. Don't upload it to the server.

## Setup (once, about 5 minutes)

1. Open the sheet: https://docs.google.com/spreadsheets/d/1SrXvpP9Xt6zgS4LVpLOKmGj7GDivKg6F44mwwStU7rY/edit
2. **Extensions → Apps Script**. Replace the code with `Code.gs` and save. It already includes the older
   email sign-up handler (Registrations tab), so that keeps working.
3. **Deploy → New deployment** → gear icon → **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Deploy, and allow the permissions it asks for.
4. Copy the **Web app URL** (`https://script.google.com/macros/s/…/exec`).
5. Paste it into `SHEET_URL` at the top of `site.js`, then upload `site.js` to the server.

The tabs `demo`, `contact`, `health-check` and `vulnerability` are created with a header row on the first submission.
To get an Excel file: **File → Download → Microsoft Excel (.xlsx)**.

A `health-check` row is added when a visitor asks for the report by email, not when they only see their overall risk. It holds
their name and email (the company, size, agent count and message columns stay blank: the form no longer asks for them),
the overall risk, the rating of each control area, the gaps found and the ten answers. "Request an in-depth analysis" on
the result adds a row to `contact`, with the topic *In-depth analysis*.

## Changing Code.gs later

Add new columns at the **end** of a form's list. A tab that already has rows gets the new titles on the next submission.

Edit it in Apps Script, then **Deploy → Manage deployments → edit (pencil) → Version: New version → Deploy**.
This keeps the same URL. A *New deployment* gives a new URL, which would then have to go into `site.js`.

## Notes

- The URL is public, as any form endpoint on a static site is. Anyone who finds it can add rows, so look out for spam.
- The browser can't read the script's reply (no-cors). The form shows an error only when the request fails to send.
  If rows stop appearing, check **Executions** in Apps Script.
- "You do not have permission to access the requested document" in Executions means the deployment can't open the
  sheet: set **Execute as: Me** (the sheet owner), run `testForm` once to authorize, then deploy a **New version**.
