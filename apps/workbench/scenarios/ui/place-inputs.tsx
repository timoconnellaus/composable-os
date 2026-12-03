import { COUNTRY_CODES, postcodeProblem, regionNamesOf } from "@composable-os/core";
import { Field, FieldGroup, FieldLabel } from "@composable-os/ui/components/field";
import {
  CountryPicker,
  PostcodeInput,
  RegionInput,
  TimeZonePicker,
} from "@composable-os/ui/components/place-inputs";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { definePart } from "../../src/define.ts";

// The zones are listed, not the browser's own, so the pictures don't change with the machine. Each
// option's offset is read at the workbench's fixed clock (2 March 2026).
const ZONES = [
  "Australia/Sydney",
  "Australia/Brisbane",
  "Australia/Adelaide",
  "Australia/Perth",
  "Australia/Lord_Howe",
  "Pacific/Auckland",
  "Asia/Singapore",
  "Asia/Kolkata",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "America/St_Johns",
];

/** Opens the first picker once it is drawn. */
function Opened({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    ref.current?.querySelector<HTMLButtonElement>("[data-slot=search-select]")?.click();
  }, []);
  return <div ref={ref}>{children}</div>;
}

function Zone(props: { initial: string | null; allowEmpty?: boolean; emptyLabel?: string }) {
  const [value, setValue] = useState(props.initial);
  return (
    <Field>
      <FieldLabel htmlFor="pz">Time zone</FieldLabel>
      <TimeZonePicker
        id="pz"
        value={value}
        onValueChange={setValue}
        businessZone="Australia/Sydney"
        zones={ZONES}
        allowEmpty={props.allowEmpty ?? false}
        emptyLabel={props.emptyLabel}
      />
    </Field>
  );
}

function Country(props: { initial: string | null; allowEmpty?: boolean }) {
  const [value, setValue] = useState(props.initial);
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>Country</FieldLabel>
      <CountryPicker
        id={id}
        countries={COUNTRY_CODES}
        value={value}
        onValueChange={setValue}
        businessCountry="AU"
        allowEmpty={props.allowEmpty ?? false}
        emptyLabel={props.allowEmpty ? "Same as the business: Australia" : undefined}
      />
    </Field>
  );
}

function Address(props: { country: string; region: string | null; postcode: string | null }) {
  const [region, setRegion] = useState(props.region);
  const [postcode, setPostcode] = useState(props.postcode);
  const id = useId();
  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor={`${id}r`}>State or region</FieldLabel>
        <RegionInput
          id={`${id}r`}
          country={props.country}
          regions={regionNamesOf(props.country)}
          value={region}
          onValueChange={setRegion}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}p`}>Postcode</FieldLabel>
        <PostcodeInput
          id={`${id}p`}
          value={postcode}
          onValueChange={setPostcode}
          digits={props.country === "AU"}
          example={props.country === "AU" ? "2000" : undefined}
          problem={postcode ? postcodeProblem(props.country, postcode) : null}
        />
      </Field>
    </FieldGroup>
  );
}

export default definePart({
  name: "Place inputs",
  source: "packages/ui/src/components/place-inputs.tsx",
  category: "Form controls",
  scenarios: {
    "Time zone picked": () => (
      <div className="p-4">
        <Zone initial="Australia/Sydney" />
      </div>
    ),
    "Time zone, empty allowed": () => (
      <div className="p-4">
        <Zone initial={null} allowEmpty />
      </div>
    ),
    "Time zone, unknown old value": {
      note: "typed before the field had a list",
      render: () => (
        <div className="p-4">
          <Zone initial="AEST" />
        </div>
      ),
    },
    "Time zone, open": {
      height: 460,
      render: () => (
        <Opened>
          <div className="p-4">
            <Zone initial="Europe/London" />
          </div>
        </Opened>
      ),
    },
    "Country picked": () => (
      <div className="p-4">
        <Country initial="NZ" />
      </div>
    ),
    "Country, empty allowed": () => (
      <div className="p-4">
        <Country initial={null} allowEmpty />
      </div>
    ),
    "Country typed, not picked": () => (
      <div className="flex flex-col gap-6 p-4">
        <Country initial="Australia" />
        <Country initial="Oz" />
      </div>
    ),
    "Country, open": {
      note: "every country the host takes, the business's first",
      height: 460,
      render: () => (
        <Opened>
          <div className="p-4">
            <Country initial="AU" />
          </div>
        </Opened>
      ),
    },
    "Region from a list, with a postcode": () => (
      <div className="p-4">
        <Address country="AU" region="NSW" postcode="2500" />
      </div>
    ),
    "Region as free text": {
      note: "a country whose regions the host doesn't know",
      render: () => (
        <div className="p-4">
          <Address country="IE" region="County Kerry" postcode="V93 X2C4" />
        </div>
      ),
    },
    "Region and postcode wrong": () => (
      <div className="flex flex-col gap-6 p-4">
        <Address country="AU" region="New South Wales" postcode="25000" />
        <Address country="AU" region="Sydney" postcode="ABCD" />
      </div>
    ),
    "Empty, with the example postcode": () => (
      <div className="p-4">
        <Address country="AU" region={null} postcode={null} />
      </div>
    ),
  },
});
