import { useState } from "react";
import { SearchSelect } from "../../../blocks/ui-search-select/search-select.tsx";

export const width = 400;
// The picture is the search, open.
export const click = { role: "combobox" };

const PEOPLE = [
  { value: "sofia", label: "Sofia Bianchi", detail: "The Master" },
  { value: "priya", label: "Priya Raman", detail: "The Master" },
  { value: "nina", label: "Nina Kowalski", detail: "The Athlete" },
];

export default function Preview() {
  const [value, setValue] = useState<string | null>("sofia");
  return (
    <div className="grid h-72 content-start p-4">
      <SearchSelect label="Member" options={PEOPLE} value={value} onValueChange={setValue} />
    </div>
  );
}
