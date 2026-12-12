import { Temporal } from '@js-temporal/polyfill'
import express from 'express'
import type { Calendar } from './calendarConfig.js'
import schema from './generated/CreateBooking.json' with { type: 'json' }
import type {
  BookingConfirmation,
  CreateBooking,
  CreateBookingErrors,
  OwnerBooking,
} from './generated/types.gen.js'
import { ajv, fieldErrors, methodNotAllowed, trimFields } from './http.js'
import { checkSlot, formatSlot, overlaps, type SlotRejection } from './slots.js'
import type { Store } from './store.js'

const validateBooking = ajv.compile<CreateBooking>(schema)

const rejectionMessages: Record<SlotRejection, string> = {
  SLOT_STARTED: 'Это время уже наступило. Выберите другой слот.',
  SLOT_OUTSIDE_WINDOW: 'Это время вне доступного периода записи. Выберите другой слот.',
  SLOT_OUTSIDE_WORKING_HOURS: 'Это время вне рабочих часов. Выберите другой слот.',
  SLOT_OFF_GRID: 'Звонок можно начать только в одно из предложенных времён.',
}

function parseInstant(value: string) {
  try {
    return Temporal.Instant.from(value)
  } catch {
    return undefined
  }
}

export function createBookingsRouter(calendar: Calendar, store: Store, now: () => Temporal.Instant) {
  const router = express.Router()

  router.route('/public/bookings')
    .post(express.json({ strict: false }), (req, res) => {
      const body = trimFields(req.body, ['guestName', 'guestEmail'])
      const valid = validateBooking(body)
      const start = valid ? parseInstant(body.start) : undefined
      if (!valid || !start) {
        const response: CreateBookingErrors[422] = {
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Проверьте поля записи.',
            details: valid
              ? [{ field: 'start', message: 'Проверьте значение поля.' }]
              : fieldErrors(validateBooking.errors),
          },
        }
        res.status(422).json(response)
        return
      }

      const callType = store.callTypes.get(body.callTypeId)
      if (!callType) {
        const response: CreateBookingErrors[404] = {
          error: { code: 'CALL_TYPE_NOT_FOUND', message: 'Тип звонка не найден.' },
        }
        res.status(404).json(response)
        return
      }

      // От проверки до добавления записи нет await: проверка и создание атомарны.
      const checked = checkSlot(calendar, callType.durationMinutes, now(), start)
      if ('rejection' in checked) {
        const response: CreateBookingErrors[422] = {
          error: { code: checked.rejection, message: rejectionMessages[checked.rejection] },
        }
        res.status(422).json(response)
        return
      }

      if (store.bookings.some((booking) => overlaps(booking, checked.slot))) {
        const response: CreateBookingErrors[409] = {
          error: { code: 'SLOT_TAKEN', message: 'Это время уже заняли. Выберите другой слот.' },
        }
        res.status(409).json(response)
        return
      }

      store.bookings.push({
        ...checked.slot,
        callTypeId: callType.id,
        guestName: body.guestName,
        guestEmail: body.guestEmail,
      })
      const confirmation: BookingConfirmation = { ...formatSlot(checked.slot), callTypeId: callType.id }
      res.status(201).json(confirmation)
    })
    .all(methodNotAllowed('POST'))

  router.route('/owner/bookings')
    .get((_req, res) => {
      const current = now()
      const bookings: OwnerBooking[] = store.bookings
        .filter((booking) => Temporal.Instant.compare(booking.end.toInstant(), current) > 0)
        .sort((a, b) => Temporal.ZonedDateTime.compare(a.start, b.start))
        .map((booking) => ({
          ...formatSlot(booking),
          callTypeId: booking.callTypeId,
          guestName: booking.guestName,
          guestEmail: booking.guestEmail,
        }))
      res.json(bookings)
    })
    .all(methodNotAllowed('GET, HEAD'))

  return router
}
