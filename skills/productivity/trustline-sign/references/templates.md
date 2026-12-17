# Templates

- Save: `tl_create {op:"tpl_save", args:{id: envelopeId, name, roles?:["Client","Walker"]}}` keeps the document, fields, signer roles and invoice link (not the people). One role per signer, in signer order.
- List: `tl_read {op:"tpls"}` returns `[{id, name, roles}]`.
- Send: `tl_create {op:"tpl_send", args:{template, signers:[{role, name, email}], send?:true}}`. It goes straight to the signers; pass `approval:true` if the user wants a person to approve it first.
