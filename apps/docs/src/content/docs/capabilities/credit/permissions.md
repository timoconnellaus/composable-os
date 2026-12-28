---
title: "Credit and gift cards: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `orders:payments` | [`order.useCredit`](/reference/operations/order/#orderusecredit) | `order.useCredit` |
| `orders:refund` | [`order.refundAsCredit`](/reference/operations/order/#orderrefundascredit) | `order.refundAsCredit` |
| `records:write` | [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard), [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard), [`credit.giveForTool`](/reference/operations/credit/#creditgivefortool), [`credit.sweep`](/reference/operations/credit/#creditsweep), [`giftCard.buy`](/reference/operations/giftcard/#giftcardbuy), [`giftCard.add`](/reference/operations/giftcard/#giftcardadd) | `order.applyGiftCard`, `giftCard.add` |
| `records:read` | [`order.toPay`](/reference/operations/order/#ordertopay), [`credit.get`](/reference/operations/credit/#creditget), [`credit.mine`](/reference/operations/credit/#creditmine), [`giftCard.forSale`](/reference/operations/giftcard/#giftcardforsale), [`giftCard.list`](/reference/operations/giftcard/#giftcardlist) |   |
| `orders:discount` | [`credit.give`](/reference/operations/credit/#creditgive), [`credit.takeBack`](/reference/operations/credit/#credittakeback), [`giftCard.resend`](/reference/operations/giftcard/#giftcardresend) | `giftCard.resend` |
| `finance:read` | [`credit.report`](/reference/operations/credit/#creditreport) |   |
