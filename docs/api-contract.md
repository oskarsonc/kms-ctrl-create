# Form API contract

The form endpoints and the form UI both follow this contract.

Both endpoints accept `application/json` and `application/x-www-form-urlencoded`. A form with JS off posts form-encoded data and gets a `303` redirect back to the `Referer` page with `?prijava=ok` or `?prijava=napaka` (newsletter) or `?ideja=ok` or `?ideja=napaka` (ideas), with the matching anchor `#prijava-ok`, `#prijava-napaka`, `#ideja-ok` or `#ideja-napaka`. The page shows the message with that id through CSS `:target`, so the result is visible without JS. A `fetch` with `Accept: application/json` gets JSON.

## Origin header and Astro CSRF protection

Astro checks the Origin before the endpoint reads a form POST. For `application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`, or a missing `Content-Type`, send an `Origin` header that is the same as the request URL origin (scheme, host and port). A missing or different Origin returns this response instead of the endpoint JSON or redirect:

```http
HTTP/1.1 403 Forbidden
Content-Type: text/plain;charset=UTF-8

Cross-site POST form submissions are forbidden
```

The body has no final newline. This is Astro's CSRF protection. It also applies to non-browser clients such as curl and an assistant's HTTP tool. JSON (`application/json`) does not use this form check; it still follows the validation and response rules below.

## POST /api/newsletter

Request fields: `email` (required), `website` (honeypot, must be empty).

| Status | Body |
| --- | --- |
| 200 | `{ "ok": true, "status": "subscribed" \| "already" }` |
| 400 | `{ "ok": false, "error": "invalid_email" }` |
| 429 | `{ "ok": false, "error": "rate_limited" }` |
| 500 | `{ "ok": false, "error": "server" }` |

A filled honeypot returns `200 { "ok": true, "status": "subscribed" }` and stores nothing.

## POST /api/ideas

Request fields: `idea` (required, 10 to 2000 characters), `category` (one of the event categories in `src/data/taxonomy.ts`, optional), `name` (optional), `email` (optional, validated when present), `website` (honeypot).

| Status | Body |
| --- | --- |
| 200 | `{ "ok": true }` |
| 400 | `{ "ok": false, "error": "invalid_idea" \| "invalid_email" \| "invalid_category" }` |
| 429 | `{ "ok": false, "error": "rate_limited" }` |
| 500 | `{ "ok": false, "error": "server" }` |

## Storage

Cloudflare D1 database `kms` with tables `newsletter (email TEXT PRIMARY KEY, created_at TEXT)` and `ideas (id INTEGER PRIMARY KEY, idea TEXT, category TEXT, name TEXT, email TEXT, created_at TEXT)`. Store only these fields. No IP addresses.
