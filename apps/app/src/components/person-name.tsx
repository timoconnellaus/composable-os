// A person's name where a list holds only whose a row is: read with the other rows' names in one
// call (lib/record-titles.ts), and the words given instead until then, or when they can't be read.
import { useQuery } from "@tanstack/react-query";
import { recordTitle, recordTitleKey } from "#/lib/record-titles";

export function PersonName({
  id,
  otherwise,
}: {
  id: string | null | undefined;
  otherwise: string;
}) {
  const name = useQuery({
    queryKey: recordTitleKey("person", id ?? ""),
    queryFn: () => recordTitle("person", id ?? ""),
    enabled: Boolean(id),
    staleTime: 60_000,
    retry: false,
  }).data;
  return <>{name || otherwise}</>;
}
