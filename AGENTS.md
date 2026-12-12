# AGENTS.md

Учебный проект Hexlet: «Календарь звонков» — упрощённый аналог Cal.com.
Подробности архитектуры — в `README.md`.

## Границы этапа

Реализованы все сценарии утверждённой спецификации в `docs/spec/`: типы
звонков, выбор слота, запись на звонок и список записей Владельца. Тикеты
спецификации (#30) закрыты. Авторизация, БД, учётные записи пользователей и
внешние интеграции вне рамок этапа.

## Директории

| Путь | Что это |
|---|---|
| `src/` | клиент React: страницы, компоненты, стили |
| `backend/` | Express API |
| `vite.config.ts` | сборка клиента, proxy, настройки Vitest |
| `tsconfig.json` | типы клиента, `noEmit` |
| `tsconfig.server.json` | типы и сборка бэкенда в `backend/dist` |

Пакет один, в корне. Workspaces не используются: `backend/` ставится из
корневого `node_modules`, а `ci.yml` выполняет `npm ci` только в корне.

## Команды

```bash
npm run dev        # concurrently: клиент + бэкенд
npm run typecheck  # tsc по обоим tsconfig
npm run lint       # eslint .
npm test           # vitest run
npm run test:e2e   # Playwright: сценарий записи на настоящем сервере
npm run build      # typecheck + сборка бэкенда и клиента
npm run generate   # артефакты из TypeSpec: OpenAPI, SDK, серверные типы
npm run check      # все обязательные проверки, их же запускает CI
```

Перед коммитом запускай `npm run check`: дрейф генерации, `lint`, сборка с
`typecheck`, тесты Vitest и браузерный сценарий. Перед первым запуском:
`npx playwright install chromium`. Сценарий сам поднимает бэкенд с
`CALENDAR_PRESET=every-day` и Vite; если `npm run dev` уже запущен, локально
используются его серверы. По отдельности `lint` и `test` ошибки типов не ловят.

## Импорты в backend

В `backend/` относительные импорты **с расширением `.js`**, хотя файлы `.ts`:

```ts
import { createApp } from './app.js'   // ✅
import { createApp } from './app'     // ❌ TS2835
```

В `src/` — наоборот, без расширения: `import App from './App'`.

## Порты

Клиент `:5173`, бэкенд `:3001`. Vite проксирует `/api` → `http://localhost:3001`.
Порт задан в двух местах: `backend/index.ts` и `SERVER_PORT` в `vite.config.ts` —
при смене правь оба.

## CI

`.github/workflows/hexlet-check.yml` — **не изменять, не удалять, не
переименовывать**. Требование Хекслета.

## Conventional Commits

Обязательны: release-please разбирает сообщения коммитов, без распознанного
типа релиз не создаётся.

- `feat:` — minor
- `fix:` — patch
- `feat!:` / `BREAKING CHANGE:` — major
- также `test:`, `docs:`, `chore:`, `refactor:`

Коммит реализации ссылается на тикет, который он выполняет: номер в заголовке,
`Closes #N` в теле, если коммит закрывает тикет.

```
feat: запись на свободный слот (#12)

Closes #12
```

## Контракт и генерация

Источник истины API — `spec/main.tsp`. Порядок изменения: правка TypeSpec →
`npm run generate` → код сервера и клиента.

Генерируемые пути — **не править руками**, только через `npm run generate`:

| Путь | Что там |
|---|---|
| `docs/api/openapi.yaml` | OpenAPI 3.1 |
| `src/api/generated/` | клиентский SDK (Hey API) |
| `backend/generated/` | серверные типы и JSON Schema тел запросов |

Артефакты коммитятся. `npm run check` (и CI) повторяет генерацию и падает,
если файлы изменились или появились новые. Клиент обращается к API только через
`src/api/generated` с `apiClient` из `src/api/client.ts`, ручной `fetch` к `/api`
не пишем. `backend/contract.test.ts` сверяет ответы сервера с OpenAPI.

## Соглашения

- Тексты интерфейса и README — русский; имена файлов, переменных, компонентов —
  английский.
- Стили: CSS Modules + дизайн-токены в `src/styles/variables.css`. UI-библиотек
  нет, не добавляй без запроса.

## README

В `README.md` есть блоки, требуемые Хекслетом: бейдж `hexlet-check`, описание
задания со ссылками, `<details>` про `hexlet-check.yml`, раздел «О Хекслете».
Правь точечно, не переписывай файл целиком.

## Agent skills

### Issue tracker

Issues и спецификации — в GitHub Issues, работа через `gh` CLI. Подробности в
`docs/agents/issue-tracker.md`.

### Triage labels

Пять канонических ролей, строки лейблов совпадают с именами ролей. Подробности
в `docs/agents/triage-labels.md`.

### Domain docs

Один контекст: `CONTEXT.md` и `docs/adr/` в корне. Подробности в
`docs/agents/domain.md`.
