import { useState } from "react";
import { RecordPicker, RecordSearch } from "#/components/record-picker";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { BASE, PEOPLE } from "./_records.ts";

const ORGS = {
  items: [
    { id: "org-physio", name: "Fairy Meadow Physio", primaryDomain: "fmphysio.example.com" },
    { id: "org-rowing", name: "Illawarra Rowing Club", primaryDomain: "irc.example.com" },
    { id: "org-council", name: "Wollongong City Council", primaryDomain: null },
  ],
  nextCursor: null,
};

function Picker({
  value,
  object = "person",
}: {
  value: { id: string; name: string } | null;
  object?: string;
}) {
  const [picked, setPicked] = useState(value);
  return (
    <div className="max-w-md p-4">
      <RecordPicker
        object={object}
        label={object === "person" ? "Member" : "Organisation"}
        placeholder={object === "person" ? "Choose a person" : "Choose an organisation"}
        value={picked}
        onChange={setPicked}
      />
    </div>
  );
}

const Search = ({ object = "person", titleField }: { object?: string; titleField?: string }) => (
  <div className="max-w-sm p-4">
    <RecordSearch
      object={object}
      label="Search for a member"
      onSelect={() => {}}
      {...(titleField ? { titleField } : {})}
    />
  </div>
);

export default definePart({
  name: "RecordPicker / RecordSearch",
  source: "apps/app/src/components/record-picker.tsx",
  category: "Fields and editing",
  scenarios: {
    "Picker: nothing picked": { render: () => <Picker value={null} />, answers: BASE },
    "Picker: one picked": {
      render: () => <Picker value={{ id: "per-jordan", name: "Jordan Lee" }} />,
      answers: BASE,
    },
    "Picker: a long name": {
      render: () => <Picker value={{ id: "per-long", name: PEOPLE[5]?.displayName ?? "" }} />,
      answers: BASE,
    },
    "Picker: opened": {
      render: () => (
        <Act steps={[{ click: 'button[aria-label^="Member"]' }]}>
          <Picker value={null} />
        </Act>
      ),
      answers: BASE,
      height: 420,
    },
    "Search: before typing": { render: () => <Search />, answers: BASE, height: 360 },
    "Search: long names and subtitles": {
      render: () => <Search />,
      answers: {
        ...BASE,
        "person.list": { items: [PEOPLE[5], ...PEOPLE.slice(1, 4)], nextCursor: null },
      },
      height: 360,
    },
    "Search: no matches": {
      render: () => (
        <Act steps={[{ type: "[cmdk-input]", value: "Zebedee" }]}>
          <Search />
        </Act>
      ),
      answers: { ...BASE, "person.list": { items: [], nextCursor: null } },
      height: 200,
    },
    "Search: searching": {
      render: () => <Search />,
      answers: { ...BASE, "person.list": pending() },
      height: 200,
    },
    "Search: the search failed": {
      render: () => <Search />,
      answers: {
        ...BASE,
        "person.list": new OperationError("internal", "D1_ERROR: no such column: display_name"),
      },
      height: 200,
      note: 'A failed search reads as "No matches."',
    },
    "Search: organisations": {
      render: () => <Search object="organisation" />,
      answers: { ...BASE, "organisation.list": ORGS },
      height: 300,
    },
    "Search: a pack's records": {
      render: () => <Search object="classes.class" titleField="name" />,
      answers: BASE,
      height: 300,
    },
  },
});
