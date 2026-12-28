# Recruitment Backend & Google Ads Setup Notes

These notes were moved out of applicant-facing HTML (`thank-you.html` and `join-group.html`) so internal setup instructions are not shown to job applicants.

## 1. Hardening the Google Apps Script Endpoint (`careers.html`)

Currently, `careers.html` posts applications with `mode: 'no-cors'` (`VERIFY_APPS_SCRIPT_RESPONSE = false`) and sends `folderId` in the JSON payload to remain compatible with the live Apps Script deployment.

To eliminate silent upload failures and stop exposing your Google Drive folder ID in client-side code:

1. In your Apps Script project (**Project Settings → Script Properties**), add:
   - `DRIVE_FOLDER_ID` = `1Dbtie1BIgCgYEP-oujQt8YzFz2I-a4ok`
   - `WA_MALE_URL` = *(your rotated Male duty group invite URL)*
   - `WA_FEMALE_URL` = *(your rotated Female duty group invite URL)*
2. Read `folderId` from `PropertiesService.getScriptProperties().getProperty('DRIVE_FOLDER_ID')` instead of `data.folderId`.
3. Return a JSON response from `doPost(e)` using `ContentService`:
   ```javascript
   function doPost(e) {
     try {
       const props = PropertiesService.getScriptProperties();
       const folderId = props.getProperty('DRIVE_FOLDER_ID');
       const data = JSON.parse(e.postData.contents);
       // ... existing validation, Drive upload, and Sheet append logic ...
       const inviteUrl = data.gender === 'Male'
         ? props.getProperty('WA_MALE_URL')
         : props.getProperty('WA_FEMALE_URL');
       return ContentService
         .createTextOutput(JSON.stringify({ ok: true, inviteUrl }))
         .setMimeType(ContentService.MimeType.JSON);
     } catch (err) {
       return ContentService
         .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
         .setMimeType(ContentService.MimeType.JSON);
     }
   }
   ```
4. Redeploy the Apps Script Web App as a new version (same access setting).
5. In `careers.html`, set `const VERIFY_APPS_SCRIPT_RESPONSE = true;` and remove `folderId` from `payload`.

> Note: Google Apps Script `POST` requests with `Content-Type: text/plain;charset=utf-8` avoid CORS preflight and return `Access-Control-Allow-Origin: *` when using `ContentService`. Test with one real submission after deploying.

## 2. Securing the WhatsApp Duty Group Links

Because this repository is public, the two `chat.whatsapp.com` links in `thank-you.html` and `join-group.html` can be scraped by bots.

Recommended steps:
1. Enable **Group Settings → Approve new participants** on both Male and Female WhatsApp groups so unverified joins require admin approval.
2. Reset both invite links in WhatsApp, store the new links only in Apps Script Properties (`WA_MALE_URL` / `WA_FEMALE_URL`), and pass the returned `inviteUrl` via `sessionStorage` to `thank-you.html`.
3. Remove the hardcoded `WHATSAPP_LINKS` objects from `thank-you.html` and `join-group.html` once Apps Script returns them.

## 3. Google Ads Conversion Tracking Checklist

- **Lead conversion (page load):** Google Ads → Goals → Conversions → Website → Category *Lead* → Page load → URL contains `thank-you.html`.
- **Group Join conversion (click / GA4 import):** Mark the GA4 event `join_whatsapp_group` as a key event in GA4 and import it into Google Ads, **or** add your real Google Ads conversion label (`AW-600056315/<LABEL>`) in `trackJoinClick()` inside `thank-you.html` (and `join-group.html` if still used).
- `thank-you.html` already fires `generate_lead` on load and `join_whatsapp_group` on click. No placeholder labels remain in the HTML.
- Consider redirecting or retiring `join-group.html` if you no longer link to it anywhere, since `thank-you.html` handles both steps.
