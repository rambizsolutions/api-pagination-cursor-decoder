# Pagination Cursor Decoder

Paste a cursor or next-page token and the tool auto-detects whether it is JSON,
base64, or base64url, decodes it into readable fields (offset, timestamp, last_id,
sort key, and so on), and explains what the API is likely paginating on. You can
then edit the decoded JSON and re-encode it in the original encoding to hand-craft
a request that jumps pages.

## What it does

- **Auto-detects** the token format: plain JSON, standard base64, or base64url.
- **Decodes** the payload and flattens nested objects into a field table with a
  short meaning for common pagination keys (`offset`, `page`, `ts`, `last_id`,
  `sort_key`, `after`, `before`, ...).
- **Explains the likely strategy**: offset/page pagination vs. keyset (cursor)
  pagination, plus notes on timestamps and sort fields.
- **Re-encodes** an edited JSON payload back into a cursor, using the same
  alphabet the original token used.

Everything runs locally in the browser. No network requests, no build step.

## Files

- `index.html` — page structure.
- `assets/styles.css` — styling.
- `assets/logic.js` — pure detection/decode/encode functions; exported for Node
  and attached to `window.PaginationCursorLogic` for the browser.
- `assets/app.js` — DOM wiring only; all arithmetic lives in `logic.js`.
- `tests/logic.test.js` — Node test suite using only `assert`.
- `README.md` — this file.

## How to run

Open `index.html` directly from the file system in any modern browser. No server
is required and it works offline.

## How to test

```
node tests/logic.test.js
```

Expected output:

```
ok - 24 checks passed
```

The suite exits non-zero on any failure.

## Limits

- Detection is heuristic. A token that is valid in both base64 alphabets and
  contains no `-` or `_` is reported as standard base64; if the API actually used
  base64url, the decoded bytes are identical, so the payload is still correct.
- Only JSON payloads are decoded. Encrypted, signed, or binary cursors are
  reported as unknown.
- Timestamps are shown as raw numbers; the tool does not convert them to dates.
- The strategy explanation is a best guess from field names, not a guarantee of
  how any specific API behaves.
- Re-encoding preserves the original alphabet but not any signature or checksum
  the server may have attached.
