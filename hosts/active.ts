// The host this build is for (stage 81, ADR 1002): the fixture host unless a build names another
// (stage 92 Part D). Code that needs the host's name, its update repository or its billing URL at
// run time imports `host` from here.
//
// A build for another host replaces this module with that host's definition: set COS_HOST to its
// id or to the path of its host.ts (packages/product/src/node.ts). Nothing else changes.
export { host } from "./fixture/host.ts";
