// @vitest-environment node
import { Temporal } from '@js-temporal/polyfill'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'
import {
  calendarConfiguration,
  configurationFromEnv,
  everyDayConfiguration,
  prepareCalendar,
  type CalendarConfiguration,
} from './calendarConfig.js'
import { listSlots } from './slots.js'

const configuration: CalendarConfiguration = {
  timeZone: 'Europe/Oslo',
  profile: { name: '  Анна  ', description: '   ' },
  workingHours: { 1: { start: '09:10', end: '10:10' } },
}

describe('Расчёт слотов', () => {
  it('отсчитывает сетку от начала рабочего интервала и исключает начавшийся слот', () => {
    const schedule = prepareCalendar(configuration)
    const now = Temporal.Instant.from('2026-12-14T09:10:00+01:00')

    expect(listSlots(schedule, 30, now)[0]).toEqual({
      start: '2026-12-14T09:40:00+01:00',
      end: '2026-12-14T10:10:00+01:00',
    })
    expect(listSlots(schedule, 45, now.subtract({ seconds: 1 })).map(({ start }) => start))
      .toEqual(['2026-12-14T09:10:00+01:00', '2026-12-21T09:10:00+01:00'])
  })

  it('разрешает окончание ровно на верхней границе 14 календарных дней', () => {
    const hours = { start: '23:30', end: '24:00' }
    const schedule = prepareCalendar({
      ...configuration,
      workingHours: { 1: hours, 2: hours, 3: hours, 4: hours, 5: hours, 6: hours, 7: hours },
    })
    const now = Temporal.Instant.from('2026-12-12T00:00:00+01:00')
    const slots = listSlots(schedule, 30, now)

    expect(slots).toHaveLength(14)
    expect(slots.at(-1)).toEqual({
      start: '2026-12-25T23:30:00+01:00',
      end: '2026-12-26T00:00:00+01:00',
    })
    expect(listSlots(schedule, 31, now)).toEqual([])
  })

  it('весной пропускает несуществующие начала и считает фактическую длительность', () => {
    const schedule = prepareCalendar({
      ...configuration,
      workingHours: { 7: { start: '01:00', end: '04:00' } },
    })
    const slots = listSlots(schedule, 30, Temporal.Instant.from('2026-03-29T00:00:00+01:00'))
      .filter(({ start }) => start.startsWith('2026-03-29'))

    expect(slots.map(({ start }) => start)).toEqual([
      '2026-03-29T01:00:00+01:00',
      '2026-03-29T01:30:00+01:00',
      '2026-03-29T03:00:00+02:00',
      '2026-03-29T03:30:00+02:00',
    ])
    expect(slots[1].end).toBe('2026-03-29T03:00:00+02:00')
  })

  it('осенью выдаёт оба начала в порядке абсолютного времени', () => {
    const schedule = prepareCalendar({
      ...configuration,
      workingHours: { 7: { start: '01:30', end: '03:30' } },
    })
    const slots = listSlots(schedule, 30, Temporal.Instant.from('2026-10-25T00:00:00+02:00'))
      .filter(({ start }) => start.startsWith('2026-10-25'))

    expect(slots.map(({ start }) => start)).toEqual([
      '2026-10-25T01:30:00+02:00',
      '2026-10-25T02:00:00+02:00',
      '2026-10-25T02:30:00+02:00',
      '2026-10-25T02:00:00+01:00',
      '2026-10-25T02:30:00+01:00',
      '2026-10-25T03:00:00+01:00',
    ])
  })

  it('исключает интервал, который при переводе часов захватывает нерабочее время', () => {
    const schedule = prepareCalendar({
      ...configuration,
      workingHours: { 7: { start: '02:15', end: '03:30' } },
    })
    const slots = listSlots(schedule, 60, Temporal.Instant.from('2026-10-25T00:00:00+02:00'))
      .filter(({ start }) => start.startsWith('2026-10-25'))

    expect(slots).toEqual([{
      start: '2026-10-25T02:15:00+01:00',
      end: '2026-10-25T03:15:00+01:00',
    }])
  })
})

describe('Публичный профиль и слоты', () => {
  it('возвращает нормализованный профиль и отклоняет пустое имя при запуске', async () => {
    await request(createApp({ configuration })).get('/api/public/profile').expect(200, { name: 'Анна' })
    expect(() => createApp({ configuration: { ...configuration, profile: { name: ' ' } } }))
      .toThrow('Укажите имя Владельца')
  })

  it('выдаёт слоты по длительности типа, пересчитывает их и различает неизвестный тип', async () => {
    let now = Temporal.Instant.from('2026-12-14T09:09:00+01:00')
    const api = request(createApp({ configuration, now: () => now }))
    const created = await api.post('/api/owner/call-types')
      .send({ id: 'intro', title: 'Вводный звонок', durationMinutes: 45 }).expect(201)
    const path = `${created.headers.location}/slots`
    const first = await api.get(path).expect(200).expect('Cache-Control', 'no-store')
    expect(first.body[0]).toEqual({
      start: '2026-12-14T09:10:00+01:00',
      end: '2026-12-14T09:55:00+01:00',
    })

    now = now.add({ minutes: 1 })
    const updated = await api.get(path).expect(200)
    expect(updated.body[0].start).toBe('2026-12-21T09:10:00+01:00')
    const unknown = await api.get('/api/public/call-types/missing/slots').expect(404)
    expect(unknown.body.error.code).toBe('CALL_TYPE_NOT_FOUND')
  })
})

describe('Выбор конфигурации по CALENDAR_PRESET', () => {
  it('по умолчанию берёт будни, для every-day — все дни, неизвестное значение отклоняет', () => {
    expect(configurationFromEnv(undefined)).toBe(calendarConfiguration)
    expect(configurationFromEnv('every-day')).toBe(everyDayConfiguration)
    expect(prepareCalendar(everyDayConfiguration).workingHours.size).toBe(7)
    expect(() => configurationFromEnv('weekend')).toThrow('CALENDAR_PRESET')
  })
})
