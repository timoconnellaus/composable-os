// `cos jobs import <folder>` (stage 132): a trade business's customers, sites, open jobs and
// visits already booked, as the person running it, signed in for the run on the shared import
// door (import-door/, ADR 0470). A dry run unless --apply.
//
//   cos jobs import ./export --host https://admin.example.com [--email you@example.com] [--apply]
//
// Exit codes: 0 every row went through; 1 a problem found before writing (nothing written); 2 a
// wrong command line; 3 it wrote and some rows were left.
import { existsSync, statSync } from "node:fs";
import { hostOf, withRunSession } from "../import-door/sign-in.ts";
import type { Io } from "../io.ts";
import { readTradeDisk } from "./disk.ts";
import { allThrough, runTradeImport, tradeReportLines } from "./engine.ts";
import { readTradeFolder, tradeFolderLines, tradeProblemLines } from "./format.ts";

export interface TradeImportFlags {
  host?: string;
  email?: string;
  apply?: boolean;
}

export const TRADE_USAGE = "Usage: cos jobs import <folder> --host <url> [--email <you>] [--apply]";

/** `cos jobs import <folder>`. */
export async function jobsImport(
  positional: string[],
  flags: TradeImportFlags,
  io: Io,
): Promise<number> {
  const path = positional[0];
  if (!path) {
    io.err(
      `${TRADE_USAGE}\n\nThe folder: customers.csv, sites.csv and jobs.csv, and optionally businesses.csv, visits.csv, work-types.csv and parts.csv. A dry run unless --apply. See docs/importing.md.`,
    );
    return 2;
  }
  const host = hostOf(flags.host, io);
  if (!host) return 2;
  if (!existsSync(path) || !statSync(path).isDirectory()) {
    io.err("That is not a folder.");
    return 2;
  }
  const folder = readTradeFolder(readTradeDisk(path));
  if (folder.problems.length) {
    io.err(`Nothing was sent: ${folder.problems.length} problem(s) in the folder.`);
    for (const line of tradeProblemLines(folder.problems)) io.err(`  ${line}`);
    return 1;
  }
  for (const line of tradeFolderLines(folder)) io.out(line);
  if (!flags.apply) io.out("A dry run: nothing is written.");
  return withRunSession(host, flags.email, io, "cos jobs import", async (on) => {
    try {
      const report = await runTradeImport(folder, on, {
        apply: Boolean(flags.apply),
        progress: (line) => io.out(line),
      });
      if (report.problems.length) {
        io.err(`Nothing was written: ${report.problems.length} problem(s).`);
        for (const line of tradeProblemLines(report.problems)) io.err(`  ${line}`);
        return 1;
      }
      const through = allThrough(report);
      for (const line of tradeReportLines(report)) (through ? io.out : io.err)(line);
      return report.apply && !through ? 3 : 0;
    } catch (error) {
      // By its code alone: a host's message can name a person.
      const code = (error as { code?: string }).code;
      io.err(`Error: the host refused the run${code ? ` (${code})` : ""}.`);
      return 1;
    }
  });
}
