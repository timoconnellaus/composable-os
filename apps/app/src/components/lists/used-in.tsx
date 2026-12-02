// "Used in" (stage 86 Part G, L5): where a library's record is used, so an edit or an archive is
// safe. Every relation of another object that points at this one (from `schema.objects`), counted
// for this record with `record.count`, which leaves out what the person may not read. Each is a
// link to those records. Nothing using it is what lets it go to the Trash (L4): a used record is
// archived instead.
import { useQueries } from "@tanstack/react-query";
import { LinkIcon } from "lucide-react";
import { useMemo } from "react";
import { HrefLink } from "#/components/href-link";
import { useMessages } from "#/lib/messages";
import { callOp } from "#/lib/operations";
import { opKey } from "#/lib/query";
import { type ObjectInfo, useSchemaObjects } from "#/lib/schema";
import { EmptyState } from "../empty-state.tsx";
import { filterOfUse, type UseOf, usesOf } from "./list-model.ts";

export interface UsedIn {
  uses: { use: UseOf; count: number }[];
  /** How many records use it, across every relation; null until each is counted. */
  total: number | null;
  failed: boolean;
}

/** Where record `id` of `info` is used, counted. */
export function useUsedIn(info: ObjectInfo, id: string): UsedIn {
  const schema = useSchemaObjects();
  const uses = useMemo(
    () => usesOf(schema.data?.objects ?? [], info.name),
    [schema.data, info.name],
  );
  const counts = useQueries({
    queries: uses.map((use) => {
      const input = { object: use.object.name, filter: filterOfUse(use, id) };
      return {
        queryKey: opKey("record.count", input),
        queryFn: () => callOp("record.count", input),
        staleTime: 30_000,
        retry: false,
      };
    }),
  });
  // An object this person may not read is not theirs to see used.
  const counted = uses.flatMap((use, i) => {
    const count = counts[i]?.data?.count;
    return count ? [{ use, count }] : [];
  });
  const pending = schema.isPending || counts.some((c) => c.isPending);
  return {
    uses: counted,
    total: pending ? null : counted.reduce((sum, u) => sum + u.count, 0),
    failed: counts.some((c) => c.isError && !c.data),
  };
}

/** The href of a use's records that use `id`. */
function hrefOfUse(use: UseOf, id: string): string | null {
  if (!use.object.name.includes(".")) return null;
  const filter = encodeURIComponent(JSON.stringify(filterOfUse(use, id)));
  return `/x/${use.object.name}?filter=${filter}`;
}

export function UsedInList({ id, used }: { id: string; used: UsedIn }) {
  const t = useMessages("app");
  if (used.total === 0) {
    return (
      <EmptyState
        icon={LinkIcon}
        title={t("library.usedNowhere")}
        description={used.failed ? t("library.usedError") : t("library.usedNowhereHelp")}
        className="py-6"
      />
    );
  }
  return (
    <ul className="grid gap-1 text-sm" data-testid="used-in">
      {used.uses.map(({ use, count }) => {
        const words = t("library.usedCount", {
          count,
          thing: use.object.label.toLowerCase(),
          things: (use.object.plural ?? use.object.label).toLowerCase(),
        });
        const href = hrefOfUse(use, id);
        return (
          <li
            key={`${use.object.name}.${use.field.name}`}
            className="flex min-h-11 items-center gap-2"
          >
            {href ? (
              <HrefLink href={href} className="font-medium hover:underline">
                {words}
              </HrefLink>
            ) : (
              <span className="font-medium">{words}</span>
            )}
            <span className="text-muted-foreground">
              {t("library.usedAs", { field: use.field.label.toLowerCase() })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
