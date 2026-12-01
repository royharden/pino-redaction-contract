'use strict'

const pino = require('pino')

// Only ordinary JSON-derived objects are supported; Proxies are out of scope.
function fields(value, expected) {
  if (value === null || typeof value !== 'object') return null
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return null
  const descriptors = Object.getOwnPropertyDescriptors(value)
  const keys = Reflect.ownKeys(descriptors)
  if (keys.length !== expected.length || keys.some(key => !expected.includes(key))) return null
  for (const key of expected) {
    const descriptor = descriptors[key]
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !descriptor.enumerable) return null
  }
  return descriptors
}

function allowlistedEvent(input) {
  const top = fields(input, ['event', 'request', 'user'])
  if (!top) return null
  const request = fields(top.request.value, ['id', 'token'])
  const user = fields(top.user.value, ['email'])
  if (!request || !user) return null
  const values = [top.event.value, request.id.value, request.token.value, user.email.value]
  if (values.some(value => typeof value !== 'string')) return null
  return { event: values[0], request: { id: values[1], token: values[2] }, user: { email: values[3] } }
}

function createEventLogger(destination) {
  const logger = pino({
    timestamp: false,
    base: null,
    redact: ['request.token', 'user.email']
  }, destination)
  return function logEvent(input) {
    const event = allowlistedEvent(input)
    if (!event) return { error: 'INVALID_INPUT' }
    logger.info(event)
    return { ok: true }
  }
}

module.exports = { createEventLogger }
