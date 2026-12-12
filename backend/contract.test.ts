// @vitest-environment node
import { Temporal } from '@js-temporal/polyfill'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import type { CalendarConfiguration } from './calendarConfig.js'
import { declaredResponses, expectContract, expectServiceError, observed } from './contract.js'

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

describe('Ответы сервера совпадают с контрактом OpenAPI', () => {
  it('типы звонков и профиль', async () => {
    const { api } = setup()
    expectContract('GET', ownerCallTypes, await api.get(ownerCallTypes))
    expectContract('POST', ownerCallTypes, await api.post(ownerCallTypes)
      .send({ id: 'long', title: 'Длинный', description: 'Час', durationMinutes: 60 }))
    expectContract('POST', ownerCallTypes, await api.post(ownerCallTypes)
      .send({ id: 'long', title: 'Повтор', durationMinutes: 30 }))
    expectContract('POST', ownerCallTypes, await api.post(ownerCallTypes).send({ id: 'Bad Id' }))
    expectContract('POST', ownerCallTypes, await api.post(ownerCallTypes).type('json').send('{'))
    expectContract('GET', publicCallTypes, await api.get(publicCallTypes))
    expectContract('GET', callTypePath, await api.get(`${publicCallTypes}/long`))
    expectContract('GET', callTypePath, await api.get(`${publicCallTypes}/missing`))
    expectContract('GET', slotsPath, await api.get(`${publicCallTypes}/long/slots`))
    expectContract('GET', slotsPath, await api.get(`${publicCallTypes}/missing/slots`))
    expectContract('GET', profile, await api.get(profile))
  })

  it('запись на звонок, конфликт и ошибки данных', async () => {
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
      expectContract('POST', bookings, response)
    }
    expectContract('POST', bookings, await api.post(bookings).type('json').send('{'))
    expectContract('GET', ownerBookings, await api.get(ownerBookings))
  })

  it('служебные ошибки маршрутизации', async () => {
    const { api } = setup()
    expectServiceError('RouteNotFound', await api.get('/api/missing'))
    expectServiceError('MethodNotAllowed', await api.delete(bookings), 'POST')
    expectServiceError('MethodNotAllowed', await api.put(ownerCallTypes), 'GET, HEAD, POST')
  })

  // Тесты файла выполняются по порядку: к этому моменту каждый ответ уже получен.
  it('получены все объявленные в контракте ответы, кроме 500', () => {
    expect([...observed].sort()).toEqual(declaredResponses())
  })
})
