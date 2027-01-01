---
title: "native-account"
description: "My account (stage 48), for the mobile app's Account tab: the signed-in customer's own area, a list of sections, each opening on its own screen."
editUrl: false
---

My account (stage 48), for the mobile app's Account tab: the signed-in customer's own area, a list of sections, each opening on its own screen. The base sections come with it: Orders, credit, Bring a friend (only where their plan lets them), warnings (only for someone given one), Agreements, Photos and emergencies (where the business asks), Family, Payment method (only for someone who pays a subscription), Your details, Contact preferences (stage 30), Phone calendar (the link a calendar app follows) and Sign-in and devices. The packs' sections are passed in `sections`, each the pack's own screen, and take their place by `order` (a pack's come first). Money in the app is the website's (ADR 0490, ADR 0714): the app shows orders and subscriptions, and the card and changing plan open the business's website account page in the browser (`websiteUrl`). No block here calls a billing operation. The member's children are on the list's first page (stage 163, `native-account-family`): each opens their own screen, and "Add a child" shows where the business lets parents add one. Which sections this customer has, in what order, and whether Payment method shows is the host's answer (me.portal, ADR 0710). The app's own rows (`rows`: a gym's check-in code) come after them, and Sign out is the last. In the phone app's shell (native-app), what a row opens takes the whole phone, and Android's back comes back to the list. `cos add native-account` copies the packs' section blocks and writes `../account-sections.gen.ts`, which names them; the tab passes them through `usePackSections(ACCOUNT_SECTIONS, react, api)`, so it names no pack. A pack's screen is given `onManage`, which opens the website account page. "Needs your attention" sits at the top (me.attention, ADR 0711), each item opening the section that deals with it. Changing the sign-in address (under Your details) and Delete my account work in the app; when the host asks for a recent sign-in, they sign the customer in again in place through `signIn` (ADR 0712). Once the account is deleted, the shell's `endSession` (the app's `session.signOut`) forgets this device's tokens at once; the app's `onDeleted` then goes back to sign-in. Money owed on an order opens the website, as the card does. A base section the host lists that this copy draws nothing for (added to the platform later) is left out (`portalSections`' `base`).

<img class="cos-screen cos-screen-native" src="/screens/native-account.png" alt="native-account, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-account` |
| Files | `account-screen.tsx`, `LICENSE` |
| Depends on | [native-account-attention](/reference/blocks/native-account-attention/), [native-account-care](/reference/blocks/native-account-care/), [native-account-changes](/reference/blocks/native-account-changes/), [native-account-contact](/reference/blocks/native-account-contact/), [native-account-credit](/reference/blocks/native-account-credit/), [native-account-delete](/reference/blocks/native-account-delete/), [native-account-details](/reference/blocks/native-account-details/), [native-account-devices](/reference/blocks/native-account-devices/), [native-account-family](/reference/blocks/native-account-family/), [native-account-orders](/reference/blocks/native-account-orders/), [native-account-payment](/reference/blocks/native-account-payment/), [native-account-warnings](/reference/blocks/native-account-warnings/), [native-base](/reference/blocks/native-base/), [native-calendar](/reference/blocks/native-calendar/), [native-guests](/reference/blocks/native-guests/), [native-health](/reference/blocks/native-health/), [native-my-agreements](/reference/blocks/native-my-agreements/), [native-perks](/reference/blocks/native-perks/) |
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
- [`me.agreements.due`](/reference/operations/me/#meagreementsdue)
- [`me.agreements.list`](/reference/operations/me/#meagreementslist)
- [`me.agreements.get`](/reference/operations/me/#meagreementsget)
- [`me.agreements.accept`](/reference/operations/me/#meagreementsaccept)
- [`me.calendarFeed.status`](/reference/operations/me/#mecalendarfeedstatus)
- [`me.calendarFeed.rotate`](/reference/operations/me/#mecalendarfeedrotate)
- [`me.calendarFeed.revoke`](/reference/operations/me/#mecalendarfeedrevoke)
- [`me.warnings`](/reference/operations/me/#mewarnings)
- [`me.warning.answer`](/reference/operations/me/#mewarninganswer)
- [`me.health`](/reference/operations/me/#mehealth)
- [`me.health.send`](/reference/operations/me/#mehealthsend)
- [`credit.mine`](/reference/operations/credit/#creditmine)
- [`giftCard.add`](/reference/operations/giftcard/#giftcardadd)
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
- [`me.rewards.seen`](/reference/operations/me/#merewardsseen)

Source: [blocks/native-account](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-account).
