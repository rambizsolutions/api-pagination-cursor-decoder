(function (root) {
  "use strict";

  // ---- base64 helpers (pure, no DOM, no Buffer) ----
  var B64_STD = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  var B64_URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  function base64ToBytes(str, alphabet) {
    var clean = str.replace(/=+$/, "");
    var out = [];
    var buffer = 0;
    var bits = 0;
    for (var i = 0; i < clean.length; i++) {
      var idx = alphabet.indexOf(clean.charAt(i));
      if (idx === -1) return null;
      buffer = (buffer << 6) | idx;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        out.push((buffer >> bits) & 0xff);
      }
    }
    return out;
  }

  function bytesToBase64(bytes, alphabet) {
    var out = "";
    var buffer = 0;
    var bits = 0;
    for (var i = 0; i < bytes.length; i++) {
      buffer = (buffer << 8) | (bytes[i] & 0xff);
      bits += 8;
      while (bits >= 6) {
        bits -= 6;
        out += alphabet.charAt((buffer >> bits) & 0x3f);
      }
    }
    if (bits > 0) {
      out += alphabet.charAt((buffer << (6 - bits)) & 0x3f);
    }
    return out;
  }

  function bytesToUtf8(bytes) {
    var out = "";
    var i = 0;
    while (i < bytes.length) {
      var b = bytes[i++];
      if (b < 0x80) {
        out += String.fromCharCode(b);
      } else if (b >= 0xc0 && b < 0xe0) {
        out += String.fromCharCode(((b & 0x1f) << 6) | (bytes[i++] & 0x3f));
      } else if (b >= 0xe0 && b < 0xf0) {
        out += String.fromCharCode(((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
      } else if (b >= 0xf0) {
        var cp = ((b & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
        cp -= 0x10000;
        out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
      } else {
        return null;
      }
    }
    return out;
  }

  function utf8ToBytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
        var c2 = str.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return out;
  }

  // ---- detection ----
  // Returns { kind, alphabet, payload } where kind is 'json' | 'base64' | 'base64url'.
  // Detection order: valid JSON first, then base64url (if it contains - or _ or is
  // URL-safe-only), then base64. A token that is valid in both alphabets is treated
  // as base64url only when it actually contains a URL-safe-only character; otherwise
  // it is reported as base64 (the more common default).
  function detect(input) {
    var text = String(input == null ? "" : input).trim();
    if (text === "") return { kind: "empty", alphabet: null, payload: null };

    // JSON?
    if (text.charAt(0) === "{" || text.charAt(0) === "[") {
      try {
        var parsed = JSON.parse(text);
        return { kind: "json", alphabet: null, payload: parsed };
      } catch (e) {
        // fall through to base64 attempts
      }
    }

    var hasUrlOnly = /[-_]/.test(text);
    var hasStdOnly = /[+/]/.test(text);
    var looksB64 = /^[A-Za-z0-9+/=_-]+$/.test(text) && text.length >= 2;

    if (looksB64 && !hasStdOnly) {
      var urlBytes = base64ToBytes(text, B64_URL);
      if (urlBytes) {
        var urlText = bytesToUtf8(urlBytes);
        if (urlText !== null) {
          var urlJson = tryJson(urlText);
          if (urlJson !== undefined) {
            return { kind: hasUrlOnly ? "base64url" : "base64", alphabet: hasUrlOnly ? "url" : "std", payload: urlJson };
          }
        }
      }
    }

    if (looksB64 && !hasUrlOnly) {
      var stdBytes = base64ToBytes(text, B64_STD);
      if (stdBytes) {
        var stdText = bytesToUtf8(stdBytes);
        if (stdText !== null) {
          var stdJson = tryJson(stdText);
          if (stdJson !== undefined) {
            return { kind: "base64", alphabet: "std", payload: stdJson };
          }
        }
      }
    }

    return { kind: "unknown", alphabet: null, payload: null };
  }

  function tryJson(text) {
    try {
      return JSON.parse(text);
    } catch (e) {
      return undefined;
    }
  }

  // ---- field interpretation ----
  var FIELD_MEANINGS = {
    offset: "Numeric offset: number of records to skip (offset pagination).",
    page: "Page number (page-based pagination).",
    limit: "Page size requested.",
    per_page: "Page size requested.",
    page_size: "Page size requested.",
    ts: "Unix timestamp (seconds) marking the boundary record.",
    timestamp: "Timestamp marking the boundary record.",
    created_at: "Creation timestamp of the boundary record.",
    updated_at: "Update timestamp of the boundary record.",
    last_id: "ID of the last record seen (keyset pagination).",
    after: "Cursor pointing after this record.",
    before: "Cursor pointing before this record.",
    cursor: "Opaque cursor value.",
    sort: "Sort field or direction.",
    sort_key: "Sort key of the boundary record (keyset pagination).",
    order: "Sort direction.",
    direction: "Sort direction.",
    id: "Record identifier.",
    next: "Pointer to the next page.",
    prev: "Pointer to the previous page.",
    total: "Total record count (informational)."
  };

  function describeField(key, value) {
    var k = String(key).toLowerCase();
    if (FIELD_MEANINGS[k]) return FIELD_MEANINGS[k];
    if (/ts$|_at$|time$/.test(k) && typeof value === "number") {
      return "Looks like a timestamp.";
    }
    if (/id$/.test(k)) return "Looks like an identifier.";
    return "";
  }

  function flattenFields(payload, prefix) {
    var rows = [];
    var p = prefix || "";
    if (payload === null || typeof payload !== "object") {
      rows.push({ key: p || "(value)", value: payload, meaning: "" });
      return rows;
    }
    if (Array.isArray(payload)) {
      rows.push({ key: p || "(array)", value: "[" + payload.length + " items]", meaning: "" });
      return rows;
    }
    Object.keys(payload).forEach(function (key) {
      var val = payload[key];
      var full = p ? p + "." + key : key;
      if (val !== null && typeof val === "object") {
        rows = rows.concat(flattenFields(val, full));
      } else {
        rows.push({ key: full, value: val, meaning: describeField(key, val) });
      }
    });
    return rows;
  }

  // ---- strategy explanation ----
  function explainStrategy(payload) {
    if (payload === null || typeof payload !== "object") {
      return "The payload is not an object, so no pagination strategy can be inferred.";
    }
    var keys = Object.keys(payload).map(function (k) { return k.toLowerCase(); });
    var has = function (name) { return keys.indexOf(name) !== -1; };
    var parts = [];

    if (has("offset") || has("page")) {
      parts.push("Offset/page pagination: the API skips a fixed number of records, so deep pages get slower and rows can shift when data changes.");
    }
    if (has("last_id") || has("after") || has("before") || has("sort_key")) {
      parts.push("Keyset (cursor) pagination: the API seeks from a boundary record using an ID or sort key, which stays stable under inserts.");
    }
    if (has("ts") || has("timestamp") || has("created_at") || has("updated_at")) {
      parts.push("A timestamp is present, so the boundary is likely time-based; watch for ties when many records share the same second.");
    }
    if (has("sort") || has("order") || has("direction")) {
      parts.push("A sort field/direction is encoded, so the cursor is only valid for that ordering.");
    }
    if (parts.length === 0) {
      parts.push("No common pagination fields were found; the cursor may be opaque or encrypted.");
    }
    return parts.join(" ");
  }

  // ---- encode ----
  // Re-encode a payload object using the given alphabet ('std' | 'url').
  function encode(payload, alphabet) {
    var json = JSON.stringify(payload);
    var bytes = utf8ToBytes(json);
    var table = alphabet === "url" ? B64_URL : B64_STD;
    return bytesToBase64(bytes, table);
  }

  // ---- top-level decode ----
  function decode(input) {
    var det = detect(input);
    if (det.kind === "empty") {
      return { ok: false, error: "Paste a cursor or token first." };
    }
    if (det.kind === "unknown") {
      return { ok: false, error: "Could not detect JSON, base64, or base64url in this token." };
    }
    var fields = flattenFields(det.payload, "");
    return {
      ok: true,
      kind: det.kind,
      alphabet: det.alphabet,
      payload: det.payload,
      fields: fields,
      strategy: explainStrategy(det.payload),
      raw: JSON.stringify(det.payload, null, 2)
    };
  }

  var api = {
    detect: detect,
    decode: decode,
    encode: encode,
    explainStrategy: explainStrategy,
    flattenFields: flattenFields,
    describeField: describeField
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PaginationCursorLogic = api;
  }
})(typeof window !== "undefined" ? window : null);
