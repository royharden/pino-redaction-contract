# Pino redaction contract

A small Node.js logger for a fixed event schema. It uses Pino to redact the
request token and user email before writing a structured log record.

### Event shape

```js
{
  event: 'save',
  request: { id: 'r1', token: 'DEMO_SECRET' },
  user: { email: 'demo@example.invalid' }
}
```

Pass a trusted writable destination to the logger.

```js
const { createEventLogger } = require('./redaction.cjs')

const logEvent = createEventLogger(process.stdout)
logEvent({
  event: 'save',
  request: { id: 'r1', token: 'DEMO_SECRET' },
  user: { email: 'demo@example.invalid' }
})
```

A valid call returns `{ ok: true }` after emitting one info record. The record contains
`[Redacted]` in both protected fields. The event and request ID are preserved.
Timestamps, PID and hostname are disabled. Invalid input returns
`{ error: 'INVALID_INPUT' }` without logging or echoing the input. A sink error
propagates to the caller.

Each object must have exactly the expected own enumerable data properties,
all leaves must be strings, and each prototype must be `Object.prototype` or
`null`. The logger rejects extra or missing keys, arrays, symbols and accessors.
It builds a fresh object for Pino and leaves the input unchanged.

Only ordinary JSON-derived objects are in scope. Use nonsensitive values for
the event and request ID because they appear verbatim in logs. The redaction contract
covers only the two declared fields.

## Run the checks

Run these commands from the repository root with Node.js and npm. The checks
were verified with Node.js 24.14.1 and npm 11.11.0.

```sh
npm ci --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org
npm test --offline --no-audit --no-fund
```

The install uses the package lock. With a populated npm cache, add `--offline`
to the install command. The tests use a Node Writable in memory and synthetic
data. They check exact output, unchanged inputs, distinct records, empty and
null-prototype objects, invalid inputs, and whether a missing token redaction
would be detected.

## Dependency and provenance

This independent PortfolioBuilder study was originally implemented on
October 30, 2026, for Roy Harden. It uses Pino's documented redaction API.

The npm dependency is `pino@9.14.0`. Its registry metadata records the upstream
Pino source commit `339f1d6c899fa584324e15c587fbd811664dd07c`. For the package
and reference source, see the [npm registry entry](https://registry.npmjs.org/pino/9.14.0)
and the [pinned Pino source](https://github.com/pinojs/pino/tree/339f1d6c899fa584324e15c587fbd811664dd07c).

Pino is MIT-licensed. Copyright (c) 2016-2025 Matteo Collina, David Mark Clements
and the Pino contributors. The pinned license applies to Pino and is available
in the [upstream LICENSE](https://github.com/pinojs/pino/blob/339f1d6c899fa584324e15c587fbd811664dd07c/LICENSE).
