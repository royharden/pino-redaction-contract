'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Writable } = require('node:stream')
const pino = require('pino')
const { createEventLogger } = require('./redaction.cjs')

function memory() {
  const chunks = []
  const destination = new Writable({
    write(chunk, encoding, done) { chunks.push(Buffer.from(chunk)); done() }
  })
  return { destination, bytes: () => Buffer.concat(chunks).toString('utf8') }
}
function fixture() {
  return { event: 'save', request: { id: 'r1', token: 'DEMO_SECRET' }, user: { email: 'demo@example.invalid' } }
}
function noSentinels(bytes) {
  assert.equal(bytes.includes('DEMO_SECRET'), false)
  assert.equal(bytes.includes('demo@example.invalid'), false)
}
function records(capture) {
  noSentinels(capture.bytes())
  return capture.bytes().trim().split('\n').map(line => JSON.parse(line))
}
function expected(event = 'save', id = 'r1') {
  return { level: 30, event, request: { id, token: '[Redacted]' }, user: { email: '[Redacted]' } }
}

test('exactly one deterministic info record with both paths redacted', () => {
  const capture = memory()
  assert.deepEqual(createEventLogger(capture.destination)(fixture()), { ok: true })
  assert.deepEqual(records(capture), [expected()])
})

test('reused object stays unchanged after each call, with independent redacted records', () => {
  const capture = memory()
  const log = createEventLogger(capture.destination)
  const input = fixture()
  const before = structuredClone(input)
  for (let i = 1; i <= 2; i++) {
    assert.deepEqual(log(input), { ok: true })
    assert.deepEqual(input, before)
    assert.deepEqual(records(capture), Array.from({ length: i }, () => expected()))
  }
})

test('two independent events remain separate', () => {
  const capture = memory()
  const log = createEventLogger(capture.destination)
  log(fixture())
  const second = fixture()
  second.event = 'load'
  second.request.id = 'r2'
  log(second)
  assert.deepEqual(records(capture), [expected(), expected('load', 'r2')])
})

test('empty strings and null prototypes are accepted without mutation leaks', () => {
  const capture = memory()
  const log = createEventLogger(capture.destination)
  const input = Object.assign(Object.create(null), {
    event: '', request: Object.assign(Object.create(null), { id: '', token: '' }),
    user: Object.assign(Object.create(null), { email: '' })
  })
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(log(input), { ok: true })
    assert.equal(input.request.token, '')
    assert.equal(input.user.email, '')
  }
  assert.deepEqual(records(capture), [expected('', ''), expected('', '')])
})

test('invalid shapes, descriptors, keys and values never log or echo', () => {
  const invalid = [null, undefined, [], 'DEMO_SECRET', new Date(), Object.create(fixture())]
  for (const level of ['top', 'request', 'user']) {
    const mutate = change => {
      const input = fixture()
      change(level === 'top' ? input : input[level])
      invalid.push(input)
    }
    const key = level === 'top' ? 'event' : level === 'request' ? 'token' : 'email'
    mutate(target => { target.extra = 'DEMO_SECRET' })
    mutate(target => { target[Symbol('secret')] = 'DEMO_SECRET' })
    mutate(target => { delete target[key] })
    mutate(target => { Object.setPrototypeOf(target, { inherited: 'DEMO_SECRET' }) })
    mutate(target => { Object.defineProperty(target, key, { get() { throw Error('accessor invoked') } }) })
    mutate(target => { Object.defineProperty(target, key, { set(value) { throw Error('setter invoked') } }) })
    mutate(target => { Object.defineProperty(target, key, { enumerable: false }) })
  }
  for (const path of [['event'], ['request', 'id'], ['request', 'token'], ['user', 'email']]) {
    for (const value of [null, undefined, 1, false, {}, [], 1n, Symbol('secret'), () => 'DEMO_SECRET']) {
      const input = fixture()
      const target = path.length === 1 ? input : input[path[0]]
      target[path.at(-1)] = value
      invalid.push(input)
    }
  }
  for (const key of ['request', 'user']) {
    for (const value of [null, [], 'DEMO_SECRET', new Date(), Object.create({ email: 'DEMO_SECRET' })]) {
      invalid.push({ ...fixture(), [key]: value })
    }
  }
  for (const input of invalid) {
    const capture = memory()
    assert.deepEqual(createEventLogger(capture.destination)(input), { error: 'INVALID_INPUT' })
    assert.equal(capture.bytes(), '')
  }
})

test('mutation control: omitting token redaction is detected by the sentinel assertion', () => {
  const capture = memory()
  const logger = pino({ timestamp: false, base: null, redact: ['user.email'] }, capture.destination)
  logger.info(fixture())
  assert.equal(capture.bytes().includes('DEMO_SECRET'), true)
  assert.throws(() => noSentinels(capture.bytes()), { code: 'ERR_ASSERTION' })
})
