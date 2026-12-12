# Календарь звонков — спецификация

Спецификация опубликована в трекере в [#30](https://github.com/andreikhanau/frontend-project-386/issues/30) и утверждена в [#20](https://github.com/andreikhanau/frontend-project-386/issues/20). Основа — [карта решений #3](https://github.com/andreikhanau/frontend-project-386/issues/3).

- [Сценарии](scenarios.md) описывают действия Владельца и Гостя и поведение интерфейса.
- [Правила](rules.md) описывают время, выбор слота, конфигурацию и валидацию.
- [Тестирование](testing.md) называет границы проверок и общую команду `npm run check`.
- [TypeSpec](../../spec/main.tsp) определяет HTTP-операции, модели и варианты ошибок. Имена операций в сценариях совпадают с `operationId` в OpenAPI. При расхождении в форме API действует TypeSpec.

## Генерация

[Конфигурация TypeSpec](../../spec/tspconfig.yaml) выпускает OpenAPI 3.1 и две схемы JSON Schema 2020-12 для тел запросов. Путь проверен на операции `createBooking`.

| Шаг | Артефакт |
|---|---|
| TypeSpec | `createBooking` с телом `CreateBooking` |
| OpenAPI | `POST /api/public/bookings`, `operationId: createBooking` |
| Клиент | Типы и функция `createBooking({ body })` в `src/api/generated/` |
| Сервер | Тип `CreateBooking` и схема `CreateBooking.json` в `backend/generated/`; Ajv проверяет форму запроса по этой схеме |

Команда `npm run generate` обновляет [OpenAPI](../api/openapi.yaml), клиентский SDK и серверные типы. SDK и типы выпускает Hey API. CI проверяет результат повторной генерации по правилам [#16](https://github.com/andreikhanau/frontend-project-386/issues/16). [Документация Hey API](https://heyapi.dev/docs/openapi/typescript/get-started)

## Открытые детали

- Профиль, часовой пояс и рабочие интервалы можно поменять в конфигурации экземпляра. Значения по умолчанию перечислены в [правилах](rules.md).
- Точные формулировки сообщений интерфейса будут выбраны при реализации. Коды ответов уже зафиксированы.
