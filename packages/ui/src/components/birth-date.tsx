// A date of birth, given as Day, Month and Year (stage 144; agreed mock-up:
// .kim/mockups/gym/ages/member.html, "Add a child"). Three lists and never a calendar: nobody
// scrolls back thirty years. What is held stays in the screen's own state, and `onChange` says a
// whole date or none. Whether it may be given, and whether it is in the past, are the host's.
import { FieldLegend, FieldSet } from "@composable-os/ui/components/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { useState } from "react";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = Array.from({ length: 31 }, (_, i) => String(i + 1));
/** The oldest a list goes to. */
const OLDEST = 110;

type Parts = { day: string; month: string; year: string };

/** The date three choices make, YYYY-MM-DD; null while one is missing or there is no such day. */
export function birthDateFrom({ day, month, year }: Parts): string | null {
  if (!day || !month || !year) return null;
  const at = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return at.getUTCMonth() === Number(month) - 1 ? at.toISOString().slice(0, 10) : null;
}

const partsOf = (date: string | null | undefined): Parts => {
  const [year = "", month = "", day = ""] = date?.split("-") ?? [];
  return { year, month: month && String(Number(month)), day: day && String(Number(day)) };
};

export interface BirthDateProps {
  /** What it is called; whose, where that is not plain: "Zoe's date of birth". */
  label?: string;
  /** The date it starts with, YYYY-MM-DD. */
  defaultValue?: string | null;
  onChange: (date: string | null) => void;
  /** This year, for the list of years. */
  thisYear?: number;
  className?: string;
}

export function BirthDate({
  label = "Date of birth",
  defaultValue,
  onChange,
  thisYear = new Date().getFullYear(),
  className,
}: BirthDateProps) {
  const [parts, setParts] = useState<Parts>(() => partsOf(defaultValue));
  const change = (part: Partial<Parts>) => {
    const next = { ...parts, ...part };
    setParts(next);
    onChange(birthDateFrom(next));
  };
  const lists = [
    { key: "day", name: "Day", options: DAYS.map((d) => ({ value: d, label: d })) },
    {
      key: "month",
      name: "Month",
      options: MONTHS.map((m, i) => ({ value: String(i + 1), label: m })),
    },
    {
      key: "year",
      name: "Year",
      options: Array.from({ length: OLDEST }, (_, i) => String(thisYear - i)).map((y) => ({
        value: y,
        label: y,
      })),
    },
  ] as const;
  return (
    <FieldSet className={cn("gap-1.5", className)}>
      <FieldLegend variant="label" className="mb-1.5">
        {label}
      </FieldLegend>
      <div className="grid grid-cols-[1fr_1.5fr_1.2fr] gap-2">
        {lists.map((list) => (
          <Select
            key={list.key}
            value={parts[list.key]}
            onValueChange={(value) => change({ [list.key]: value })}
          >
            <SelectTrigger className="w-full" aria-label={list.name}>
              <SelectValue placeholder={list.name} />
            </SelectTrigger>
            <SelectContent>
              {list.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
      </div>
    </FieldSet>
  );
}
