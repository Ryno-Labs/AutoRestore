# Auto Restore by Seek&Scale — Pilot Build

A working dealership service quote-routing pilot designed for **GitHub Pages + Google Apps Script + Google Sheets**.

Optional: add a free Supabase project for **private VIN/damage-photo storage**. The rest of the app still runs through Apps Script and Google Sheets.

## Working flow

### Customer / advisor
1. Dealer location comes from the QR/link.
2. User chooses the repair category.
3. Google Sheet routing determines the recon company.
4. User chooses Customer or Service Advisor.
5. Required: year, make, model, VIN plate photo, full damage photo, close-up photo.
6. Advisor adds advisor name, customer first name, optional RO #, and quote-return text/email.
7. Customer adds first name and mobile.
8. Request saves to the Requests sheet.
9. Assigned vendor receives an automatic email notification with a link to its quote inbox.

### Vendor
- PIN-protected quote inbox.
- Open / Quoted / Resolved.
- Open request to see vehicle, customer/advisor reference, RO, contact, and photos.
- Enter price + availability + optional note.
- Email return is automatic through Apps Script.
- Text return opens the vendor's native Messages app with the quote prefilled; vendor taps Send.

## Why Supabase is optional

Without Supabase, the pilot saves photos to Google Drive and makes each photo link-viewable so the GitHub Pages inbox can display it. Use test/non-sensitive data in that mode.

With Supabase configured, the same code saves photos into a **private** Supabase Storage bucket. Apps Script keeps the server-side key and only produces one-hour signed image URLs when an authenticated vendor opens a request.

## Automatic SMS limitation

Neither Google Apps Script nor Supabase is a general outbound SMS provider. Fully automatic vendor/customer texting still requires a messaging provider such as Twilio. For this pilot:

- Vendor notification: automatic email.
- Advisor/customer email quote: automatic email.
- Advisor/customer text quote: native SMS composer opens with the quote prefilled.

That is enough to test the workflow and speed-to-lead behavior before adding a paid messaging dependency.
