import type { Temporal } from '@js-temporal/polyfill'
import express, { type Response } from 'express'
import type { Calendar } from './calendarConfig.js'
import schema from './generated/CreateCallType.json' with { type: 'json' }
import type {
  CallType,
  CreateCallType,
  CreateCallTypeErrors,
  GetPublicCallTypeErrors,
} from './generated/types.gen.js'
import { ajv, fieldErrors, methodNotAllowed, trimFields } from './http.js'
import { listSlots } from './slots.js'
import type { Store } from './store.js'

const validateCallType = ajv.compile<CreateCallType>(schema)

export function createCallTypesRouter(calendar: Calendar, store: Store, now: () => Temporal.Instant) {
  const router = express.Router()
  const { callTypes } = store

  function list(_req: unknown, res: Response<CallType[]>) {
    res.json(Array.from(callTypes.values()))
  }

  router.route('/owner/call-types')
    .get(list)
    .post(express.json({ strict: false }), (req, res) => {
      const body = trimFields(req.body, ['id', 'title'])
      if (!validateCallType(body)) {
        const response: CreateCallTypeErrors[422] = {
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Проверьте поля типа звонка.',
            details: fieldErrors(validateCallType.errors),
          },
        }
        res.status(422).json(response)
        return
      }

      if (callTypes.has(body.id)) {
        const response: CreateCallTypeErrors[409] = {
          error: { code: 'CALL_TYPE_EXISTS', message: 'Тип звонка с таким идентификатором уже есть.' },
        }
        res.status(409).json(response)
        return
      }

      const callType: CallType = body
      callTypes.set(callType.id, callType)
      res.location(`/api/public/call-types/${encodeURIComponent(callType.id)}`).status(201).json(callType)
    })
    .all(methodNotAllowed('GET, HEAD, POST'))

  router.route('/public/call-types')
    .get(list)
    .all(methodNotAllowed('GET, HEAD'))

  function findCallType(id: string, res: Response) {
    const callType = callTypes.get(id)
    if (!callType) {
      const body: GetPublicCallTypeErrors[404] = {
        error: { code: 'CALL_TYPE_NOT_FOUND', message: 'Тип звонка не найден.' },
      }
      res.status(404).json(body)
    }
    return callType
  }

  router.route('/public/call-types/:callTypeId')
    .get((req, res) => {
      const callType = findCallType(req.params.callTypeId, res)
      if (callType) res.json(callType)
    })
    .all(methodNotAllowed('GET, HEAD'))

  router.route('/public/call-types/:callTypeId/slots')
    .get((req, res) => {
      const callType = findCallType(req.params.callTypeId, res)
      if (callType) {
        res.set('Cache-Control', 'no-store')
          .json(listSlots(calendar, callType.durationMinutes, now(), store.bookings))
      }
    })
    .all(methodNotAllowed('GET, HEAD'))

  router.route('/public/profile')
    .get((_req, res) => {
      res.json(calendar.profile)
    })
    .all(methodNotAllowed('GET, HEAD'))

  return router
}
