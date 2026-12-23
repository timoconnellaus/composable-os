import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { CircleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "../ui-alert/alert.tsx";
import { AtWidth } from "../ui-at-width/at-width.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { OptionCard } from "../ui-option-card/option-card.tsx";
import { RadioGroup } from "../ui-radio-group/radio-group.tsx";
import { Select, SelectContent, SelectTrigger, SelectValue } from "../ui-select/select.tsx";
import { ToldCard } from "../ui-told-card/told-card.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface BookVisitViewOptionCard {
  id: string;
  line: string;
  title: string;
  value: string;
  optionCardPress?: Partial<ComponentProps<typeof OptionCard>>;
  kind: NonNullable<ComponentProps<typeof OptionCard>["kind"]>;
}

export interface BookVisitViewToldCard {
  id: string;
  how: string;
  who: string;
  words: string;
}

export interface BookVisitViewProps {
  refused?: boolean;
  gas?: boolean;
  booked?: boolean;
  pageHeader: ReactNode;
  body: ReactNode;
  title: string;
  description: string;
  names: string;
  bookPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  typeOfWork: string;
  workSelect?: Partial<ComponentProps<typeof Select>>;
  window: string;
  windowSelect?: Partial<ComponentProps<typeof Select>>;
  person?: string;
  when?: string;
  length: string;
  lengthSelect?: Partial<ComponentProps<typeof Select>>;
  optionCards: BookVisitViewOptionCard[];
  radioGroupRadioGroup?: Partial<ComponentProps<typeof RadioGroup>>;
  how: string;
  who: string;
  words: string;
  toldCards: BookVisitViewToldCard[];
  crew: string;
  address: string;
  crew2: string;
  minutes: string;
  otherAddress: string;
  workOrder: string;
  name: string;
  person2?: string;
  when2?: string;
  day: string;
  workOptions?: ReactNode;
  windowOptions?: ReactNode;
  lengthOptions?: ReactNode;
  radioGroupOnValueChange?: ComponentProps<typeof RadioGroup>["onValueChange"];
  radioGroupValue?: ComponentProps<typeof RadioGroup>["value"];
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function BookVisitView({
  refused = false,
  gas = false,
  booked = false,
  pageHeader,
  body,
  title,
  description,
  names,
  bookPress,
  cancelPress,
  typeOfWork,
  workSelect,
  window,
  windowSelect,
  person,
  when,
  length,
  lengthSelect,
  optionCards,
  radioGroupRadioGroup,
  how,
  who,
  words,
  toldCards,
  crew,
  address,
  crew2,
  minutes,
  otherAddress,
  workOrder,
  name,
  person2,
  when2,
  day,
  workOptions,
  windowOptions,
  lengthOptions,
  radioGroupOnValueChange,
  radioGroupValue,
  itemSheetOnOpenChange,
}: BookVisitViewProps) {
  return (
    <div className="flex flex-col items-start">
      <div className="self-stretch" data-callers>
        {pageHeader}
      </div>
      <div
        className={cn(
          "md:flex md:flex-col md:gap-4 md:px-6 md:pt-5 md:pb-8 md:items-start self-stretch",
          ((!refused && gas && !booked) || (!refused && !gas && booked)) &&
            "max-md:flex max-md:flex-col max-md:items-start max-md:gap-5 max-md:px-4 max-md:pt-4 max-md:pb-6",
          ((!refused && !gas && !booked) || (refused && !gas && !booked)) &&
            "max-md:h-116.75 max-md:shrink-0",
        )}
        data-callers
      >
        {body}
      </div>
      {/* When booked: On the action that raises it: toast.message(t("trade.bookVisit.toast.title", { when: formatDay(when3, { weekday: "short", year: false }), crew }), { description: t("trade.arrangeAccess.toast.joined", { workOrder, otherWorkOrder, names }), action: undoAction }) */}
      {!booked && (
        <>
          {!refused && !gas && !booked && (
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
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.arrangeAccess.needsPlumber")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start h-22 shrink-0 self-stretch">
                      <Field className="min-w-0 flex-1" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            {person !== undefined && when !== undefined && (
                              <FieldDescription className="self-stretch">
                                {t("trade.bookVisit.agreedByText", { person, when })}
                              </FieldDescription>
                            )}
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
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
          {!refused && !gas && !booked && (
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
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.bookVisit.needsPlumber")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start h-27 shrink-0 self-stretch">
                      <Field className="min-w-0 flex-1" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            {person !== undefined && when !== undefined && (
                              <FieldDescription className="self-stretch">
                                {t("trade.bookVisit.agreedByText", { person, when })}
                              </FieldDescription>
                            )}
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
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
          {refused && (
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
                      disabled
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                    <Alert className="self-stretch" variant="destructive">
                      <CircleAlertIcon />
                      <AlertTitle>{t("trade.bookVisit.alert.wasBooked", { name })}</AlertTitle>
                      <AlertDescription>
                        {t("trade.arrangeAccess.alert.bookedMeanwhile", {
                          person,
                          crew: crew2,
                          address,
                          when,
                          minutes,
                          otherAddress,
                          workOrder,
                        })}
                      </AlertDescription>
                    </Alert>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.arrangeAccess.needsPlumber")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start h-22 shrink-0 self-stretch">
                      <Field className="min-w-0 flex-1" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            {person2 !== undefined && when2 !== undefined && (
                              <FieldDescription className="self-stretch">
                                {t("trade.bookVisit.agreedByText", {
                                  person: person2,
                                  when: when2,
                                })}
                              </FieldDescription>
                            )}
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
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
          {refused && (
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
                      disabled
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                    <Alert className="self-stretch" variant="destructive">
                      <CircleAlertIcon />
                      <AlertTitle>{t("trade.bookVisit.alert.wasBooked", { name })}</AlertTitle>
                      <AlertDescription>
                        {t("trade.bookVisit.alert.bookedMeanwhile", {
                          person,
                          crew: crew2,
                          address,
                          when,
                          minutes,
                          otherAddress,
                          workOrder,
                        })}
                      </AlertDescription>
                    </Alert>
                    <Field className="self-stretch gap-1.5" orientation="vertical">
                      {
                        <>
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.bookVisit.needsPlumber")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start h-27 shrink-0 self-stretch">
                      <Field className="min-w-0 flex-1" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            {person2 !== undefined && when2 !== undefined && (
                              <FieldDescription className="self-stretch">
                                {t("trade.bookVisit.agreedByText", {
                                  person: person2,
                                  when: when2,
                                })}
                              </FieldDescription>
                            )}
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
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
          {gas && (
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
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.arrangeAccess.needsGasfitter")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.arrangeAccess.agreedByPhone", {
                                person,
                                day: formatDay(day, { weekday: "short", year: false }),
                              })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-9 self-stretch" size="default">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
                      </span>
                      <ToldCard className="self-stretch" told how={how} who={who} words={words} />
                    </div>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
          {gas && (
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
                      {...bookPress}
                    >
                      {t("trade.bookVisit.book", { names })}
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
                          <FieldLabel>{t("trade.bookVisit.work")}</FieldLabel>
                          <Select defaultValue={typeOfWork} {...workSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {workSelect?.value === undefined ? typeOfWork : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{workOptions}</SelectContent>
                          </Select>
                          <FieldDescription className="self-stretch">
                            {t("trade.bookVisit.needsGasfitter")}
                          </FieldDescription>
                        </>
                      }
                    </Field>
                    <div className="flex gap-3 items-start self-stretch">
                      <Field className="min-w-0 flex-1 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.window")}</FieldLabel>
                            <Select defaultValue={window} {...windowSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {windowSelect?.value === undefined ? window : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{windowOptions}</SelectContent>
                            </Select>
                            <FieldDescription className="self-stretch">
                              {t("trade.bookVisit.agreedByPhone", {
                                person,
                                day: formatDay(day, { weekday: "short", year: false }),
                              })}
                            </FieldDescription>
                          </>
                        }
                      </Field>
                      <Field className="w-28 shrink-0 gap-1.5" orientation="vertical">
                        {
                          <>
                            <FieldLabel>{t("trade.bookVisit.length")}</FieldLabel>
                            <Select defaultValue={length} {...lengthSelect}>
                              <SelectTrigger className="h-11 self-stretch" size="touch">
                                <SelectValue>
                                  {lengthSelect?.value === undefined ? length : undefined}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>{lengthOptions}</SelectContent>
                            </Select>
                          </>
                        }
                      </Field>
                    </div>
                    <div className="flex flex-col gap-2 items-start self-stretch">
                      <span className="self-stretch text-sm font-semibold text-foreground">
                        {t("trade.bookVisit.crew")}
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
                        {t("trade.bookVisit.told")}
                      </span>
                      <ToldCard className="self-stretch" told how={how} who={who} words={words} />
                    </div>
                  </div>
                }
              </ItemSheet>
            </AtWidth>
          )}
        </>
      )}
    </div>
  );
}
