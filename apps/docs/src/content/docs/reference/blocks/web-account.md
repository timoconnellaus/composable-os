---
title: "web-account"
description: "My account (stage 48), for the web: the signed-in customer's own area, one page of sections."
editUrl: false
---

My account (stage 48), for the web: the signed-in customer's own area, one page of sections. The base sections come with it: Calendar (everything booked, with `calendar` given) and Phone calendar (its link for a calendar app, with `hostUrl` given too), Orders, credit (only for someone who has some, or where there are gift cards), warnings (only for someone given one), Bring a friend (only where their plan lets them), Agreements, Photos and emergencies (where the business asks), Family, Payment method (only for someone who pays a subscription), Your details, Contact preferences (stage 30) and Sign-in and devices. The packs' sections are passed in `sections`, each the pack's own block, and take their place by `order` (a pack's come first). It decides nothing: which sections this customer has, in what order, and whether Payment method shows is the host's answer (me.portal, ADR 0710); what each section shows is the host's answer to the section's own call. `cos add web-account` copies the packs' section blocks and writes `../account-sections.gen.ts`, which names them; the page passes them through `usePackSections`: import { ACCOUNT_SECTIONS } from "../blocks/account-sections.gen.ts"; const react = { useQuery, useMutation, useState, useEffect }; // at module level: made once const sections = usePackSections(ACCOUNT_SECTIONS, react, api, returnUrl); &lt;MyAccount account={account} agreements={agreements} sections={sections} … /&gt; so the page names no pack. "Needs your attention" sits at the top (me.attention, ADR 0711), each item leading to the section that deals with it (money owed on an order: the order's row in Orders, which pays it with order.checkout). A base section the host lists that this copy draws nothing for (added to the platform later) is left out (`portalSections`' `base`). Changing the sign-in address (under Your details) and Delete my account need a recent sign-in: when the host asks for one, they sign the customer in again in place through `signIn` and carry on (ADR 0712).

<img class="cos-screen" src="/screens/web-account.png" alt="web-account, drawn with dummy data" width="1024" height="11931" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | web |
| Pack | the base layer |
| Add it | `cos add web-account` |
| Files | `account.tsx`, `LICENSE` |
| Depends on | [web-account-attention](/reference/blocks/web-account-attention/), [web-account-care](/reference/blocks/web-account-care/), [web-account-changes](/reference/blocks/web-account-changes/), [web-account-contact](/reference/blocks/web-account-contact/), [web-account-credit](/reference/blocks/web-account-credit/), [web-account-delete](/reference/blocks/web-account-delete/), [web-account-details](/reference/blocks/web-account-details/), [web-account-devices](/reference/blocks/web-account-devices/), [web-account-family](/reference/blocks/web-account-family/), [web-account-orders](/reference/blocks/web-account-orders/), [web-account-payment](/reference/blocks/web-account-payment/), [web-account-warnings](/reference/blocks/web-account-warnings/), [web-calendar](/reference/blocks/web-calendar/), [web-guests](/reference/blocks/web-guests/), [web-my-agreements](/reference/blocks/web-my-agreements/), [web-pay](/reference/blocks/web-pay/), [web-perks](/reference/blocks/web-perks/) |
| Packages | `@composable-os/client` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`me.portal`](/reference/operations/me/#meportal)
- [`me.attention`](/reference/operations/me/#meattention)
- [`me.email.change`](/reference/operations/me/#meemailchange)
- [`me.email.confirm`](/reference/operations/me/#meemailconfirm)
- [`me.deleteAccount`](/reference/operations/me/#medeleteaccount)
- [`me.get`](/reference/operations/me/#meget)
- [`me.update`](/reference/operations/me/#meupdate)
- [`me.sessions.list`](/reference/operations/me/#mesessionslist)
- [`me.sessions.revoke`](/reference/operations/me/#mesessionsrevoke)
- [`me.contact.choices`](/reference/operations/me/#mecontactchoices)
- [`me.contact.setChoices`](/reference/operations/me/#mecontactsetchoices)
- [`me.care.view`](/reference/operations/me/#mecareview)
- [`me.care.update`](/reference/operations/me/#mecareupdate)
- [`me.family`](/reference/operations/me/#mefamily)
- [`me.family.view`](/reference/operations/me/#mefamilyview)
- [`me.family.add`](/reference/operations/me/#mefamilyadd)
- [`me.family.remove`](/reference/operations/me/#mefamilyremove)
- [`me.family.signIn`](/reference/operations/me/#mefamilysignin)
- [`me.family.statement`](/reference/operations/me/#mefamilystatement)
- [`me.family.sign`](/reference/operations/me/#mefamilysign)
- [`me.family.askToSign`](/reference/operations/me/#mefamilyasktosign)
- [`me.family.keepParent`](/reference/operations/me/#mefamilykeepparent)
- [`me.family.tooOldOptions`](/reference/operations/me/#mefamilytoooldoptions)
- [`me.family.tooOldAnswer`](/reference/operations/me/#mefamilytoooldanswer)
- [`my.list`](/reference/operations/my/#mylist)
- [`subscription.list`](/reference/operations/subscription/#subscriptionlist)
- [`subscription.portal`](/reference/operations/subscription/#subscriptionportal)
- [`order.checkout`](/reference/operations/order/#ordercheckout)
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.list`](/reference/operations/me/#meagreementslist)
- [`me.agreements.get`](/reference/operations/me/#meagreementsget)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.calendar`](/reference/operations/me/#mecalendar)
- [`me.calendarFeed.status`](/reference/operations/me/#mecalendarfeedstatus)
- [`me.calendarFeed.rotate`](/reference/operations/me/#mecalendarfeedrotate)
- [`me.calendarFeed.revoke`](/reference/operations/me/#mecalendarfeedrevoke)
- [`me.warnings`](/reference/operations/me/#mewarnings)
- [`me.warning.answer`](/reference/operations/me/#mewarninganswer)
- [`credit.mine`](/reference/operations/credit/#creditmine)
- [`giftCard.add`](/reference/operations/giftcard/#giftcardadd)
- [`order.toPay`](/reference/operations/order/#ordertopay)
- [`order.applyGiftCard`](/reference/operations/order/#orderapplygiftcard)
- [`order.removeGiftCard`](/reference/operations/order/#orderremovegiftcard)
- [`me.notices.list`](/reference/operations/me/#menoticeslist)
- [`me.notices.open`](/reference/operations/me/#menoticesopen)
- [`me.guests`](/reference/operations/me/#meguests)
- [`me.guests.check`](/reference/operations/me/#meguestscheck)
- [`me.guests.bring`](/reference/operations/me/#meguestsbring)
- [`me.guests.cancel`](/reference/operations/me/#meguestscancel)
- [`me.guests.link`](/reference/operations/me/#meguestslink)
- [`me.friends`](/reference/operations/me/#mefriends)
- [`me.friends.link`](/reference/operations/me/#mefriendslink)
- [`me.friends.visit`](/reference/operations/me/#mefriendsvisit)
- [`me.rewards`](/reference/operations/me/#merewards)
- [`me.perks`](/reference/operations/me/#meperks)
- [`me.perks.code`](/reference/operations/me/#meperkscode)

Source: [blocks/web-account](https://github.com/timoconnellaus/composable-os/tree/main/blocks/web-account).
