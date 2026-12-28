# Thermal Label Designer (PWA v1.3.1)

An offline-first, plain-HTML/CSS/JavaScript PWA for designing, previewing, saving and printing
thermal / shipping labels. English UI, no build step, no npm, no bundler, no account, no backend,
no printer driver.

Target: static-hosted PWA installable in Microsoft Store (PWABuilder packaging).

## What v1.3 includes

### CSV batch record printing
- **Local CSV import**: a CSV file is parsed entirely in the browser (UTF-8 BOM, quoted fields,
  doubled `""` escapes, embedded commas/newlines, CRLF and lone CR endings). UTF-8 is tried first;
  GBK-encoded CSV exported by Chinese Windows / WPS is detected and decoded automatically. The first
  row is the header row; header names become the available fields. Nothing is uploaded.
- **`{field}` placeholders**: text, QR and barcode content can embed `{HeaderName}` placeholders.
  At render time each placeholder is replaced with the matching CSV cell for that record. Unknown
  placeholders stay visible on the label so a missing column is easy to spot.
- **Record preview table**: imported records are listed in a scrollable panel with column chips
  showing every available `{field}`; up to 50 rows and 6 columns are previewed on screen.
- **Per-record checkboxes**: each row has a checkbox (the header checkbox selects or clears all).
  Print, Export PDF and Export PNG process only checked records; when no row is checked, the
  previous full-record behavior is kept. Selection belongs to the local CSV working session only.
- **Per-record copies**: each row has a Copies input (1–50, default 1). Print, Export PDF and
  Export PNG produce that many labels for the record; the global Copies input multiplies the row
  count for Print/PDF. Export PNG downloads one numbered PNG per produced label.
  Serial elements increment per label slot; date elements render at print time as before.
- **CSV template and sample**: download a blank header template (`ProductName`, `SKU`, `Barcode`,
  `QRLink`, `Price`, `Note`) or a three-record sample CSV. The CSV stores field values only; row
  checkboxes and per-record copies are interface state and are not written to the file.
- Records are working data only: they are not written to the JSON draft or `localStorage` design
  draft, and are cleared together with a New draft.

## What v1.2 includes

### New element types
- **Serial number**: start number, step, digit padding, prefix and suffix. The editor preview shows
  the starting value; in CSV batch output the serial increments for each selected label slot.
- **Date**: current date or an offset number of days, with `YYYY-MM-DD`, `DD/MM/YYYY`,
  `MM/DD/YYYY` and `YYYY年MM月DD日` formats.
- **Text color and background fill** for text, serial and date elements.

### Templates and draft files
- Added shipping parcel, product price label, warehouse shelf and asset tag templates alongside
  the original layout templates.
- Export the current design as a local `.label.json` draft and import it back on another device.
- Draft JSON stays on the user's device; no account, upload or backend is required.

## Earlier v1.1 capabilities retained

### Label size & elements
- **Common label presets**: A6 shipping 100×150 mm, 4×6 in 102×152 mm, address labels, price tags,
  roll labels, name badges, square stickers; custom width / height in mm, margin and DPI (203 / 300).
- **Editable elements**
  - **Text**: content, position (X/Y mm), size (W/H mm), font size, alignment, bold/regular.
  - **QR code**: encodes any text/URL, rendered locally on canvas with the bundled MIT encoder.
  - **Code128 barcode** (new in v1.1): Code set B encoding for printable ASCII (0x20–0x7E),
    weighted modulo-103 checksum, Stop symbol and 10-module quiet zone; optional human-readable text
    under the bars (toggle in the inspector, on by default). Characters outside printable ASCII are
    reported as an on-canvas red error box instead of throwing an exception.
- **Canvas preview**: label scaled to fit the canvas; drag elements to move; select to edit in the inspector.

### Editing workflow (new in v1.1)
- **Align to label**: left, horizontal center, right, top, vertical center, bottom (6 buttons).
- **Layer order**: bring forward / send backward; array order is the draw order (last item on top).
- **Duplicate** an element (offset 2 mm, inserted right after the original); delete retained.
- **Undo / redo**: structured snapshot stack, capped at 50 steps; buttons disable when no action is
  available. Shortcuts: `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` or `Ctrl+Y` redo. History records
  additions, deletions, duplicates, inspector edits, alignment, layer moves, template application and
  new draft; a drag records one snapshot on release only (not per frame).
- **Layout templates**, laid out relative to label size and margin:
  - *Title + Barcode* — top title text, Code128 below.
  - *Title + QR* — title text plus centered QR.
  - *Address block* — three address lines plus a small barcode at the bottom.
  - *Price tag* — product name, price text and QR.
  - *Shipping parcel*, *Product price label*, *Warehouse shelf* and *Asset tag* were added in v1.2.
  Applying a template over existing elements asks for confirmation first.

### Export, print and persistence
- **Export PNG** (new in v1.1): the same high-DPI off-screen canvas used for printing, exported as a
  white-background PNG with no selection box or guides; filename `label-YYYYMMDD-HHMMSS.png`.
- **Print / PDF retained**: high-resolution print canvas at the selected DPI (203 / 300). Use the
  browser print dialog; choose "Save as PDF" to export a PDF, or pick your thermal printer directly.
- **Print copies** (new in v1.1): copies input 1–50 (clamped); each copy renders as its own
  `.print-label` node with `break-after: page`; the last copy has no trailing page break. Labels keep
  their exact physical mm size: `@page { margin: 0 }`, canvas fills the label container at 100%/100%,
  no browser scaling into page margins, no clipping or side whitespace.
- **Local drafts**: save / reload in browser `localStorage` only; nothing is uploaded. Draft key is
  `label-studio-mvp-draft-v1.2`; previous `v1.1` and `v1` drafts are migrated once automatically
  when the new key is empty. Older saved elements missing new fields are filled with defaults on load,
  so legacy drafts keep working without errors. Designs can also be exported and imported as local
  JSON files.
- **Offline cache**: Service Worker cache key `label-studio-mvp-v1.3.1` precaches all app assets and
  falls back to runtime caching; old-version caches are deleted on activate. Works after the first
  load with no network.

## Project structure

```
label-studio-mvp/
├── index.html                          # App shell (English default, Simplified Chinese via language switcher), all v1.3 controls
├── manifest.json                       # PWA manifest (name, version 1.3.1, icons, theme)
├── sw.js                               # Service Worker: versioned offline cache, old-cache cleanup
├── css/styles.css                      # Layout, panel, inspector, alignment/layer tools, print styles
├── js/app.js                           # State, history, canvas rendering, drag, templates, persistence, export
├── js/i18n.js                          # English / Simplified Chinese dictionary and locale persistence
├── vendor/qrcode-generator.js          # MIT-licensed local QR encoder (Kazuhiko Arase)
├── vendor/code128.js                   # Self-contained Code128-B encoder (patterns from JsBarcode, MIT)
├── vendor/LICENSE-qrcode-generator.txt # QR encoder license text
├── vendor/LICENSE-jsbarcode-code128.txt# Code128 pattern-table attribution and MIT license text
├── icons/
│   ├── icon-192.png                    # 192×192 any icon (required by PWABuilder)
│   ├── icon-512.png                     # 512×512 any icon
│   ├── icon-512-maskable.png           # 512×512 maskable adaptive icon
│   ├── icon.svg / icon-maskable.svg    # Vector fallback icons
└── README.md
```

## Run locally

Service Worker only activates on `localhost` or HTTPS. From this folder:

```bash
# Python 3
python3 -m http.server 8090
# or Node
npx serve .
```

Open <http://localhost:8090/index.html>. Opening `index.html` directly via `file://` still renders the
editor, but offline caching and some browser features will be unavailable.

### Test checklist

1. Pick a preset or set width / height / margin / DPI manually.
2. Add a text element; edit its copy, size, position, alignment and weight.
3. Add a QR code; change its encoded URL/text; verify the code redraws on the canvas.
4. Add a Code128 barcode; edit its content; verify bars and the readable caption render on the editor
   canvas, the print/PDF canvas and the PNG export. Enter a non-ASCII character and confirm a red error
   box appears without a script crash.
5. Add Serial and Date elements; verify start/step/padding/prefix/suffix and date format/offset render
   correctly. Change text color and background and confirm both canvas and print preview update.
6. Export the design as JSON, start a new draft, import the JSON file back, and verify size settings
   and every element are restored.
7. Drag elements on the canvas; confirm the inspector values update; release and confirm one undo step
   records the move.
8. Select an element and run the six alignments; verify X/Y match the label edges and centers.
9. Bring forward / send backward; verify the element-list order changes and undo/redo restore it.
10. Undo / redo: exercise the buttons and the keyboard shortcuts (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`,
    `Ctrl+Y`) across add, delete, move, property edit and layer change; confirm buttons grey out at the
    ends of the stacks.
11. Apply each layout template; verify the expected text / QR / barcode elements appear; applying over
    existing elements prompts for confirmation.
12. **Save draft**, reload the page, **Load** — elements and settings return. Load a legacy v1 draft
    (old draft key, missing new fields) and confirm it normalizes without errors.
13. **Export PNG** downloads a `label-YYYYMMDD-HHMMSS.png` file; **Export PDF** and **Print label**
    keep their previous behavior.
14. Set copies to 3 (and to 99 / 0 to check clamping to 50 / 1); open the print preview and confirm
    one label per page, correct mm size, and no trailing break after the last copy.
15. Reload with the network unavailable; confirm the editor still opens from the Service Worker cache.
16. **CSV batch**: Import a CSV with a header row; confirm the record table and `{field}` chips
    appear, the count matches the data, and the editor canvas previews the first record's values.
17. Put `{Name}` and `{SKU}` placeholders in text/QR/barcode content; confirm Print/PDF renders one
    filled label per record and Export PNG downloads one numbered PNG per record. Uncheck one row and
    confirm only the checked records produce labels; set different row Copies values and verify each
    selected record uses its own count; uncheck every row to verify the fallback to all records.
    Clear records and confirm single-label printing/export returns to the previous behavior.

## Licensing & third-party code

- **Application code** (HTML, CSS, `js/app.js`, encoder logic in `vendor/code128.js`) is original plain
  JavaScript written for this project; icons are self-drawn SVGs rasterized locally — no third-party
  images or fonts are bundled.
- `vendor/qrcode-generator.js` — Copyright (c) 2009 Kazuhiko Arase, **MIT License**
  (https://github.com/kazuhikoarase/qrcode-generator). MIT permits commercial use, modification and
  redistribution; the license header in the file must be retained.
- `vendor/code128.js` — the encoding logic (Code set B selection, modulo-103 weighted checksum,
  invalid-character reporting, quiet-zone layout) was written natively for this project. The 107
  module-bit symbol patterns (codes 0–106, including Start B and the Stop symbol) were adapted from
  **JsBarcode v3.11.6**, Copyright (c) 2017 Johan Lindell, **MIT License**
  (https://github.com/lindell/JsBarcode). Attribution and the full MIT license text are kept in
  `vendor/LICENSE-jsbarcode-code128.txt`. No JsBarcode runtime code is imported or executed.
- **License conclusion**: every third-party component here is MIT-licensed and commercially usable.
  This project bundles **no GPL, AGPL, Apache-2.0 patent-grant-restricted, or otherwise commercial-use
  restricted dependency**, and no paid barcode/QR SDK, printer driver or closed-source library.
- "QR Code" is a registered trademark of DENSO WAVE INCORPORATED; the encoder header already carries
  the attribution notice.
- This app does **not** bundle or distribute any printer driver, SDK, or barcode/QR paid library.

## Privacy notes for the Store listing

- No sign-in, no network upload, no analytics, no personal data collection.
- Drafts live only in the browser's local storage on the user's device.
- The packaged PWA runs in a standalone desktop window; it does not access the file system, registry or
  printer queue directly. Printing goes through the browser's standard print pipeline.

## Deploy and package for Microsoft Store

The existing reference guide in the parent folder (`../Microsoft-Store-PWA-打包提交指南.md`) applies
end-to-end; summary for this app:

### 1. Host the static folder on public HTTPS

Upload this folder as-is to GitHub Pages, Netlify Drop, Vercel, or your own HTTPS server. Confirm the
manifest, PNG icons, `sw.js` and vendor scripts all return `200` over HTTPS (the manifest must be served
as `application/manifest+json; charset=utf-8`; icons as `image/png`).

### 2. PWABuilder report

1. Open <https://www.pwabuilder.com>, enter the HTTPS site URL, run the report.
2. Clear any red Action Item. Yellow warnings are optional enhancements.
3. Required checks already covered: manifest `name` / `short_name` / description / `version` /
   `start_url` / `scope` / `display: standalone`, real PNG icons at 192 and 512, registered Service
   Worker with offline caching.

### 3. Partner Center

1. <https://partner.microsoft.com/dashboard> → **Apps and games → New product → MSIX or PWA app**;
   reserve the store name (must match the manifest `name`).
2. Copy **Package ID**, **Publisher ID** (`CN=…`), **Publisher display name** from Product Identity.
3. In PWABuilder → **Package For Stores → Windows → Generate Package**, fill those three values;
   confirm the app name matches the reserved name.
4. Download the package zip. Upload only `*.msixbundle` and `*.classic.appxbundle` to Partner Center; do
   **not** upload the `*.sideload.msix` test package.
5. Listing: English description, 3–6 features, keywords, desktop screenshots (1366×768 or larger),
   square logos; choose free pricing, Windows Desktop device family, complete the age-rating questionnaire.
6. Privacy statement: state that no personal information is collected and drafts are stored locally only.
7. Provide the `runFullTrust` capability explanation: packaged PWA runtime hosts the web app in a
   standalone window; no elevated system operations, no file system or registry access, no personal data.
8. Submit for certification; after approval the app publishes to the selected markets.

### 9. Update rules

- Editing HTML / CSS / JS / icons / SW cache: redeploy to hosting only; no Store repackage needed.
- Changing the manifest (app name, icons, category, manifest fields): repackage with PWABuilder and
  upload a new Store package; keep Package ID and Publisher ID unchanged.

## Possible future extensions (not built in v1.3)

- Other barcode symbologies (EAN-13, UPC, Code39), shapes, lines and local image elements.
- Multi-label sheet layouts, barcode/QR quiet-zone validation, label bleed and crop marks.
