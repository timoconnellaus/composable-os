// An address in the contract (ADR 1690): the text field for its first line takes the `address`
// format and names the fields that hold its other parts; the manifest carries them, and a
// declaration that names a field the object does not have, or one of the wrong type, is refused.
import { describe, expect, it } from "vitest";
import { defineExtension, toManifest, validateManifest } from "../src/index.ts";

function extension(fields: Record<string, unknown>) {
  return defineExtension({
    id: "desk",
    version: "1.0.0",
    contractVersion: 1,
    objects: {
      site: {
        label: "Site",
        plural: "Sites",
        titleField: "name",
        fields: { name: { type: "text", label: "Name" }, ...fields },
      } as never,
    },
  });
}
const issues = (fields: Record<string, unknown>) =>
  validateManifest(toManifest(extension(fields))).issues.map((i) => `${i.path}: ${i.message}`);

const parts = {
  suburb: { type: "text", label: "Suburb" },
  state: { type: "text", label: "State", format: "region", countryField: "country" },
  country: { type: "country", label: "Country" },
};

describe("an address in the contract (ADR 1690)", () => {
  it("a first line names its other parts, and the manifest carries them", () => {
    const line1 = {
      type: "text",
      label: "Address",
      format: "address",
      addressFields: { city: "suburb", region: "state", country: "country" },
    };
    expect(issues({ line1, ...parts })).toEqual([]);
    expect(toManifest(extension({ line1, ...parts })).objects.site?.fields.line1).toMatchObject({
      format: "address",
      addressFields: { city: "suburb", region: "state", country: "country" },
    });
  });

  it("refuses the format without its parts, parts without the format, and a part that is not a field for it", () => {
    expect(issues({ line1: { type: "text", label: "Address", format: "address" } })).toEqual([
      "objects.site.fields.line1.addressFields: An address format names the fields that hold its other parts (addressFields), and only it does",
    ]);
    expect(
      issues({
        line1: { type: "text", label: "Address", addressFields: { city: "suburb" } },
        ...parts,
      }),
    ).toEqual([
      "objects.site.fields.line1.addressFields: An address format names the fields that hold its other parts (addressFields), and only it does",
    ]);
    expect(
      issues({
        line1: {
          type: "text",
          label: "Address",
          format: "address",
          addressFields: { city: "town", postalCode: "country", line2: "line1" },
        },
        ...parts,
      }),
    ).toEqual([
      'objects.site.fields.line1.addressFields.line2: "line1" is not a text field of this object',
      'objects.site.fields.line1.addressFields.city: "town" is not a text field of this object',
      'objects.site.fields.line1.addressFields.postalCode: "country" is not a text field of this object',
    ]);
  });
});
