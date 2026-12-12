import { Temporal } from '@js-temporal/polyfill'
import type { Profile } from './generated/types.gen.js'

type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

export interface CalendarConfiguration {
  timeZone: string
  workingHours: Partial<Record<Weekday, { start: string; end: string }>>
  profile: Profile
}

export interface WorkingInterval {
  startMinute: number
  endMinute: number
}

export const calendarConfiguration: CalendarConfiguration = {
  timeZone: 'Europe/Oslo',
  workingHours: {
    1: { start: '09:00', end: '17:00' },
    2: { start: '09:00', end: '17:00' },
    3: { start: '09:00', end: '17:00' },
    4: { start: '09:00', end: '17:00' },
    5: { start: '09:00', end: '17:00' },
  },
  profile: { name: 'Владелец календаря' },
}

const everyDay = { start: '00:00', end: '24:00' }

/**
 * Конфигурация для браузерного сценария: рабочие часы круглосуточно во все дни,
 * чтобы результат не зависел от дня и времени запуска.
 */
export const everyDayConfiguration: CalendarConfiguration = {
  ...calendarConfiguration,
  workingHours: { 1: everyDay, 2: everyDay, 3: everyDay, 4: everyDay, 5: everyDay, 6: everyDay, 7: everyDay },
}

/** Выбирает конфигурацию по переменной окружения CALENDAR_PRESET. */
export function configurationFromEnv(preset = process.env.CALENDAR_PRESET): CalendarConfiguration {
  if (preset === undefined || preset === '' || preset === 'default') return calendarConfiguration
  if (preset === 'every-day') return everyDayConfiguration
  throw new Error(`Неизвестное значение CALENDAR_PRESET: ${preset}`)
}

function parseClock(value: string): number {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error(`Некорректное время в рабочих часах: ${value}`)
  }

  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
}

export function prepareCalendar(config: CalendarConfiguration) {
  const name = config.profile?.name?.trim()
  const description = config.profile?.description?.trim()
  if (!name) throw new Error('Укажите имя Владельца в конфигурации календаря.')

  Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(config.timeZone)
  const workingHours = new Map<number, WorkingInterval>()
  for (const [day, hours] of Object.entries(config.workingHours)) {
    if (!hours) continue
    const startMinute = parseClock(hours.start)
    const endMinute = hours.end === '24:00' ? 1440 : parseClock(hours.end)
    if (!/^[1-7]$/.test(day) || startMinute >= endMinute) {
      throw new Error(`Некорректный рабочий интервал для дня ${day}.`)
    }
    workingHours.set(Number(day), { startMinute, endMinute })
  }

  const profile: Profile = description ? { name, description } : { name }
  return { profile, workingHours, timeZone: config.timeZone }
}

export type Calendar = ReturnType<typeof prepareCalendar>
