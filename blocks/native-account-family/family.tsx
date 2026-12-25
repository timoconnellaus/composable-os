// Family (stage 48; stage 163, ADRs 2230 to 2234), for the mobile app: the children on the
// signed-in member's account, and the parents who act for them. Drawn from the mock-ups
// .kim/mockups/gym/parents/ (Account, a child, Add a child).
//
//   FamilyRows    the children on the account's first page: age, what they hold, what is next
//   FamilyScreen  one child, Add a child, signing, a birthday too old for a plan, their own sign-in
//                 and taking them off the account; and, for a child, their parents here
//
// Who is linked, who may be added, who signs and what a birthday does are the host's answers
// (me.family.view and its calls). Pausing, cancelling and the card are on the website, which
// `onManage` opens. What is typed about a child is in this component's memory only.
import {
  type AccountHooks,
  childAge,
  childNextWords,
  childPlanPrice,
  childPlansWords,
  type FamilyChild,
  type FamilyHooks,
  type FamilyView,
  familyErrorWords,
  forgetAfter,
  formatDay,
  signingHooksOf,
  type TooOld,
  tooOldOptionPrice,
} from "@composable-os/client";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { useBack } from "../native-base/use-back.ts";
import { Page } from "../native-family/page.tsx";
import { SignStep } from "../native-family/sign-step.tsx";

/** An app built before stage 163 has only the names (`useFamily`). */
export type YourFamilyHooks = Pick<AccountHooks, "useFamily"> & Partial<FamilyHooks>;

/** Where Family opens: the list, Add a child, one child, or asking a parent to sign for you. */
export type FamilyAt = "list" | "add" | "sign" | { child: string };

/** The oldest a child added here can be: the host refuses anyone 18 or over. */
const CHILD_YEARS = 18;

/** The hook of an app that has none: nothing to read. */
const NO_VIEW: FamilyHooks["useFamilyView"] = () => ({
  data: undefined,
  isPending: false,
  error: null,
});

/** The family as the host gives it, for a screen that shows it only where the app can read it. */
export function useFamilyOf(account: YourFamilyHooks) {
  return (account.useFamilyView ?? NO_VIEW)();
}

/** Whether Family has more to say than the children on the account's first page. */
export function hasFamilyPage(family: FamilyView | undefined): boolean {
  if (!family) return true;
  const { parents, signing } = family.self;
  return parents.length > 0 || signing.state === "needed" || signing.state === "waiting";
}

/** The children, on the account's first page, and "Add a child" where the business allows it. */
export function FamilyRows({
  family,
  onOpen,
}: {
  family: FamilyView;
  onOpen: (at: FamilyAt) => void;
}) {
  if (!family.children.length && !family.mayAdd && !family.checking.length) return null;
  return (
    <View style={styles.part}>
      <GroupHeading label="Family" hasCount={false} />
      <List>
        {family.children.map((child) => (
          <ItemRow
            key={child.personId}
            title={child.firstName}
            hasDetail={childAge(child) !== null}
            detail={childAge(child) ?? ""}
            hasAttention={toDo(family, child) !== null}
            attention={toDo(family, child) ?? ""}
            status={childPlansWords(child)}
            strongStatus={child.plans.length > 0}
            onPress={() => onOpen({ child: child.personId })}
          />
        ))}
        {family.checking.map((c) => (
          <ItemRow
            key={c.id}
            title={c.firstName}
            detail="We'll check and link them"
            hasStatus={false}
          />
        ))}
        {family.mayAdd ? (
          <ItemRow
            title="Add a child"
            hasDetail={false}
            hasStatus={false}
            onPress={() => onOpen("add")}
          />
        ) : null}
      </List>
    </View>
  );
}

/** What waits for the parent about a child, in a few words. */
function toDo(family: FamilyView, child: FamilyChild): string | null {
  if (child.signing.state === "needed") return `Sign for ${child.firstName}`;
  if (family.tooOld.some((x) => x.personId === child.personId && x.yours && x.what === "ask")) {
    return "Choose what's next";
  }
  return null;
}

export function FamilyScreen({
  account,
  at = "list",
  back,
  onBack,
  onManage,
}: {
  account: YourFamilyHooks;
  /** Where it opens; its way back from there leaves it. */
  at?: FamilyAt;
  /** What the way back names: the account. */
  back: string;
  onBack: () => void;
  /** Opens the website account page: plans, pausing, cancelling, the card. */
  onManage?: () => void;
}) {
  const family = useFamilyOf(account);
  const [open, setOpen] = useState<FamilyAt>(at);
  const home = at === "list" ? () => setOpen("list") : onBack;
  const reload = async () => {
    await family.refetch?.();
  };
  useBack(open === "list" ? onBack : null);
  if (!account.useFamilyView) {
    return (
      <Page back={back} onBack={onBack} title="Family">
        <NamesOnly account={account} />
      </Page>
    );
  }
  if (!family.data) {
    return (
      <Page
        back={back}
        onBack={onBack}
        title="Family"
        problem={family.error ? "We could not load your family. Check your connection." : null}
      >
        {family.error ? null : <ActivityIndicator color={theme.color.muted} />}
      </Page>
    );
  }
  const data = family.data;
  if (open === "add") {
    return <AddChild account={account} back={back} onBack={home} onAdded={reload} />;
  }
  const signing = signingHooksOf(account);
  const own = data.self.signing;
  const unsigned = own.state === "needed" || own.state === "waiting";
  if (open === "sign" && signing) {
    return (
      <SignStep
        asked={{
          personId: "",
          self: true,
          name: "",
          state: own.state === "waiting" ? "waiting" : "needed",
          by: own.by,
        }}
        hooks={signing}
        back="Family"
        onBack={() => {
          setOpen("list");
          void reload();
        }}
        onSigned={reload}
      />
    );
  }
  const child =
    typeof open === "object" ? data.children.find((c) => c.personId === open.child) : null;
  if (child) {
    return (
      <ChildScreen
        key={child.personId}
        account={account}
        child={child}
        tooOld={data.tooOld.filter((x) => x.personId === child.personId)}
        back={at === "list" ? "Family" : back}
        onBack={home}
        reload={reload}
        onManage={onManage}
      />
    );
  }
  return (
    <Page back={back} onBack={onBack} title="Family">
      {unsigned ? (
        <List>
          <ItemRow
            title="A parent or guardian signs"
            detail={
              own.state === "waiting" && own.by
                ? `Waiting for ${own.by} to sign`
                : "Before you can join or book"
            }
            hasStatus={false}
            onPress={() => setOpen("sign")}
          />
        </List>
      ) : null}
      <FamilyRows family={data} onOpen={setOpen} />
      <YourParents account={account} family={data} reload={reload} />
      {!data.children.length && !data.self.parents.length && !data.mayAdd && !unsigned ? (
        <Text tone="muted">To book for a child, ask us to link them to your account.</Text>
      ) : null}
    </Page>
  );
}

/** Runs one call at a time: busy while it goes, and the host's words when it is refused. */
function useCall() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  async function run(call: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await call();
    } catch (error) {
      setProblem(familyErrorWords(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, problem, setProblem, run };
}

function AddChild({
  account,
  back,
  onBack,
  onAdded,
}: {
  account: YourFamilyHooks;
  back: string;
  onBack: () => void;
  onAdded: () => Promise<void>;
}) {
  const add = account.useAddChild?.();
  const [form, setForm] = useState({ givenName: "", familyName: "", note: "" });
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const { busy, problem, setProblem, run } = useCall();
  const year = new Date().getFullYear();
  useBack(busy ? null : onBack);
  if (said) {
    return (
      <Page
        back={back}
        onBack={onBack}
        title="Add a child"
        actions={<Button size="large" label="Done" onPress={onBack} />}
      >
        <NoticeCard title={said} />
      </Page>
    );
  }
  return (
    <Form
      onSubmit={() => {
        if (!birthDate) {
          setProblem("Choose their date of birth");
          return;
        }
        if (!add) return;
        void run(async () => {
          const note = form.note.trim();
          const answer = await forgetAfter(add, {
            givenName: form.givenName.trim(),
            familyName: form.familyName.trim(),
            birthDate,
            ...(note ? { note } : {}),
          });
          await onAdded();
          setSaid(answer.says);
        });
      }}
    >
      <Page
        back={back}
        onBack={() => {
          if (!busy) onBack();
        }}
        title="Add a child"
        problem={problem}
        actions={<Button size="large" submit label="Add them" busy={busy} />}
      >
        <Field
          label="First name"
          need="required"
          missing="Add their first name"
          value={form.givenName}
          onChangeText={(givenName) => setForm({ ...form, givenName })}
        />
        <Field
          label="Last name"
          need="required"
          missing="Add their last name"
          value={form.familyName}
          onChangeText={(familyName) => setForm({ ...form, familyName })}
        />
        <DatePickerField
          mode="date"
          label="Date of birth"
          caption="Date of birth"
          value={birthDate}
          years={{ from: year - CHILD_YEARS, to: year }}
          startAt={`${year - 8}-01-01`}
          onSave={(next) => {
            setBirthDate(next);
            setProblem(null);
          }}
        />
        <Field
          label="Anything we should know"
          need="optional"
          multiline
          maxLength={1000}
          value={form.note}
          onChangeText={(note) => setForm({ ...form, note })}
        />
        <Text tone="muted">Only staff read this. It isn't on the class list.</Text>
      </Page>
    </Form>
  );
}

type Doing = "sign" | "signIn" | "remove" | { tooOld: string };

function ChildScreen({
  account,
  child,
  tooOld,
  back,
  onBack,
  reload,
  onManage,
}: {
  account: YourFamilyHooks;
  child: FamilyChild;
  tooOld: readonly TooOld[];
  back: string;
  onBack: () => void;
  reload: () => Promise<void>;
  onManage?: (() => void) | undefined;
}) {
  const [doing, setDoing] = useState<Doing | null>(null);
  const signing = signingHooksOf(account);
  const stop = () => setDoing(null);
  useBack(doing ? stop : onBack);
  const name = child.firstName;
  if (doing === "sign" && signing) {
    return (
      <SignStep
        asked={{ personId: child.personId, self: false, name, state: "needed", by: null }}
        hooks={signing}
        back={name}
        onBack={stop}
        onSigned={async () => {
          await reload();
          stop();
        }}
      />
    );
  }
  if (doing === "signIn") {
    return <OwnSignIn account={account} child={child} onBack={stop} reload={reload} />;
  }
  if (doing === "remove") {
    return (
      <TakeOff account={account} child={child} onBack={stop} reload={reload} onGone={onBack} />
    );
  }
  const birthday =
    doing && typeof doing === "object" ? tooOld.find((x) => x.id === doing.tooOld) : undefined;
  if (birthday) {
    return (
      <ChooseNext account={account} birthday={birthday} back={name} onBack={stop} reload={reload} />
    );
  }
  const next = childNextWords(child);
  const unsigned = child.signing.state === "needed" || child.signing.state === "waiting";
  return (
    <Page back={back} onBack={onBack} title={name} line={childAge(child)}>
      {unsigned ? (
        <>
          <NoticeCard
            title={
              child.signing.state === "waiting" && child.signing.by
                ? `Waiting for ${child.signing.by} to sign`
                : "A parent or guardian signs"
            }
            line={`${name} can join and book once it's done.`}
          />
          {signing ? (
            <Button size="large" label={`Sign for ${name}`} onPress={() => setDoing("sign")} />
          ) : null}
        </>
      ) : null}
      {tooOld.map((x) => (
        <View key={x.id} style={styles.part}>
          <NoticeCard title={x.says} />
          {x.yours && account.useTooOldAnswer ? (
            <Button
              size="large"
              quiet={x.what !== "ask"}
              label={x.what === "ask" ? "Choose what's next" : "Change this"}
              onPress={() => setDoing({ tooOld: x.id })}
            />
          ) : null}
        </View>
      ))}
      {child.turns18On ? (
        <NoticeCard
          title={`${name} turns 18 on ${formatDay(child.turns18On)}`}
          line={`You stop seeing and booking for them that day, unless ${name} says you can. Payments carry on.`}
        />
      ) : null}
      {child.waiting.includes("remove") ? (
        <NoticeCard
          title="We'll take them off your account"
          line="We're checking their plan first."
        />
      ) : null}
      <List>
        <Fact label="Next booking" value={next ?? "Nothing booked"} />
      </List>
      {child.plans.length ? (
        child.plans.map((plan) => (
          <View key={plan.subscriptionId ?? plan.title} style={styles.part}>
            <GroupHeading label={plan.title} hasCount={false} />
            <List>
              {plan.price ? <Fact label="Price" value={childPlanPrice(plan.price)} /> : null}
              {plan.price?.nextAt ? (
                <Fact label="Next payment" value={formatDay(plan.price.nextAt)} />
              ) : null}
              {plan.state === "paused" ? <Fact label="Paused" value="Yes" /> : null}
              {plan.state === "owing" ? (
                <Fact label="Last payment" value="Did not go through" />
              ) : null}
              {plan.endsAt ? <Fact label="Ends" value={formatDay(plan.endsAt)} /> : null}
              {plan.yours ? null : <Fact label="Paid by" value="Someone else" />}
            </List>
          </View>
        ))
      ) : (
        <Text tone="muted">{`${name} has no plan yet.`}</Text>
      )}
      <GroupHeading label="Change" hasCount={false} />
      <List>
        {onManage ? (
          <ItemRow
            title={child.plans.length ? "Pause, cancel or change a plan" : `Plans for ${name}`}
            detail="On our website"
            hasStatus={false}
            onPress={onManage}
          />
        ) : null}
        {account.useGiveSignIn && (child.signIn.may || child.signIn.email) ? (
          <ItemRow
            title="Their own sign-in"
            detail={
              child.waiting.includes("sign_in")
                ? "We're checking the address"
                : (child.signIn.email ?? "They see only their own")
            }
            hasStatus={false}
            onPress={() => setDoing("signIn")}
          />
        ) : null}
        {account.useRemoveChild && !child.waiting.includes("remove") ? (
          <ItemRow
            title={`Take ${name} off my account`}
            hasDetail={false}
            hasStatus={false}
            onPress={() => setDoing("remove")}
          />
        ) : null}
      </List>
    </Page>
  );
}

function OwnSignIn({
  account,
  child,
  onBack,
  reload,
}: {
  account: YourFamilyHooks;
  child: FamilyChild;
  onBack: () => void;
  reload: () => Promise<void>;
}) {
  const give = account.useGiveSignIn?.();
  const [email, setEmail] = useState(child.signIn.email ?? "");
  const [said, setSaid] = useState<string | null>(null);
  const { busy, problem, run } = useCall();
  const name = child.firstName;
  if (said) {
    return (
      <Page
        back={name}
        onBack={onBack}
        title="Their own sign-in"
        actions={<Button size="large" label="Done" onPress={onBack} />}
      >
        <NoticeCard title={said} />
      </Page>
    );
  }
  return (
    <Form
      onSubmit={() => {
        if (!give) return;
        void run(async () => {
          const { state } = await forgetAfter(give, {
            personId: child.personId,
            email: email.trim(),
          });
          await reload();
          setSaid(
            state === "added"
              ? `${name} can sign in to the app with ${email.trim()}.`
              : "We'll check that address and let you know.",
          );
        });
      }}
    >
      <Page
        back={name}
        onBack={() => {
          if (!busy) onBack();
        }}
        title="Their own sign-in"
        problem={problem}
        actions={<Button size="large" submit label="Save" busy={busy} />}
      >
        <Text>{`${name} sees their own bookings and plans, and nothing of yours.`}</Text>
        <Field
          label={`${name}'s email`}
          need="required"
          missing="Add their email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          value={email}
          onChangeText={setEmail}
        />
      </Page>
    </Form>
  );
}

function TakeOff({
  account,
  child,
  onBack,
  reload,
  onGone,
}: {
  account: YourFamilyHooks;
  child: FamilyChild;
  onBack: () => void;
  reload: () => Promise<void>;
  onGone: () => void;
}) {
  const remove = account.useRemoveChild?.();
  const { busy, problem, run } = useCall();
  const name = child.firstName;
  return (
    <Page
      back={name}
      onBack={() => {
        if (!busy) onBack();
      }}
      title={`Take ${name} off your account?`}
      problem={problem}
      actions={
        <Button
          size="large"
          destructive
          label={child.plans.length ? "Ask to take them off" : "Take them off"}
          busy={busy}
          onPress={() => {
            if (!remove) return;
            void run(async () => {
              const { state } = await remove.mutateAsync({ personId: child.personId });
              await reload();
              if (state === "removed") onGone();
              else onBack();
            });
          }}
        />
      }
    >
      <Text>
        {child.plans.length
          ? `${name} has a plan, so we'll check with you first. Nothing changes until then.`
          : `You stop seeing and booking for ${name}. Bookings already made stay.`}
      </Text>
    </Page>
  );
}

/** What happens on the birthday that makes them too old for the plan: whoever pays chooses. */
function ChooseNext({
  account,
  birthday,
  back,
  onBack,
  reload,
}: {
  account: YourFamilyHooks;
  birthday: TooOld;
  back: string;
  onBack: () => void;
  reload: () => Promise<void>;
}) {
  const options = (account.useTooOldOptions ?? NO_OPTIONS)(birthday.id);
  const answer = account.useTooOldAnswer?.();
  const [picked, setPicked] = useState<string | null>(null);
  const { busy, problem, setProblem, run } = useCall();
  const data = options.data;
  return (
    <Page
      back={back}
      onBack={() => {
        if (!busy) onBack();
      }}
      title={`From ${formatDay(birthday.happensOn)}`}
      line={`${birthday.firstName} turns ${birthday.age} on ${formatDay(birthday.birthday)}`}
      problem={problem ?? (options.error ? "We could not load the plans." : null)}
      actions={
        data ? (
          <Button
            size="large"
            label="Save"
            busy={busy}
            onPress={() => {
              if (!picked) {
                setProblem("Choose a plan, or end this one");
                return;
              }
              if (!answer) return;
              const [planId, priceId] = picked.split(" ");
              void run(async () => {
                await answer.mutateAsync(
                  picked === END
                    ? { id: birthday.id, what: "end" }
                    : {
                        id: birthday.id,
                        what: "move",
                        planId: planId ?? "",
                        ...(priceId ? { priceId } : {}),
                      },
                );
                await reload();
                onBack();
              });
            }}
          />
        ) : null
      }
    >
      {data ? (
        <View accessibilityRole="radiogroup" accessibilityLabel="What happens then">
          <List>
            {data.options.map((o) => {
              const key = `${o.planId} ${o.priceId ?? ""}`;
              return (
                <OptionRow
                  key={key}
                  title={`Move to ${o.planTitle}`}
                  detail={tooOldOptionPrice(o, data.currency)}
                  selected={picked === key}
                  onPress={() => {
                    setPicked(key);
                    setProblem(null);
                  }}
                />
              );
            })}
            <OptionRow
              title={`End ${birthday.planTitle}`}
              detail="No more payments"
              selected={picked === END}
              onPress={() => {
                setPicked(END);
                setProblem(null);
              }}
            />
          </List>
        </View>
      ) : options.error ? null : (
        <ActivityIndicator color={theme.color.muted} />
      )}
      <Text tone="muted">Nothing is charged today. You can change this until then.</Text>
    </Page>
  );
}

const END = "end";
const NO_OPTIONS: FamilyHooks["useTooOldOptions"] = () => ({
  data: undefined,
  isPending: false,
  error: null,
});

/** For a child, or someone just grown: their parents here, and who still sees and books for them. */
function YourParents({
  account,
  family,
  reload,
}: {
  account: YourFamilyHooks;
  family: FamilyView;
  reload: () => Promise<void>;
}) {
  const keep = account.useKeepParent?.();
  const { busy, problem, run } = useCall();
  const { self } = family;
  if (!self.parents.length) return null;
  return (
    <View style={styles.part}>
      <GroupHeading label="Your parents and guardians" hasCount={false} />
      {self.turns18On ? (
        <Text>
          {`You turn 18 on ${formatDay(self.turns18On)}. From then only people you say yes to can see and book for you.`}
        </Text>
      ) : null}
      {problem ? (
        <View accessibilityRole="alert">
          <Banner tone="attention" message={problem} />
        </View>
      ) : null}
      <List>
        {self.parents.map((p) => (
          <ItemRow
            key={p.personId}
            title={p.name}
            detail={
              self.mayChoose
                ? p.kept
                  ? "Can see and book for you"
                  : p.access === "ended"
                    ? "Can't see or book for you"
                    : "Can't see or book for you once you're 18"
                : "Can see and book for you"
            }
            hasStatus={Boolean(self.mayChoose && keep)}
            status={p.kept ? "Stop this" : "Say yes"}
            strongStatus
            {...(self.mayChoose && keep && !busy
              ? {
                  onPress: () =>
                    void run(async () => {
                      await keep.mutateAsync({ guardianId: p.personId, keep: !p.kept });
                      await reload();
                    }),
                }
              : {})}
          />
        ))}
      </List>
    </View>
  );
}

/** The names alone, for an app whose client was made before stage 163. */
function NamesOnly({ account }: { account: Pick<AccountHooks, "useFamily"> }) {
  const family = account.useFamily();
  if (family.isPending) return <ActivityIndicator color={theme.color.muted} />;
  if (family.error || !family.data) {
    return <Text accessibilityRole="alert">We could not load your family.</Text>;
  }
  const { dependants, guardians } = family.data;
  const group = (label: string, people: readonly { personId: string; name: string }[]) =>
    people.length ? (
      <View style={styles.part}>
        <GroupHeading label={label} hasCount={false} />
        <List>
          {people.map((p) => (
            <ItemRow key={p.personId} title={p.name} hasDetail={false} hasStatus={false} />
          ))}
        </List>
      </View>
    ) : null;
  return (
    <>
      {group("You act for", dependants)}
      {group("A parent or guardian who acts for you", guardians)}
      {!dependants.length && !guardians.length ? (
        <Text tone="muted">Nobody is linked to your account.</Text>
      ) : null}
      <Text>To book for a child or agree for them, ask us to link them to your account.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  part: { gap: theme.space.sm },
});
