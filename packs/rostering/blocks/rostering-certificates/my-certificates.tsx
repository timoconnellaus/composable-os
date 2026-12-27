// Your own certificates (stage 186): what the business asks of you, what you have added, and what
// to add next. Anybody on the team's page about themselves.
// Drawn in .kim/mockups/gym/coach-pages/, `certificates-5`.
import { type RosteringHooks, rosterRefusal } from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { PersonCertificatesPage, type PersonHooks } from "./person.tsx";

export function MyCertificates({
  rostering,
}: {
  rostering: PersonHooks & Pick<RosteringHooks, "useMe">;
}) {
  const me = rostering.useMe();
  if (me.isPending)
    return (
      <PageSkeleton shape="list" label={t("rostering.certificates.mine")} className="p-4 sm:p-6" />
    );
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  return (
    <PersonCertificatesPage
      rostering={rostering}
      zone={me.data.zone}
      title={t("rostering.certificates.mine")}
    />
  );
}
