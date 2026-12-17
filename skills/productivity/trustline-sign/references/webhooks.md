# Webhooks

`tl_create {op:"hook_add", args:{url, events?}}` returns `{id, secret}` (secret shown once). Events default to all:
`envelope.sent`, `signer.viewed`, `signer.signed`, `signer.redirect_shown`, `signer.redirect_followed`, `envelope.completed`, `envelope.declined`, `envelope.voided`, ...

Each POST carries:

- `trustline-signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>`: reject if invalid or older than 5 minutes.
- `trustline-event-id`: deduplicate on it; retries reuse the same id.

Retries back off (30s, 2m, 10m, 1h, 6h, 24h) until a 2xx. Body: `{id, type, created, envelope:{id,status}, data}`.

Test an endpoint: `tl_send {op:"hook_test", args:{id}}` (REST `POST /api/v1/webhooks/:id/test`) posts a signed `ping` now and returns the HTTP status.
