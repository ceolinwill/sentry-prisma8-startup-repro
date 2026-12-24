// Starts a new process for each load, since a module loads once per process.
import { execFileSync } from "node:child_process";

const RUNS = 9;
const modes = [
  "without-sentry",
  "sentry",
  "sentry-without-prisma-integration",
  "sentry-without-any-runtime-injection",
];

const results = Object.fromEntries(modes.map((mode) => [mode, []]));
const rewritten = {};

for (let run = 0; run < RUNS; run++) {
  for (const mode of modes) {
    const output = JSON.parse(execFileSync(process.execPath, ["load.mjs", mode], { encoding: "utf8" }));
    results[mode].push(output.ms);
    rewritten[mode] = output.rewritten.join(", ") || "nothing";
  }
}

const median = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

console.table(
  modes.map((mode) => ({
    mode,
    "median ms to load Prisma's client": Math.round(median(results[mode])),
    "rewritten while loading": rewritten[mode],
  })),
);

const [without, , removed] = modes.map((mode) => median(results[mode]));

if (rewritten["sentry-without-prisma-integration"] !== "nothing") {
  console.log(
    `FAIL: with the Prisma integration removed, Prisma's client is still rewritten: ${Math.round(removed)} ms instead of ${Math.round(without)} ms.`,
  );
  process.exit(1);
}
