// People by level: a heading for each level, and a row for each person with what they have towards
// the next. A row opens the person.
import { type LevelGroup, type PersonRow, towardsWords } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { ChevronRightIcon } from "lucide-react";
import { Badge } from "../ui-badge/badge.tsx";
import {
  ItemActions,
  ItemButton,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "../ui-item/item.tsx";
import { LevelMark } from "./parts.tsx";

function Person({ row, onOpen }: { row: PersonRow; onOpen: (personId: string) => void }) {
  return (
    <li className="border-t first:border-t-0">
      <ItemButton
        variant="default"
        className="min-h-14 flex-nowrap rounded-none"
        onClick={() => onOpen(row.person.id)}
      >
        <ItemContent className="min-w-0">
          <ItemTitle>{row.person.name || t("levels.noName")}</ItemTitle>
          <ItemDescription>{towardsWords(row.next)}</ItemDescription>
        </ItemContent>
        <ItemActions className="shrink-0">
          {row.invited ? (
            <Badge>{t("levels.invited")}</Badge>
          ) : row.next?.ready ? (
            <Badge>{t("levels.ready")}</Badge>
          ) : null}
          <ChevronRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
        </ItemActions>
      </ItemButton>
    </li>
  );
}

export function LevelGroups({
  groups,
  look,
  onOpen,
}: {
  groups: readonly LevelGroup[];
  look: "belt" | "mark";
  onOpen: (personId: string) => void;
}) {
  return (
    <div className="grid gap-5">
      {groups.map((group) => {
        const name = group.level?.name ?? t("levels.noLevel");
        return (
          <section key={group.level?.id ?? "none"} aria-label={name} className="grid gap-2">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              {group.level ? <LevelMark level={group.level} look={look} /> : null}
              {name}
              <span className="font-normal text-muted-foreground tabular-nums">
                {group.people.length}
              </span>
            </h3>
            <ul className="overflow-hidden rounded-lg border bg-card">
              {group.people.map((row) => (
                <Person key={row.person.id} row={row} onOpen={onOpen} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
