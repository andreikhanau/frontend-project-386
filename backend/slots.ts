import { Temporal } from '@js-temporal/polyfill'
import type { WorkingInterval } from './calendarConfig.js'
import type { CreateBookingErrors, Slot } from './generated/types.gen.js'

const windowDays = 14
const gridStepMinutes = 30

interface Schedule {
  timeZone: string
  workingHours: ReadonlyMap<number, WorkingInterval>
}

/** Полуоткрытый интервал [start, end) в часовом поясе сервиса. */
export interface Interval {
  start: Temporal.ZonedDateTime
  end: Temporal.ZonedDateTime
}

export type SlotRejection = CreateBookingErrors[422]['error']['code'] & `SLOT_${string}`

function possibleStarts(local: Temporal.PlainDateTime, timeZone: string) {
  const earlier = local.toZonedDateTime(timeZone, { disambiguation: 'earlier' })
  const later = local.toZonedDateTime(timeZone, { disambiguation: 'later' })

  if (!earlier.toPlainDateTime().equals(local)) return []
  return earlier.equals(later) ? [earlier] : [earlier, later]
}

function fitsWorkingInterval(
  { start, end }: Interval,
  opening: Temporal.PlainDateTime,
  closing: Temporal.PlainDateTime,
  transitions: readonly Temporal.ZonedDateTime[],
) {
  function isWorking(point: Temporal.ZonedDateTime) {
    const local = point.toPlainDateTime()
    return Temporal.PlainDateTime.compare(local, opening) >= 0 &&
      Temporal.PlainDateTime.compare(local, closing) < 0
  }

  if (!isWorking(start) || !isWorking(end.subtract({ nanoseconds: 1 }))) return false

  // Local time moves linearly between offset changes. Check both sides of each
  // change in the half-open slot, since its endpoints alone can hide a gap.
  return transitions.every((transition) =>
    Temporal.ZonedDateTime.compare(transition, start) <= 0 ||
    Temporal.ZonedDateTime.compare(transition, end) >= 0 ||
    (isWorking(transition.subtract({ nanoseconds: 1 })) && isWorking(transition)),
  )
}

function slotWindow({ timeZone }: Schedule, now: Temporal.Instant) {
  const localNow = now.toZonedDateTimeISO(timeZone)
  const today = localNow.toPlainDate()
  const windowEnd = today.add({ days: windowDays }).toZonedDateTime(timeZone)
  const transitions: Temporal.ZonedDateTime[] = []
  for (
    let next = localNow.getTimeZoneTransition('next');
    next && Temporal.ZonedDateTime.compare(next, windowEnd) < 0;
    next = next.getTimeZoneTransition('next')
  ) {
    transitions.push(next)
  }

  return { localNow, today, windowEnd, transitions }
}

function workingDay(schedule: Schedule, date: Temporal.PlainDate) {
  const hours = schedule.workingHours.get(date.dayOfWeek)
  if (!hours) return undefined

  return {
    hours,
    opening: date.toPlainDateTime().add({ minutes: hours.startMinute }),
    closing: date.toPlainDateTime().add({ minutes: hours.endMinute }),
  }
}

/** Все слоты окна по рабочим часам и сетке, без учёта записей. */
function candidateSlots(schedule: Schedule, durationMinutes: number, now: Temporal.Instant): Interval[] {
  const { localNow, today, windowEnd, transitions } = slotWindow(schedule, now)
  const slots: Interval[] = []
  for (let day = 0; day < windowDays; day++) {
    const workday = workingDay(schedule, today.add({ days: day }))
    if (!workday) continue

    const { hours, opening, closing } = workday
    for (let minute = 0; minute < hours.endMinute - hours.startMinute; minute += gridStepMinutes) {
      for (const start of possibleStarts(opening.add({ minutes: minute }), schedule.timeZone)) {
        const slot = { start, end: start.add({ minutes: durationMinutes }) }
        if (
          Temporal.ZonedDateTime.compare(start, localNow) > 0 &&
          Temporal.ZonedDateTime.compare(slot.end, windowEnd) <= 0 &&
          fitsWorkingInterval(slot, opening, closing, transitions)
        ) {
          slots.push(slot)
        }
      }
    }
  }

  return slots.sort((a, b) => Temporal.ZonedDateTime.compare(a.start, b.start))
}

export function overlaps(a: Interval, b: Interval) {
  return Temporal.ZonedDateTime.compare(a.start, b.end) < 0 &&
    Temporal.ZonedDateTime.compare(b.start, a.end) < 0
}

export function formatTimestamp(moment: Temporal.ZonedDateTime) {
  return moment.toString({ timeZoneName: 'never', smallestUnit: 'second' })
}

export function formatSlot({ start, end }: Interval): Slot {
  return { start: formatTimestamp(start), end: formatTimestamp(end) }
}

export function listSlots(
  schedule: Schedule,
  durationMinutes: number,
  now: Temporal.Instant,
  busy: readonly Interval[] = [],
): Slot[] {
  return candidateSlots(schedule, durationMinutes, now)
    .filter((slot) => !busy.some((booked) => overlaps(slot, booked)))
    .map(formatSlot)
}

/**
 * Проверяет выбранное начало на момент запроса записи: окно, рабочие часы и сетку.
 * Конфликты с записями проверяет вызывающий код.
 */
export function checkSlot(
  schedule: Schedule,
  durationMinutes: number,
  now: Temporal.Instant,
  start: Temporal.Instant,
): { slot: Interval } | { rejection: SlotRejection } {
  const zonedStart = start.toZonedDateTimeISO(schedule.timeZone)
  const requested = { start: zonedStart, end: zonedStart.add({ minutes: durationMinutes }) }
  if (Temporal.Instant.compare(start, now) <= 0) return { rejection: 'SLOT_STARTED' }

  const { windowEnd, transitions } = slotWindow(schedule, now)
  if (Temporal.ZonedDateTime.compare(requested.end, windowEnd) > 0) return { rejection: 'SLOT_OUTSIDE_WINDOW' }

  const slot = candidateSlots(schedule, durationMinutes, now)
    .find((candidate) => Temporal.ZonedDateTime.compare(candidate.start, zonedStart) === 0)
  if (slot) return { slot }

  const workday = workingDay(schedule, zonedStart.toPlainDate())
  if (!workday || !fitsWorkingInterval(requested, workday.opening, workday.closing, transitions)) {
    return { rejection: 'SLOT_OUTSIDE_WORKING_HOURS' }
  }
  return { rejection: 'SLOT_OFF_GRID' }
}
