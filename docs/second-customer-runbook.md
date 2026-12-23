# Adding a second customer to a live system

How to add another customer of a product to a fleet that already serves one, each on its own
address under the product's domain ([ADR 1810](adr/1810-a-products-domain-shared-by-its-customers.md)).
The commands and what each does on AWS are in [Deploying to AWS](deploying-to-aws.md). The names
here are made up: `gymproduct.example` is the gym product's domain, `gym-a` is on it, `gym-b` is new.

Do it first on staging, with its own made-up customer, then on live. The first customer keeps
working on its own address throughout, with one short restart (step 3), so pick a quiet hour.

```sh
P="--host composable --env live"
eval "$(aws configure export-credentials --profile <profile> --format env)"
```

## Before you start

- **The release** on the fleet has stage 133 in it: `cos fleet product-domain list $P` answers.
- **The fleet is well:** `cos fleet status $P` shows every process up, a backup from today and free
  disk. Look at the box's memory in CloudWatch too: another customer adds to the database and to
  the processes, and a small box has little to spare.
- **The id.** `gym-b` becomes part of its address and can never be changed or used again. Choose it
  with the customer.
- **The product's domain holds nothing else.** Only the addresses made here go under it: no
  website builder, shop, form service or test page on any name below it, because a page there counts
  as the same site as every customer.
- **The first customer is on it.** One added before the domain was set is still on the fleet's
  address. That is fine: it can stay there, or move later (below).

## Once for each product

Staging and live each need a domain of their own for the product. One domain in both would put the
two environments' customers on one site, and one address can point at only one of them.

```sh
cos fleet product-domain set gym gymproduct.example $P --dry-run
cos fleet product-domain set gym gymproduct.example $P
```

It lists the product's customers that are not on the domain yet, with the commands to move each. It
moves nobody. If the domain has CAA records, they must allow `amazon.com`, or no certificate is
issued.

## Add the customer

1. **Look first.**

   ```sh
   cos client add gym-b --product gym --name "Gym B" --desk $P --dry-run
   ```

   Check the addresses it names: `gym-b.gymproduct.example`, and with `--desk`
   `gym-b-desk.gymproduct.example` for its TV.

2. **Add it:** the same command without `--dry-run`. It makes the customer's own database schema,
   secrets, sandbox function and mail sender, then restarts the web and worker processes.

3. **Check the first customer** as soon as it finishes: open its address, sign in, open one screen.
   The restart drops open connections for a moment; screens and TVs reconnect by themselves.

4. **Add the DNS records** it printed, in our own DNS for the product's domain. Each address has two:

   | Type | Name | Value |
   | --- | --- | --- |
   | CNAME | `gym-b.gymproduct.example` | the fleet's address, as printed |
   | TXT | `_cos-client.gym-b.gymproduct.example` | `cos-client=live:gym-b` |

   The CNAME is DNS only (not proxied). Add one pair per address, never a wildcard: a wildcard would
   point names nobody holds at the fleet.

5. **Verify each address,** and again a few minutes later once its certificate is issued:

   ```sh
   cos client hostname verify gym-b gym-b.gymproduct.example $P
   cos client hostname verify gym-b gym-b-desk.gymproduct.example $P
   cos client hostname list gym-b $P
   ```

   Go on only when the list shows both verified.

6. **Its first admin.** On your own machine, never in CI:

   ```sh
   cos client first-admin-token --staff-hostname gym-b.gymproduct.example
   cos client first-admin gym-b --email <address> --token-sha256 <sha256> $P
   ```

   The first prints the setup link to send them and the hash for the second. Make them only after
   step 5: the link is for the address it names.

7. **Its own accounts.** Payments, texts and calendars are connected by the customer in its own
   Settings, or set for it with `cos client secret set gym-b <NAME> $P`. Never copy one from the
   first customer.

## Check they are apart

- `cos fleet check --client gym-b $P` passes.
- In one browser, sign in at `gym-a.gymproduct.example`, then open `gym-b.gymproduct.example` in the
  next tab. It must ask you to sign in. Sign in there as somebody else: both tabs stay signed in,
  each to its own business.
- An invitation sent from each customer links to that customer's own address.
- A TV code shown at `gym-b-desk…` is not accepted by `gym-a`'s admin.
- A public page (a booking page or a form) opened at each address shows that customer's name.

If any of these fails, pause the new customer (`cos client pause gym-b $P`) and find out why before
anybody uses it. The first customer is not affected by the pause.

## Its phone app

A build of the phone app is made for one host address, so the new customer has its own build,
with `gym-b.gymproduct.example` as its address ([Publishing the apps](app-publishing.md)). Until it has
one, its people use the address in the phone's browser.

## Undo it

`cos client remove gym-b $P` exports the customer (kept 90 days), then erases it with its addresses,
function and sender, and restarts the web and worker processes as adding did. The first customer's
data is not touched. Then delete its DNS records, both kinds: a record left
behind names an address nobody looks after. The id is not used again.

## Move a customer, or change the domain

Moving changes the customer's address. Its people sign in again, TVs are paired
again, its phone app is built again, and links already sent stop working. Agree a time with
the customer.

1. For a new domain, `cos fleet product-domain set gym <new domain> $P`. New customers go there; the
   ones on the old domain stay as they are.
2. `cos client hostname list gym-a $P`. An unverified address left from an earlier move blocks this
   one: take it off first with `cos client hostname remove gym-a <that address> $P`.
3. For each customer, `cos client hostname add gym-a gym-a.<new domain> --surface staff $P` (and
   `gym-a-desk.<new domain> --surface desk`), the DNS records, then `verify` as in step 5. The old
   address serves until the new one is verified, and is gone then.
4. Delete the old address's DNS records, both kinds, as `verify` says when it finishes.
5. An admin of the customer opens Settings, Routine email, and changes the site address if it is the
   old one. Links in its reminders and texts, and the link that stops them, use that address.
6. When no customer is left on it: `cos fleet product-domain remove <old domain> $P`, which is refused
   while one is. Keep the old domain registered. Links already sent do not work any more, but if
   the name lapsed, whoever registered it next could answer them.

A customer on a domain of its own cannot be moved to the product's domain.
