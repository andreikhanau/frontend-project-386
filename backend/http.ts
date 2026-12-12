import { createRequire } from 'node:module'
import { Ajv2020, type ErrorObject } from 'ajv/dist/2020.js'
import type { ErrorRequestHandler, Response } from 'express'
import type { FieldError, MethodNotAllowed } from './generated/types.gen.js'

const addFormats: typeof import('ajv-formats').default = createRequire(import.meta.url)('ajv-formats')

/** Общий экземпляр Ajv для схем из backend/generated. */
export const ajv = new Ajv2020({ allErrors: true })
addFormats(ajv)

/** Убирает внешние пробелы у перечисленных строковых полей объекта. */
export function trimFields(body: unknown, fields: readonly string[]): unknown {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return body

  const record: Record<string, unknown> = { ...body }
  for (const field of fields) {
    const value = record[field]
    if (typeof value === 'string') record[field] = value.trim()
  }
  return record
}

export function fieldErrors(errors: readonly ErrorObject[] | null | undefined): FieldError[] {
  return (errors ?? []).map((error) => ({
    field: error.instancePath.slice(1) ||
      String(error.params.missingProperty ?? error.params.unevaluatedProperty ?? ''),
    message: 'Проверьте значение поля.',
  })).filter(({ field }) => field !== '')
}

export function methodNotAllowed(allow: string) {
  return (_req: unknown, res: Response<MethodNotAllowed['body']>) => {
    res.set('Allow', allow).status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Метод не поддерживается.' },
    })
  }
}

export const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Тело запроса должно быть корректным JSON.' },
    })
    return
  }

  if (typeof error === 'object' && error !== null && 'status' in error &&
      typeof error.status === 'number' && error.status >= 400 && error.status < 500) {
    next(error)
    return
  }

  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Не удалось выполнить запрос.' },
  })
}
