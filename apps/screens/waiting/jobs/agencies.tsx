import { formatMinor } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import { AtWidth } from "@composable-os/ui/components/at-width";
import { Button } from "@composable-os/ui/components/button";
import { EmptyState } from "@composable-os/ui/components/empty-state";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import { QueueGroup, WorkRow } from "@composable-os/ui/components/queue";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type ComponentProps, type FormEvent, type ReactNode, useId } from "react";
import { Field, FieldLabel, Form } from "../../../../blocks/ui-field/field";
import { FieldPairPhone } from "../../../../packs/jobs/blocks/jobs-parts/field-pair-phone";
import { PersonName } from "../../../../packs/jobs/blocks/jobs-parts/person-name";

export interface AgenciesViewWorkRow {
  id: string;
  attention: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
}

export interface AgenciesViewWorkRow2 {
  id: string;
  fact1: string;
  fact2: string;
  fact3: string;
  line: string;
  title: string;
  divider: boolean;
}

export interface AgenciesViewProps {
  newOpen?: boolean;
  empty?: boolean;
  newPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  workRows: AgenciesViewWorkRow[];
  count: number;
  workRows2: AgenciesViewWorkRow2[];
  count2: number;
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  /** Add was pressed and nothing the form needs is missing. */
  onAdd?: () => void;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  agencyName: string;
  nameInput?: Partial<ComponentProps<typeof Input>>;
  suburb: string;
  suburbInput?: Partial<ComponentProps<typeof Input>>;
  paymentTerms: string;
  termsSelect?: Partial<ComponentProps<typeof Select>>;
  value: number;
  currency: string;
  limitInput?: Partial<ComponentProps<typeof Input>>;
  accountsEmailInput?: Partial<ComponentProps<typeof Input>>;
  pmFirstInput?: Partial<ComponentProps<typeof Input>>;
  pmLastInput?: Partial<ComponentProps<typeof Input>>;
  pmMobileInput?: Partial<ComponentProps<typeof Input>>;
  pmEmailInput?: Partial<ComponentProps<typeof Input>>;
  placeholder: ComponentProps<typeof Input>["placeholder"];
  termsOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function AgenciesView({
  newOpen = false,
  empty = false,
  newPress,
  pageCount,
  workRows,
  count,
  workRows2,
  count2,
  buttonPress,
  onAdd,
  cancelPress,
  agencyName,
  nameInput,
  suburb,
  suburbInput,
  paymentTerms,
  termsSelect,
  value,
  currency,
  limitInput,
  accountsEmailInput,
  pmFirstInput,
  pmLastInput,
  pmMobileInput,
  pmEmailInput,
  placeholder,
  termsOptions,
  itemSheetOnOpenChange,
}: AgenciesViewProps) {
  const formId = useId();
  const add = (event: FormEvent) => {
    event.preventDefault();
    onAdd?.();
  };
  return (
    <div className="flex flex-col items-start">
      <>
        {!empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.agencies.title")}
            count={<PageCount value={pageCount} />}
            actions={
              <Button className="h-9" variant="default" size="default" {...newPress}>
                <PlusIcon />
                {t("trade.agencies.new")}
              </Button>
            }
          />
        )}
        {!empty && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.agencies.title")}
            count={<PageCount value={pageCount} />}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="default"
                size="icon-touch"
                {...buttonPress}
              >
                <PlusIcon />
              </Button>
            }
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch max-md:hidden"
            title={t("trade.agencies.title")}
            count={false}
            actions={
              <Button className="h-9" variant="default" size="default" {...newPress}>
                <PlusIcon />
                {t("trade.agencies.new")}
              </Button>
            }
          />
        )}
        {empty && (
          <PageHeader
            className="self-stretch md:hidden"
            title={t("trade.agencies.title")}
            count={false}
            actions={
              <Button
                className="w-11 shrink-0 h-11"
                variant="default"
                size="icon-touch"
                {...buttonPress}
              >
                <PlusIcon />
              </Button>
            }
          />
        )}
      </>
      <div
        className={cn(
          "flex flex-col md:px-6 self-stretch max-md:px-4",
          !empty && "gap-5 md:pt-5 md:pb-8 items-start max-md:pt-4 max-md:pb-6",
          empty && "gap-4 md:py-12 items-center max-md:py-8",
        )}
      >
        {empty && (
          <>
            <EmptyState className="w-128 max-md:hidden" title={t("trade.agencies.empty.title")} />
            <EmptyState
              className="self-stretch md:hidden"
              title={t("trade.agencies.empty.title")}
            />
          </>
        )}
        {!empty && (
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.agencies.group.overdue")}
            rows={workRows.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                attention={workRow.attention}
                divider={false}
                fact1={workRow.fact1}
                fact2={workRow.fact2}
                fact3={workRow.fact3}
                hasAction={false}
                hasAttention
                hasFact1
                hasFact2
                hasFact3
                hasLine
                hasName={false}
                line={workRow.line}
                strongFact2={false}
                title={workRow.title}
              />
            ))}
            count={count}
          />
        )}
        {!empty && (
          <QueueGroup
            className="self-stretch"
            tone="plain"
            hasNote={false}
            label={t("trade.agencies.group.upToDate")}
            rows={workRows2.map((workRow) => (
              <WorkRow
                key={workRow.id}
                className="self-stretch"
                state="default"
                divider={workRow.divider}
                fact1={workRow.fact1}
                fact2={workRow.fact2}
                fact3={workRow.fact3}
                hasAction={false}
                hasAttention={false}
                hasFact1
                hasFact2
                hasFact3
                hasLine
                hasName={false}
                line={workRow.line}
                strongFact2={false}
                title={workRow.title}
              />
            ))}
            count={count2}
          />
        )}
      </div>
      {newOpen && (
        <>
          <AtWidth phone={false}>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={t("trade.agencies.form.title")}
              footer={
                <>
                  <Button
                    className="h-9 self-stretch w-auto"
                    variant="default"
                    size="default"
                    type="submit"
                    form={`${formId}-1`}
                  >
                    {t("trade.agencies.form.add")}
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
                <Form
                  id={`${formId}-1`}
                  className="flex flex-col gap-3 self-stretch"
                  noValidate
                  onSubmit={add}
                >
                  <Field
                    className="self-stretch gap-1.5"
                    orientation="vertical"
                    need="required"
                    missing={t("trade.form.agencyName.missing")}
                  >
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.name")}</FieldLabel>
                        <Input
                          className="h-9 self-stretch"
                          defaultValue={agencyName}
                          {...nameInput}
                        />
                      </>
                    }
                  </Field>
                  <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.suburb")}</FieldLabel>
                        <Input
                          className="h-9 self-stretch"
                          defaultValue={suburb}
                          {...suburbInput}
                        />
                      </>
                    }
                  </Field>
                  <div className="flex gap-3 items-start self-stretch">
                    <Field
                      className="min-w-0 flex-1 gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.terms.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.terms")}</FieldLabel>
                          <Select defaultValue={paymentTerms} {...termsSelect}>
                            <SelectTrigger className="h-9 self-stretch" size="default">
                              <SelectValue>
                                {termsSelect?.value === undefined ? paymentTerms : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{termsOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field
                      className="min-w-0 flex-1 gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.limit.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.limit")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            defaultValue={formatMinor(value, currency, { digits: 0 })}
                            {...limitInput}
                          />
                        </>
                      }
                    </Field>
                  </div>
                  <Field
                    className="self-stretch gap-1.5"
                    orientation="vertical"
                    need="required"
                    missing={t("trade.form.accountsEmail.missing")}
                  >
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.accountsEmail")}</FieldLabel>
                        <Input
                          className="h-9 self-stretch"
                          placeholder={t("trade.agencies.form.accountsEmail.placeholder")}
                          {...accountsEmailInput}
                        />
                      </>
                    }
                  </Field>
                  <PersonName
                    title={t("trade.agencies.form.pm")}
                    firstInput={pmFirstInput}
                    lastInput={pmLastInput}
                  />
                  <div className="flex flex-col gap-3 items-start self-stretch">
                    <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.pmMobile")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            placeholder={t("trade.agencies.form.pmMobile.placeholder")}
                            {...pmMobileInput}
                          />
                        </>
                      }
                    </Field>
                    <Field
                      className="self-stretch gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.email.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.pmEmail")}</FieldLabel>
                          <Input
                            className="h-9 self-stretch"
                            placeholder={t("trade.agencies.form.pmEmail.placeholder")}
                            {...pmEmailInput}
                          />
                        </>
                      }
                    </Field>
                  </div>
                </Form>
              }
            </ItemSheet>
          </AtWidth>
          <AtWidth phone>
            <ItemSheet
              open
              onOpenChange={itemSheetOnOpenChange}
              title={t("trade.agencies.form.title")}
              footer={
                <>
                  <Button
                    className="h-11 self-stretch w-auto"
                    variant="default"
                    size="touch"
                    type="submit"
                    form={`${formId}-2`}
                  >
                    {t("trade.agencies.form.add")}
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
                <Form
                  id={`${formId}-2`}
                  className="flex flex-col gap-3 self-stretch"
                  noValidate
                  onSubmit={add}
                >
                  <Field
                    className="self-stretch gap-1.5"
                    orientation="vertical"
                    need="required"
                    missing={t("trade.form.agencyName.missing")}
                  >
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.name")}</FieldLabel>
                        <Input
                          className="h-11 self-stretch"
                          defaultValue={agencyName}
                          {...nameInput}
                        />
                      </>
                    }
                  </Field>
                  <Field className="self-stretch gap-1.5" orientation="vertical" need="optional">
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.suburb")}</FieldLabel>
                        <Input
                          className="h-11 self-stretch"
                          defaultValue={suburb}
                          {...suburbInput}
                        />
                      </>
                    }
                  </Field>
                  <div className="flex gap-3 items-start self-stretch">
                    <Field
                      className="min-w-0 flex-1 gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.terms.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.terms")}</FieldLabel>
                          <Select defaultValue={paymentTerms} {...termsSelect}>
                            <SelectTrigger className="h-11 self-stretch" size="touch">
                              <SelectValue>
                                {termsSelect?.value === undefined ? paymentTerms : undefined}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent>{termsOptions}</SelectContent>
                          </Select>
                        </>
                      }
                    </Field>
                    <Field
                      className="min-w-0 flex-1 gap-1.5"
                      orientation="vertical"
                      need="required"
                      missing={t("trade.form.limit.missing")}
                    >
                      {
                        <>
                          <FieldLabel>{t("trade.agencies.form.limit")}</FieldLabel>
                          <Input
                            className="h-11 self-stretch"
                            defaultValue={formatMinor(value, currency, { digits: 0 })}
                            {...limitInput}
                          />
                        </>
                      }
                    </Field>
                  </div>
                  <Field
                    className="self-stretch gap-1.5"
                    orientation="vertical"
                    need="required"
                    missing={t("trade.form.accountsEmail.missing")}
                  >
                    {
                      <>
                        <FieldLabel>{t("trade.agencies.form.accountsEmail")}</FieldLabel>
                        <Input
                          className="h-11 self-stretch"
                          placeholder={t("trade.agencies.form.accountsEmail.placeholder")}
                          {...accountsEmailInput}
                        />
                      </>
                    }
                  </Field>
                  <PersonName
                    title={t("trade.agencies.form.pm")}
                    size="touch"
                    firstInput={pmFirstInput}
                    lastInput={pmLastInput}
                  />
                  <FieldPairPhone
                    className="self-stretch *:self-stretch w-auto"
                    content={
                      <>
                        <Field
                          className="self-stretch gap-1.5"
                          orientation="vertical"
                          need="optional"
                        >
                          {
                            <>
                              <FieldLabel>{t("trade.agencies.form.pmMobile")}</FieldLabel>
                              <Input
                                className="h-11 self-stretch"
                                placeholder={placeholder}
                                {...pmMobileInput}
                              />
                            </>
                          }
                        </Field>
                        <Field
                          className="self-stretch gap-1.5"
                          orientation="vertical"
                          need="required"
                          missing={t("trade.form.email.missing")}
                        >
                          {
                            <>
                              <FieldLabel>{t("trade.agencies.form.pmEmail")}</FieldLabel>
                              <Input
                                className="h-11 self-stretch"
                                placeholder={t("trade.agencies.form.pmEmail.placeholder")}
                                {...pmEmailInput}
                              />
                            </>
                          }
                        </Field>
                      </>
                    }
                  />
                </Form>
              }
            </ItemSheet>
          </AtWidth>
        </>
      )}
    </div>
  );
}
