// Who a notice reaches, before it is sent: the names, and for a new price who is told later or
// left out, each with why (`notice.check`).
import { formatDay } from "@composable-os/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { type NoticeChecked, peopleWords, reasonWords } from "#/components/notices/words";
import { useBusinessPlace } from "#/lib/business-place";

type Person = NoticeChecked["people"][number];
const nameOf = (p: Person) => (p.about ? `${p.name}, about ${p.about}` : p.name);

export function NoticePeopleDialog({
  checked,
  onClose,
}: {
  checked: NoticeChecked;
  onClose: () => void;
}) {
  const { zone } = useBusinessPlace();
  const day = (iso: string) =>
    formatDay(iso, { ...(zone ? { zone } : {}), weekday: "short", year: false });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:notice.people">
        <DialogHeader>
          <DialogTitle>Who hears</DialogTitle>
          <DialogDescription>{checked.label}</DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-4 overflow-y-auto">
          <Names
            title={`${peopleWords(checked.count)} told now`}
            rows={checked.people.map((p, i) => ({ key: `${p.personId}${i}`, name: nameOf(p) }))}
            more={checked.count - checked.people.length}
          />
          <Names
            title="Told later"
            rows={checked.later.map((p, i) => ({
              key: `${p.personId}${i}`,
              name: nameOf(p),
              why:
                p.reason === "contract"
                  ? `In a contract until ${day(p.again)}`
                  : reasonWords(p.reason),
            }))}
          />
          <Names
            title="Left out"
            rows={checked.leftOut.map((p, i) => ({
              key: `${p.personId}${i}`,
              name: nameOf(p),
              why: reasonWords(p.reason),
            }))}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Names({
  title,
  rows,
  more = 0,
}: {
  title: string;
  rows: { key: string; name: string; why?: string | null }[];
  more?: number;
}) {
  if (!rows.length) return null;
  return (
    <section className="grid gap-1">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="divide-y rounded-md border">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap justify-between gap-x-4 px-3 py-2 text-sm">
            <span>{row.name}</span>
            {row.why && <span className="text-muted-foreground">{row.why}</span>}
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-sm text-muted-foreground">{`And ${more} more`}</p>}
    </section>
  );
}
