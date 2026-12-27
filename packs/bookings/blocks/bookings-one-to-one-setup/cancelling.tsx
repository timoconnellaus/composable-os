// The Cancelling part of a one to one's set-up (stage 174, ADR 2340), as sentences: free until,
// what it costs then, later steps, and until when moving is free. Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "set-up-a-one-to-one").
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "../ui-button/button.tsx";
import { Input } from "../ui-input/input.tsx";
import { SelectItem } from "../ui-select/select.tsx";
import { SettingChoice, SettingLine } from "../ui-setting-sentence/setting-sentence.tsx";
import {
  type CancelDraft,
  type DraftCost,
  type DraftStep,
  type DraftWhen,
  dayWords,
  nextStep,
} from "./cancel-draft.ts";

const BEFORE = [0, 60, 120, 240, 720, 1440, 2880];
const SHARES = [25, 50, 75, 100];
const DAYS = [0, 1, 2, 3];
const CLOCK = "clock";

const withNow = (choices: readonly number[], now: number | null) =>
  [...new Set([...choices, ...(now === null ? [] : [now])])].sort((a, b) => a - b);

const timeOf = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const minuteOf = (time: string): number | null => {
  const [h, m] = time.split(":").map(Number);
  return h === undefined || m === undefined || Number.isNaN(h + m) ? null : h * 60 + m;
};

/** So long before, or a time of day on some day before. */
function When({
  nth,
  when,
  words,
  onChange,
}: {
  nth: number;
  when: DraftWhen;
  words: (minutes: number) => string;
  onChange: (when: Partial<DraftWhen>) => void;
}) {
  return (
    <>
      <SettingChoice
        aria-label={t("gym.setUp.whenLabel", { nth })}
        value={when.at === null ? String(when.minutes ?? 0) : CLOCK}
        onValueChange={(next) =>
          onChange(next === CLOCK ? { at: 17 * 60 } : { at: null, minutes: Number(next) })
        }
      >
        {withNow(BEFORE, when.minutes).map((n) => (
          <SelectItem key={n} value={String(n)}>
            {words(n)}
          </SelectItem>
        ))}
        <SelectItem value={CLOCK}>{t("gym.setUp.timeOfDay")}</SelectItem>
      </SettingChoice>
      {when.at === null ? null : (
        <>
          <Input
            type="time"
            className="w-32 max-md:h-11"
            aria-label={t("gym.setUp.clockLabel", { nth })}
            value={timeOf(when.at)}
            onChange={(e) => {
              const at = minuteOf(e.target.value);
              if (at !== null) onChange({ at });
            }}
          />
          <SettingChoice
            aria-label={t("gym.setUp.whenLabel", { nth })}
            value={String(when.days)}
            onValueChange={(days) => onChange({ days: Number(days) })}
          >
            {withNow(DAYS, when.days).map((n) => (
              <SelectItem key={n} value={String(n)}>
                {dayWords(n)}
              </SelectItem>
            ))}
          </SettingChoice>
        </>
      )}
    </>
  );
}

function Cost({
  nth,
  cost,
  symbol,
  onChange,
}: {
  nth: number;
  cost: DraftCost;
  symbol: string;
  onChange: (cost: Partial<DraftCost>) => void;
}) {
  return (
    <>
      <SettingChoice
        aria-label={t("gym.setUp.costLabel", { nth })}
        value={cost.costs === "share" ? `share:${cost.share ?? 50}` : cost.costs}
        onValueChange={(next) => {
          const [costs, share] = next.split(":");
          onChange({ costs: costs as DraftCost["costs"], share: share ? Number(share) : null });
        }}
      >
        <SelectItem value="uses">{t("gym.setUp.costUses")}</SelectItem>
        {withNow(SHARES, cost.share).map((share) => (
          <SelectItem key={share} value={`share:${share}`}>
            {t("gym.setUp.costShare", { share })}
          </SelectItem>
        ))}
        <SelectItem value="amount">{t("gym.setUp.costAmount")}</SelectItem>
        <SelectItem value="no">{t("gym.setUp.costNo")}</SelectItem>
      </SettingChoice>
      {cost.costs === "amount" ? (
        <>
          <span>{symbol}</span>
          <Input
            className="w-24 max-md:h-11"
            inputMode="decimal"
            aria-label={t("gym.setUp.amountLabel", { nth })}
            value={cost.amount}
            onChange={(e) => onChange({ amount: e.target.value })}
          />
        </>
      ) : null}
    </>
  );
}

export function Cancelling({
  cancel,
  late,
  symbol,
  words,
  onChange,
  onLate,
}: {
  cancel: CancelDraft;
  /** Until so long before it is free, in minutes. */
  late: number;
  symbol: string;
  /** "24 hours before". */
  words: (minutes: number) => string;
  onChange: (cancel: Partial<CancelDraft>) => void;
  onLate: (minutes: number) => void;
}) {
  const stepAt = (key: string, values: Partial<DraftStep>) =>
    onChange({ steps: cancel.steps.map((s) => (s.key === key ? { ...s, ...values } : s)) });
  // Free until it starts: nothing it could cost after that.
  const always = cancel.at === null && late === 0;
  const last = cancel.steps.at(-1);
  return (
    <>
      <SettingLine>
        <span>{t("gym.setUp.freeUntil")}</span>
        <When
          nth={1}
          when={{ minutes: late, at: cancel.at, days: cancel.days }}
          words={words}
          onChange={({ minutes, ...rest }) => {
            if (Object.keys(rest).length) onChange(rest);
            if (typeof minutes === "number") onLate(minutes);
          }}
        />
        {always ? null : (
          <>
            <span>{t("gym.setUp.thenIt")}</span>
            <Cost nth={1} cost={cancel} symbol={symbol} onChange={onChange} />
          </>
        )}
      </SettingLine>
      {always
        ? null
        : cancel.steps.map((s, i) => (
            <SettingLine key={s.key}>
              <span>{t("gym.setUp.fromBefore")}</span>
              <When nth={i + 2} when={s} words={words} onChange={(w) => stepAt(s.key, w)} />
              <span>{t("gym.setUp.itThen")}</span>
              <Cost nth={i + 2} cost={s} symbol={symbol} onChange={(cost) => stepAt(s.key, cost)} />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="max-md:size-11"
                aria-label={t("gym.setUp.removeStep", { nth: i + 2 })}
                onClick={() => onChange({ steps: cancel.steps.filter((o) => o.key !== s.key) })}
              >
                <XIcon aria-hidden />
              </Button>
            </SettingLine>
          ))}
      {always || cancel.steps.length >= 2 ? null : (
        <Button
          type="button"
          variant="ghost"
          className="-ml-3 w-fit text-primary-ink max-md:h-11"
          onClick={() =>
            onChange({
              steps: [...cancel.steps, nextStep(last ? (last.minutes ?? 1440) : late || 1440)],
            })
          }
        >
          <PlusIcon aria-hidden />
          {t("gym.setUp.addStep")}
        </Button>
      )}
      <SettingLine>
        <span>{t("gym.setUp.moveUntil")}</span>
        <SettingChoice
          aria-label={t("gym.setUp.moveUntil")}
          value={cancel.moveMinutes === null ? "same" : String(cancel.moveMinutes)}
          onValueChange={(next) => onChange({ moveMinutes: next === "same" ? null : Number(next) })}
        >
          <SelectItem value="same">{t("gym.setUp.moveSame")}</SelectItem>
          {withNow(BEFORE, cancel.moveMinutes).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {words(n)}
            </SelectItem>
          ))}
        </SettingChoice>
      </SettingLine>
    </>
  );
}
