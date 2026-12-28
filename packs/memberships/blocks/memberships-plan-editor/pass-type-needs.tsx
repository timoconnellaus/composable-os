// What a pass type needs first, on its own page (stage 157): "Needs Induction". No drawing has it: it
// is the card a class type has (.kim/mockups/gym/classes, "Who can book"), with its one line. The
// host asks it when the pass is bought or given.
import { formatDay, todayIn } from "@composable-os/client";
import {
  type MembershipsHooks,
  needsIn,
  needsStored,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useId, useState } from "react";
import { Card } from "../ui-card/card.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { NeedsPick } from "../ui-needs-pick/needs-pick.tsx";

type Hooks = Pick<MembershipsHooks, "useNeedsChoices" | "usePassType" | "useSavePassTypeRecord">;

export function PassTypeNeeds({
  memberships,
  passTypeId,
}: {
  memberships: Hooks;
  passTypeId?: string;
}) {
  return passTypeId ? <Needs memberships={memberships} passTypeId={passTypeId} /> : null;
}

function Needs({ memberships, passTypeId }: { memberships: Hooks; passTypeId: string }) {
  const id = useId();
  const choices = memberships.useNeedsChoices();
  const passType = memberships.usePassType(passTypeId);
  const save = memberships.useSavePassTypeRecord();
  // What was saved here, until the page reads the record again.
  const [saved, setSaved] = useState<{ needs: unknown } | null>(null);
  if (choices.isPending || passType.isPending) return null;
  if (!choices.data || !passType.data) {
    return <FieldError>{t("gym.memberships.needs.notRead")}</FieldError>;
  }
  const needs = needsIn((saved ?? passType.data.values).needs);
  // Nothing here says what people have, and nothing is asked for: there is nothing to set.
  if (!choices.data.lists.length && !needs) return null;
  return (
    <Card className="gap-1 px-4.5 py-4 shadow-none" role="group" aria-labelledby={id}>
      <h2 id={id} className="text-base font-semibold">
        {t("gym.memberships.needs.who")}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t(needs ? "gym.memberships.needs.says" : "gym.memberships.needs.nothing")}
      </p>
      <NeedsPick
        days={{ today: todayIn(), words: (day) => formatDay(day) }}
        lists={choices.data.lists}
        value={needs}
        disabled={save.isPending}
        onChange={(next) => {
          const values = { needs: needsStored(next) };
          void save
            .mutateAsync({ object: "memberships.passtype", id: passTypeId, values })
            .then(() => setSaved(values))
            // Said below (`save.error`); the line keeps what is saved.
            .catch(() => undefined);
        }}
      />
      {save.error ? <FieldError>{t("gym.memberships.needs.notSaved")}</FieldError> : null}
    </Card>
  );
}
