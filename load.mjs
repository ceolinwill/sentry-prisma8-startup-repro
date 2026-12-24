// Loads Prisma's client once and prints how long that took.
const mode = process.argv[2];

const options = {
  "without-sentry": null,
  sentry: {},
  "sentry-without-prisma-integration": {
    integrations: (defaults) => defaults.filter(({ name }) => name !== "Prisma"),
  },
  "sentry-without-any-runtime-injection": { enableRuntimeChannelInjection: false },
}[mode];

if (options) {
  const Sentry = await import("@sentry/node");
  Sentry.init({ dsn: "https://public@example.invalid/1", tracesSampleRate: 1, ...options });
}

const start = performance.now();
await import("@prisma/orm-postgres/orm-client");
const ms = performance.now() - start;

const rewritten = Object.keys(globalThis.__SENTRY_ORCHESTRION__?.runtimeFiles ?? {});
console.log(JSON.stringify({ ms, rewritten }));
process.exit(0);
