// My account (stage 48), for the mobile app's Account tab: the signed-in customer's own area, a
// list of sections, each opening on its own screen. The base sections come with it: Orders, credit,
// Bring a friend (only where their plan lets them), warnings (only for someone given one), Agreements, Photos and emergencies (where the business asks), Family, Payment method (only for someone who pays a subscription), Your details,
// Contact preferences (stage 30), Phone calendar (the link a calendar app follows) and Sign-in and
// devices. The packs' sections are passed in `sections`, each the pack's own screen,
// and take their place by `order` (a pack's come first).
//
// Money in the app is the website's (ADR 0490, ADR 0714): the app shows orders and subscriptions,
// and the card and changing plan open the business's website account page in the
// browser (`websiteUrl`). No block here calls a billing operation.
//
// The member's children are on the list's first page (stage 163, `native-account-family`): each opens
// their own screen, and "Add a child" shows where the business lets parents add one.
//
// Which sections this customer has, in what order, and whether Payment method shows is the host's
// answer (me.portal, ADR 0710). The app's own rows (`rows`: a gym's check-in code) come after them,
// and Sign out is the last. In the phone app's shell (native-app), what a row opens takes the
// whole phone, and Android's back comes back to the list. `cos add native-account` copies the packs' section blocks and
// writes `../account-sections.gen.ts`, which names them; the tab passes them through
// `usePackSections(ACCOUNT_SECTIONS, react, api)`, so it names no pack. A pack's screen is given
// `onManage`, which opens the website account page. "Needs your attention" sits at the top
// (me.attention, ADR 0711), each item opening the section that deals with it. Changing the sign-in
// address (under Your details) and Delete my account work in the app; when the host asks for a
// recent sign-in, they sign the customer in again in place through `signIn` (ADR 0712). Once the
// account is deleted, the shell's `endSession` (the app's `session.signOut`) forgets this device's
// tokens at once; the app's `onDeleted` then goes back to sign-in. Money owed on an order opens
// the website, as the card does. A base section the host lists that this copy draws nothing for
// (added to the platform later) is left out (`portalSections`' `base`).
import {
  type AccountHooks,
  type AccountSection,
  type AccountSectionEntry,
  type AccountSignIn,
  type AgreementsHooks,
  type CalendarHooks,
  type CareHooks,
  type CreditHooks,
  type FamilyHooks,
  type FriendsHooks,
  type GuestsHooks,
  healthPeople,
  healthStatus,
  noticeSection,
  portalSections,
  type WarningsHooks,
} from "@composable-os/client";
import { type ComponentType, createElement, type ReactNode, useMemo, useState } from "react";
import { Linking, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { NeedsAttention } from "../native-account-attention/attention.tsx";
import { YourCare } from "../native-account-care/care.tsx";
import { WhatsChanged } from "../native-account-changes/changes.tsx";
import { type AlertsOff, ContactPreferences } from "../native-account-contact/contact.tsx";
import { YourCredit } from "../native-account-credit/credit.tsx";
import { DeleteAccount } from "../native-account-delete/delete.tsx";
import { YourDetails } from "../native-account-details/details.tsx";
import { SignInAndDevices } from "../native-account-devices/devices.tsx";
import {
  type FamilyAt,
  FamilyRows,
  FamilyScreen,
  hasFamilyPage,
  useFamilyOf,
} from "../native-account-family/family.tsx";
import { YourOrders } from "../native-account-orders/orders.tsx";
import { PaymentMethod } from "../native-account-payment/payment.tsx";
import { YourWarnings } from "../native-account-warnings/warnings.tsx";
import { Button } from "../native-base/button.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { useBack } from "../native-base/use-back.ts";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { CalendarLink } from "../native-calendar/calendar-link.tsx";
import { GuestsScreen } from "../native-guests/guests-screen.tsx";
import { type HealthParts, HealthScreen } from "../native-health/health-screen.tsx";
import { MyAgreementsScreen } from "../native-my-agreements/my-agreements-screen.tsx";
import { type PerksParts, PerksScreen } from "../native-perks/perks-screen.tsx";

/** What the shell gives a pack's screen: "Manage on the website" opens the website account page. */
export interface ShellProps {
  onManage: () => void;
  /** The plan a new price sent them here to cancel, by its subscription. */
  cancelOf?: { subscription: string } | undefined;
}

/** A pack's section: its key, label and order, and the screen it opens (the pack's block). */
export interface PackSection extends AccountSection {
  render: (shell: ShellProps) => ReactNode;
}

/** A row of the app's own, after the sections. Its screen draws its own way back. */
export interface AccountRow {
  key: string;
  label: string;
  /** A line under the label: what there is to know without opening it. */
  detail?: string;
  render: (screen: { onBack: () => void }) => ReactNode;
}

/** A section `account-sections.gen.ts` lists: a pack's native block's component and its hooks. */
export type NativeSectionEntry = AccountSectionEntry<ComponentType<never>>;

const NO_EXTRAS = {};

/**
 * The packs' sections, from `account-sections.gen.ts`: each pack's hooks made once with the app's
 * React functions and its generated client, and its screen given them under the pack's id. `extras`
 * is what the app gives one pack's screen besides, by the pack's id, made once: Memberships takes
 * `addProof`, the app's camera for a photo of the proof.
 */
export function usePackSections(
  entries: readonly NativeSectionEntry[],
  react: object,
  client: object,
  extras: Readonly<Record<string, object>> = NO_EXTRAS,
): PackSection[] {
  return useMemo(
    () =>
      entries.map((entry) => {
        // Each pack's factory takes its own React and client types; the app's satisfy them all.
        const make = entry.hooks as (react: object, client: object) => unknown;
        const props = { [entry.pack]: make(react, client) };
        const component = entry.component as ComponentType<typeof props>;
        return {
          key: entry.key,
          label: entry.label,
          order: entry.order,
          render: (shell: ShellProps) =>
            createElement(component, { ...props, ...extras[entry.pack], ...shell }),
        };
      }),
    [entries, react, client, extras],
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
  | "usePortal"
  | "useAttention"
  | "useChangeEmail"
  | "useConfirmEmail"
  | "useDeleteAccount"
> &
  Partial<
    FamilyHooks & CareHooks & Pick<AccountHooks, "useOwing" | "useNotices" | "useOpenNotice">
  >;

export function AccountScreen({
  title = "My account",
  account,
  agreements,
  credit,
  guests,
  friends,
  perks,
  warnings,
  calendarLink,
  health,
  onBook,
  sections = [],
  rows = [],
  websiteUrl,
  signIn,
  endSession,
  onSignOut,
  onDeleted,
  onFillForm,
  openUrl = (url) => void Linking.openURL(url),
  onDownload,
  childAgreed,
  alerts,
  at,
}: {
  /** The screen's title, which its sections' way back names. */
  title?: string;
  account: Hooks;
  agreements: Pick<AgreementsHooks, "useDue" | "useMine" | "useAcceptance" | "useAccept"> &
    Partial<Pick<AgreementsHooks, "useAsked" | "useAsk" | "useAskBusiness">>;
  /** The credit hooks (`createCreditHooks`). Without them the credit section is not shown. */
  credit?: Pick<CreditHooks, "useCredit" | "useAddGiftCard">;
  /** The guest hooks (`createGuestsHooks`): Bring a friend. Without them the section is not shown. */
  guests?: GuestsHooks | undefined;
  /**
   * The friends hooks (`createFriendsHooks`): what a member gets when a friend joins, and a visit to
   * give, on the same screen. It needs `guests`.
   */
  friends?: FriendsHooks | undefined;
  /** The perks (native-perks): offers from businesses nearby. Without them the section is not shown. */
  perks?: PerksParts | undefined;
  /** The warning hooks (`createWarningsHooks`). Without them the section is not shown. */
  warnings?: WarningsHooks;
  /**
   * The link the phone's own calendar app follows (`createCalendarHooks`), and the host's address it
   * starts with. Left out, the account has no Phone calendar. The calendar itself is a tab or a
   * screen of the app's (native-calendar), so this list has none.
   */
  calendarLink?: {
    calendar: Pick<
      CalendarHooks,
      "useCalendarLink" | "useMakeCalendarLink" | "useTurnOffCalendarLink"
    >;
    hostUrl: string;
  };
  /**
   * Your health (native-health): a doctor's letter to send, and until when they are OK to train.
   * Its row is there only while there is something to say.
   */
  health?: HealthParts;
  /** Once they are OK to train: the way to book, in the app's words. */
  onBook?: { label: string; onPress: () => void };
  /** The packs' sections the app has (`usePackSections`); the host says which of them show. */
  sections?: readonly PackSection[];
  /** The app's own rows, after the sections. */
  rows?: readonly AccountRow[];
  /** The business's website account page, where money is managed. */
  websiteUrl: string;
  /** The app's session sign-in by code, for signing in again in place when the host asks. */
  signIn: AccountSignIn;
  /**
   * Ends this device's session and forgets its tokens (`session.signOut`): Delete my account
   * calls it as soon as the host has deleted the account.
   */
  endSession: () => Promise<unknown>;
  /** Signs this device out and goes back to sign-in. One that fails is said, to try again. */
  onSignOut: () => void | Promise<unknown>;
  /** The account is deleted and this device's tokens forgotten: back to sign-in. */
  onDeleted: () => void;
  /** Opens a form the customer was asked to fill in, by its personal link's id. */
  onFillForm?: (linkId: string) => void;
  /** Opens an address in the browser. Default: React Native's `Linking.openURL`. */
  openUrl?: (url: string) => void;
  /** Opens a signed agreement's PDF (the app fetches it with its session). */
  onDownload?: (acceptanceId: string) => void;
  /** What a parent is told once everything due for a child is agreed to: "Mia can book now". */
  childAgreed?: (firstName: string) => string;
  /** Given while the business's alerts are off on this phone: Contact preferences says how to turn them on. */
  alerts?: AlertsOff | undefined;
  /** What to open first: `changes:<id>`, what the business said has changed (a pressed alert). */
  at?: string | undefined;
}) {
  const me = account.useMe();
  const { useCare, useUpdateCare } = account;
  const portal = account.usePortal();
  const asked = healthPeople(health?.health.useHealth().data);
  const family = useFamilyOf(account);
  const { useNotices, useOpenNotice } = account;
  const told = at?.startsWith("changes:") ? at.slice("changes:".length) : undefined;
  const [open, setOpen] = useState<string | null>(told ? "changes" : null);
  // Where Family opens: its own page, a child, Add a child.
  const [familyAt, setFamilyAt] = useState<FamilyAt>("list");
  const [signingOut, setSigningOut] = useState(false);
  const [stillIn, setStillIn] = useState(false);
  // The plan a new price sent them to cancel, until they are back at the list.
  const [cancelOf, setCancelOf] = useState<{ subscription: string } | undefined>(undefined);
  const toList = () => {
    setCancelOf(undefined);
    setOpen(null);
  };
  useBack(open === null ? null : toList);
  useWholeScreen(open !== null);
  const packs = new Map(sections.map((s) => [s.key, s]));
  const manage = () => openUrl(websiteUrl);

  // Signed out, this screen is gone; it is still here only when signing out failed.
  async function leave() {
    if (signingOut) return;
    setSigningOut(true);
    setStillIn(false);
    try {
      await onSignOut();
    } catch {
      setStillIn(true);
    } finally {
      setSigningOut(false);
    }
  }
  const notSignedOut = stillIn ? (
    <Text style={styles.problem} accessibilityRole="alert">
      We could not sign you out. Try again.
    </Text>
  ) : null;

  // Each base section's content; the shell gives it a screen. Agreements is a screen of its own.
  const base: Record<string, () => ReactNode> = {
    ...(calendarLink ? { calendarLink: () => <CalendarLink {...calendarLink} /> } : {}),
    orders: () => <YourOrders account={account} openUrl={openUrl} onManage={manage} />,
    ...(credit ? { credit: () => <YourCredit credit={credit} /> } : {}),
    ...(useNotices && useOpenNotice
      ? {
          changes: () => (
            <WhatsChanged
              account={{ useNotices, useOpenNotice }}
              at={told}
              onPlan={(notice) => {
                const key = noticeSection(notice, shown);
                if (!key || !notice.price) return undefined;
                const { subscriptionId } = notice.price;
                return () => {
                  setCancelOf({ subscription: subscriptionId });
                  setOpen(key);
                };
              }}
            />
          ),
        }
      : {}),
    ...(useCare && useUpdateCare
      ? { care: () => <YourCare account={{ useCare, useUpdateCare }} /> }
      : {}),
    ...(warnings ? { warnings: () => <YourWarnings warnings={warnings} /> } : {}),
    payment: () => <PaymentMethod account={account} onManage={manage} />,
    details: () => <YourDetails account={account} signIn={signIn} />,
    contact: () => <ContactPreferences account={account} alerts={alerts} />,
    devices: () => (
      <>
        <SignInAndDevices account={account} onSignOut={() => void leave()} />
        {notSignedOut}
      </>
    ),
    delete: () => (
      <DeleteAccount
        account={account}
        signIn={signIn}
        endSession={endSession}
        onDeleted={onDeleted}
      />
    ),
  };
  // Only the base sections drawn here (Agreements has its own screen): one a newer host lists
  // that this copy has no part for is left out, never shown empty.
  const shown = portalSections(portal.data, sections, [
    ...Object.keys(base),
    "agreements",
    "family",
    ...(guests ? ["guests"] : []),
    ...(perks ? ["perks"] : []),
  ]);

  if (open === "row:health" && health) {
    return (
      <HealthScreen
        {...health}
        back={title}
        onBack={toList}
        {...(onBook ? { book: onBook } : {})}
      />
    );
  }
  const row = rows.find((r) => `row:${r.key}` === open);
  if (row) return row.render({ onBack: toList });
  if (open === "family") {
    return (
      <FamilyScreen
        account={account}
        at={familyAt}
        back={title}
        onBack={toList}
        onManage={manage}
      />
    );
  }
  if (open === "guests" && guests) {
    return <GuestsScreen guests={guests} friends={friends} back={title} onBack={toList} />;
  }
  if (open === "perks" && perks) {
    return <PerksScreen {...perks} back={title} onBack={toList} />;
  }
  const section = shown.find((s) => s.key === open);
  if (section) {
    const content = base[section.key];
    const bar = (
      <SafeAreaView>
        <View style={styles.back}>
          <Button quiet label={`Back to ${title}`} onPress={toList} />
        </View>
      </SafeAreaView>
    );
    if (section.key === "agreements") {
      // It puts the bar over its list, and not over a child's documents, which take the phone.
      return (
        <MyAgreementsScreen
          agreements={agreements}
          onDownload={onDownload}
          above={bar}
          childAgreed={childAgreed}
        />
      );
    }
    return (
      <View style={styles.fill}>
        {bar}
        {content ? (
          <Screen title={section.label}>{content()}</Screen>
        ) : (
          packs.get(section.key)?.render({ onManage: manage, cancelOf })
        )}
      </View>
    );
  }

  // The children are on this page; Family is a row of its own only for what else it says.
  const listed = shown.filter((s) => s.key !== "family" || hasFamilyPage(family.data));
  return (
    <Screen title={title}>
      {me.data ? <Text style={styles.muted}>{me.data.displayName}</Text> : null}
      <NeedsAttention
        account={account}
        sections={shown}
        onSection={(key) => {
          setFamilyAt("list");
          setOpen(key);
        }}
        onManage={manage}
        onFillForm={onFillForm}
      />
      {family.data ? (
        <FamilyRows
          family={family.data}
          onOpen={(at) => {
            setFamilyAt(at);
            setOpen("family");
          }}
        />
      ) : null}
      <List>
        {listed.map((s) => (
          <ItemRow
            key={s.key}
            title={s.label}
            hasDetail={false}
            hasStatus={false}
            onPress={() => {
              setFamilyAt("list");
              setOpen(s.key);
            }}
          />
        ))}
        {asked.length ? (
          <ItemRow
            key="row:health"
            title="Your health"
            detail={healthStatus(asked)}
            hasStatus={false}
            onPress={() => setOpen("row:health")}
          />
        ) : null}
        {rows.map((r) => (
          <ItemRow
            key={`row:${r.key}`}
            title={r.label}
            hasDetail={Boolean(r.detail)}
            detail={r.detail}
            hasStatus={false}
            onPress={() => setOpen(`row:${r.key}`)}
          />
        ))}
        <Row key="sign-out" title="Sign out" onPress={() => void leave()} />
      </List>
      {notSignedOut}
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: theme.color.background },
  back: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm },
  problem: {
    fontSize: theme.font.body,
    color: theme.color.dangerText,
    fontFamily: theme.font.family,
  },
  muted: { fontSize: theme.font.body, color: theme.color.muted, fontFamily: theme.font.family },
});
