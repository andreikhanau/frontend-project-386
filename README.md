# Календарь звонков

[![hexlet-check](https://github.com/andreikhanau/frontend-project-386/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/andreikhanau/frontend-project-386/actions)

Разработайте совместно с ИИ сервис для бронирования календаря

Учебный проект Хекслета: https://ru.hexlet.io/programs/frontend
Как это должно работать: https://files.hexlet.app/a/2ipc5m

> **Статус проекта** — работают все сценарии
> [спецификации](docs/spec/README.md): создание типов звонков, каталог, выбор
> свободного слота, запись на звонок и список записей Владельца.

## Стек

- **React 19** + **Vite 8** + **TypeScript 6** — клиент
- **Express 5** + **TypeScript 6** — бэкенд
- **React Router 7** — маршрутизация
- **Redux Toolkit** + **React Redux** — глобальное состояние
- **Vitest** + **Testing Library** (jsdom) + **Supertest** (node) — тесты
- **CSS Modules** + CSS-переменные — стили без UI-библиотек
- **ESLint** + **typescript-eslint** — линтер
- **GitHub Actions** — CI и release-please

Интерфейс на русском языке, имена файлов, компонентов и переменных — на английском.

## Установка

Рекомендуется Node.js 22 LTS (22.22.2 или новее в этой ветке).

```bash
git clone https://github.com/andreikhanau/frontend-project-386.git
cd frontend-project-386
npm install
```

## Использование

```bash
npm run dev          # клиент + бэкенд одновременно
npm run dev:client   # только клиент (http://localhost:5173)
npm run dev:server   # только бэкенд (http://localhost:3001)

npm run build        # typecheck + сборка бэкенда и клиента
npm run typecheck    # проверка типов без сборки
npm run preview      # предпросмотр production-сборки клиента
npm run start:server # запуск собранного бэкенда (после build)

npm run lint         # проверка кода линтером
npm test             # прогон тестов
npm run test:e2e     # браузерный сценарий (Playwright, настоящий сервер)
npm run generate     # обновить артефакты из TypeSpec
npm run check        # все обязательные проверки (их же запускает CI)
```

После `npm run dev` откройте [страницу Владельца](http://localhost:5173/owner),
создайте тип звонка, выберите его в [каталоге](http://localhost:5173/booking)
выберите свободный слот, введите имя и email и запишитесь. Запись появится
в списке на странице Владельца.
Типы звонков и записи хранятся в памяти и сбрасываются при перезапуске бэкенда.

Профиль, часовой пояс и рабочие интервалы задаются в
[`backend/calendarConfig.ts`](backend/calendarConfig.ts). По умолчанию
используются `Europe/Oslo` и будни с 09:00 до 17:00. Дни недели нумеруются
от 1 (понедельник) до 7 (воскресенье). Значение `24:00` допустимо как
конец рабочего интервала в полночь.

### Порты и прокси

| Что | Адрес |
|---|---|
| Клиент (Vite) | http://localhost:5173 |
| Бэкенд (Express) | http://localhost:3001 |
| API через прокси Vite | http://localhost:5173/api/... |

Vite проксирует все запросы с `/api` на `http://localhost:3001`
(настройка в `vite.config.ts`).

## Docker и Render

Публичная версия — [Календарь звонков на Render](https://call-calendar-hexlet.onrender.com).
На демосайте используются тестовые имена и email.

```bash
docker build -t call-calendar .
docker run --rm -e PORT=8080 -p 127.0.0.1:8080:8080 call-calendar
```

Откройте [приложение](http://localhost:8080) или
[страницу Владельца](http://localhost:8080/owner). Express раздаёт
собранный клиент и API по одному порту. В контейнере используется значение
`PORT`, а по умолчанию — `10000`. Готовность проверяется через
`GET /api/health`. Типы звонков и записи хранятся в памяти процесса
и сбрасываются при перезапуске контейнера.

Для Render в [`render.yaml`](render.yaml) задан бесплатный Web Service
с Docker, веткой `main` и проверкой готовности. После простоя Render может
остановить экземпляр, поэтому первый запрос после паузы отвечает дольше.

### Подключение Render MCP к Codex

1. Выполните `codex mcp add render --url https://mcp.render.com/mcp --oauth-client-id codex`
   и подтвердите вход в открывшемся браузере. Для повторного входа используйте
   `codex mcp login render`.
2. [Шаблон конфигурации](docs/render-mcp.toml.example) можно использовать в
   `.codex/config.toml`. Для входа по ключу укажите имя переменной
   `RENDER_API_KEY` в настройке `bearer_token_env_var` и передайте значение в
   окружении процесса Codex. Файл конфигурации с локальными настройками
   игнорируется Git. OAuth-сессия хранится вне репозитория.
3. Выберите рабочее пространство Render и попросите Codex создать бесплатный
   Docker Web Service из `main` с проверкой `/api/health`.

[Документация Render MCP](https://render.com/docs/mcp-server)

## API

| Метод | Путь | Ответ |
|---|---|---|
| `GET` | `/api/health` | `{ "status": "ok" }` |
| `GET`, `POST` | `/api/owner/call-types` | Список и создание типов звонков |
| `GET` | `/api/public/call-types` | Каталог типов звонков |
| `GET` | `/api/public/call-types/{callTypeId}` | Выбранный тип звонка |
| `GET` | `/api/public/call-types/{callTypeId}/slots` | Свободные слоты на 14 календарных дней |
| `GET` | `/api/public/profile` | Профиль Владельца |
| `POST` | `/api/public/bookings` | Запись на звонок |
| `GET` | `/api/owner/bookings` | Незавершённые записи Владельца |

## Структура проекта

```
├── index.html
├── vite.config.ts             # Сборка клиента, прокси /api, настройки Vitest
├── tsconfig.json              # Типы клиента (src + vite.config.ts), noEmit
├── tsconfig.server.json       # Типы и сборка бэкенда → backend/dist
├── eslint.config.js
│
├── src/                       # Клиент
│   ├── main.tsx               # Точка входа: Provider + Router
│   ├── App.tsx                # Описание маршрутов
│   ├── App.test.tsx           # Смоук-тесты каркаса и тесты главной страницы
│   ├── setupTests.ts          # Подготовка окружения тестов
│   ├── vite-env.d.ts          # Типы Vite и jest-dom
│   ├── app/
│   │   └── store.ts           # Конфигурация Redux-хранилища
│   ├── components/
│   │   ├── AppLayout.tsx      # Лейаут: шапка, навигация, футер
│   │   ├── AppLayout.module.css
│   │   ├── ButtonLink.tsx      # Кнопка-ссылка (primary / secondary)
│   │   ├── ButtonLink.module.css
│   │   ├── SlotPicker.tsx      # Выбор слота и подтверждение записи
│   │   ├── BookingForm.tsx     # Имя и email Гостя, ошибки записи
│   │   └── slotTime.ts         # Форматирование даты и времени слота
│   ├── pages/
│   │   ├── HomePage.tsx       # Главная: описание сервиса и основное действие
│   │   ├── HomePage.module.css
│   │   ├── BookingPage.tsx    # Каталог и выбранный тип звонка
│   │   ├── BookingPage.module.css
│   │   └── OwnerPage.tsx      # Типы звонков и записи Владельца
│   └── styles/
│       ├── variables.css      # Дизайн-токены (цвета, отступы, шрифты)
│       └── global.css         # Сброс и базовые стили
│
├── CONTEXT.md                 # Глоссарий домена
├── docs/
│   ├── adr/                   # Принятые решения
│   │   ├── 0001-scope-zadaniya-hekslet.md
│   │   └── 0002-statichnaya-glavnaya.md
│   └── agents/                # Инструкции агентам
│
└── backend/                   # Бэкенд
    ├── index.ts               # Запуск сервера
    ├── app.ts                 # Express-приложение и маршруты
    ├── app.test.ts            # Тесты API (supertest)
    ├── types.ts               # Общие типы API
    └── dist/                  # Сборка (в git не попадает)
```

## Тесты

```bash
npm test           # однократный прогон
npm run test:watch # watch-режим
npm run test:e2e   # браузерный сценарий в e2e/ (Playwright)
```

Браузерный сценарий поднимает настоящий бэкенд с `CALENDAR_PRESET=every-day`
(рабочие часы во все дни) и Vite, затем проходит запись от создания типа до
конфликта. Перед первым запуском установите браузер:
`npx playwright install chromium`. Границы тестирования описаны в
[спецификации](docs/spec/testing.md).

Настройки — в секции `test` файла `vite.config.ts`,
общие для всех тестов — в `src/setupTests.ts`.

Окружения различаются per-файл: клиентские тесты работают в `jsdom`
(значение по умолчанию), тесты API — в `node`, объявленном директивой
`// @vitest-environment node` в начале файла.

## CI и релиз

### `.github/workflows/ci.yml`

Прогоняется на push в любую ветку, на тегах, при PR и вручную.
После `npm ci` ставит Chromium для Playwright и выполняет `npm run check` на
Node 22: повторную генерацию API без расхождений, `lint`, сборку с `typecheck`,
тесты Vitest и браузерный сценарий.

### `.github/workflows/release-please.yml`

[release-please](https://github.com/googleapis/release-please) в manifest-режиме.
Запускается при push в `main`: собирает релизный PR по Conventional Commits,
а после его merge — публикует GitHub Release и обновляет `CHANGELOG.md`.

Конфигурация:
- `release-please-config.json` — параметры пакета (release-type `node`, имя `call-calendar`)
- `.release-please-manifest.json` — текущая версия (`0.3.0`)

Типы коммитов: `feat:` — minor, `fix:` — patch, `feat!:`/`BREAKING CHANGE:` — major.

## Что уже настроено

- Клиент на React + TypeScript: провайдеры `Redux Provider` и `BrowserRouter`
- Лейаут с навигацией на базе массива `NAV_ITEMS`
- Главная страница `/`: описание сервиса, шаги записи и основное действие
- Страница `/booking` — профиль, каталог, выбор слота, запись и подтверждение
- Страница `/owner` — создание и список типов звонков, предстоящие записи
- Переиспользуемая кнопка-ссылка `ButtonLink` (`primary` / `secondary`)
- Дизайн-токены и базовые стили
- Express-бэкенд с `GET /api/health`
- Прокси `/api` с клиента на бэкенд
- Vitest: тесты каркаса и главной страницы (jsdom), тесты API (supertest, node)
- Строгий TypeScript (`strict`, `noUnusedLocals`, `noUnusedParameters`) для клиента и бэкенда
- CI (lint / test / build) и автоматизация релизов
- `lang="ru"`, заголовок и favicon

## Что дальше

Сценарии и проверки [спецификации](https://github.com/andreikhanau/frontend-project-386/issues/30)
реализованы. Новые функции начинаются с изменения контракта в `spec/main.tsp`
и спецификации в `docs/spec/`.

Границы объёма зафиксированы в
[ADR-0001](docs/adr/0001-scope-zadaniya-hekslet.md): разделы, которых нет в
задании, в план не входят.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
