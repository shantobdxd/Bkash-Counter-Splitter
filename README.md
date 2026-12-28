# bKash Counter Splitter

Payments for both counters, Food and Entry, come into a single bKash merchant number.
This project puts those payments into a Google Sheet and lets each counter separate them with one click.

> This is an unofficial project with no connection to bKash. Before using it,
> check bKash's rules (whether automated reading of data from the merchant portal is allowed).

## How it works

```
bKash Merchant Portal  ->  Tampermonkey script  ->  Google Sheet  ->  Button page (Food / Entry)
```

1. The script presses the portal's **Refresh Data** button and reads new **Payment** rows. It skips settlements.
2. Each payment is added to the Google Sheet as `Pending`.
3. The counter staff press **Food** or **Entry** on the button page.
4. The `Food`, `Entry` and `Summary` sheets calculate the totals automatically.
5. The top of the button page shows today's Food, Entry and Pending totals.

## What you need

- A bKash Merchant Portal login
- A computer (kept on while the shop is open) with the Chrome or Brave browser
- The [Tampermonkey](https://www.tampermonkey.net/) extension
- A Google account
- Any phone or computer with internet for the counter

## Files

| File | Purpose |
|---|---|
| `Code.gs` | Google Apps Script: the Sheet and the button page |
| `bkash-portal.user.js` | Tampermonkey script |

## Setup

### 1. Google Sheet and Apps Script

1. Open a new Google Sheet.
2. Go to **Extensions -> Apps Script**.
3. Delete whatever is there and paste in all the code from `Code.gs`.
4. Change the two codes at the top (they must be different from each other):
   ```js
   const SECRET = '...';  // for the Tampermonkey script
   const STAFF  = '...';  // for the counter staff
   ```
   Use long codes that are hard to guess, made only of English letters and numbers.
5. Click **Save**.
6. Select `setup` from the function list, click **Run** and grant permission.
   If you see "Google hasn't verified this app", click **Advanced -> Go to ... -> Allow**.

### 2. Deploy the web app

1. **Deploy -> New deployment -> Web app**
2. **Execute as:** Me
3. **Who has access:** Anyone
4. Click **Deploy** and copy the URL that ends in `/exec`.

### 3. Tampermonkey

1. Install Tampermonkey.
2. On the browser's extensions page, open Tampermonkey's **Details** and turn on **Allow User Scripts**
   (if that option isn't there, turn on **Developer mode**).
3. Tampermonkey -> **Create a new script** -> paste in `bkash-portal.user.js`.
4. Change these:
   ```js
   const URL_   = '...';  // web app URL
   const SECRET = '...';  // the SECRET from Code.gs
   ```
5. Press **Ctrl+S**, then reload the portal's **Dashboard**. If asked for permission, choose **Always allow**.

### 4. Counter phone

1. Open this in the browser: `WEB_APP_URL?key=STAFF_CODE`
2. Use **Add to Home screen** to keep it handy.

### 5. Test

1. Make a payment of 10 taka.
2. Look for **Sync OK** (green) at the bottom of the portal page.
3. When the payment appears on the button page, press **Food**.
4. Check that the amount has been added in the `Food` and `Summary` sheets.

## Daily use

- Log in to the portal and keep the Dashboard open in a separate window. Do not minimize it.
- Turn off sleep mode on the computer.
- Match the **last 3 digits** of the customer's number **and the amount** before pressing a button.
- If you make a mistake, tick the correct box in the `All` sheet. If you untick it, the payment returns to the button page.
- At the end of the day, check the Sheet against the portal's total.

## Settings

The refresh interval is set in `bkash-portal.user.js`:

```js
const EVERY = 30000;   // in milliseconds, 30000 = 30 seconds
```

If you set it to more than 1 minute, the button page may show a "no data coming in" warning when nothing is wrong.

Every time you change `Code.gs`: **Deploy -> Manage deployments -> Edit -> New version -> Deploy**.

## Troubleshooting

| What you see | What to do |
|---|---|
| `Refresh Data button not found` | Check that you are logged in and the Dashboard is open |
| `Sheet 200: denied` | Make `SECRET` match in both places, then deploy a new version |
| `doPost` not found | Deploy a new version and check that access is set to "Anyone" |
| Sync OK, but payments don't appear | The portal's table design may have changed; check `readRows()` |
| `denied` on the button page | Check that the `key` in the URL matches the `STAFF` code |
| "No data coming from the portal" | Check the computer, internet and portal login |

## Limitations

- If the computer is off or the portal is logged out, payments will not reach the Sheet.
- The script reads only what is visible in the table. If it is stopped for a long time, some payments may be missed.
- The script does not pick up payments made before it was first started.
- If the design of the bKash portal changes, the script may need to be updated.

## Security

- **Never upload** your real `SECRET`, `STAFF` code or web app URL to GitHub.
- Do not upload screenshots that show the merchant number, customer numbers or TrxIDs.
- Do not store your bKash PIN, password or OTP in the script.
- Give the link containing the `STAFF` code only to counter staff. Change the code if someone leaves the job.
- Share the Google Sheet only with people who need it.
