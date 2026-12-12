// Сверка ответов настоящего сервера с OpenAPI, сгенерированным из TypeSpec.
// Используется в API-тестах: путь, метод, код ответа, обязательные заголовки и тело.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { Ajv2020 } from 'ajv/dist/2020.js'
import { parse } from 'yaml'

const addFormats: typeof import('ajv-formats').default = createRequire(import.meta.url)('ajv-formats')

interface MediaType { schema?: unknown }
interface ResponseObject {
  headers?: Record<string, { required?: boolean; schema?: unknown }>
  content?: Record<string, MediaType>
}
interface Operation {
  operationId: string
  responses: Record<string, ResponseObject>
}
interface OpenApiDocument {
  paths: Record<string, Record<string, Operation>>
  components: { schemas: Record<string, unknown> }
}

const documentId = 'openapi.json'
const document = parse(
  readFileSync(new URL('../docs/api/openapi.yaml', import.meta.url), 'utf8'),
) as OpenApiDocument

const ajv = new Ajv2020({ strict: false, allErrors: true })
addFormats(ajv)
ajv.addSchema({ ...document, $id: documentId })

const pointer = (...parts: string[]) =>
  parts.map((part) => part.replaceAll('~', '~0').replaceAll('/', '~1')).join('/')

export interface ContractResponse {
  status: number
  body: unknown
  headers: Record<string, string | string[] | undefined>
}

/** Пары «операция → код ответа», которые тесты реально получили от сервера. */
export const observed = new Set<string>()

/** Все объявленные в контракте пары, кроме 500, которую нельзя вызвать штатно. */
export function declaredResponses() {
  return Object.values(document.paths)
    .flatMap((methods) => Object.values(methods))
    .flatMap(({ operationId, responses }) =>
      Object.keys(responses).filter((status) => status !== '500').map((status) => `${operationId} ${status}`))
    .sort()
}

function validate(ref: string, body: unknown, label: string) {
  const check = ajv.getSchema(ref)
  if (!check) throw new Error(`${label}: схема ${ref} не найдена`)
  if (!check(body)) {
    throw new Error(`${label}: тело не соответствует контракту: ${ajv.errorsText(check.errors)}\n${JSON.stringify(body)}`)
  }
}

/**
 * Проверяет, что ответ объявлен в контракте для пути-шаблона и метода
 * и что тело и обязательные заголовки совпадают с ним.
 */
export function expectContract(method: string, pathTemplate: string, response: ContractResponse) {
  const operation = document.paths[pathTemplate]?.[method.toLowerCase()]
  if (!operation) throw new Error(`${method} ${pathTemplate} не описан в контракте`)

  const status = String(response.status)
  const declared = operation.responses[status]
  const label = `${operation.operationId} ${status}`
  if (!declared) throw new Error(`${label}: код ответа не объявлен в контракте`)

  const responsePointer = ['paths', pathTemplate, method.toLowerCase(), 'responses', status]
  for (const [name, header] of Object.entries(declared.headers ?? {})) {
    const value = response.headers[name.toLowerCase()]
    if (value === undefined) {
      if (header.required) throw new Error(`${label}: нет обязательного заголовка ${name}`)
      continue
    }
    if (header.schema) {
      validate(`${documentId}#/${pointer(...responsePointer, 'headers', name, 'schema')}`, value, `${label} ${name}`)
    }
  }

  const contentType = String(response.headers['content-type'] ?? '')
  if (!declared.content) {
    if (contentType !== '') throw new Error(`${label}: контракт не объявляет тело, а сервер вернул ${contentType}`)
  } else {
    if (!contentType.startsWith('application/json')) {
      throw new Error(`${label}: ожидался application/json, получен «${contentType}»`)
    }
    if (!declared.content['application/json']) {
      throw new Error(`${label}: контракт не объявляет application/json для этого ответа`)
    }
    validate(`${documentId}#/${pointer(...responsePointer, 'content', 'application/json', 'schema')}`,
      response.body, label)
  }
  observed.add(label)
}

/** Служебные ответы маршрутизации описаны в контракте отдельными моделями. */
export function expectServiceError(
  model: 'RouteNotFound' | 'MethodNotAllowed',
  response: ContractResponse,
  allow?: string,
) {
  const status = model === 'RouteNotFound' ? 404 : 405
  if (response.status !== status) throw new Error(`${model}: ожидался код ${status}, получен ${response.status}`)
  if (model === 'MethodNotAllowed' && response.headers.allow !== allow) {
    throw new Error(`MethodNotAllowed: ожидался Allow «${allow}», получен «${response.headers.allow}»`)
  }
  // Модель описывает ответ целиком, поэтому тело лежит в поле body.
  validate(`${documentId}#/components/schemas/${model}`, { body: response.body }, model)
}
