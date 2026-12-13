import { execFileSync } from "node:child_process";
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
const forbidden = files.filter((file) => /^(?:\.open-next|\.next|\.wrangler|node_modules|\.codex|private-imports)\//.test(file)
  || /(^|\/)\.env(?:$|\.)/.test(file) && file !== ".env.example"
  || ["PROJECT-MEMORY.md", "CLAUDE.local.md", "share holder details.xlsx"].includes(file));
if (forbidden.length) {
  console.error("Remove generated output, credentials and local memory from tracking:", forbidden.join("\n"));
  process.exitCode = 1;
} else console.log("Tracked-file guard passed: no deployment bundles, environment secrets or local memory tracked.");
