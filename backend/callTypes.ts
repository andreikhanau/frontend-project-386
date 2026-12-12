import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import type { Temporal } from '@js-temporal/polyfill'
import { Ajv2020 } from 'ajv/dist/2020.js'
import express, { type ErrorRequestHandler, type Response } from 'express'
import type { prepareCalendar } from './calendarConfig.js'
import schema from './generated/CreateCallType.json' with { type: 'json' }
import type {
  CallType,
  CreateCallType,
  CreateCallTypeErrors,
  GetPublicCallTypeErrors,
  MethodNotAllowed,
} from './generated/types.gen.js'
import { listSlots } from './slots.js'

const addFormats: typeof import('ajv-formats').default = createRequire(import.meta.url)('ajv-formats')
const ajv = new Ajv2020({ allErrors: true })
addFormats(ajv)
const validateCallType = ajv.compile<CreateCallType>(schema)

function normalizeBody(body: unknown): unknown {
  if (body === null || typeof body !== 'object' || !('title' in body) || typeof body.title !== 'string') {
    return body
  }

  return { ...body, title: body.title.trim() }
}

function methodNotAllowed(allow: string) {
  return (_req: unknown, res: Response<MethodNotAllowed['body']>) => {
    res.set('Allow', allow).status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Метод не поддерживается.' },
    })
  }
}

const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.parse.failed') {
    const body: CreateCallTypeErrors[400] = {
      error: { code: 'INVALID_JSON', message: 'Тело запроса должно быть корректным JSON.' },
    }
    res.status(400).json(body)
    return
  }

  if (typeof error === 'object' && error !== null && 'status' in error &&
      typeof error.status === 'number' && error.status >= 400 && error.status < 500) {
    next(error)
    return
  }

  const body: CreateCallTypeErrors[500] = {
    error: { code: 'INTERNAL_ERROR', message: 'Не удалось выполнить запрос.' },
  }
  res.status(500).json(body)
}

export function createCallTypesRouter(calendar: ReturnType<typeof prepareCalendar>, now: () => Temporal.Instant) {
  const router = express.Router()
  const callTypes = new Map<string, CallType>()

  function list(_req: unknown, res: Response<CallType[]>) {
    res.json(Array.from(callTypes.values()))
  }

  router.route('/owner/call-types')
    .get(list)
    .post(express.json({ strict: false }), (req, res) => {
      const body = normalizeBody(req.body)
      if (!validateCallType(body)) {
        const response: CreateCallTypeErrors[422] = {
          error: {
            code: 'VALIDATION_FAILED',
            message: 'Проверьте поля типа звонка.',
            details: validateCallType.errors?.map((error) => ({
              field: error.instancePath.slice(1) ||
                String(error.params.missingProperty ?? error.params.unevaluatedProperty ?? ''),
              message: 'Проверьте значение поля.',
            })).filter(({ field }) => field !== ''),
          },
        }
        res.status(422).json(response)
        return
      }

      const callType: CallType = { ...body, id: randomUUID() }
      callTypes.set(callType.id, callType)
      res.location(`/api/public/call-types/${callType.id}`).status(201).json(callType)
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
        res.set('Cache-Control', 'no-store').json(listSlots(calendar, callType.durationMinutes, now()))
      }
    })
    .all(methodNotAllowed('GET, HEAD'))

  router.route('/public/profile')
    .get((_req, res) => {
      res.json(calendar.profile)
    })
    .all(methodNotAllowed('GET, HEAD'))

  router.use(handleError)
  return router
}
