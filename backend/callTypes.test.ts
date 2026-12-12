// @vitest-environment node
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'

describe('Типы звонков', () => {
  it('публикует созданный тип в обоих списках и по адресу из Location', async () => {
    const api = request(createApp())
    const catalog = '/api/public/call-types'
    const ownerList = '/api/owner/call-types'
    await api.get(catalog).expect(200, [])

    const created = await api.post(ownerList)
      .send({ id: ' intro-call ', title: '  Вводный звонок  ', description: '', durationMinutes: 45 })
      .expect(201)

    const callType = { id: 'intro-call', title: 'Вводный звонок', description: '', durationMinutes: 45 }
    expect(created.body).toEqual(callType)
    expect(created.headers.location).toBe(`${catalog}/${callType.id}`)
    await api.get(created.headers.location).expect(200, callType)
    await api.get(catalog).expect(200, [callType])
    await api.get(ownerList).expect(200, [callType])

    const duplicate = await api.post(ownerList)
      .send({ id: 'intro-call', title: 'Другой', durationMinutes: 30 }).expect(409)
    expect(duplicate.body.error.code).toBe('CALL_TYPE_EXISTS')
    await api.get(ownerList).expect(200, [callType])
  })

  it('отклоняет ошибочный JSON и тела, не соответствующие сгенерированной схеме', async () => {
    const api = request(createApp())
    const ownerList = '/api/owner/call-types'
    const malformed = await api.post(ownerList).type('json').send('{').expect(400)
    expect(malformed.body.error.code).toBe('INVALID_JSON')

    for (const body of [
      { id: 'call', title: '   ', durationMinutes: 30 },
      { id: 'call', title: 'Звонок', durationMinutes: '30' },
      { id: 'call', title: 'Звонок', durationMinutes: 481 },
      { id: 'call', title: 'Звонок', durationMinutes: 30, extra: true },
      { title: 'Звонок', durationMinutes: 30 },
      { id: 'Intro Call', title: 'Звонок', durationMinutes: 30 },
      { id: 'intro--call', title: 'Звонок', durationMinutes: 30 },
      { id: 'a'.repeat(65), title: 'Звонок', durationMinutes: 30 },
    ]) {
      const invalid = await api.post(ownerList).send(body).expect(422)
      expect(invalid.body.error.code).toBe('VALIDATION_FAILED')
    }
    await api.get(ownerList).expect(200, [])
  })

  it('различает неизвестный тип, маршрут и неподдерживаемый метод', async () => {
    const api = request(createApp())
    const unknownType = await api.get('/api/public/call-types/missing').expect(404)
    const unknownRoute = await api.get('/api/missing').expect(404)
    const unsupportedMethod = await api.put('/api/owner/call-types').expect(405)

    expect(unknownType.body.error.code).toBe('CALL_TYPE_NOT_FOUND')
    expect(unknownRoute.body.error.code).toBe('ROUTE_NOT_FOUND')
    expect(unsupportedMethod.body.error.code).toBe('METHOD_NOT_ALLOWED')
    expect(unsupportedMethod.headers.allow).toBe('GET, HEAD, POST')
  })
})
