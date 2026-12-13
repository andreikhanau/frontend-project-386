// @vitest-environment node
import { Temporal } from '@js-temporal/polyfill'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { CalendarConfiguration } from './calendarConfig.js'
import { declaredResponses, expectContract, expectServiceError } from './contract.js'

const configuration: CalendarConfiguration = {
  timeZone: 'Europe/Oslo',
  profile: { name: 'Анна', description: 'Обсудим проект.' },
  workingHours: { 1: { start: '09:00', end: '12:00' } },
}

const ownerCallTypes = '/api/owner/call-types'
const ownerBookings = '/api/owner/bookings'
const publicCallTypes = '/api/public/call-types'
const callTypePath = '/api/public/call-types/{callTypeId}'
const slotsPath = '/api/public/call-types/{callTypeId}/slots'
const bookings = '/api/public/bookings'
const profile = '/api/public/profile'

function setup() {
  const api = request(createApp({ configuration, now: () => Temporal.Instant.from('2026-12-14T08:00:00+01:00') }))
  const booking = (body: Record<string, unknown>) => api.post(bookings)
    .send({ callTypeId: 'long', guestName: 'Иван', guestEmail: 'ivan@example.com', ...body })
  return { api, booking }
}

async function checkCallTypesAndProfile(check: typeof expectContract) {
  const { api } = setup()
  check('GET', ownerCallTypes, await api.get(ownerCallTypes))
  check('POST', ownerCallTypes, await api.post(ownerCallTypes)
    .send({ id: 'long', title: 'Длинный', description: 'Час', durationMinutes: 60 }))
  check('POST', ownerCallTypes, await api.post(ownerCallTypes)
    .send({ id: 'long', title: 'Повтор', durationMinutes: 30 }))
  check('POST', ownerCallTypes, await api.post(ownerCallTypes).send({ id: 'Bad Id' }))
  check('POST', ownerCallTypes, await api.post(ownerCallTypes).type('json').send('{'))
  check('GET', publicCallTypes, await api.get(publicCallTypes))
  check('GET', callTypePath, await api.get(`${publicCallTypes}/long`))
  check('GET', callTypePath, await api.get(`${publicCallTypes}/missing`))
  check('GET', slotsPath, await api.get(`${publicCallTypes}/long/slots`))
  check('GET', slotsPath, await api.get(`${publicCallTypes}/missing/slots`))
  check('GET', profile, await api.get(profile))
}

async function checkBookings(check: typeof expectContract) {
  const { api, booking } = setup()
  await api.post(ownerCallTypes).send({ id: 'long', title: 'Длинный', durationMinutes: 60 }).expect(201)
  await api.post(ownerCallTypes).send({ id: 'short', title: 'Короткий', durationMinutes: 30 }).expect(201)

  const responses: [string, Record<string, unknown>][] = [
    ['201', { start: '2026-12-14T10:00:00+01:00' }],
    ['409', { callTypeId: 'short', start: '2026-12-14T10:30:00+01:00' }],

    ['422 SLOT_STARTED', { start: '2026-12-14T08:00:00+01:00' }],
    ['422 SLOT_OUTSIDE_WINDOW', { start: '2026-12-28T09:00:00+01:00' }],
    ['422 SLOT_OUTSIDE_WORKING_HOURS', { start: '2026-12-14T11:30:00+01:00' }],
    ['422 SLOT_OFF_GRID', { start: '2026-12-14T09:10:00+01:00' }],
    ['422 VALIDATION_FAILED', { start: '2026-12-14T09:00:00+01:00', guestEmail: 'не email' }],
    ['404', { callTypeId: 'missing', start: '2026-12-14T09:00:00+01:00' }],
  ]
  for (const [expected, body] of responses) {
    const response = await booking(body)
    const [status, code] = expected.split(' ')
    expect(response.status, expected).toBe(Number(status))
    if (code) expect(response.body.error.code).toBe(code)
    check('POST', bookings, response)
  }
  check('POST', bookings, await api.post(bookings).type('json').send('{'))
  check('GET', ownerBookings, await api.get(ownerBookings))
}

describe('Ответы сервера совпадают с контрактом OpenAPI', () => {
  it('проверяет все объявленные ответы, кроме 500', async () => {
    const observed = new Set<string>()
    const check: typeof expectContract = (method, path, response) => {
      const label = expectContract(method, path, response)
      observed.add(label)
      return label
    }

    await checkCallTypesAndProfile(check)
    await checkBookings(check)
    expect([...observed].sort()).toEqual(declaredResponses())
  })

  it('отклоняет типы содержимого, которые не объявлены для ответа', () => {
    expect(() => expectContract('GET', publicCallTypes, {
      status: 200,
      body: [],
      headers: { 'content-type': 'application/json-seq' },
    })).toThrow('ожидался application/json')
  })

  it('служебные ошибки маршрутизации', async () => {
    const { api } = setup()
    expectServiceError('RouteNotFound', await api.get('/api/missing'))
    expectServiceError('MethodNotAllowed', await api.delete(bookings), 'POST')
    expectServiceError('MethodNotAllowed', await api.put(ownerCallTypes), 'GET, HEAD, POST')
  })
})
