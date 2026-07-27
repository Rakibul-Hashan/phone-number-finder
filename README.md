# Airtel Magic Number Finder

A lightweight Chrome extension that scans the public SIM-number choices shown on
the Airtel Bangladesh website, ranks memorable numbers, and highlights the best
matches. It supports both manual scanning and automatic refreshing.

## Features

- Repeated digits such as `7777` and `8888`
- Ascending or descending sequences such as `1234` and `4321`
- Alternating pairs such as `1212` and `7878`
- Custom preferred patterns such as `786`, `420`, or `9999`
- Optional digits/patterns to avoid
- Manual scan of the currently visible numbers
- Automatic clicking of Airtel's icon-only spin button
- Configurable delay and exact shuffle count (for example, 10 or 20)
- Accumulates every unique magic-number match across the full shuffle batch
- Shows which shuffle first produced each saved number
- Search state continues when the extension popup is closed
- Stops after the selected shuffle count or a possible rate-limit/CAPTCHA message

## Install in Chrome

1. Extract the ZIP.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked**.
5. Select the extracted `airtel-magic-number-finder` folder.
6. Open [Airtel Bangladesh](https://www.bd.airtel.com/) and go to the step where
   available SIM numbers are displayed.
7. Open the extension, choose your patterns, then use **Scan visible numbers**
   or **Start automatic shuffling**.

If the Airtel tab was already open before installation, reload that tab once.

## How automatic mode works

Choose a shuffle count, such as `10` or `20`, and click **Start automatic
shuffling**. The extension clicks Airtel's visible spin button, waits for the
new list, scans it, and saves every matching magic number. It repeats this for
the exact number of shuffles you selected. Finding a match does not stop the
batch, so matches from later lists are saved too.

The icon-only MUI spin control is recognized from its SVG artwork, so it does
not need a text label such as Reload or Refresh. The extension never selects a
number, fills personal information, adds anything to a cart, or completes a
purchase.

Use a delay of at least 5 seconds when possible. Very fast repeated refreshes may
trigger Airtel's rate limits. The extension stops if it notices a CAPTCHA,
unusual-traffic warning, or similar message.

The **full-page reload fallback** is off by default. Enable it only if Airtel
changes the page and its Reload button cannot be detected.

## Data and permissions

- Pattern settings are stored in Chrome Sync.
- Search progress and recent results are stored locally in Chrome.
- No data is sent to the developer or any third-party service.
- Access is limited to `bd.airtel.com`.

## Troubleshooting

**The extension says to reload the Airtel tab**

Reload the Airtel page once after installing or updating the extension.

**No numbers were detected**

Continue to Airtel's actual number-selection step first. The scanner only reads
Bangladesh mobile-number text that is currently rendered on the page.

**Automatic mode cannot find the spin button**

Confirm the visible number list and the red-to-purple circular-arrow button are
on screen. Airtel may have changed the icon markup. You may enable the full-page
reload fallback, but only after checking that your current form progress is safe
to reload.

**Airtel changed its website**

The extension avoids generated MUI class names and instead detects phone numbers
and visible control labels. If Airtel changes those labels or renders numbers
inside images/canvas, the selectors may need an update.
