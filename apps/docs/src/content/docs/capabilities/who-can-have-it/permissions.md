---
title: "Who can have it: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`proof.kinds`](/reference/operations/proof/#proofkinds), [`me.proof.list`](/reference/operations/me/#meprooflist), [`person.postcode.get`](/reference/operations/person/#personpostcodeget), [`me.postcode.get`](/reference/operations/me/#mepostcodeget), [`person.whoFits`](/reference/operations/person/#personwhofits), [`discount.onSale`](/reference/operations/discount/#discountonsale) | `me.proof.list`, `person.postcode.get`, `me.postcode.get` |
| `settings:manage` | [`proof.kind.save`](/reference/operations/proof/#proofkindsave), [`proof.kind.setOpen`](/reference/operations/proof/#proofkindsetopen) |   |
| `proof:check` | [`proof.toCheck`](/reference/operations/proof/#prooftocheck), [`proof.ofPerson`](/reference/operations/proof/#proofofperson), [`proof.decide`](/reference/operations/proof/#proofdecide), [`proof.give`](/reference/operations/proof/#proofgive), [`proof.end`](/reference/operations/proof/#proofend) | `proof.toCheck`, `proof.ofPerson`, `proof.decide`, `proof.give`, `proof.end` |
| `records:write` | [`me.proof.send`](/reference/operations/me/#meproofsend), [`person.postcode.set`](/reference/operations/person/#personpostcodeset), [`me.postcode.set`](/reference/operations/me/#mepostcodeset) | `me.proof.send`, `person.postcode.set`, `me.postcode.set` |
