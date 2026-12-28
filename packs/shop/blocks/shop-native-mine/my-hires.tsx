// Lockers and hire in the app (stage 185): what somebody has now with when it is due or next paid,
// giving a locker up, and taking a free one. Nothing is paid here: it goes on their next payment, and
// the host refuses one that needs a payment they don't have.
//
// Two ways in: `MyHiresScreen` is a section of My account for whoever has one, and the shop opens
// `MyHiresPage` for whoever may take one.

import { formatMajor } from "@composable-os/client";
import {
  canGiveUp,
  gaveUpWords,
  giveUpWords,
  type HireEach,
  type MyHire,
  type MyHires,
  mineWords,
  numberedUnits,
  type OpenHire,
  type ShopHooks,
  staffRefusal,
  wayLine,
  wayWords,
} from "@composable-os/pack-shop/client";
import { t } from "@composable-os/pack-shop/messages";
import { type ReactNode, useState } from "react";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { Page } from "../shop-native-parts/page.tsx";

export type MineHooks = Pick<ShopHooks, "useMyHires" | "useTakeOne" | "useGiveUp">;

function GiveUp({
  shop,
  hire,
  timezone,
  onBack,
  onDone,
}: {
  shop: Pick<ShopHooks, "useGiveUp">;
  hire: MyHire;
  timezone: string | null;
  onBack: () => void;
  onDone: (said: string) => void;
}) {
  const give = shop.useGiveUp();
  const [problem, setProblem] = useState<string | null>(null);
  async function submit() {
    setProblem(null);
    try {
      const { due } = await give.mutateAsync({ id: hire.id });
      onDone(gaveUpWords(hire, due, timezone));
    } catch (error) {
      setProblem(staffRefusal(error));
    }
  }
  return (
    <Page
      back={t("shop.yours")}
      onBack={onBack}
      title={t("shop.giveUpTitle", { what: hire.name })}
      problem={problem}
      foot={
        <>
          <Button
            size="large"
            destructive
            label={t("shop.giveUp")}
            busy={give.isPending}
            onPress={() => void submit()}
          />
          <Button size="large" quiet label={t("shop.keepIt")} onPress={onBack} />
        </>
      }
    >
      <Text>{giveUpWords(hire, timezone)}</Text>
    </Page>
  );
}

function Take({
  shop,
  hire,
  data,
  onBack,
  onDone,
}: {
  shop: Pick<ShopHooks, "useTakeOne">;
  hire: OpenHire;
  data: Pick<MyHires, "currency" | "timezone">;
  onBack: () => void;
  onDone: (said: string) => void;
}) {
  const take = shop.useTakeOne();
  const { units } = hire;
  const [unit, setUnit] = useState<string | null>(units[0]?.id ?? null);
  const [each, setEach] = useState<HireEach | null>(hire.ways[0]?.each ?? null);
  const [problem, setProblem] = useState<string | null>(null);
  const way = hire.ways.find((w) => w.each === each) ?? hire.ways[0];
  // Several alike have nothing to choose between, unless each is somewhere: then they see where.
  const numbered = numberedUnits(hire);
  const choose = numbered || units.some((u) => u.place);
  const picked = units.find((u) => u.id === unit);

  async function submit() {
    if (!way) return;
    setProblem(null);
    try {
      const made = await take.mutateAsync({
        hire: hire.id,
        each: way.each,
        ...(choose && unit ? { unit } : {}),
      });
      onDone(t("shop.isYours", { what: made.name || hire.name }));
    } catch (error) {
      setProblem(staffRefusal(error));
    }
  }
  return (
    <Page
      back={t("shop.yours")}
      onBack={onBack}
      title={hire.name}
      line={hire.description}
      problem={problem}
      footLine={way?.price ? t(way.each === "once" ? "shop.onNextOnce" : "shop.onNext") : null}
      foot={
        <Button
          size="large"
          label={numbered && picked ? t("shop.takeWhich", { what: picked.name }) : t("shop.takeIt")}
          busy={take.isPending}
          disabled={!way || !hire.left}
          onPress={() => void submit()}
        />
      }
    >
      {choose ? (
        <>
          <GroupHeading label={t("shop.pickOne")} hasCount={false} />
          <List>
            {units.map((u, i) => (
              <OptionRow
                key={u.id}
                divider={i > 0}
                title={u.name}
                hasDetail={Boolean(u.size || u.place)}
                detail={[u.size, u.place].filter(Boolean).join(" · ")}
                selected={u.id === unit}
                onPress={() => setUnit(u.id)}
              />
            ))}
          </List>
        </>
      ) : null}
      <GroupHeading label={t("shop.howPaid")} hasCount={false} />
      <List>
        {hire.ways.map((w, i) => (
          <OptionRow
            key={w.each}
            divider={i > 0}
            title={w.price ? formatMajor(w.price, data.currency) : t("shop.free")}
            detail={wayLine(w, hire.dueBack, data.timezone)}
            selected={w.each === way?.each}
            onPress={() => setEach(w.each)}
          />
        ))}
      </List>
    </Page>
  );
}

type Step = { giveUp: MyHire } | { take: OpenHire } | null;

/** What they have and what they can take; `frame` draws the page round it. */
function Hires({ shop, frame }: { shop: MineHooks; frame: (inside: ReactNode) => ReactNode }) {
  const { data, isPending, error, refetch } = shop.useMyHires();
  const [step, setStep] = useState<Step>(null);
  const [said, setSaid] = useState<string | null>(null);
  if (isPending) {
    return frame(<PageSkeleton shape="list" label="what you have on hire" />);
  }
  if (error || !data) {
    return frame(<Text accessibilityRole="alert">{t("shop.notLoaded")}</Text>);
  }
  const done = (words: string) => {
    setStep(null);
    setSaid(words);
    void refetch?.();
  };
  if (step && "giveUp" in step) {
    return (
      <GiveUp
        shop={shop}
        hire={step.giveUp}
        timezone={data.timezone}
        onBack={() => setStep(null)}
        onDone={done}
      />
    );
  }
  if (step) {
    return (
      <Take shop={shop} hire={step.take} data={data} onBack={() => setStep(null)} onDone={done} />
    );
  }
  return frame(
    <>
      {said ? <Banner message={said} /> : null}
      {data.mine.length ? (
        <>
          <GroupHeading label={t("shop.yoursNow")} hasCount={false} />
          <List>
            {data.mine.map((hire, i) =>
              canGiveUp(hire) ? (
                <ItemRow
                  key={hire.id}
                  divider={i > 0}
                  title={hire.name}
                  detail={mineWords(hire, data)}
                  onPress={() => setStep({ giveUp: hire })}
                />
              ) : (
                <Row key={hire.id} title={hire.name} detail={mineWords(hire, data)} />
              ),
            )}
          </List>
        </>
      ) : (
        <Text>{t("shop.yoursNone")}</Text>
      )}
      {data.open.length ? (
        <>
          <GroupHeading label={t("shop.toTake")} hasCount={false} />
          <List>
            {data.open.map((hire, i) => {
              const way = hire.ways[0];
              const line = [
                way ? wayWords(way, hire.dueBack, data.currency, data.timezone) : null,
                t("shop.freeNow", { count: hire.left }),
              ]
                .filter(Boolean)
                .join(" · ");
              return hire.left && way ? (
                <ItemRow
                  key={hire.id}
                  divider={i > 0}
                  title={hire.name}
                  detail={line}
                  onPress={() => setStep({ take: hire })}
                />
              ) : (
                <Row key={hire.id} title={hire.name} detail={line} />
              );
            })}
          </List>
        </>
      ) : null}
    </>,
  );
}

/** The section of My account. */
export function MyHiresScreen({ shop }: { shop: MineHooks }) {
  return (
    <Hires shop={shop} frame={(inside) => <Screen title={t("shop.yours")}>{inside}</Screen>} />
  );
}

/** The same, opened from the shop. */
export function MyHiresPage({
  shop,
  back,
  onBack,
}: {
  shop: MineHooks;
  back: string;
  onBack: () => void;
}) {
  return (
    <Hires
      shop={shop}
      frame={(inside) => (
        <Page back={back} onBack={onBack} title={t("shop.yours")}>
          {inside}
        </Page>
      )}
    />
  );
}
