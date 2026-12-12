# Календарь звонков — спецификация

Спецификация утверждена в [#20](https://github.com/andreikhanau/frontend-project-386/issues/20). Основа — [карта решений #3](https://github.com/andreikhanau/frontend-project-386/issues/3).

- [Сценарии](scenarios.md) описывают действия Владельца и Гостя и поведение интерфейса.
- [Правила](rules.md) описывают время, выбор слота, конфигурацию и валидацию.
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

- Для запроса, нарушающего несколько условий слота одновременно, приоритет между ошибками `422` не согласован. Клиенту следует уметь обработать каждый из перечисленных в TypeSpec вариантов.
- Конкретные значения профиля, часового пояса и рабочих часов задаются конфигурацией экземпляра.
- Точные формулировки сообщений интерфейса будут выбраны при реализации. Коды ответов уже зафиксированы.
