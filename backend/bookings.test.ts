// @vitest-environment node
import { Temporal } from '@js-temporal/polyfill'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import { prepareCalendar, type CalendarConfiguration } from './calendarConfig.js'
import { checkSlot } from './slots.js'

const configuration: CalendarConfiguration = {
  timeZone: 'Europe/Oslo',
  profile: { name: 'Анна' },
  workingHours: { 1: { start: '09:00', end: '11:00' } },
}

const monday = Temporal.Instant.from('2026-12-14T08:00:00+01:00')

async function setup(durationMinutes = 30) {
  const clock = { now: monday }
  const api = request(createApp({ configuration, now: () => clock.now }))
  const created = await api.post('/api/owner/call-types')
    .send({ id: 'call', title: 'Звонок', durationMinutes }).expect(201)
  const callTypeId: string = created.body.id

  function book(start: string, overrides: Record<string, unknown> = {}) {
    return api.post('/api/public/bookings')
      .send({ callTypeId, start, guestName: 'Иван', guestEmail: 'ivan@example.com', ...overrides })
  }

  return { api, clock, callTypeId, book }
}

describe('Запись на звонок', () => {
  it('подтверждает запись в часовом поясе сервиса и убирает пересекающиеся слоты любого типа', async () => {
    const { api, callTypeId, book } = await setup(60)
    const short = await api.post('/api/owner/call-types')
      .send({ id: 'short', title: 'Короткий', durationMinutes: 30 }).expect(201)

    const confirmed = await book('2026-12-14T08:00:00Z', {
      guestName: '  Иван  ',
      guestEmail: ' ivan@example.com ',
    }).expect(201)
    expect(confirmed.body).toEqual({
      callTypeId,
      start: '2026-12-14T09:00:00+01:00',
      end: '2026-12-14T10:00:00+01:00',
    })

    const slots = await api.get(`/api/public/call-types/${short.body.id}/slots`).expect(200)
    expect(slots.body.slice(0, 2).map(({ start }: { start: string }) => start))
      .toEqual(['2026-12-14T10:00:00+01:00', '2026-12-14T10:30:00+01:00'])

    await api.get('/api/owner/bookings').expect(200, [{
      callTypeId,
      start: '2026-12-14T09:00:00+01:00',
      end: '2026-12-14T10:00:00+01:00',
      guestName: 'Иван',
      guestEmail: 'ivan@example.com',
    }])
  })

  it('отклоняет частичное наложение встреч разной длительности и допускает примыкание', async () => {
    const { api, book } = await setup(60)
    await api.post('/api/owner/call-types').send({ id: 'short', title: 'Короткий', durationMinutes: 30 }).expect(201)

    // Встреча на 60 минут в 10:00 и встреча на 30 минут в 10:30 частично накладываются.
    await book('2026-12-14T10:00:00+01:00').expect(201)
    const overlap = await book('2026-12-14T10:30:00+01:00', { callTypeId: 'short' }).expect(409)
    expect(overlap.body.error.code).toBe('SLOT_TAKEN')
    // Занятое время не предлагается как свободное и для другого типа.
    const slots = await api.get('/api/public/call-types/short/slots').expect(200)
    expect(slots.body.map(({ start }: { start: string }) => start).filter((start: string) => start.startsWith('2026-12-14')))
      .toEqual(['2026-12-14T09:00:00+01:00', '2026-12-14T09:30:00+01:00'])
    // Примыкание вплотную до начала занятого интервала допустимо.
    await book('2026-12-14T09:30:00+01:00', { callTypeId: 'short' }).expect(201)
  })

  it('допускает запись, которая начинается ровно в конце занятого интервала', async () => {
    const { api, book } = await setup(60)
    await api.post('/api/owner/call-types').send({ id: 'short', title: 'Короткий', durationMinutes: 30 }).expect(201)

    await book('2026-12-14T09:00:00+01:00', { callTypeId: 'short' }).expect(201)
    await book('2026-12-14T09:30:00+01:00').expect(201)
    const overlap = await book('2026-12-14T10:00:00+01:00', { callTypeId: 'short' }).expect(409)
    expect(overlap.body.error.code).toBe('SLOT_TAKEN')
  })

  it('из конкурентных запросов на пересекающиеся интервалы создаёт ровно одну запись', async () => {
    const { api, book } = await setup(60)
    const responses = await Promise.all([
      book('2026-12-14T09:00:00+01:00'),
      book('2026-12-14T09:30:00+01:00', { guestName: 'Мария' }),
      book('2026-12-14T09:00:00+01:00', { guestName: 'Пётр' }),
    ])

    const statuses = responses.map(({ status }) => status).sort()
    expect(statuses).toEqual([201, 409, 409])
    for (const response of responses.filter(({ status }) => status === 409)) {
      expect(response.body.error.code).toBe('SLOT_TAKEN')
    }
    const owner = await api.get('/api/owner/bookings').expect(200)
    expect(owner.body).toHaveLength(1)
  })

  it('отклоняет начало, которое больше не проходит проверку слота', async () => {
    const { book } = await setup()
    const cases: [string, string][] = [
      ['2026-12-14T08:00:00+01:00', 'SLOT_STARTED'],
      ['2026-12-14T07:00:00+01:00', 'SLOT_STARTED'],
      ['2026-12-28T09:00:00+01:00', 'SLOT_OUTSIDE_WINDOW'],
      ['2026-12-14T10:45:00+01:00', 'SLOT_OUTSIDE_WORKING_HOURS'],
      ['2026-12-14T11:00:00+01:00', 'SLOT_OUTSIDE_WORKING_HOURS'],
      ['2026-12-15T09:00:00+01:00', 'SLOT_OUTSIDE_WORKING_HOURS'],
      ['2026-12-14T09:10:00+01:00', 'SLOT_OFF_GRID'],
      ['2026-12-14T09:00:00.500+01:00', 'SLOT_OFF_GRID'],
    ]

    for (const [start, code] of cases) {
      const response = await book(start).expect(422)
      expect(response.body.error.code, start).toBe(code)
    }
    await book('2026-12-21T10:30:00+01:00').expect(201)
  })

  it('различает ошибочный JSON, неверное тело, неизвестный тип и метод', async () => {
    const { api, book } = await setup()
    const malformed = await api.post('/api/public/bookings').type('json').send('{').expect(400)
    expect(malformed.body.error.code).toBe('INVALID_JSON')

    for (const overrides of [
      { guestName: '   ' },
      { guestEmail: 'не email' },
      { start: '2026-12-14T09:00:00' },
      { start: '14.12.2026 09:00' },
      { extra: true },
    ]) {
      const invalid = await book('2026-12-14T09:00:00+01:00', overrides).expect(422)
      expect(invalid.body.error.code).toBe('VALIDATION_FAILED')
      expect(invalid.body.error.details.length).toBeGreaterThan(0)
    }

    const unknown = await book('2026-12-14T09:00:00+01:00', { callTypeId: 'missing' }).expect(404)
    expect(unknown.body.error.code).toBe('CALL_TYPE_NOT_FOUND')
    const method = await api.get('/api/public/bookings').expect(405)
    expect(method.headers.allow).toBe('POST')
    await api.get('/api/owner/bookings').expect(200, [])
  })

  it('показывает Владельцу незавершённые записи по времени начала', async () => {
    const { api, clock, book } = await setup()
    for (const start of ['10:00', '09:00', '09:30']) {
      await book(`2026-12-14T${start}:00+01:00`).expect(201)
    }

    clock.now = Temporal.Instant.from('2026-12-14T09:30:00+01:00')
    const owner = await api.get('/api/owner/bookings').expect(200)
    expect(owner.body.map(({ start }: { start: string }) => start))
      .toEqual(['2026-12-14T09:30:00+01:00', '2026-12-14T10:00:00+01:00'])
  })
})

describe('Проверка выбранного слота при переводе часов', () => {
  const schedule = prepareCalendar({ ...configuration, workingHours: { 7: { start: '01:30', end: '03:30' } } })
  const now = Temporal.Instant.from('2026-10-25T00:00:00+02:00')
  const check = (start: string) => {
    const result = checkSlot(schedule, 30, now, Temporal.Instant.from(start))
    return 'rejection' in result ? result.rejection : result.slot.end.toString({ timeZoneName: 'never' })
  }

  it('принимает оба повторившихся начала и отклоняет точку вне сетки', () => {
    expect(check('2026-10-25T02:00:00+02:00')).toBe('2026-10-25T02:30:00+02:00')
    expect(check('2026-10-25T02:00:00+01:00')).toBe('2026-10-25T02:30:00+01:00')
    expect(check('2026-10-25T02:15:00+01:00')).toBe('SLOT_OFF_GRID')
    expect(check('2026-10-25T01:00:00+02:00')).toBe('SLOT_OUTSIDE_WORKING_HOURS')
  })
})
