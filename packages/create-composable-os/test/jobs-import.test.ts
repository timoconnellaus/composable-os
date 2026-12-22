// The folder a trade business brings its customers and jobs in (stage 132 step 2): the six files
// read by header, each row with its line, and everything wrong named by file and line before
// anything signs in: a file, a column or a value the import does not read, a key twice, a key
// another file names that is not there. Reading only: nothing here calls a host.
// Every name, number and address here is invented.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { readTradeDisk } from "../src/jobs-import/disk.ts";
import {
  readTradeFolder,
  TRADE_ROWS_MAX,
  tradeFolderLines,
  tradeProblemLines,
} from "../src/jobs-import/format.ts";

const FOLDER = fileURLToPath(new URL("./fixtures/trade-folder", import.meta.url));
const made = () => readTradeDisk(FOLDER);

/** The made-up folder with some files replaced, added or (undefined) taken out. */
function withFiles(changes: Record<string, string | undefined>): Record<string, string> {
  const files: Record<string, string | undefined> = { ...made(), ...changes };
  return Object.fromEntries(
    Object.entries(files).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
const problemsOf = (changes: Record<string, string | undefined>) =>
  tradeProblemLines(readTradeFolder(withFiles(changes)).problems);
const lines = (...rows: string[]) => rows.join("\n");

describe("the made-up folder", () => {
  it("reads with nothing wrong", () => {
    const folder = readTradeFolder(made());
    expect(folder.problems).toEqual([]);
    expect(tradeFolderLines(folder)).toEqual([
      "work-types.csv: 3 rows",
      "businesses.csv: 2 rows",
      "customers.csv: 3 rows",
      "sites.csv: 3 rows",
      "jobs.csv: 3 rows",
      "parts.csv: 2 rows",
    ]);
  });

  it("gives each row what its file said, with its line, and nothing for an empty cell", () => {
    const folder = readTradeFolder(made());
    expect(folder.workTypes[0]).toEqual({
      line: 2,
      name: "Power point",
      minutes: 60,
      pricing: "callout",
    });
    expect(folder.businesses[1]).toEqual({
      line: 3,
      key: "B-2",
      name: "Tallow Street Strata",
      kind: "strata",
    });
    expect(folder.customers[0]).toEqual({
      line: 2,
      key: "C-1",
      firstName: "Mira",
      lastName: "Tannock",
      mobile: "0491 570 156",
      email: "mira@example.com",
      notes: "Gate code on file, ring first",
      tags: ["regular", "rental"],
    });
    expect(folder.customers[1]).toEqual({
      line: 3,
      key: "C-2",
      firstName: "Oskar",
      mobile: "0491 570 157",
      tags: [],
    });
    expect(folder.sites[1]).toEqual({
      line: 3,
      key: "S-2",
      customerKey: "C-2",
      line1: "4 Sample Road",
      line2: "Unit 3",
      suburb: "Fig Hollow",
      region: "NSW",
      postcode: "2001",
      country: "AU",
    });
    expect(folder.jobs[1]).toEqual({
      line: 3,
      key: "J-2",
      title: "Lights out in the stairwell",
      businessKey: "B-2",
      siteKey: "S-3",
      pricing: "quote",
      urgent: true,
      description: "Tenants report it since Monday, level 2",
      orderNumber: "WO-4471",
    });
    expect(folder.jobs[2]?.urgent).toBe(false);
    expect(folder.parts[1]).toEqual({
      line: 3,
      key: "P-2",
      name: "2.5 mm twin and earth",
      code: "TE-25",
      unit: "metre",
    });
  });

  it("reads columns in any order, headers in any case, and a file saved with a byte order mark", () => {
    const folder = readTradeFolder({
      "parts.csv": `\uFEFF${lines("Unit,Name,KEY", "each,Junction box,P-9", "", "roll,Tape,P-10")}`,
    });
    expect(folder.problems).toEqual([]);
    expect(folder.files).toEqual(["parts.csv"]);
    expect(folder.parts).toEqual([
      { line: 2, key: "P-9", name: "Junction box", unit: "each" },
      { line: 4, key: "P-10", name: "Tape", unit: "roll" },
    ]);
  });

  it("reads a folder that holds only some of the files", () => {
    const folder = readTradeFolder(
      withFiles({ "parts.csv": undefined, "work-types.csv": undefined }),
    );
    expect(folder.problems).toEqual([]);
    expect(folder.files).toEqual(["businesses.csv", "customers.csv", "sites.csv", "jobs.csv"]);
  });
});

describe("what the folder may hold", () => {
  it("names a file the import does not read, and never opens it", () => {
    expect(problemsOf({ "invoices.csv": "" })).toEqual([
      "invoices.csv: not a file this import reads (it reads: work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, parts.csv)",
    ]);
  });

  it("says when none of its files is there", () => {
    expect(tradeProblemLines(readTradeFolder({}).problems)).toEqual([
      "the folder: none of the files this import reads is here (work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, parts.csv)",
    ]);
  });

  it("refuses an empty file", () => {
    expect(problemsOf({ "parts.csv": "\n\n" })).toEqual(["parts.csv: the file is empty"]);
  });

  it("refuses a header with a column the file does not have, one named twice, or one missing", () => {
    expect(problemsOf({ "parts.csv": lines("key,name,price,name", "P-1,Tape,4,Tape") })).toEqual([
      'parts.csv:1: "price" is not a column of parts.csv (its columns: key, name, code, unit)',
      "parts.csv:1: the header names name twice",
    ]);
    expect(problemsOf({ "parts.csv": lines("name,code", "Tape,T-1") })).toEqual([
      "parts.csv:1: the header must name key",
    ]);
  });

  it("refuses a file with more rows than one file holds, whole", () => {
    const rows = Array.from({ length: TRADE_ROWS_MAX + 1 }, (_, i) => `P-${i},Part`);
    const folder = readTradeFolder({ "parts.csv": lines("key,name", ...rows) });
    expect(tradeProblemLines(folder.problems)).toEqual([
      `parts.csv: ${TRADE_ROWS_MAX + 1} rows: a file holds at most ${TRADE_ROWS_MAX}. Split it and run each part`,
    ]);
    expect(folder.parts).toEqual([]);
  });

  it("refuses a row with more values than the header has columns", () => {
    expect(problemsOf({ "parts.csv": lines("key,name", "P-1,Cable, 2.5 mm") })).toEqual([
      "parts.csv:2: the row has 3 values and the header 2 columns (a comma inside a value needs the value in quotes)",
    ]);
  });
});

describe("keys", () => {
  it("refuses a row with no key, a key with other characters, and a key twice", () => {
    const folder = readTradeFolder({
      "parts.csv": lines("key,name", ",Tape", "P 1,Cable", "P-2,Box", "P-2,Lid"),
    });
    expect(tradeProblemLines(folder.problems)).toEqual([
      "parts.csv:2: no key",
      "parts.csv:3: key must be 1 to 200 letters, digits or . _ : -",
      "parts.csv:5: the same key as line 4: each row has its own",
    ]);
    expect(folder.parts).toEqual([{ line: 4, key: "P-2", name: "Box" }]);
  });

  it("says a key twice when the first row with it has something else wrong, and tells keys apart by case", () => {
    expect(
      problemsOf({
        "parts.csv": lines("key,name", "P-1,", "P-1,Tape", "p-1,Cable"),
      }),
    ).toEqual([
      "parts.csv:2: no name",
      "parts.csv:3: the same key as line 2: each row has its own",
    ]);
  });

  it("refuses a key another file does not have", () => {
    expect(
      problemsOf({
        "customers.csv": lines("key,first_name,mobile,business_key", "C-1,Mira,0491 570 156,B-9"),
        "sites.csv": lines("key,customer_key,line1", "S-1,C-7,12 Example Street"),
        "jobs.csv": lines(
          "key,title,customer_key,business_key,site_key",
          "J-1,Power points,C-8,,S-1",
          "J-2,Stairwell lights,,B-8,S-9",
        ),
      }),
    ).toEqual([
      "customers.csv:2: business_key names a key businesses.csv does not have",
      "sites.csv:2: customer_key names a key customers.csv does not have",
      "jobs.csv:2: customer_key names a key customers.csv does not have",
      "jobs.csv:3: business_key names a key businesses.csv does not have",
      "jobs.csv:3: site_key names a key sites.csv does not have",
    ]);
  });

  it("refuses a key that names a file the folder does not hold", () => {
    expect(problemsOf({ "sites.csv": undefined })).toEqual([
      "jobs.csv:2: site_key names a row of sites.csv, which is not in the folder",
      "jobs.csv:3: site_key names a row of sites.csv, which is not in the folder",
      "jobs.csv:4: site_key names a row of sites.csv, which is not in the folder",
    ]);
  });

  it("finds a row by its key even when that row has something else wrong", () => {
    expect(
      problemsOf({
        "customers.csv": lines(
          "key,first_name,mobile",
          "C-1,,0491 570 156",
          "C-2,Oskar,0491 570 157",
        ),
        "businesses.csv": undefined,
        "jobs.csv": lines("key,title,customer_key", "J-1,Power points,C-1"),
        "sites.csv": lines("key,customer_key,line1", "S-1,C-1,12 Example Street"),
      }),
    ).toEqual(["customers.csv:2: no first_name"]);
  });
});

describe("each file's values", () => {
  it("customers: a first name, a mobile or an email, and each in its form", () => {
    const folder = readTradeFolder({
      "customers.csv": lines(
        "key,first_name,mobile,email,tags,same_as",
        "C-1,,0491 570 156,,,",
        "C-2,Oskar,,,,",
        "C-3,Pell,phone me,pell at example.com,,",
        "C-4,Rhea,0491 570 158,,,not sure",
        "C-5,Sol,0491 570 159,SOL@Example.com,a; a ;b,NEW",
      ),
    });
    expect(tradeProblemLines(folder.problems)).toEqual([
      "customers.csv:2: no first_name",
      "customers.csv:3: no mobile and no email: a customer needs one of them",
      "customers.csv:4: email is not an email address",
      "customers.csv:4: mobile is not a phone number",
      "customers.csv:5: same_as must be new, or the id the report gave",
    ]);
    expect(folder.customers).toEqual([
      {
        line: 6,
        key: "C-5",
        firstName: "Sol",
        mobile: "0491 570 159",
        email: "sol@example.com",
        tags: ["a", "b"],
        sameAs: "new",
      },
    ]);
  });

  it("businesses: a name, a kind from the list", () => {
    expect(
      problemsOf({
        "businesses.csv": lines(
          "key,name,kind,email",
          "B-1,,agency,",
          "B-2,Tallow Street Strata,landlord,nobody",
        ),
      }),
    ).toEqual([
      "businesses.csv:2: no name",
      "businesses.csv:3: email is not an email address",
      "businesses.csv:3: kind must be one of: agency, strata, builder, insurer, facilities, other",
    ]);
  });

  it("sites: a first address line, a two-letter country", () => {
    expect(
      problemsOf({
        "sites.csv": lines(
          "key,customer_key,line1,country",
          "S-1,C-1,,AU",
          "S-2,C-2,4 Sample Road,Australia",
        ),
      }),
    ).toEqual([
      "sites.csv:2: no line1",
      "sites.csv:3: country must be a two-letter code (AU)",
      "jobs.csv:3: site_key names a key sites.csv does not have",
    ]);
  });

  it("jobs: a title, who it is for, and each choice from its list", () => {
    expect(
      problemsOf({
        "jobs.csv": lines(
          "key,title,customer_key,business_key,pricing,urgent,order_number",
          "J-1,,C-1,,,,",
          "J-2,Stairwell lights,,,,,",
          "J-3,Safety check,C-2,,hourly,maybe,WO-1",
          `J-4,${"x".repeat(201)},C-1,,,,`,
        ),
      }),
    ).toEqual([
      "jobs.csv:2: no title",
      "jobs.csv:3: no customer_key and no business_key: a job is for one of them",
      "jobs.csv:4: order_number needs business_key: a work order is the business's that sent it",
      "jobs.csv:4: urgent must be yes or no",
      "jobs.csv:4: pricing must be one of: callout, fixed, quote",
      "jobs.csv:5: title is longer than 200 characters",
    ]);
  });

  it("work types: a name once, minutes a whole number from 15 to 1440", () => {
    expect(
      problemsOf({
        "work-types.csv": lines(
          "name,minutes,pricing",
          "Power point,10,callout",
          "Rewire,90.5,",
          "Fault find,2000,",
          "Safety check,,free",
          "Switchboard,,",
          "switchboard,60,",
        ),
      }),
    ).toEqual([
      "work-types.csv:2: minutes must be a whole number from 15 to 1440",
      "work-types.csv:3: minutes must be a whole number from 15 to 1440",
      "work-types.csv:4: minutes must be a whole number from 15 to 1440",
      "work-types.csv:5: pricing must be one of: callout, fixed, quote",
      "work-types.csv:7: the same name as line 6: each row has its own",
    ]);
  });
});

describe("what a problem says", () => {
  it("never repeats what a cell holds: no name, number or address", () => {
    const secret = [
      "Zephyrine",
      "Quillfeather",
      "0491 570 199",
      "zq@example.com",
      "77 Hidden Lane",
    ];
    const folder = readTradeFolder({
      "customers.csv": lines(
        "key,first_name,last_name,mobile,email,business_key",
        `C-1,Zephyrine,Quillfeather,0491 570 199 ext,zq@example.com extra,B-404`,
        `C-1,Zephyrine,Quillfeather,0491 570 199,zq@example.com,`,
        `C 2 Zephyrine,Zephyrine,${"Quillfeather".repeat(20)},0491 570 199,,`,
      ),
      "sites.csv": lines(
        "key,customer_key,line1,country",
        "S-1,Zephyrine,77 Hidden Lane,Quillfeather",
      ),
      "businesses.csv": lines("key,name"),
    });
    const said = tradeProblemLines(folder.problems).join("\n");
    expect(folder.problems.length).toBeGreaterThan(5);
    for (const word of secret) expect(said).not.toContain(word);
  });
});

describe("the folder on disk", () => {
  it("passes over dot files and names anything else that is not one of its files", () => {
    const files = made();
    expect(Object.keys(files)).toEqual([
      "businesses.csv",
      "customers.csv",
      "jobs.csv",
      "parts.csv",
      "sites.csv",
      "work-types.csv",
    ]);
    expect(() => readTradeDisk(`${FOLDER}/customers.csv`)).toThrow("is not a folder");

    const dir = mkdtempSync(join(tmpdir(), "trade-folder-"));
    try {
      writeFileSync(join(dir, ".DS_Store"), "x");
      writeFileSync(join(dir, "parts.csv"), "key,name\nP-1,Tape\n");
      writeFileSync(join(dir, "notes.txt"), "never read");
      mkdirSync(join(dir, "jobs.csv"));
      expect(readTradeDisk(dir)).toEqual({
        "jobs.csv/": "",
        "notes.txt": "",
        "parts.csv": "key,name\nP-1,Tape\n",
      });
      expect(
        tradeProblemLines(readTradeFolder(readTradeDisk(dir)).problems).map((l) => l.split(":")[0]),
      ).toEqual(["jobs.csv/", "notes.txt"]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
