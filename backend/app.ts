import { Temporal } from '@js-temporal/polyfill'
import cors from 'cors'
import express, { type Express } from 'express'
import { calendarConfiguration, prepareCalendar, type CalendarConfiguration } from './calendarConfig.js'
import { createBookingsRouter } from './bookings.js'
import { createCallTypesRouter } from './callTypes.js'
import type { RouteNotFound } from './generated/types.gen.js'
import { handleError } from './http.js'
import { createStore } from './store.js'
import type { HealthResponse } from './types.js'

/**
 * Создаёт и настраивает Express-приложение.
 *
 * Вынесено отдельно от запуска, чтобы приложение можно было
 * подключить в тестах через supertest без открытия порта.
 */
export const createApp = ({
  configuration = calendarConfiguration,
  now = Temporal.Now.instant,
}: { configuration?: CalendarConfiguration; now?: () => Temporal.Instant } = {}): Express => {
  const calendar = prepareCalendar(configuration)
  const store = createStore()
  const app = express()

  app.use(cors())

  app.get('/api/health', (_req, res) => {
    const body: HealthResponse = { status: 'ok' }
    res.status(200).json(body)
  })

  app.use('/api', createCallTypesRouter(calendar, store, now))
  app.use('/api', createBookingsRouter(calendar, store, now))
  app.use('/api', (_req, res) => {
    const body: RouteNotFound['body'] = {
      error: { code: 'ROUTE_NOT_FOUND', message: 'Маршрут API не найден.' },
    }
    res.status(404).json(body)
  })
  app.use(handleError)

  return app
}
