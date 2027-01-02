// A form to fill in, for the mobile app (stage 29 step 4): the native skin over the same headless
// entry as the web block, with every question kind the question schema has, then its thank-you.
// `FormScreen` opens a form by its address; `LinkedFormScreen` opens a signed-in member's own
// personal link from Needs your attention (`me.attention`, kind form_to_fill, by the link's id):
// the app's prompt to answer the feedback after a class.
//
// It holds no rules: who may answer, once only, the spam checks and the caps are the host's, and
// its answer is the one shown; the answers are checked first with the host's own check, for the
// words beside each question. A member in the app is signed in, so the host asks no spam check of
// them; for a visitor on a public form, the app passes its Turnstile widget (`Turnstile`, in a web
// view), and the host's token of when the form was shown travels with the send. What a person
// types stays in this screen's state and nowhere else. No pack has an app block for what comes next
// yet, so `next` is the app's to fill.
import {
  askedYesOrNo,
  asksForName,
  type DraftValue,
  type Filler,
  type FormsHooks,
  isAsked,
  nameParts,
  type OpenedForm,
  type QuestionItem,
  ratingLabel,
  ratingValues,
  refusalOf,
} from "@composable-os/pack-forms/client";
import { Check } from "lucide-react-native";
import { type ComponentType, type ReactNode, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { DoneMark } from "../native-base/done-mark.tsx";
import { Field, fieldLabel, OPTIONAL } from "../native-base/field.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** The app's Turnstile widget (in a web view): `onToken` with a token, null when it expires. */
export type NativeTurnstile = ComponentType<{ onToken: (token: string | null) => void }>;

/** Rich text's inline runs as text: bold and italic kept, links drawn as their words. */
function inlineText(content: unknown[]): string {
  return content
    .map((run) => {
      const r = run as { type?: string; text?: string };
      return r.type === "break" ? "\n" : r.type === "text" ? (r.text ?? "") : "";
    })
    .join("");
}

function Choice({
  label,
  checked,
  several,
  invalid,
  onPress,
}: {
  label: string;
  checked: boolean;
  several: boolean;
  invalid: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={several ? "checkbox" : "radio"}
      aria-checked={checked}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.option, checked ? styles.optionOn : null, invalid ? styles.invalid : null]}
    >
      <View style={[styles.mark, several ? null : styles.round, checked ? styles.markOn : null]} />
      <Text style={styles.optionLabel}>{label}</Text>
    </Pressable>
  );
}

/**
 * An option as a rounded button that turns dark with a tick, or (`half`) one side of Yes and No,
 * joined in one control.
 */
function Chip({
  label,
  checked,
  several,
  invalid,
  half,
  onPress,
}: {
  label: string;
  checked: boolean;
  several: boolean;
  invalid: boolean;
  half?: "left" | "right" | undefined;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole={several ? "checkbox" : "radio"}
      aria-checked={checked}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.chip,
        half ? styles.half : null,
        half === "left" ? styles.left : half === "right" ? styles.right : null,
        invalid ? styles.invalid : null,
        checked ? styles.chipOn : null,
      ]}
    >
      {checked && !half ? (
        <Check size={16} strokeWidth={2.5} color={theme.color.background} />
      ) : null}
      <Text style={[styles.optionLabel, checked ? styles.chipOnLabel : null]}>{label}</Text>
    </Pressable>
  );
}

/** One question (or a heading or paragraph), drawn by its kind. */
export function NativeQuestion({
  item,
  value,
  error,
  onChange,
}: {
  item: QuestionItem;
  value: DraftValue | undefined;
  error?: string | undefined;
  onChange: (value: DraftValue) => void;
}) {
  if (item.kind === "heading") {
    return (
      <Text accessibilityRole="header" style={styles.heading}>
        {item.text}
      </Text>
    );
  }
  if (item.kind === "paragraph") return <Text>{inlineText(item.content)}</Text>;
  // Only an optional question is marked (screen standard E2, ADR 1317), in native-base's words.
  const need = item.required ? "required" : "optional";
  const required = item.required ? "" : ` ${OPTIONAL}`;
  const notes = (
    <>
      {item.kind !== "consent" && item.help ? <Text tone="muted">{item.help}</Text> : null}
      {error &&
      (item.kind === "consent" ||
        item.kind === "choice" ||
        item.kind === "rating" ||
        item.kind === "yesNo") ? (
        <Text tone="danger">{error}</Text>
      ) : null}
    </>
  );
  if (item.kind === "consent" && !askedYesOrNo(item)) {
    return (
      <View style={styles.question}>
        <Choice
          label={`${item.words}${required}`}
          checked={value === true}
          several
          invalid={Boolean(error)}
          onPress={() => onChange(value !== true)}
        />
        {notes}
      </View>
    );
  }
  if (
    item.kind === "choice" ||
    item.kind === "rating" ||
    item.kind === "yesNo" ||
    item.kind === "consent"
  ) {
    const options =
      item.kind === "choice"
        ? item.options.map((o) => ({ value: o as string | number | boolean, label: o }))
        : item.kind === "rating"
          ? ratingValues(item).map((n) => ({ value: n, label: ratingLabel(item, n) }))
          : [
              { value: true, label: "Yes" },
              { value: false, label: "No" },
            ];
    const several = item.kind === "choice" && item.multiple === true;
    const chosen = (v: string | number | boolean) =>
      several ? Array.isArray(value) && value.includes(v as string) : value === v;
    const pick = (v: string | number | boolean) => {
      if (!several) return onChange(v);
      const now = Array.isArray(value) ? value : [];
      onChange(now.includes(v as string) ? now.filter((x) => x !== v) : [...now, v as string]);
    };
    if (item.kind === "yesNo" || item.kind === "consent") {
      const words = item.kind === "consent" ? item.words : item.label;
      return (
        <View style={styles.question} accessibilityRole="radiogroup" accessibilityLabel={words}>
          <View style={styles.beside}>
            <Text style={[styles.label, styles.fill]}>
              {words}
              {required}
            </Text>
            <View style={styles.halves}>
              {options.map((option, i) => (
                <Chip
                  key={option.label}
                  label={option.label}
                  checked={chosen(option.value)}
                  several={false}
                  invalid={Boolean(error)}
                  half={i ? "right" : "left"}
                  onPress={() => pick(option.value)}
                />
              ))}
            </View>
          </View>
          {notes}
        </View>
      );
    }
    const Drawn = item.kind === "choice" ? Chip : Choice;
    return (
      <View
        style={styles.question}
        accessibilityRole={several ? undefined : "radiogroup"}
        accessibilityLabel={item.label}
      >
        <Text style={styles.label}>
          {item.label}
          {required}
        </Text>
        {notes}
        <View style={styles.row}>
          {options.map((option) => (
            <Drawn
              key={String(option.value)}
              label={option.label}
              checked={chosen(option.value)}
              several={several}
              invalid={Boolean(error)}
              onPress={() => pick(option.value)}
            />
          ))}
        </View>
      </View>
    );
  }
  if (asksForName(item)) {
    // One name asked in two boxes under the question's own words, answered as one name.
    const { firstName, lastName } = nameParts(value);
    const max = item.kind === "text" ? (item.max ?? 200) : 200;
    return (
      <View style={styles.question}>
        {/* "Your name" over First name and Last name says nothing more: it is heard, not drawn. */}
        {/^(?:your |full )?name$/i.test(item.label.trim()) && item.required ? null : (
          <Text style={styles.label}>
            {item.label}
            {required}
          </Text>
        )}
        {item.help ? <Text tone="muted">{item.help}</Text> : null}
        <View style={styles.names}>
          <View style={styles.fill}>
            <Field
              label="First name"
              // Heard with the question: its words are drawn apart from the boxes.
              accessibilityLabel={fieldLabel(`${item.label}, First name`, need, error)}
              {...(item.required
                ? { need: "required" as const, missing: error ?? "" }
                : { need: undefined })}
              error={error ?? null}
              value={firstName}
              autoComplete="given-name"
              autoCapitalize="words"
              maxLength={max}
              onChangeText={(v) => onChange([v, lastName])}
            />
          </View>
          <View style={styles.fill}>
            <Field
              label="Last name"
              {...(item.required ? { need: "optional" as const } : {})}
              value={lastName}
              autoComplete="family-name"
              autoCapitalize="words"
              maxLength={max}
              onChangeText={(v) => onChange([firstName, v])}
            />
          </View>
        </View>
      </View>
    );
  }
  const text = typeof value === "string" ? value : "";
  return (
    <View style={styles.question}>
      <Field
        label={item.label}
        need={need}
        // The filler checks the same `required` and says what is wrong in `error`.
        missing={error ?? ""}
        error={error ?? null}
        value={text}
        onChangeText={(v) => onChange(v)}
        multiline={item.kind === "text" && item.long === true}
        maxLength={item.kind === "text" ? (item.max ?? (item.long ? 5000 : 200)) : undefined}
        keyboardType={
          item.kind === "email"
            ? "email-address"
            : item.kind === "phone"
              ? "phone-pad"
              : item.kind === "number"
                ? "decimal-pad"
                : "default"
        }
        autoCapitalize={item.kind === "email" ? "none" : "sentences"}
        autoComplete={item.kind === "email" ? "email" : item.kind === "phone" ? "tel" : undefined}
        placeholder={item.kind === "date" ? "YYYY-MM-DD" : undefined}
        numberOfLines={item.kind === "text" && item.long ? 6 : 1}
      />
      {item.help ? <Text tone="muted">{item.help}</Text> : null}
    </View>
  );
}

function nameOf(item: QuestionItem): string {
  if (!isAsked(item)) return "";
  return (item.kind === "consent" ? item.words : item.label).slice(0, 80);
}

/** A form being filled: its questions, what to fix, the spam check where asked, and the send. */
export function NativeFormFields({
  form,
  filler,
  Turnstile,
}: {
  form: OpenedForm;
  filler: Filler;
  Turnstile?: NativeTurnstile | undefined;
}) {
  // The spam check's token, and the send count it was given at: the host uses a token up when it
  // checks it, so after a send that was not taken the widget is drawn afresh (its `key`) and the
  // old token is never sent again.
  const [check, setCheck] = useState<{ at: number; token: string | null } | null>(null);
  const token = check?.at === filler.refused ? check.token : null;
  const faults = filler.items.filter((item) => filler.errors[item.key]);
  return (
    <View style={styles.body}>
      {faults.length || filler.problem ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.summary}>
          <Text style={styles.label}>
            {faults.length ? "Some answers need another look" : "Your answers were not sent"}
          </Text>
          {filler.problem && filler.problem.kind !== "answers" ? (
            <Text tone="danger">{filler.problem.message}</Text>
          ) : null}
          {faults.map((item) => (
            <Text key={item.key} tone="danger">
              {nameOf(item)}: {filler.errors[item.key]}
            </Text>
          ))}
        </View>
      ) : null}
      {filler.items.map((item) => (
        <NativeQuestion
          key={item.key}
          item={item}
          value={filler.draft[item.key]}
          error={filler.errors[item.key]}
          onChange={(v) => filler.set(item.key, v)}
        />
      ))}
      {form.turnstile ? (
        Turnstile ? (
          <Turnstile
            key={filler.refused}
            onToken={(next) =>
              // The same token told again changes nothing: a widget may tell it on every draw.
              setCheck((now) =>
                now?.at === filler.refused && now.token === next
                  ? now
                  : { at: filler.refused, token: next },
              )
            }
          />
        ) : (
          <Text tone="muted">This form cannot be sent from the app just now.</Text>
        )
      ) : null}
      <Button
        label={form.sendLabel ?? "Send"}
        size="large"
        busy={filler.status === "sending"}
        disabled={form.turnstile && !Turnstile}
        onPress={() => {
          void filler.send(form.turnstile ? { turnstileToken: token } : {});
        }}
      />
    </View>
  );
}

/** What the app gives the form beside its hooks. */
export interface NativeFormLook {
  /** Where the form's picture is served from. Without it the form is drawn with none. */
  mediaUrl?: (id: string, width: number) => string;
  /**
   * What the app offers once the answers are sent, for a form the business turned it on for
   * (`nextStep`): another pack's block with its own hooks. It draws nothing with nothing to offer.
   */
  next?: (given: { picture: string | null }) => ReactNode;
}

/**
 * The thank-you: by the name just typed, in the business's own words, with the mobile and the
 * question as typed. When they will hear back is the business's to promise, so only its words say.
 */
function Thanks({ form, sent }: { form: OpenedForm; sent: Filler["sent"] }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.body}>
      <DoneMark />
      <Text accessibilityRole="header" size="title" weight="semibold">
        {sent?.firstName ? `Thanks, ${sent.firstName}` : "Thanks"}
      </Text>
      <Text>{form.thanks ?? "Your answers were sent."}</Text>
      {sent?.phone ? (
        <Text>
          {sent.phone.label}: <Text weight="semibold">{sent.phone.value}</Text>
        </Text>
      ) : null}
      {sent?.message ? (
        <View
          accessible
          accessibilityLabel={`${sent.message.label}: ${sent.message.value}`}
          style={styles.bubble}
        >
          <Text>{sent.message.value}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Opened({
  form,
  filler,
  Turnstile,
  onDone,
  mediaUrl,
  next,
}: {
  form: OpenedForm;
  filler: Filler;
  Turnstile?: NativeTurnstile | undefined;
  onDone?: (() => void) | undefined;
} & NativeFormLook) {
  const [broken, setBroken] = useState(false);
  const picture = form.picture && mediaUrl && !broken ? mediaUrl(form.picture.id, 1200) : null;
  if (filler.status === "sent") {
    return (
      <Screen>
        <View style={styles.body}>
          <Thanks form={form} sent={filler.sent} />
          {form.nextStep ? next?.({ picture }) : null}
          {onDone ? <Button label="Done" onPress={onDone} /> : null}
        </View>
      </Screen>
    );
  }
  return (
    <Screen title={form.title ?? "Form"}>
      {form.intro ? <Text>{form.intro}</Text> : null}
      {picture ? (
        <Image
          source={{ uri: picture }}
          style={styles.picture}
          accessibilityIgnoresInvertColors
          {...(form.picture?.alt
            ? { accessibilityLabel: form.picture.alt }
            : { accessible: false })}
          onError={() => setBroken(true)}
        />
      ) : null}
      <NativeFormFields form={form} filler={filler} Turnstile={Turnstile} />
    </Screen>
  );
}

function NotOpen({ error, link }: { error: unknown; link: boolean }) {
  if (!error) {
    return (
      <Screen>
        <PageSkeleton shape="form" label="the form" />
      </Screen>
    );
  }
  const refusal = refusalOf(error);
  return (
    <Screen>
      <Text accessibilityRole="alert">
        {refusal.kind === "offline" || refusal.kind === "other" || refusal.kind === "later"
          ? "This form could not be opened just now. Try again shortly."
          : link
            ? "This link cannot be used: it may have been used already or have expired."
            : "This form is not taking answers just now."}
      </Text>
    </Screen>
  );
}

/** A form by its address, in the app. `Turnstile`: the app's widget, for a visitor's public form. */
export function FormScreen({
  forms,
  slug,
  Turnstile,
  onDone,
  ...look
}: {
  forms: Pick<FormsHooks, "useForm" | "useAnswer">;
  slug: string;
  Turnstile?: NativeTurnstile;
  onDone?: () => void;
} & NativeFormLook) {
  const opened = forms.useForm({ slug });
  const filler = forms.useAnswer(opened.data, { via: "app", reopen: opened.refetch });
  if (!opened.data) return <NotOpen error={opened.error} link={false} />;
  return (
    <Opened form={opened.data} filler={filler} Turnstile={Turnstile} onDone={onDone} {...look} />
  );
}

/**
 * A signed-in member's own personal link (or a child's they are a guardian of), opened from Needs
 * your attention by the link's id. Answered once; the item goes once sent.
 */
export function LinkedFormScreen({
  forms,
  linkId,
  onDone,
  ...look
}: {
  forms: Pick<FormsHooks, "useLinkedForm" | "useAnswerLinked">;
  linkId: string;
  onDone?: () => void;
} & Omit<NativeFormLook, "next">) {
  const opened = forms.useLinkedForm(linkId);
  const filler = forms.useAnswerLinked(opened.data, linkId, opened.refetch);
  if (!opened.data) return <NotOpen error={opened.error} link />;
  return <Opened form={opened.data} filler={filler} onDone={onDone} {...look} />;
}

const styles = StyleSheet.create({
  body: { gap: theme.space.md },
  question: { gap: theme.space.xs },
  heading: {
    fontSize: theme.font.body + 2,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  label: {
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  fill: { flex: 1, minWidth: 0 },
  names: { flexDirection: "row", gap: theme.space.sm, alignItems: "flex-start" },
  beside: { flexDirection: "row", alignItems: "center", gap: theme.space.md },
  halves: { flexDirection: "row" },
  chip: {
    minHeight: 44,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.xs,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: 22,
  },
  chipOn: { borderColor: theme.color.text, backgroundColor: theme.color.text },
  chipOnLabel: { color: theme.color.background },
  half: { minWidth: 56, justifyContent: "center", borderRadius: 0 },
  left: { borderTopLeftRadius: theme.radius, borderBottomLeftRadius: theme.radius },
  right: {
    marginLeft: -1,
    borderTopRightRadius: theme.radius,
    borderBottomRightRadius: theme.radius,
  },
  picture: { width: "100%", height: 160, borderRadius: 12, backgroundColor: theme.color.surface },
  bubble: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm + 4,
    borderRadius: 16,
    borderBottomRightRadius: 4,
    backgroundColor: theme.color.surface,
  },
  row: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.xs },
  option: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.sm + 4,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
  },
  optionOn: { borderColor: theme.color.mark, backgroundColor: theme.color.surface },
  invalid: { borderColor: theme.color.danger },
  optionLabel: {
    fontSize: theme.font.body,
    color: theme.color.text,
    fontFamily: theme.font.family,
    flexShrink: 1,
  },
  mark: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: theme.color.muted,
    borderRadius: 4,
  },
  round: { borderRadius: 10 },
  markOn: { borderColor: theme.color.primary, backgroundColor: theme.color.primary },
  summary: {
    gap: theme.space.xs,
    padding: theme.space.sm + 4,
    borderWidth: 2,
    borderColor: theme.color.danger,
    borderRadius: theme.radius,
  },
});
