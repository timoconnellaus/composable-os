// Certificates, for whoever rosters (stage 186, ADR 2460): the work ahead that needs a stand-in,
// then everybody in groups by what needs doing first (missing, to check, runs out soon, fine), and
// one person opened from their row. How each stands is the host's answer; this only groups it.
// Drawn in .kim/mockups/gym/coach-pages/, `certificates-3`.
import type { ScreenLinks } from "@composable-os/client";
import {
  type CertificateGroup,
  certificateGroups,
  dateIn,
  type RosteringHooks,
  rosterRefusal,
  type StandIn,
  stops,
} from "@composable-os/pack-rostering/client";
import { t } from "@composable-os/pack-rostering/messages";
import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { Assign, type AssignHooks } from "../rostering-week/assign.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemButton, ItemContent, ItemTitle } from "../ui-item/item.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { BackTo, Rows, StandIns, StandingBadge } from "./parts.tsx";
import { PersonCertificatesPage, type PersonHooks } from "./person.tsx";

type Hooks = PersonHooks &
  AssignHooks &
  Pick<RosteringHooks, "useMe" | "useWeek" | "useCertificatesTeam" | "useCertificatesAsked">;

const GROUPS: Record<CertificateGroup, string> = {
  missing: "rostering.certificates.group.missing",
  check: "rostering.certificates.group.check",
  soon: "rostering.certificates.group.soon",
  fine: "rostering.certificates.group.fine",
  none: "rostering.certificates.group.none",
};

/**
 * Who could take one shift, under the list that says it needs somebody: the roster's own panel
 * (rostering-week), so what each person is told and may be given is the same answer.
 */
function FindStandIn({
  rostering,
  work,
  zone,
  today,
  onClose,
  onChanged,
}: {
  rostering: Hooks;
  work: StandIn;
  zone: string;
  today: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const date = dateIn(work.startsAt, zone);
  const day = rostering.useWeek({ from: date, to: date });
  const shift = day.data?.shifts.find((s) => s.id === work.id && s.object === work.object);
  if (day.isPending) return <PageSkeleton inPage shape="list" />;
  if (day.error) return <FieldError>{rosterRefusal(day.error).message}</FieldError>;
  if (!shift) return <p role="status">{t("rostering.certificates.workGone")}</p>;
  return (
    <Assign
      rostering={rostering}
      shift={shift}
      zone={zone}
      today={today}
      onClose={onClose}
      onChanged={onChanged}
    />
  );
}

export function Certificates({ rostering, links }: { rostering: Hooks; links?: ScreenLinks }) {
  const me = rostering.useMe();
  const rosters = me.data?.rosters === true;
  const team = rostering.useCertificatesTeam(rosters);
  const asked = rostering.useCertificatesAsked(rosters);
  const [open, setOpen] = useState<string | null>(null);
  const [finding, setFinding] = useState<StandIn | null>(null);
  if (me.isPending || (rosters && (team.isPending || asked.isPending))) {
    return (
      <PageSkeleton
        shape="table"
        label={t("rostering.certificates.title")}
        className="p-4 sm:p-6"
      />
    );
  }
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  if (!rosters) return <p role="status">{t("rostering.certificates.rostersOnly")}</p>;
  if (team.error || !team.data) {
    return <FieldError>{rosterRefusal(team.error).message}</FieldError>;
  }
  const zone = me.data.zone;
  if (open) {
    return (
      <PersonCertificatesPage
        key={open}
        rostering={rostering}
        account={open}
        zone={zone}
        back={
          <BackTo
            label={t("rostering.certificates.title")}
            onClick={() => {
              setOpen(null);
              void team.refetch?.();
            }}
          />
        }
      />
    );
  }
  const setup = links ? (
    <Button
      variant="outline"
      className="phone:h-11"
      onClick={() => links.go(links.screen("certificateSetup"))}
    >
      {t("rostering.certificates.setupLink")}
    </Button>
  ) : undefined;
  if (asked.data && !asked.data.certificates.length) {
    return (
      <div className="flex flex-col">
        <PageHeader title={t("rostering.certificates.title")} />
        <div className="p-4 sm:p-6">
          <EmptyState
            title={t("rostering.certificates.empty")}
            description={t("rostering.certificates.emptyHow")}
            action={setup}
          />
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      <PageHeader title={t("rostering.certificates.title")} actions={setup} />
      <div className="grid gap-6 p-4 sm:p-6">
        <div className="grid gap-2">
          <StandIns
            work={team.data.standIns}
            zone={zone}
            onFind={setFinding}
            label={t("rostering.certificates.group.standIns")}
          />
          {finding ? (
            <FindStandIn
              key={`${finding.object}:${finding.id}`}
              rostering={rostering}
              work={finding}
              zone={zone}
              today={me.data.today}
              onClose={() => setFinding(null)}
              onChanged={() => void team.refetch?.()}
            />
          ) : null}
        </div>
        {certificateGroups(team.data.people).map(({ group, people }) => (
          <Rows key={group} label={t(GROUPS[group])} count={people.length}>
            {people.map((person) => {
              // Everything fine is said once, by the group; what isn't is named.
              const shown =
                group === "fine"
                  ? person.certificates.filter((c) => c.state === "fine")
                  : person.certificates.filter(
                      (c) => stops(c) || c.state === "soon" || c.state === "unchecked",
                    );
              return (
                <li key={person.account} className="border-t first:border-t-0">
                  <ItemButton
                    variant="default"
                    className="min-h-14 rounded-none"
                    onClick={() => setOpen(person.account)}
                  >
                    <ItemContent className="min-w-0 basis-40">
                      <ItemTitle className="break-words">{person.name}</ItemTitle>
                    </ItemContent>
                    <span className="flex flex-wrap gap-1.5">
                      {shown.map((one) => (
                        <StandingBadge key={one.certificate} one={one} named />
                      ))}
                    </span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="ml-auto size-4 text-muted-foreground"
                    />
                  </ItemButton>
                </li>
              );
            })}
          </Rows>
        ))}
        {team.data.truncated ? (
          <p className="text-sm text-muted-foreground">{t("rostering.certificates.truncated")}</p>
        ) : null}
      </div>
    </div>
  );
}
