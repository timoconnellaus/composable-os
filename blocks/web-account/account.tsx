// My account (stage 48), for the web: the signed-in customer's own area, one page of sections.
// The base sections come with it: Calendar (everything booked, with `calendar` given) and Phone
// calendar (its link for a calendar app, with `hostUrl` given too), Orders, credit (only for someone
// who has some, or where there are gift cards), warnings (only for someone given one), Bring a friend (only
// where their plan lets them), Agreements,
// Photos and emergencies (where the business asks), Family, Payment method (only for someone who
// pays a subscription), Your details, Contact preferences (stage 30) and Sign-in and devices. The
// packs' sections are passed in `sections`, each the pack's own block, and take their place by
// `order` (a pack's come first).
//
// It decides nothing: which sections this customer has, in what order, and whether Payment method
// shows is the host's answer (me.portal, ADR 0710); what each section shows is the host's answer to
// the section's own call. `cos add web-account` copies the packs' section blocks and writes
// `../account-sections.gen.ts`, which names them; the page passes them through `usePackSections`:
//
//   import { ACCOUNT_SECTIONS } from "../blocks/account-sections.gen.ts";
//   const react = { useQuery, useMutation, useState, useEffect }; // at module level: made once
//   const sections = usePackSections(ACCOUNT_SECTIONS, react, api, returnUrl);
//   <MyAccount account={account} agreements={agreements} sections={sections} … />
//
// so the page names no pack. "Needs your attention" sits at the top (me.attention, ADR 0711), each
// item leading to the section that deals with it (money owed on an order: the order's row in
// Orders, which pays it with order.checkout). A base section the host lists that this copy draws
// nothing for (added to the platform later) is left out (`portalSections`' `base`). Changing the sign-in address (under Your
// details) and Delete my account need a recent sign-in: when the host asks for one, they sign the
// customer in again in place through `signIn` and carry on (ADR 0712).
import {
  type AccountHooks,
  type AccountSection,
  type AccountSectionEntry,
  type AccountSignIn,
  type AgreementsHooks,
  type CalendarHooks,
  type CareHooks,
  type FamilyHooks,
  type FriendsHooks,
  type GuestsHooks,
  noticeSection,
  portalSections,
  type WarningsHooks,
} from "@composable-os/client";
import { type ComponentType, createElement, type ReactNode, useMemo, useState } from "react";
import { NeedsAttention } from "../web-account-attention/attention.tsx";
import { YourCare } from "../web-account-care/care.tsx";
import { WhatsChanged } from "../web-account-changes/changes.tsx";
import { ContactPreferences } from "../web-account-contact/contact.tsx";
import { YourCredit, type YourCreditHooks } from "../web-account-credit/credit.tsx";
import { DeleteAccount } from "../web-account-delete/delete.tsx";
import { YourDetails } from "../web-account-details/details.tsx";
import { SignInAndDevices } from "../web-account-devices/devices.tsx";
import { YourFamily } from "../web-account-family/family.tsx";
import { YourOrders } from "../web-account-orders/orders.tsx";
import { PaymentMethod } from "../web-account-payment/payment.tsx";
import { YourWarnings } from "../web-account-warnings/warnings.tsx";
import { YourCalendar } from "../web-calendar/calendar.tsx";
import { CalendarLink } from "../web-calendar/calendar-link.tsx";
import { YourGuests } from "../web-guests/guests.tsx";
import { MyAgreements } from "../web-my-agreements/my-agreements.tsx";
import type { PayHooks } from "../web-pay/pay.tsx";
import { type PerksParts, YourPerks } from "../web-perks/perks.tsx";

/** A pack's section: its key, label and order, and what it draws (the pack's block). */
export interface PackSection extends AccountSection {
  /** `cancelOf`: the plan a new price sent them here to cancel. */
  render: (cancelOf?: CancelOf) => ReactNode;
}
/** Which plan to open at Cancel, by its subscription; a new one each time they are sent. */
export type CancelOf = { subscription: string };

/** A section `account-sections.gen.ts` lists: a pack's web block's component and its hooks. */
export type WebSectionEntry = AccountSectionEntry<ComponentType<never>>;

/**
 * The packs' sections, from `account-sections.gen.ts`: each pack's hooks made once with the app's
 * React functions and its generated client, and its block given them under the pack's id, with
 * the page's `returnUrl`.
 */
export function usePackSections(
  entries: readonly WebSectionEntry[],
  react: object,
  client: object,
  returnUrl: string,
): PackSection[] {
  return useMemo(
    () =>
      entries.map((entry) => {
        // Each pack's factory takes its own React and client types; the app's satisfy them all.
        const make = entry.hooks as (react: object, client: object) => unknown;
        const props = { [entry.pack]: make(react, client), returnUrl };
        const component = entry.component as ComponentType<typeof props>;
        return {
          key: entry.key,
          label: entry.label,
          order: entry.order,
          render: (cancelOf?: CancelOf) =>
            createElement(component, { ...props, ...(cancelOf ? { cancelOf } : {}) }),
        };
      }),
    [entries, react, client, returnUrl],
  );
}

type Hooks = Pick<
  AccountHooks,
  | "useMe"
  | "useUpdateMe"
  | "useSessions"
  | "useContactChoices"
  | "useSetContactChoices"
  | "useRevokeSession"
  | "useFamily"
  | "useOrders"
  | "useSubscriptions"
  | "useBillingPortal"
  | "useCheckoutOrder"
  | "usePortal"
  | "useAttention"
  | "useChangeEmail"
  | "useConfirmEmail"
  | "useDeleteAccount"
> &
  Partial<
    FamilyHooks & CareHooks & Pick<AccountHooks, "useOwing" | "useNotices" | "useOpenNotice">
  >;

export function MyAccount({
  account,
  agreements,
  credit,
  guests,
  friends,
  perks,
  warnings,
  calendar,
  hostUrl,
  book,
  sections = [],
  returnUrl,
  signIn,
  onSignOut,
  onDeleted,
  onFillForm,
}: {
  account: Hooks;
  agreements: Pick<AgreementsHooks, "useDue" | "useMine" | "useAcceptance" | "useAccept">;
  /**
   * The credit hooks (`createCreditHooks`): their credit, gift cards, and credit used on an order.
   * Without them the section is not shown and an order is paid on the provider's page alone.
   */
  credit?: YourCreditHooks & PayHooks;
  /** The guest hooks (`createGuestsHooks`): Bring a friend. Without them the section is not shown. */
  guests?: GuestsHooks;
  /**
   * The friends hooks (`createFriendsHooks`): what a member gets when a friend joins, and a visit to
   * give, in the same section. It needs `guests`.
   */
  friends?: FriendsHooks;
  /** The perks (web-perks): offers from businesses nearby. Without them the section is not shown. */
  perks?: PerksParts;
  /** The warning hooks (`createWarningsHooks`). Without them the section is not shown. */
  warnings?: WarningsHooks;
  /** The customer's calendar (`createCalendarHooks`). Left out, the page has no Calendar. */
  calendar?: CalendarHooks;
  /** The host's own address, which the link for a calendar app starts with. */
  hostUrl?: string;
  /** Where things are booked on this site, offered in a calendar with nothing on. */
  book?: { label: string; href: string };
  /** The packs' sections the app has (`usePackSections`); the host says which of them show. */
  sections?: readonly PackSection[];
  /** Where the payment provider's page sends the customer back to: this page. */
  returnUrl: string;
  /** The app's sign-in by code, for signing in again in place when the host asks for it. */
  signIn: AccountSignIn;
  /** Signs this browser out (the web app's sign-out route) and leaves the page. */
  onSignOut: () => void;
  /** The account is deleted and signed out: leave the page (to the home page). */
  onDeleted: () => void;
  /** Opens a form the customer was asked to fill in, by its personal link's id (the Forms page). */
  onFillForm?: (linkId: string) => void;
}) {
  const me = account.useMe();
  const { useCare, useUpdateCare } = account;
  const portal = account.usePortal();
  const packs = new Map(sections.map((s) => [s.key, s]));
  // The plan a new price sent them to cancel, and the section it is in.
  const [leaving, setLeaving] = useState<{ key: string; of: CancelOf } | null>(null);
  const { useNotices, useOpenNotice } = account;
  const goTo = (key: string) =>
    document.getElementById(anchor(key))?.scrollIntoView({ behavior: "smooth" });

  const base: Record<string, () => ReactNode> = {
    ...(calendar
      ? {
          calendar: () => (
            <YourCalendar
              calendar={calendar}
              sectionHref={(key) =>
                shown.some((s) => s.key === key) ? `#${anchor(key)}` : undefined
              }
              {...(book ? { book } : {})}
            />
          ),
        }
      : {}),
    ...(calendar && hostUrl
      ? { calendarLink: () => <CalendarLink calendar={calendar} hostUrl={hostUrl} /> }
      : {}),
    orders: () => <YourOrders account={account} credit={credit} returnUrl={returnUrl} />,
    ...(credit ? { credit: () => <YourCredit credit={credit} /> } : {}),
    ...(guests ? { guests: () => <YourGuests guests={guests} friends={friends} /> } : {}),
    ...(perks ? { perks: () => <YourPerks {...perks} /> } : {}),
    ...(warnings ? { warnings: () => <YourWarnings warnings={warnings} /> } : {}),
    agreements: () => <MyAgreements agreements={agreements} />,
    ...(useCare && useUpdateCare
      ? { care: () => <YourCare account={{ useCare, useUpdateCare }} /> }
      : {}),
    family: () => <YourFamily account={account} />,
    ...(useNotices && useOpenNotice
      ? {
          changes: () => (
            <WhatsChanged
              account={{ useNotices, useOpenNotice }}
              onPlan={(notice) => {
                const key = noticeSection(notice, shown);
                if (!key || !notice.price) return undefined;
                const { subscriptionId } = notice.price;
                return () => {
                  setLeaving({ key, of: { subscription: subscriptionId } });
                  goTo(key);
                };
              }}
            />
          ),
        }
      : {}),
    payment: () => <PaymentMethod account={account} returnUrl={returnUrl} />,
    details: () => <YourDetails account={account} signIn={signIn} />,
    contact: () => <ContactPreferences account={account} />,
    devices: () => <SignInAndDevices account={account} onSignOut={onSignOut} />,
    delete: () => <DeleteAccount account={account} signIn={signIn} onDeleted={onDeleted} />,
  };
  // Only the base sections drawn here: one a newer host lists that this copy has no part for is
  // left out, never shown empty.
  const shown = portalSections(portal.data, sections, Object.keys(base));

  return (
    <main className="mx-auto grid max-w-3xl gap-8 p-4" aria-label="My account">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold">My account</h1>
        {me.data ? <p className="text-muted-foreground">{me.data.displayName}</p> : null}
      </header>
      <NeedsAttention
        account={account}
        sections={shown}
        // An order with money owed opens at its row in Orders, where it is paid.
        onSection={(key, order) =>
          (
            (order && document.getElementById(orderAnchor(order))) ||
            document.getElementById(anchor(key))
          )?.scrollIntoView({ behavior: "smooth" })
        }
        onFillForm={onFillForm}
      />
      <nav aria-label="Sections">
        <ul className="flex flex-wrap gap-3 text-sm">
          {shown.map((section) => (
            <li key={section.key}>
              <a className="underline" href={`#${anchor(section.key)}`}>
                {section.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {shown.map((section) => (
        <section
          key={section.key}
          id={anchor(section.key)}
          className="grid gap-3"
          aria-labelledby={`${anchor(section.key)}-title`}
          data-section={section.key}
        >
          <h2 id={`${anchor(section.key)}-title`} className="text-lg font-semibold">
            {section.label}
          </h2>
          {base[section.key]?.() ??
            packs.get(section.key)?.render(leaving?.key === section.key ? leaving.of : undefined)}
        </section>
      ))}
    </main>
  );
}

/** A section's anchor on the page: `account-orders`, `account-memberships-memberships`. */
const anchor = (key: string) => `account-${key.replace(/\./g, "-")}`;
/** An order's row in Orders (web-account-orders gives each row this id). */
const orderAnchor = (id: string) => `account-order-${id}`;
