import { t } from "@composable-os/pack-jobs/messages";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { PageCount } from "@composable-os/ui/components/page-header";
import { PageHeader } from "@composable-os/ui/components/page-layout";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { PersonName } from "../../../../packs/jobs/blocks/jobs-parts/person-name";

export interface NewPropertyViewProps {
  buttonPress?: Partial<ComponentProps<typeof Button>>;
  pageCount: ComponentProps<typeof PageCount>["value"];
  addPress?: Partial<ComponentProps<typeof Button>>;
  cancelPress?: Partial<ComponentProps<typeof Button>>;
  address: string;
  addressInput?: Partial<ComponentProps<typeof Input>>;
  agency: string;
  agencySelect?: Partial<ComponentProps<typeof Select>>;
  landlordFirstInput?: Partial<ComponentProps<typeof Input>>;
  landlordLastInput?: Partial<ComponentProps<typeof Input>>;
  tenantFirstInput?: Partial<ComponentProps<typeof Input>>;
  tenantLastInput?: Partial<ComponentProps<typeof Input>>;
  placeholder: ComponentProps<typeof Input>["placeholder"];
  tenantMobileInput?: Partial<ComponentProps<typeof Input>>;
  gettingInTextarea?: Partial<ComponentProps<typeof Textarea>>;
  agencyOptions?: ReactNode;
  itemSheetOnOpenChange?: ComponentProps<typeof ItemSheet>["onOpenChange"];
}

export function NewPropertyView({
  buttonPress,
  pageCount,
  addPress,
  cancelPress,
  address,
  addressInput,
  agency,
  agencySelect,
  landlordFirstInput,
  landlordLastInput,
  tenantFirstInput,
  tenantLastInput,
  placeholder,
  tenantMobileInput,
  gettingInTextarea,
  agencyOptions,
  itemSheetOnOpenChange,
}: NewPropertyViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={t("trade.properties.title")}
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
      <ItemSheet
        open
        onOpenChange={itemSheetOnOpenChange}
        title={t("trade.properties.form.title")}
        footer={
          <>
            <Button
              className="h-11 self-stretch w-auto"
              variant="default"
              size="touch"
              {...addPress}
            >
              {t("trade.properties.form.add")}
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
          <div className="flex flex-col gap-3 self-stretch">
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.properties.form.address")}</FieldLabel>
                  <Input className="h-11 self-stretch" defaultValue={address} {...addressInput} />
                </>
              }
            </Field>
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.properties.form.agency")}</FieldLabel>
                  <Select defaultValue={agency} {...agencySelect}>
                    <SelectTrigger className="h-11 self-stretch" size="touch">
                      <SelectValue>
                        {agencySelect?.value === undefined ? agency : undefined}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>{agencyOptions}</SelectContent>
                  </Select>
                </>
              }
            </Field>
            <PersonName
              title={t("trade.properties.form.landlord")}
              need="optional"
              size="touch"
              firstInput={landlordFirstInput}
              lastInput={landlordLastInput}
            />
            <PersonName
              title={t("trade.properties.form.tenant")}
              need="optional"
              size="touch"
              firstInput={tenantFirstInput}
              lastInput={tenantLastInput}
            />
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.properties.form.tenantMobile")}</FieldLabel>
                  <Input
                    className="h-11 self-stretch"
                    placeholder={placeholder}
                    {...tenantMobileInput}
                  />
                </>
              }
            </Field>
            <Field className="self-stretch gap-1.5" orientation="vertical">
              {
                <>
                  <FieldLabel>{t("trade.properties.form.gettingIn")}</FieldLabel>
                  <Textarea
                    className="h-16 self-stretch"
                    placeholder={t("trade.properties.form.gettingIn.placeholder")}
                    {...gettingInTextarea}
                  />
                </>
              }
            </Field>
          </div>
        }
      </ItemSheet>
    </div>
  );
}
