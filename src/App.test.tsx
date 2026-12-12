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
      if (request.method === 'GET') {
        return Response.json(saved && request.url.endsWith('/call-types') ? [callType] : [])
      }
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

describe('Запись на звонок', () => {
  const callType = { id: 'intro', title: 'Вводный звонок', durationMinutes: 30 }
  const slots = [
    { start: '2026-12-14T09:00:00+01:00', end: '2026-12-14T09:30:00+01:00' },
    { start: '2026-12-14T09:30:00+01:00', end: '2026-12-14T10:00:00+01:00' },
  ]

  function stubApi(onBooking: (body: unknown) => Response) {
    const slotRequests = { count: 0 }
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      const { pathname } = new URL(request.url)
      if (pathname.endsWith('/profile')) return Response.json(profile)
      if (pathname.endsWith('/slots')) {
        slotRequests.count++
        return Response.json(slotRequests.count === 1 ? slots : slots.slice(1))
      }
      if (pathname === '/api/public/bookings') return onBooking(await request.json())
      return Response.json(callType)
    }))
    return slotRequests
  }

  async function fillForm(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('radio', { name: '09:00' }))
    await user.type(screen.getByRole('textbox', { name: 'Имя' }), 'Иван')
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'ivan@example.com')
    await user.click(screen.getByRole('button', { name: 'Записаться' }))
  }

  it('отправляет выбранный слот с именем и email и показывает подтверждение', async () => {
    const user = userEvent.setup()
    const bookings: unknown[] = []
    stubApi((body) => {
      bookings.push(body)
      return Response.json({ ...slots[0], callTypeId: callType.id }, { status: 201 })
    })
    renderApp('/booking/intro')

    expect(await screen.findByRole('button', { name: 'Записаться' })).toBeDisabled()
    await fillForm(user)

    expect(await screen.findByRole('heading', { name: 'Вы записаны на звонок' })).toBeInTheDocument()
    expect(screen.getByText(/Вводный звонок: понедельник, 14 декабря, 09:00–09:30 \(UTC\+01:00\)/))
      .toBeInTheDocument()
    expect(bookings).toEqual([{
      callTypeId: 'intro',
      start: slots[0].start,
      guestName: 'Иван',
      guestEmail: 'ivan@example.com',
    }])
  })

  it('при занятом времени сохраняет поля, обновляет слоты и даёт выбрать другое время', async () => {
    const user = userEvent.setup()
    let attempts = 0
    const slotRequests = stubApi(() => ++attempts === 1
      ? Response.json({ error: { code: 'SLOT_TAKEN', message: 'Это время уже заняли.' } }, { status: 409 })
      : Response.json({ ...slots[1], callTypeId: callType.id }, { status: 201 }))
    renderApp('/booking/intro')

    await fillForm(user)
    expect(await screen.findByRole('alert')).toHaveTextContent('Это время уже заняли.')
    expect(await screen.findByRole('radio', { name: '09:30' })).not.toBeChecked()
    expect(screen.queryByRole('radio', { name: '09:00' })).not.toBeInTheDocument()
    expect(slotRequests.count).toBe(2)
    expect(screen.getByRole('textbox', { name: 'Имя' })).toHaveValue('Иван')
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveValue('ivan@example.com')
    expect(screen.getByRole('button', { name: 'Записаться' })).toBeDisabled()

    await user.click(screen.getByRole('radio', { name: '09:30' }))
    await user.click(screen.getByRole('button', { name: 'Записаться' }))
    expect(await screen.findByText(/09:30–10:00/)).toBeInTheDocument()
  })

  it('показывает пояснения по полям и предлагает вернуться к каталогу для недоступного типа', async () => {
    const user = userEvent.setup()
    let attempts = 0
    stubApi(() => ++attempts === 1
      ? Response.json({
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Проверьте поля записи.',
          details: [{ field: 'guestEmail', message: 'Проверьте значение поля.' }],
        },
      }, { status: 422 })
      : Response.json({ error: { code: 'CALL_TYPE_NOT_FOUND', message: 'Тип звонка не найден.' } }, { status: 404 }))
    renderApp('/booking/intro')

    await fillForm(user)
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Проверьте поля записи.')
    expect(alert).toHaveTextContent('Email. Проверьте значение поля.')
    expect(screen.getByRole('radio', { name: '09:00' })).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Записаться' }))
    expect(await screen.findByRole('link', { name: 'Вернуться к типам звонков' }))
      .toHaveAttribute('href', '/booking')
  })
})

describe('Записи Владельца', () => {
  it('показывает записи с типом звонка, временем и контактами Гостя', async () => {
    const callType = { id: 'intro', title: 'Вводный звонок', durationMinutes: 30 }
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      if (request.url.endsWith('/call-types')) return Response.json([callType])
      return Response.json([{
        callTypeId: 'intro',
        start: '2026-12-14T09:00:00+01:00',
        end: '2026-12-14T09:30:00+01:00',
        guestName: 'Иван',
        guestEmail: 'ivan@example.com',
      }])
    }))
    renderApp('/owner')

    const bookings = within(await screen.findByRole('region', { name: 'Предстоящие записи' }))
    expect(await bookings.findByRole('heading', { name: 'Вводный звонок' })).toBeInTheDocument()
    expect(bookings.getByText('понедельник, 14 декабря, 09:00–09:30 (UTC+01:00)')).toBeInTheDocument()
    expect(bookings.getByRole('link', { name: 'ivan@example.com' }))
      .toHaveAttribute('href', 'mailto:ivan@example.com')
  })

  it('показывает пустое состояние', async () => {
    renderApp('/owner')
    expect(await screen.findByText('Записей пока нет.')).toBeInTheDocument()
  })
})

