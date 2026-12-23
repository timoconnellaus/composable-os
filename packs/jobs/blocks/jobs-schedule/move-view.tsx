import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps, ReactNode } from "react";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { TextMessage } from "../ui-messages/messages.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { ToldCard } from "../ui-told-card/told-card.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface MoveVisitViewOptionCard {
  id: string;
  line: string;
  title: string;
  value: string;
  optionCardPress?: Partial<ComponentProps<typeof OptionCard>>;
  kind: NonNullable<ComponentProps<typeof OptionCard>["kind"]>;
}

export interface MoveVisitViewToldCard {
  id: string;
  how: string;
  who: string;
  words: string;
}

export interface MoveVisitViewToldCard2 {
  id: string;
  how: string;
  who: string;
  words?: string;
  told: boolean;
}

export interface MoveVisitViewProps {
  overran?: boolean;
  crewSick?: boolean;
  moved?: boolean;
  pageHeader: ReactNode;
  body: ReactNode;
  title: string;
  description: string;
  names: string;
  movePress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  reason: string;
  reasonSelect?: Partial<ComponentProps<typeof Select>>;
  meta: string;
  text: string;
  optionCards: MoveVisitViewOptionCard[];
  radioGroupRadioGroup?: Partial<ComponentProps<typeof RadioGroup>>;
  toldCards: MoveVisitViewToldCard[];
  toldCards2: MoveVisitViewToldCard2[];
  reasonOptions?: ReactNode;
  radioGroupOnValueChange?: ComponentProps<typeof RadioGroup>["onValueChange"];
  radioGroupValue?: ComponentProps<typeof RadioGroup>["value"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function MoveVisitView({
  overran = false,
  crewSick = false,
  moved = false,
  pageHeader,
  body,
  title,
  description,
  names,
  movePress,
  cancelPress,
  reason,
  reasonSelect,
  meta,
  text,
  optionCards,
  radioGroupRadioGroup,
  toldCards,
  toldCards2,
  reasonOptions,
  radioGroupOnValueChange,
  radioGroupValue,
  itemSheetOnOpenChange,
}: MoveVisitViewProps) {
  return (
    <div className="flex flex-col items-start">
      <div className="self-stretch" data-callers>
        {pageHeader}
      </div>
      <div
        className={cn(
          "flex flex-col md:px-6 md:pb-8 items-start self-stretch max-md:px-4 max-md:pb-6",
          ((!overran && !crewSick && !moved) || (!overran && !crewSick && moved)) &&
            "md:pt-4 max-md:gap-2",
          crewSick && "max-md:pt-4 md:gap-4 max-md:gap-5",
          !crewSick && "max-md:pt-3",
          overran && "gap-3",
          ((overran && !crewSick && !moved) || (!overran && crewSick && !moved)) && "md:pt-5",
        )}
        data-callers
      >
        {body}
      </div>
      {moved && (
        <>
          <div className="contents max-md:hidden">
            {/* On the action that raises it: toast.message(t("trade.moveVisit.toast.title", { when }), { description: t("trade.schedule.toast.told", { names }), action: undoAction }) */}
          </div>
          <div className="contents md:hidden">
            {/* On the action that raises it: toast.message(t("trade.moveVisit.toast.title", { when }), { description: t("trade.moveVisit.toast.told", { names }), action: undoAction }) */}
          </div>
        </>
      )}
      <>
        {!overran && !crewSick && !moved && (
          <AtWidth phone={false}>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title}
              description={description}
              footer={
                <>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="default"
                    size="default"
                    {...movePress}
                  >
                    {t("trade.moveVisit.move", { names })}
                  </Button>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="outline"
                    size="default"
                    {...cancelPress}
                  >
                    {t("trade.common.cancel")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-4 self-stretch">
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                        <Select defaultValue={reason} {...reasonSelect}>
                          <SelectTrigger className="h-9 self-stretch" size="default">
                            <SelectValue>
                              {reasonSelect?.value === undefined ? reason : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{reasonOptions}</SelectContent>
                        </Select>
                      </>
                    }
                  </Field>
                  <TextMessage
                    className="self-stretch"
                    from="them"
                    hasMeta
                    meta={meta}
                    text={text}
                  />
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.newTime")}
                    </span>
                    <RadioGroup
                      className="self-stretch w-auto"
                      value={radioGroupValue}
                      onValueChange={radioGroupOnValueChange}
                      {...radioGroupRadioGroup}
                    >
                      {optionCards.map((optionCard) => (
                        <OptionCard
                          key={optionCard.id}
                          className="self-stretch"
                          control="radio"
                          kind={optionCard.kind}
                          line={optionCard.line}
                          title={optionCard.title}
                          value={optionCard.value}
                          {...optionCard.optionCardPress}
                        />
                      ))}
                    </RadioGroup>
                  </div>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.told")}
                    </span>
                    {toldCards.map((toldCard) => (
                      <ToldCard
                        key={toldCard.id}
                        className="self-stretch"
                        told
                        how={toldCard.how}
                        who={toldCard.who}
                        words={toldCard.words}
                      />
                    ))}
                  </div>
                </div>
              }
            </ItemSheet>
          </AtWidth>
        )}
        {!overran && !crewSick && !moved && (
          <AtWidth phone>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title}
              description={description}
              footer={
                <>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="default"
                    size="touch"
                    {...movePress}
                  >
                    {t("trade.moveVisit.move", { names })}
                  </Button>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="outline"
                    size="touch"
                    {...cancelPress}
                  >
                    {t("trade.common.cancel")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-4 self-stretch">
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                        <Select defaultValue={reason} {...reasonSelect}>
                          <SelectTrigger className="h-11 self-stretch" size="touch">
                            <SelectValue>
                              {reasonSelect?.value === undefined ? reason : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{reasonOptions}</SelectContent>
                        </Select>
                      </>
                    }
                  </Field>
                  <TextMessage
                    className="self-stretch"
                    from="them"
                    hasMeta
                    meta={meta}
                    text={text}
                  />
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.newTime")}
                    </span>
                    <RadioGroup
                      className="self-stretch w-auto"
                      value={radioGroupValue}
                      onValueChange={radioGroupOnValueChange}
                      {...radioGroupRadioGroup}
                    >
                      {optionCards.map((optionCard) => (
                        <OptionCard
                          key={optionCard.id}
                          className="self-stretch"
                          control="radio"
                          kind={optionCard.kind}
                          line={optionCard.line}
                          title={optionCard.title}
                          value={optionCard.value}
                          {...optionCard.optionCardPress}
                        />
                      ))}
                    </RadioGroup>
                  </div>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.told")}
                    </span>
                    {toldCards.map((toldCard) => (
                      <ToldCard
                        key={toldCard.id}
                        className="self-stretch"
                        told
                        how={toldCard.how}
                        who={toldCard.who}
                        words={toldCard.words}
                      />
                    ))}
                  </div>
                </div>
              }
            </ItemSheet>
          </AtWidth>
        )}
        {overran && (
          <AtWidth phone={false}>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title}
              description={description}
              footer={
                <>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="default"
                    size="default"
                    {...movePress}
                  >
                    {t("trade.moveVisit.move", { names })}
                  </Button>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="outline"
                    size="default"
                    {...cancelPress}
                  >
                    {t("trade.common.cancel")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-4 self-stretch">
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                        <Select defaultValue={reason} {...reasonSelect}>
                          <SelectTrigger className="h-9 self-stretch" size="default">
                            <SelectValue>
                              {reasonSelect?.value === undefined ? reason : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{reasonOptions}</SelectContent>
                        </Select>
                      </>
                    }
                  </Field>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.newTime")}
                    </span>
                    <RadioGroup
                      className="self-stretch w-auto"
                      value={radioGroupValue}
                      onValueChange={radioGroupOnValueChange}
                      {...radioGroupRadioGroup}
                    >
                      {optionCards.map((optionCard) => (
                        <OptionCard
                          key={optionCard.id}
                          className="self-stretch"
                          control="radio"
                          kind={optionCard.kind}
                          line={optionCard.line}
                          title={optionCard.title}
                          value={optionCard.value}
                          {...optionCard.optionCardPress}
                        />
                      ))}
                    </RadioGroup>
                  </div>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.told")}
                    </span>
                    {toldCards2.map((toldCard) => (
                      <ToldCard
                        key={toldCard.id}
                        className="self-stretch"
                        told={toldCard.told}
                        how={toldCard.how}
                        who={toldCard.who}
                        words={toldCard.words}
                      />
                    ))}
                  </div>
                </div>
              }
            </ItemSheet>
          </AtWidth>
        )}
        {((overran && !crewSick && !moved) || (!overran && crewSick && !moved)) && (
          <AtWidth phone>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={title}
              description={description}
              footer={
                <>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="default"
                    size="touch"
                    {...movePress}
                  >
                    {t("trade.moveVisit.move", { names })}
                  </Button>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="outline"
                    size="touch"
                    {...cancelPress}
                  >
                    {t("trade.common.cancel")}
                  </Button>
                </>
              }
            >
              {
                <div className="flex flex-col gap-4 self-stretch">
                  <Field className="self-stretch gap-1.5" orientation="vertical">
                    {
                      <>
                        <FieldLabel>{t("trade.moveVisit.reason")}</FieldLabel>
                        <Select defaultValue={reason} {...reasonSelect}>
                          <SelectTrigger className="h-11 self-stretch" size="touch">
                            <SelectValue>
                              {reasonSelect?.value === undefined ? reason : undefined}
                            </SelectValue>
                          </SelectTrigger>
                          <SelectContent>{reasonOptions}</SelectContent>
                        </Select>
                      </>
                    }
                  </Field>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.newTime")}
                    </span>
                    <RadioGroup
                      className="self-stretch w-auto"
                      value={radioGroupValue}
                      onValueChange={radioGroupOnValueChange}
                      {...radioGroupRadioGroup}
                    >
                      {optionCards.map((optionCard) => (
                        <OptionCard
                          key={optionCard.id}
                          className="self-stretch"
                          control="radio"
                          kind={optionCard.kind}
                          line={optionCard.line}
                          title={optionCard.title}
                          value={optionCard.value}
                          {...optionCard.optionCardPress}
                        />
                      ))}
                    </RadioGroup>
                  </div>
                  <div className="flex flex-col gap-2 items-start self-stretch">
                    <span className="self-stretch text-sm font-semibold text-foreground">
                      {t("trade.moveVisit.told")}
                    </span>
                    {toldCards2.map((toldCard) => (
                      <ToldCard
                        key={toldCard.id}
                        className="self-stretch"
                        told={toldCard.told}
                        how={toldCard.how}
                        who={toldCard.who}
                        words={toldCard.words}
                      />
                    ))}
                  </div>
                </div>
              }
            </ItemSheet>
          </AtWidth>
        )}
      </>
    </div>
  );
}
