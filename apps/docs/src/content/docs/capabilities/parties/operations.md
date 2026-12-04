---
title: "Parties: operations"
sidebar:
  label: "Operations"
  order: 1
editUrl: false
---

The core operations that are this capability's (named `party.`). Each links to its full reference, with its input and output.

| Operation | What it does | Audiences | Risk | Permission |
| --- | --- | --- | --- | --- |
| [`party.add`](/reference/operations/party/#partyadd) | Put a person or an organisation on a record in a role its object declares (a job's tenant, a deal's decision maker): give personId or organisationId, one of the two. The roles an object takes are in schema.objects (parties.roles); a role it does not declare, an object with no parties, and the same person or organisation twice in one role are refused. Needs the same rights as changing the record. Being a party gives no access to the record. | `staff` | `write` | `records:write` |
| [`party.remove`](/reference/operations/party/#partyremove) | Take a party off its record (party.list gives its id). The person or organisation and the record stay as they are. Needs the same rights as changing the record. | `staff` | `write` | `records:write` |
| [`party.list`](/reference/operations/party/#partylist) | The parties on a record (object and recordId), in the order they were added; or everything a person (personId) or an organisation (organisationId) is on, across every object, newest first, only on records the caller may read. Each with its role's words and its note. Read-only. | `staff` | `read` | `records:read` |
