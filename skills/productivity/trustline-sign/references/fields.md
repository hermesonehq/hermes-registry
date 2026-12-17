# Fields on an uploaded PDF

`fields: [{kind, signer, page, x, y, w, h, required?, label?}]`

- `kind`: `signature` | `initials` | `date` (auto-filled at signing) | `text` | `checkbox`
- `signer`: 0-based index into `signers`. Every signer needs at least one `signature`.
- `page`: 0-based. `x, y, w, h`: fractions of the page (0..1), origin top-left. The box must fit inside the page.
- Typical sizes: signature `w:0.28,h:0.05`; date `w:0.16,h:0.028`; checkbox `w:0.026,h:0.02`.
- Put a signature box just above the signature line: `y = lineY - h`.
- Suggestions: `upload {pdf|images:[base64 jpg/png pages]}` -> `{doc, p:[{k,p,b:[x,y,w,h],s,c,a?}], needs_review}` (k kind, s signer, c confidence 0..1, a:1 already signed). c<0.5 is dropped unless `maybe:true`. Then `create {doc, fields}`. Check items counted in `needs_review` (c<0.8 or already signed) with the user.
- Omit `fields` on a `pdf` create to use the same suggestions with c>=0.5 directly.
- Signing order: `signers[i].order` (1 = first). Equal numbers sign in parallel. Default is the array order.
