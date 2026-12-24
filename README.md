# Sentry rewrites Prisma 8's client on every start, even without its Prisma integration

`@sentry/node` 11 parses and reprints Prisma 8's 490 KB client file each time a process loads it, to add the diagnostics channels `prismaIntegration` listens to. Removing `prismaIntegration` doesn't stop it, so an app that doesn't want Prisma spans still pays for them in every new process.

Reported in [getsentry/sentry-javascript#27863](https://github.com/getsentry/sentry-javascript/issues/27863).

## Reproduction

```sh
npm install
npm run repro
```

`npm run repro` starts a new process for each load, nine per mode, and prints the median time to import `@prisma/orm-postgres/orm-client`. It exits with 1 when the bug shows. No database is needed.

```
┌─────────┬────────────────────────────────────────┬───────────────────────────────────┬──────────────────────────┐
│ (index) │ mode                                   │ median ms to load Prisma's client │ rewritten while loading  │
├─────────┼────────────────────────────────────────┼───────────────────────────────────┼──────────────────────────┤
│ 0       │ 'without-sentry'                       │ 19                                │ 'nothing'                │
│ 1       │ 'sentry'                               │ 257                               │ '@prisma/orm-family-sql' │
│ 2       │ 'sentry-without-prisma-integration'    │ 254                               │ '@prisma/orm-family-sql' │
│ 3       │ 'sentry-without-any-runtime-injection' │ 14                                │ 'nothing'                │
└─────────┴────────────────────────────────────────┴───────────────────────────────────┴──────────────────────────┘
FAIL: with the Prisma integration removed, Prisma's client is still rewritten: 254 ms instead of 19 ms.
```

## Expected

With `prismaIntegration` removed, Prisma's client loads as fast as without Sentry.

## Actual

It loads as slowly as with the integration on.

- `NodeClient`'s constructor calls `registerDiagnosticsChannelInjection()` unless `enableRuntimeChannelInjection` is `false`.
- That function passes all of `SENTRY_RUNTIME_INSTRUMENTATIONS` to `initializeSync()`, whatever `options.integrations` holds.
- So `@prisma/orm-family-sql/dist/orm-client.mjs` always matches, and the load hook transforms it.

`enableRuntimeChannelInjection: false` avoids the cost, but it also turns off `pg`, `express` and every other runtime instrumentation.

## Workaround

A load hook registered after `Sentry.init()` runs before Sentry's, so it can return that one file as it is:

```js
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

registerHooks({
  load: (url, context, nextLoad) =>
    url.endsWith("/@prisma/orm-family-sql/dist/orm-client.mjs")
      ? { format: "module", shortCircuit: true, source: readFileSync(new URL(url)) }
      : nextLoad(url, context),
});
```

## Environment

- `@sentry/node` 11.29.0
- `@prisma/orm-postgres` 8.0.1
- Node.js 24.22.0, macOS
