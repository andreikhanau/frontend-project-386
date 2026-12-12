import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import store from './app/store'

const renderApp = (path = '/') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </Provider>,
  )

/** Заголовок главной страницы. */
const homeHeading = () =>
  screen.getByRole('heading', { name: 'Календарь звонков', level: 1 })

const profile = { name: 'Анна', description: 'Обсудим ваш проект.' }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (request: Request) =>
    Response.json(request.url.endsWith('/profile') ? profile : [])))
})

afterEach(() => vi.unstubAllGlobals())

/**
 * Смоук-тесты каркаса: приложение монтируется и рендерит стартовую страницу.
 */
describe('App', () => {
  it('рендерит стартовую страницу', () => {
    renderApp()

    expect(homeHeading()).toBeInTheDocument()
  })

  it('рендерит навигацию и общий лейаут', () => {
    renderApp()

    expect(
      screen.getByRole('navigation', { name: 'Основная навигация' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })
})

/**
 * Главная страница: статический контент о сервисе и основное действие.
 */
describe('Главная страница', () => {
  it('рассказывает о сервисе заголовком и лидом', () => {
    renderApp()

    expect(homeHeading()).toBeInTheDocument()
    expect(
      screen.getByText(
        'Сервис для записи на звонки: выберите свободное время в календаре и запишитесь.',
      ),
    ).toBeInTheDocument()
  })

  it('объясняет, как записаться, тремя шагами', () => {
    renderApp()

    const howTo = screen
      .getByRole('heading', { name: 'Как записаться', level: 2 })
      .closest('section')

    expect(howTo).not.toBeNull()
    const steps = within(howTo as HTMLElement)
      .getAllByRole('listitem')
      .map((item) => item.textContent)

    expect(steps).toEqual([
      '1. Выберите звонок.Посмотрите доступные варианты и решите, на что хотите записаться.',
      '2. Выберите свободное время.Откройте календарь и найдите удобное время.',
      '3. Получите подтверждение.Время закреплено за вами, звонок подтверждён.',
    ])
  })

  it('предлагает основное действие ссылкой на страницу записи', () => {
    renderApp()

    expect(
      screen.getByRole('link', { name: 'Записаться на звонок' }),
    ).toHaveAttribute('href', '/booking')
  })

  it('показывает в навигации ссылку на страницу записи', () => {
    renderApp()

    const nav = screen.getByRole('navigation', { name: 'Основная навигация' })
    expect(
      within(nav).getByRole('link', { name: 'Записаться' }),
    ).toHaveAttribute('href', '/booking')
  })
})

/**
 * Переходы между главной страницей и страницей записи.
 */
describe('Переход на страницу записи', () => {
  it('по основному действию открывает страницу записи', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Записаться на звонок' }))

    expect(
      screen.getByRole('heading', { name: 'Запись на звонок', level: 1 }),
    ).toBeInTheDocument()
  })

  it('возвращает на главную страницу', async () => {
    const user = userEvent.setup()
    renderApp('/booking')

    await user.click(screen.getByRole('link', { name: 'На главную' }))

    expect(homeHeading()).toBeInTheDocument()
  })
})

describe('Каталог типов звонков', () => {
  it('загружает каталог, открывает выбранный тип и возвращает к списку', async () => {
    const user = userEvent.setup()
    const callType = { id: 'intro', title: 'Вводный звонок', description: 'Обсудим задачу.', durationMinutes: 45 }
    const fetch = vi.fn(async (request: Request) => {
      const pathname = new URL(request.url).pathname
      if (pathname.endsWith('/profile')) return Response.json(profile)
      if (pathname.endsWith('/slots')) return Response.json([])
      return Response.json(pathname.endsWith('/intro') ? callType : [callType])
    })
    vi.stubGlobal('fetch', fetch)
    renderApp('/booking')

    await user.click(await screen.findByRole('link', { name: 'Выбрать Вводный звонок' }))
    expect(await screen.findByRole('heading', { name: callType.title, level: 1 })).toBeInTheDocument()
    expect(screen.getByText('45 мин.')).toBeInTheDocument()
    expect(fetch.mock.calls.map(([request]) => new URL(request.url).pathname))
      .toContain('/api/public/call-types/intro')

    await user.click(screen.getByRole('link', { name: 'К типам звонков' }))
    expect(await screen.findByRole('link', { name: 'Выбрать Вводный звонок' })).toBeInTheDocument()
  })

  it('даёт обновить каталог после ошибки и показывает пустую выдачу', async () => {
    const user = userEvent.setup()
    let attempts = 0
    const fetch = vi.fn(async (request: Request) => {
      if (request.url.endsWith('/profile')) return Response.json(profile)
      if (attempts++ > 0) return Response.json([])
      return Response.json({
        error: { code: 'INTERNAL_ERROR', message: 'Не удалось загрузить каталог.' },
      }, { status: 500 })
    })
    vi.stubGlobal('fetch', fetch)
    renderApp('/booking')

    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить каталог.')
    await user.click(screen.getByRole('button', { name: 'Обновить список' }))
    expect(await screen.findByText('Пока нет доступных типов звонков.')).toBeInTheDocument()
  })

  it('сохраняет поля формы при отказе и показывает созданный тип после повтора', async () => {
    const user = userEvent.setup()
    const callType = { id: 'intro', title: 'Вводный звонок', durationMinutes: 30 }
    let saved = false
    let attempts = 0
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      if (request.method === 'GET') return Response.json(saved ? [callType] : [])
      expect(new URL(request.url).pathname).toBe('/api/owner/call-types')
      expect(await request.json()).toEqual({ id: callType.id, title: callType.title, durationMinutes: 30 })

      if (++attempts === 1) {
        return Response.json({
          error: { code: 'VALIDATION_FAILED', message: 'Проверьте поля типа звонка.' },
        }, { status: 422 })
      }

      saved = true
      return Response.json(callType, { status: 201 })
    }))
    renderApp('/owner')

    const title = screen.getByRole('textbox', { name: 'Название' })
    const duration = screen.getByRole('spinbutton', { name: /Длительность/ })
    const id = screen.getByRole('textbox', { name: 'Идентификатор' })
    await user.type(title, callType.title)
    await user.type(id, callType.id)
    await user.type(duration, '30')
    await user.click(screen.getByRole('button', { name: 'Создать' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Проверьте поля типа звонка.')
    expect(title).toHaveValue(callType.title)
    expect(id).toHaveValue(callType.id)
    expect(duration).toHaveValue(30)

    await user.click(screen.getByRole('button', { name: 'Создать' }))
    expect(await screen.findByRole('heading', { name: callType.title })).toBeInTheDocument()
    expect(title).toHaveValue('')
  })
})

describe('Выбор времени звонка', () => {
  const callType = { id: 'intro', title: 'Вводный звонок', durationMinutes: 30 }
  const slots = [
    { start: '2026-10-25T02:30:00+02:00', end: '2026-10-25T02:00:00+01:00' },
    { start: '2026-10-25T02:30:00+01:00', end: '2026-10-25T03:00:00+01:00' },
    { start: '2026-10-26T09:00:00+01:00', end: '2026-10-26T09:30:00+01:00' },
  ]

  it('показывает профиль, различает повторённое местное время и переключает даты', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      if (request.url.endsWith('/profile')) return Response.json(profile)
      if (request.url.endsWith('/slots')) return Response.json(slots)
      return Response.json(callType)
    }))
    renderApp('/booking/intro')

    expect(await screen.findByText(profile.name)).toBeInTheDocument()
    expect(screen.getByText(profile.description)).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: '02:30 UTC+02:00' })).not.toBeChecked()
    await user.click(screen.getByRole('radio', { name: '02:30 UTC+01:00' }))
    expect(screen.getByRole('radio', { name: '02:30 UTC+01:00' })).toBeChecked()

    await user.selectOptions(screen.getByRole('combobox', { name: 'Дата' }), '2026-10-26')
    expect(screen.getByRole('radio', { name: '09:00' })).not.toBeChecked()
    expect(screen.queryByText(/Выбранное время/)).not.toBeInTheDocument()
  })

  it('показывает пустое окно и позволяет запросить слоты повторно', async () => {
    const user = userEvent.setup()
    let attempts = 0
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      if (request.url.endsWith('/profile')) return Response.json(profile)
      if (request.url.endsWith('/slots')) return Response.json(attempts++ === 0 ? [] : slots)
      return Response.json(callType)
    }))
    renderApp('/booking/intro')

    expect(await screen.findByText('В ближайшие 14 дней свободных слотов нет.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Обновить слоты' }))
    expect(await screen.findByRole('radio', { name: '02:30 UTC+02:00' })).toBeInTheDocument()
  })
})
