# SIM Magic Number Finder — Airtel, GP, Banglalink & Robi

A lightweight Chrome extension that scans the public SIM-number choices shown on
the Airtel Bangladesh, Grameenphone, Banglalink, and Robi websites, ranks
memorable numbers, and highlights the best matches. It supports both manual
scanning and automatic refreshing.

## Features

- Repeated digits such as `7777` and `8888`
- Ascending or descending sequences such as `1234` and `4321`
- Alternating pairs such as `1212` and `7878`
- Custom preferred patterns such as `786`, `420`, or `9999`
- Optional digits/patterns to avoid
- Manual scan of the currently visible numbers
- Automatic clicking of Airtel's icon-only spin button
- Automatic clicking of GP's **Get new numbers** rotate control
- Automatic clicking of Banglalink's **Load More Number** control
- Automatic clicking of Robi's icon-only refresh beside
  **Or, pick one from these**
- Configurable delay and exact shuffle count (for example, 10 or 20)
- Accumulates every unique magic-number match across the full shuffle batch
- Keeps separate Airtel, GP, Banglalink, and Robi lists in local extension storage
- Saved lists survive popup closing, SIM-page reloads, browser restarts, and new batches
- Exports the current operator or all operators as `.txt` or Excel-friendly `.csv`
- Shows which shuffle first produced each saved number
- Search state continues when the extension popup is closed
- Stops after the selected shuffle count or a possible rate-limit/CAPTCHA message

## Install in Chrome

1. Extract the ZIP.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked**.
5. Select the extracted extension folder.
6. Open [Airtel Bangladesh](https://www.bd.airtel.com/) or
   [Grameenphone](https://www.grameenphone.com/shop/devices/sim/buynow/215),
   [Banglalink](https://banglalink.net/order-new-sim), or
   [Robi](https://www.robi.com.bd/en/sim-services?requestType=NEW), and go to
   the step where available SIM numbers are displayed. On GP, select your
   district first.
7. Open the extension, choose your patterns, then use **Scan visible numbers**
   or **Start automatic shuffling**.

If the Airtel tab was already open before installation, reload that tab once.

## How automatic mode works

Choose a shuffle count, such as `10` or `20`, and click **Start automatic
shuffling**. The extension clicks the current operator's visible shuffle
control, waits for the new list, scans it, and saves every matching magic
number. It repeats this for
the exact number of shuffles you selected. Finding a match does not stop the
batch, so matches from later lists are saved too.

Starting a new batch no longer clears earlier matches. The extension merges new
unique matches into the current operator's saved list. Use **Clear** to remove
only the active operator's list.

## Saving and exporting lists

Saved matches are stored locally on the device by Chrome and remain available
after closing the popup, reloading the operator page, or restarting Chrome.
They are separated into Airtel, Grameenphone, Banglalink, and Robi lists.

In **Saved magic numbers**, choose **Current operator** or **All operators**,
then select **Export TXT** or **Export CSV**. TXT is easy to read or copy. CSV
includes the operator, raw and formatted number, score, matched patterns,
shuffle history, and seen count, and opens cleanly in Excel or Google Sheets.

Airtel's icon-only MUI spin control is recognized from its SVG artwork. GP's
rotate control is recognized by its **Get new numbers** label and SVG container.
Banglalink is recognized by **Load More Number**; because that page can append
numbers, only newly appeared choices are counted in each round. Robi's refresh
control is resolved beside **Or, pick one from these**, with a shared icon
signature fallback. The extension never selects a number, fills personal
information, adds anything to a cart, or completes a purchase.

Automatic pattern detection ignores the fixed three-digit operator prefix
(`01X`), preventing a shared prefix from incorrectly making every number look
special. Custom preferred and avoided patterns can still match the full number.

Use a delay of at least 5 seconds when possible. Very fast repeated refreshes may
trigger Airtel's rate limits. The extension stops if it notices a CAPTCHA,
unusual-traffic warning, or similar message.

The **full-page reload fallback** is off by default. Enable it only if Airtel
changes the page and its Reload button cannot be detected.

## Data and permissions

- Pattern settings are stored in Chrome Sync.
- Search progress and permanent operator-separated result lists are stored
  locally in Chrome.
- No data is sent to the developer or any third-party service.
- Access is limited to the Airtel, Grameenphone, Banglalink, and Robi websites.

## Troubleshooting

**The extension says to reload the Airtel tab**

Reload the supported operator page once after installing or updating the
extension.

**No numbers were detected**

Continue to Airtel's actual number-selection step first. The scanner only reads
Bangladesh mobile-number text that is currently rendered on the page.

**Automatic mode cannot find the spin button**

On Airtel, confirm the visible number list and the red-to-purple circular-arrow
button are on screen. On GP, select a district and confirm that **Get new
numbers** is visible. On Banglalink, confirm **Load More Number** is visible.
On Robi, confirm the suggested four-number list and its circular refresh icon
are visible. You may enable the full-page reload fallback, but only after
checking that your current form progress is safe to reload.

**An operator changed its website**

The extension avoids generated framework class names and instead detects phone
numbers, stable SVG details, visible control labels, and local section context.
If an operator changes those elements or renders numbers inside images/canvas,
the selectors may need an update.
