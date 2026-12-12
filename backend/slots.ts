import { Temporal } from '@js-temporal/polyfill'
import type { WorkingInterval } from './calendarConfig.js'
import type { Slot } from './generated/types.gen.js'

const windowDays = 14
const gridStepMinutes = 30

interface Schedule {
  timeZone: string
  workingHours: ReadonlyMap<number, WorkingInterval>
}

function possibleStarts(local: Temporal.PlainDateTime, timeZone: string) {
  const earlier = local.toZonedDateTime(timeZone, { disambiguation: 'earlier' })
  const later = local.toZonedDateTime(timeZone, { disambiguation: 'later' })

  if (!earlier.toPlainDateTime().equals(local)) return []
  return earlier.equals(later) ? [earlier] : [earlier, later]
}

function fitsWorkingInterval(
  start: Temporal.ZonedDateTime,
  end: Temporal.ZonedDateTime,
  opening: Temporal.PlainDateTime,
  closing: Temporal.PlainDateTime,
  transitions: readonly Temporal.ZonedDateTime[],
) {
  function isWorking(point: Temporal.ZonedDateTime) {
    const local = point.toPlainDateTime()
    return Temporal.PlainDateTime.compare(local, opening) >= 0 &&
      Temporal.PlainDateTime.compare(local, closing) < 0
  }

  if (!isWorking(end.subtract({ nanoseconds: 1 }))) return false

  // Local time moves linearly between offset changes. Check both sides of each
  // change in the half-open slot, since its endpoints alone can hide a gap.
  return transitions.every((transition) =>
    Temporal.ZonedDateTime.compare(transition, start) <= 0 ||
    Temporal.ZonedDateTime.compare(transition, end) >= 0 ||
    (isWorking(transition.subtract({ nanoseconds: 1 })) && isWorking(transition)),
  )
}

export function listSlots(schedule: Schedule, durationMinutes: number, now: Temporal.Instant): Slot[] {
  const { timeZone, workingHours } = schedule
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

  const slots: { start: Temporal.ZonedDateTime; end: Temporal.ZonedDateTime }[] = []
  for (let day = 0; day < windowDays; day++) {
    const date = today.add({ days: day })
    const hours = workingHours.get(date.dayOfWeek)
    if (!hours) continue

    const opening = date.toPlainDateTime().add({ minutes: hours.startMinute })
    const closing = date.toPlainDateTime().add({ minutes: hours.endMinute })
    for (let minute = hours.startMinute; minute < hours.endMinute; minute += gridStepMinutes) {
      const local = opening.add({ minutes: minute - hours.startMinute })
      for (const start of possibleStarts(local, timeZone)) {
        const end = start.add({ minutes: durationMinutes })
        if (
          Temporal.ZonedDateTime.compare(start, localNow) > 0 &&
          Temporal.ZonedDateTime.compare(end, windowEnd) <= 0 &&
          fitsWorkingInterval(start, end, opening, closing, transitions)
        ) {
          slots.push({ start, end })
        }
      }
    }
  }

  return slots
    .sort((a, b) => Temporal.ZonedDateTime.compare(a.start, b.start))
    .map(({ start, end }) => ({
      start: start.toString({ timeZoneName: 'never', smallestUnit: 'second' }),
      end: end.toString({ timeZoneName: 'never', smallestUnit: 'second' }),
    }))
}
