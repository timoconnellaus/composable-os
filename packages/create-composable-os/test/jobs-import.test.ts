// The folder a trade business brings its customers and jobs in (stage 132 step 2): the seven files
// read by header, each row with its line, and everything wrong named by file and line before
// anything signs in: a file, a column or a value the import does not read, a key twice, a key
// another file names that is not there. Reading only: nothing here calls a host.
// Every name, number and address here is invented.
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
  // A test that changes the jobs is not about their visits, unless it gives them.
  if ("jobs.csv" in changes && !("visits.csv" in changes)) files["visits.csv"] = undefined;
  return Object.fromEntries(
    Object.entries(files).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
}
const problemsOf = (changes: Record<string, string | undefined>) =>
  tradeProblemLines(readTradeFolder(withFiles(changes)).problems);
const lines = (...rows: string[]) => rows.join("\n");

describe("the command line", () => {
  const io = () => {
    const lines: string[] = [];
    return {
      lines,
      io: {
        out: (line: string) => lines.push(line),
        err: (line: string) => lines.push(line),
        ask: async () => "",
        interactive: false,
      },
    };
  };
  const HOST = { host: "https://admin.example.com" };

  it("is a wrong command line without a folder, a host, or with something that is not a folder", async () => {
    const { jobsImport } = await import("../src/jobs-import/run.ts");
    expect(await jobsImport([], HOST, io().io)).toBe(2);
    expect(await jobsImport([FOLDER], {}, io().io)).toBe(2);
    expect(await jobsImport([join(FOLDER, "jobs.csv")], HOST, io().io)).toBe(2);
  });

  it("stops on a problem in the folder before anyone signs in, and names no cell", async () => {
    const { jobsImport } = await import("../src/jobs-import/run.ts");
    const dir = mkdtempSync(join(tmpdir(), "trade-"));
    try {
      writeFileSync(join(dir, "customers.csv"), "key,first_name,mobile\nC-1,Mira,\n");
      const said = io();
      expect(await jobsImport([dir], HOST, said.io)).toBe(1);
      expect(said.lines).toEqual([
        "Nothing was sent: 1 problem(s) in the folder.",
        "  customers.csv:2: no mobile and no email: a customer needs one of them",
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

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
      "visits.csv: 2 rows",
      "parts.csv: 2 rows",
    ]);
    expect(folder.visits).toEqual([
      {
        line: 2,
        key: "V-1",
        jobKey: "J-1",
        date: "2031-03-04",
        start: "07:30",
        minutes: 90,
        workType: "Power point",
        staffEmails: ["sam@example.com", "dale@example.com"],
        window: "8 to 10 am",
        notes: "Key with the neighbour at number 9",
      },
      {
        line: 3,
        key: "V-2",
        jobKey: "J-2",
        date: "2031-03-05",
        start: "13:00",
        workType: "Safety check",
        staffEmails: [],
        crew: "Van 1",
      },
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
    expect(folder.files).toEqual([
      "businesses.csv",
      "customers.csv",
      "sites.csv",
      "jobs.csv",
      "visits.csv",
    ]);
  });
});

describe("what the folder may hold", () => {
  it("counts the files the import does not read, and never says their names", () => {
    expect(problemsOf({ "invoices.csv": "" })).toEqual([
      "the folder: 1 file here is not one this import reads (it reads: work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, visits.csv, parts.csv)",
    ]);
    expect(problemsOf({ "Mira Tannock.pdf": "", "customer.csv": "", constructor: "" })).toEqual([
      "the folder: 3 files here are not ones this import reads (it reads: work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, visits.csv, parts.csv)",
    ]);
  });

  it("says when none of its files is there", () => {
    expect(tradeProblemLines(readTradeFolder({}).problems)).toEqual([
      "the folder: none of the files this import reads is here (work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, visits.csv, parts.csv)",
    ]);
  });

  it("refuses an empty file", () => {
    expect(problemsOf({ "parts.csv": "\n\n" })).toEqual(["parts.csv: the file is empty"]);
  });

  it("refuses a header with a column the file does not have, one named twice, or one missing", () => {
    expect(
      problemsOf({ "parts.csv": lines("key,name,price,name,,cost", "P-1,Tape,4,Tape") }),
    ).toEqual([
      "parts.csv:1: column 3 of the header is not a column of parts.csv (its columns: key, name, code, unit)",
      "parts.csv:1: the header names name twice",
      "parts.csv:1: column 5 of the header has no name",
      "parts.csv:1: column 6 of the header is not a column of parts.csv (its columns: key, name, code, unit)",
    ]);
    expect(problemsOf({ "parts.csv": lines("name,code", "Tape,T-1") })).toEqual([
      "parts.csv:1: the header must name key",
    ]);
  });

  it("says nothing a customer's row holds when a file was saved without its header", () => {
    const said = problemsOf({
      "customers.csv": lines(
        "C-1,Mira,Tannock,0491 570 156,mira@example.com",
        "C-2,Oskar,,0491 570 157,",
      ),
    }).join("\n");
    expect(said).toContain(
      "customers.csv:1: column 2 of the header is not a column of customers.csv",
    );
    for (const word of ["mira", "Mira", "Tannock", "0491", "570", "example.com", "C-1"]) {
      expect(said).not.toContain(word);
    }
  });

  it("passes over the empty columns a spreadsheet saves at the end", () => {
    const folder = readTradeFolder({ "parts.csv": lines("key,name,,", "P-1,Tape,,") });
    expect(folder.problems).toEqual([]);
    expect(folder.parts).toEqual([{ line: 2, key: "P-1", name: "Tape" }]);
  });

  it("refuses a file with a quote that is never closed, whole", () => {
    const folder = readTradeFolder({
      "parts.csv": lines("key,name", "P-1,Box", 'P-2,"Tape', "P-3,Lid"),
    });
    expect(tradeProblemLines(folder.problems)).toEqual([
      'parts.csv:3: a quote (") opens on this line and is never closed, so the file cannot be read',
    ]);
    expect(folder.parts).toEqual([]);
  });

  it("counts lines through a quoted value on several lines, and through CRLF", () => {
    const folder = readTradeFolder({
      "parts.csv": 'key,name,code\r\nP-1,"Tape, ""wide""\r\nblack",T-1\r\nP-2,,T-2\r\n',
    });
    expect(tradeProblemLines(folder.problems)).toEqual(["parts.csv:4: no name"]);
    expect(folder.parts).toEqual([
      { line: 2, key: "P-1", name: 'Tape, "wide"\r\nblack', code: "T-1" },
    ]);
  });

  it("reads a file with exactly as many rows as one file holds", () => {
    const rows = Array.from({ length: TRADE_ROWS_MAX }, (_, i) => `P-${i},Part`);
    const folder = readTradeFolder({ "parts.csv": lines("key,name", ...rows) });
    expect(folder.problems).toEqual([]);
    expect(folder.parts).toHaveLength(TRADE_ROWS_MAX);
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

  it("visits: a job, a real day, a time on the clock, who goes, and a type of work from the row or its job", () => {
    expect(
      problemsOf({
        "visits.csv": lines(
          "key,job_key,date,start,minutes,work_type,staff_emails,crew",
          "V-1,J-1,2031-02-30,7:30,,,sam@example.com,",
          "V-2,J-2,04/03/2031,25:00,10,,nobody,",
          "V-3,J-9,2031-03-04,09:00,,Power point,,",
          "V-4,,2031-03-04,09:00,,,,Van 1",
          "V-5,J-1,2031-03-04,9:05,,,,Van 1",
          "V-6,J-1,2031-13-01,09:00,,,,Van 1",
          "V-7,J-1,2031-02-32,09:00,,,,Van 1",
        ),
      }),
    ).toEqual([
      "visits.csv:2: date must be a day written like 2027-01-12",
      "visits.csv:3: date must be a day written like 2027-01-12",
      "visits.csv:3: start must be a time written like 07:30 or 14:00",
      "visits.csv:3: minutes must be a whole number from 15 to 1440",
      "visits.csv:3: staff_emails holds something that is not an email address",
      "visits.csv:3: no work_type here or on its job: one of the two must give it",
      "visits.csv:4: job_key names a key jobs.csv does not have",
      "visits.csv:4: no staff_emails and no crew: a visit names who goes",
      "visits.csv:5: no job_key",
      "visits.csv:7: date must be a day written like 2027-01-12",
      "visits.csv:8: date must be a day written like 2027-01-12",
    ]);
    // Line 6 has nothing wrong: its job gives the type of work, and 9:05 is 09:05.
    const folder = readTradeFolder(
      withFiles({
        "visits.csv": lines("key,job_key,date,start,crew", "V-5,J-1,2031-03-04,9:05,Van 1"),
      }),
    );
    expect(folder.problems).toEqual([]);
    expect(folder.visits).toEqual([
      {
        line: 2,
        key: "V-5",
        jobKey: "J-1",
        date: "2031-03-04",
        start: "09:05",
        staffEmails: [],
        crew: "Van 1",
      },
    ]);
    expect(
      problemsOf({ "jobs.csv": undefined, "visits.csv": made()["visits.csv"] }).filter((line) =>
        line.startsWith("visits.csv"),
      ),
    ).toEqual([
      "visits.csv:2: job_key names a row of jobs.csv, which is not in the folder",
      "visits.csv:3: job_key names a row of jobs.csv, which is not in the folder",
    ]);
  });

  it("customers: an email is on one row only; a business answers same_as as a customer does", () => {
    expect(
      problemsOf({
        "customers.csv": lines(
          "key,first_name,mobile,email",
          "C-1,Mira,0491 570 156,mira@example.com",
          "C-2,Oskar,0491 570 157,MIRA@example.com",
          "C-3,Pell,,pell@example.com",
        ),
        "businesses.csv": lines(
          "key,name,same_as",
          "B-1,Harbour Lane Property,NEW",
          "B-2,Tallow Street Strata,not an id",
        ),
      }),
    ).toEqual([
      "businesses.csv:3: same_as must be new, or the id the report gave",
      "customers.csv:3: the same email as line 2: an email is one person's. Keep it on one row, and give the other a mobile",
    ]);
    expect(
      readTradeFolder(
        withFiles({
          "businesses.csv": lines(
            "key,name,same_as",
            "B-1,Harbour Lane,NEW",
            "B-2,Tallow,org_01ABC",
          ),
        }),
      ).businesses.map((b) => b.sameAs),
    ).toEqual(["new", "org_01ABC"]);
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

describe("limits and forms", () => {
  it("customers: at most 20 tags of at most 50 characters, a mobile with digits in it", () => {
    const many = Array.from({ length: 21 }, (_, i) => `t${i}`).join(";");
    expect(
      problemsOf({
        "customers.csv": lines(
          "key,first_name,mobile,email,tags,business_key",
          `C-1,Mira,0491 570 156,,${many},`,
          `C-2,Oskar,0491 570 157,,${"x".repeat(51)},`,
          "C-3,Pell,+(1) - .. ,,,",
          `C-4,Rhea,,${"a".repeat(250)}@example.com,,`,
          "C-5,Sol,0491 570 158,,,B 9",
          `C-6,${"x".repeat(101)},0491 570 159,,,`,
        ),
        "sites.csv": undefined,
        "jobs.csv": undefined,
      }),
    ).toEqual([
      "customers.csv:2: tags holds more than 20",
      "customers.csv:3: a tag is longer than 50 characters",
      "customers.csv:4: mobile is not a phone number",
      "customers.csv:5: email is not an email address",
      "customers.csv:6: business_key must be 1 to 200 letters, digits or . _ : -",
      "customers.csv:7: first_name is longer than 100 characters",
    ]);
  });

  it("businesses: a phone with digits in it", () => {
    expect(
      problemsOf({
        "businesses.csv": lines(
          "key,name,phone",
          "B-1,Harbour Lane Property,......",
          "B-2,Tallow Street Strata,call us",
        ),
      }),
    ).toEqual([
      "businesses.csv:2: phone is not a phone number",
      "businesses.csv:3: phone is not a phone number",
    ]);
  });

  it("a customer's business_key needs businesses.csv in the folder", () => {
    expect(problemsOf({ "businesses.csv": undefined, "jobs.csv": undefined })).toEqual([
      "customers.csv:4: business_key names a row of businesses.csv, which is not in the folder",
    ]);
  });

  it("work types: minutes in digits only", () => {
    expect(
      problemsOf({
        "work-types.csv": lines("name,minutes", "A,0x3C", "B,1e2", "C,60.0", "D,1440", "E,15"),
      }),
    ).toEqual([
      "work-types.csv:2: minutes must be a whole number from 15 to 1440",
      "work-types.csv:3: minutes must be a whole number from 15 to 1440",
      "work-types.csv:4: minutes must be a whole number from 15 to 1440",
    ]);
  });
});

describe("what a problem says", () => {
  it("never repeats what a cell holds: no name, number or address", () => {
    const secret = [
      "Zephyrine",
      "Quillfeather",
      "0491 570 110",
      "zq@example.com",
      "77 Hidden Lane",
    ];
    const folder = readTradeFolder({
      "customers.csv": lines(
        "key,first_name,last_name,mobile,email,business_key",
        `C-1,Zephyrine,Quillfeather,0491 570 110 ext,zq@example.com extra,B-404`,
        `C-1,Zephyrine,Quillfeather,0491 570 110,zq@example.com,`,
        `C 2 Zephyrine,Zephyrine,${"Quillfeather".repeat(20)},0491 570 110,,`,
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
  it("passes over dot files, opens only its own files and keeps the rest by name alone", () => {
    const files = made();
    expect(Object.keys(files)).toEqual([
      "businesses.csv",
      "customers.csv",
      "jobs.csv",
      "parts.csv",
      "sites.csv",
      "visits.csv",
      "work-types.csv",
    ]);
    expect(() => readTradeDisk(`${FOLDER}/customers.csv`)).toThrow("is not a folder");

    const dir = mkdtempSync(join(tmpdir(), "trade-folder-"));
    try {
      writeFileSync(join(dir, ".DS_Store"), "x");
      writeFileSync(join(dir, "parts.csv"), "key,name\nP-1,Tape\n");
      writeFileSync(join(dir, "notes.txt"), "never read");
      mkdirSync(join(dir, "jobs.csv"));
      symlinkSync(join(dir, "nowhere"), join(dir, "sites.csv"));
      writeFileSync(join(dir, "__proto__"), "x");
      const files = readTradeDisk(dir);
      expect(Object.keys(files)).toEqual([
        "__proto__",
        "jobs.csv/",
        "notes.txt",
        "parts.csv",
        "sites.csv/",
      ]);
      expect(files["parts.csv"]).toBe("key,name\nP-1,Tape\n");
      expect(files["notes.txt"]).toBe("");
      expect(tradeProblemLines(readTradeFolder(files).problems)).toEqual([
        "the folder: 4 files here are not ones this import reads (it reads: work-types.csv, businesses.csv, customers.csv, sites.csv, jobs.csv, visits.csv, parts.csv)",
      ]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
