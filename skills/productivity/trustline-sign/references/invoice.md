# Invoice link after signing

Trustline never collects money. To get paid, link the signer to the sender's own invoice.

`redirect: "https://..."` or `redirect: {url, label?}` on `create`, `tpl_send`, or `update` while draft (`redirect: null` removes it).

- `url`: a public `https://` URL (their Stripe invoice, QuickBooks, Square, ...). Anything else is `bad_request`.
- `label`: button text, up to 40 characters, default "Pay invoice".
- After signing, the completed screen shows the button; it opens in a new tab and the signed PDF stays on screen. Nothing redirects automatically.
- The audit trail records `signer.redirect_shown` and, if clicked, `signer.redirect_followed`; the certificate lists both. It cannot tell you whether they paid.
- Needs the Team or Operator plan (`account` returns `redirect: true`); otherwise `plan_limit`. Ask the human to upgrade in Settings.
