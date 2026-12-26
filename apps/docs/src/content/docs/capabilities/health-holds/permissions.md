---
title: "Health answers that hold: permissions"
sidebar:
  label: "Permissions"
  order: 2
editUrl: false
---

The permissions its operations need, and which of them only a person may call.

| Permission | Operations | A person only |
| --- | --- | --- |
| `records:read` | [`health.settings.get`](/reference/operations/health/#healthsettingsget), [`health.questions.get`](/reference/operations/health/#healthquestionsget), [`me.health`](/reference/operations/me/#mehealth), [`me.health.letterForm`](/reference/operations/me/#mehealthletterform) | `me.health`, `me.health.letterForm` |
| `settings:manage` | [`health.settings.set`](/reference/operations/health/#healthsettingsset), [`health.questions.set`](/reference/operations/health/#healthquestionsset), [`health.sweep`](/reference/operations/health/#healthsweep) | `health.settings.set`, `health.questions.set` |
| `agreements:health` | [`health.waiting`](/reference/operations/health/#healthwaiting), [`health.check.list`](/reference/operations/health/#healthchecklist), [`health.check.get`](/reference/operations/health/#healthcheckget), [`health.decide`](/reference/operations/health/#healthdecide) | `health.waiting`, `health.check.list`, `health.check.get`, `health.decide` |
| `people:hold` | [`health.hurt.choices`](/reference/operations/health/#healthhurtchoices), [`health.hurt.start`](/reference/operations/health/#healthhurtstart) | `health.hurt.choices`, `health.hurt.start` |
| `audit:read` | [`health.opened`](/reference/operations/health/#healthopened) | `health.opened` |
| `subscriptions:manage` | [`health.paymentSweep`](/reference/operations/health/#healthpaymentsweep) |   |
| `records:erase` | [`health.purgeKept`](/reference/operations/health/#healthpurgekept) |   |
| `records:write` | [`me.health.send`](/reference/operations/me/#mehealthsend) | `me.health.send` |
