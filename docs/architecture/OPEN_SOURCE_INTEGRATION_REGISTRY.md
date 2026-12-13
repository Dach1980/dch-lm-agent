# Реестр открытых компонентов DCH LM Agent

13 декабря 2026 · [исходная база 3.6.2](https://github.com/Dach1980/dch-lm-agent/tree/2aa9c608e205f1782ed3b2e8f5300db5bbeded3e) · [план изменений](../audit/2026-12-13_OSS_TRANSFER_PLAN.md)

Проверены выбранные участки исходного кода 16 проектов и корневые лицензии на указанных коммитах. Ссылки фиксируют полные SHA. Версии пакетов взяты из манифестов исходного дерева, публикация в npm отдельно не проверялась. P0 — ближайший выпуск, P1 — эксперимент после проверок, P2 — отложено.

Основной движок остаётся DCH Native. Единственная библиотека из этой выборки, которую предлагается сразу применять в новом коде, — уже установленный Zod. Для остальных указаны проектные решения. Копирования чужого кода, установки пакетов и запуска внешних движков в ходе аудита не было. Лицензия корня не покрывает автоматически все вложенные компоненты. Перед включением кода зафиксировать его подкаталог, зависимости, уведомления и условия распространения.

## 1. P1 · Goose ACP

[aaif-goose/goose · b87aff2792](https://github.com/aaif-goose/goose/commit/b87aff279222ebf269f228651120043023c749bf) · [Apache-2.0](https://github.com/aaif-goose/goose/blob/b87aff279222ebf269f228651120043023c749bf/LICENSE) · [crates/goose/src/acp/server.rs#L1606](https://github.com/aaif-goose/goose/blob/b87aff279222ebf269f228651120043023c749bf/crates/goose/src/acp/server.rs#L1606)

Отмена через cancel_token, преобразование решения о разрешении на строке 1635.

**src/main/engines/goose.ts** — Внешний процесс по выбору. Связать отмену с runId, при отсутствии решения отклонять действие. Проверить остановку дочернего процесса в Windows.

## 2. P1 · Codex App Server

[openai/codex · b067617d5e](https://github.com/openai/codex/commit/b067617d5e9c199c92c0cea85f5bad2bba3dd83c) · [Apache-2.0](https://github.com/openai/codex/blob/b067617d5e9c199c92c0cea85f5bad2bba3dd83c/LICENSE) · [codex-rs/app-server/src/lib.rs#L547](https://github.com/openai/codex/blob/b067617d5e9c199c92c0cea85f5bad2bba3dd83c/codex-rs/app-server/src/lib.rs#L547)

Раздельные ограниченные каналы событий транспорта, исходящих сообщений и управления.

**src/main/engines/codex.ts** — Адаптер протокола. Развести прогресс и управление, при перегрузке объединять события прогресса. Проверить отмену при заполненной очереди и поддержку локального провайдера.

## 3. P2 · OpenAgent

[samhu1/openagent · 479bf80da0](https://github.com/samhu1/openagent/commit/479bf80da0c1a5092a2a9710c33c95f338bd5316) · [MIT](https://github.com/samhu1/openagent/blob/479bf80da0c1a5092a2a9710c33c95f338bd5316/LICENSE) · [electron/src/handlers/git.handler.ts#L8](https://github.com/samhu1/openagent/blob/479bf80da0c1a5092a2a9710c33c95f338bd5316/electron/src/handlers/git.handler.ts#L8)

Обработчик git:diff-stats разбирает текст git diff --shortstat регулярными выражениями.

**src/renderer/revisionDiff.ts** — Взять идею сводки. Для двух локальных черновиков сравнивать разделы по ID, без запуска Git и зависимости от языка его вывода.

## 4. P1 · LM Client

[LM-Client/client-universal · ec4c93b72c](https://github.com/LM-Client/client-universal/commit/ec4c93b72cfd2e08a46d9f08754102045d9be487) · [MIT](https://github.com/LM-Client/client-universal/blob/ec4c93b72cfd2e08a46d9f08754102045d9be487/LICENSE) · [www/app.js#L536](https://github.com/LM-Client/client-universal/blob/ec4c93b72cfd2e08a46d9f08754102045d9be487/www/app.js#L536)

Запросы к /api/v1/models и /v1/models с таймаутами, отдельные load и unload.

**src/main/llm.ts** — Различать список и загруженные экземпляры. При неподдерживаемом API оставить базовый список. Исключить сторонние адреса статистики из строк 30–31.

## 5. P2 · Cherry Studio

[CherryHQ/cherry-studio · 1fa4611dbb](https://github.com/CherryHQ/cherry-studio/commit/1fa4611dbb5ad63a71de45b3086f9963d8ec29a0) · [AGPL v3](https://github.com/CherryHQ/cherry-studio/blob/1fa4611dbb5ad63a71de45b3086f9963d8ec29a0/LICENSE) · [src/renderer/pages/settings/SettingsPage.tsx#L164](https://github.com/CherryHQ/cherry-studio/blob/1fa4611dbb5ad63a71de45b3086f9963d8ec29a0/src/renderer/pages/settings/SettingsPage.tsx#L164)

SettingsFocusUrl и SettingsFocusScroll ведут к выбранной настройке.

**src/renderer/index.html** — Только ориентир для собственной реализации поиска и фокуса клавиатуры. Не включать React-компоненты и стили в сборку.

## 6. P0 · Jan

[janhq/jan · 49a84bdeae](https://github.com/janhq/jan/commit/49a84bdeaebdfc0f36c00f252eb638f516a48432) · [Apache-2.0](https://github.com/janhq/jan/blob/49a84bdeaebdfc0f36c00f252eb638f516a48432/LICENSE) · [web-app/src/services/models/default.ts#L454](https://github.com/janhq/jan/blob/49a84bdeaebdfc0f36c00f252eb638f516a48432/web-app/src/services/models/default.ts#L454)

reloadModel переиспользует Promise по provider:model и удаляет запись в finally.

**src/main/modelLock.ts** — Собственная реализация. Ключ включает профиль, адрес и модель. Ошибку выгрузки показывать. Тест двух запросов и повтора после ошибки.

## 7. P0 · AnythingLLM

[Mintplex-Labs/anything-llm · 53ac2230e3](https://github.com/Mintplex-Labs/anything-llm/commit/53ac2230e3c7d90cc66c7cb31a61bab70862bda9) · [MIT](https://github.com/Mintplex-Labs/anything-llm/blob/53ac2230e3c7d90cc66c7cb31a61bab70862bda9/LICENSE) · [server/utils/chats/stream.js#L93](https://github.com/Mintplex-Labs/anything-llm/blob/53ac2230e3c7d90cc66c7cb31a61bab70862bda9/server/utils/chats/stream.js#L93)

Поток чата связывает отключение клиента с отменой LLMConnector.

**src/main/runController.ts** — Передавать AbortSignal от владельца задания до fetch. Закрытие панели не прерывает фоновую работу. Явный Стоп отменяет и исключает позднюю запись.

## 8. P0 · GitHub MCP Server

[github/github-mcp-server · 4a307cb0dc](https://github.com/github/github-mcp-server/commit/4a307cb0dcac677c66d1df04b346a3745bcceefb) · [MIT](https://github.com/github/github-mcp-server/blob/4a307cb0dcac677c66d1df04b346a3745bcceefb/LICENSE) · [pkg/github/repositories.go#L564](https://github.com/github/github-mcp-server/blob/4a307cb0dcac677c66d1df04b346a3745bcceefb/pkg/github/repositories.go#L564)

Проверка существования через GetContents различает 404 и ошибки доступа или сети.

**src/main/github.ts** — Оставить текущий REST. После таймаута сверять путь и содержимое. 403 не считать отсутствием. При конфликте чужой отчёт сохранить.

## 9. P0 · LangGraph

[langchain-ai/langgraph · 288f4046d7](https://github.com/langchain-ai/langgraph/commit/288f4046d72b2af31b1c5a9b3b8f5ce6a97ed0db) · [MIT](https://github.com/langchain-ai/langgraph/blob/288f4046d72b2af31b1c5a9b3b8f5ce6a97ed0db/LICENSE) · [libs/checkpoint/langgraph/checkpoint/base/__init__.py#L332](https://github.com/langchain-ai/langgraph/blob/288f4046d72b2af31b1c5a9b3b8f5ce6a97ed0db/libs/checkpoint/langgraph/checkpoint/base/__init__.py#L332)

Контракт put_writes связывает промежуточные записи с task_id и checkpoint.

**src/main/jobStore.ts** — Воспроизвести контракт в TypeScript. Сохранять номер этапа и версию черновика атомарно. После сбоя не повторять подтверждённую публикацию.

## 10. P1 · OpenHands

[OpenHands/OpenHands · 720355c9b4](https://github.com/OpenHands/OpenHands/commit/720355c9b4bab9f5b9ffad5f133d886819f193c8) · [MIT](https://github.com/OpenHands/OpenHands/blob/720355c9b4bab9f5b9ffad5f133d886819f193c8/LICENSE) · [tools/canvas_ui_tool.py#L68](https://github.com/OpenHands/OpenHands/blob/720355c9b4bab9f5b9ffad5f133d886819f193c8/tools/canvas_ui_tool.py#L68)

CanvasUIExecutor возвращает наблюдение о передаче команды интерфейсу. Результат действия требует отдельной проверки.

**src/shared/runEvents.ts** — Развести события отправки, исполнения и подтверждения. Ссылку показывать после ответа GitHub и чтения результата. Не подключать Python и телеметрию.

## 11. P1 · Continue

[continuedev/continue · 5522c6f44c](https://github.com/continuedev/continue/commit/5522c6f44ca0ac3528b37244818fbfa39b5af470) · [Apache-2.0](https://github.com/continuedev/continue/blob/5522c6f44ca0ac3528b37244818fbfa39b5af470/LICENSE) · [core/llm/llms/LMStudio.ts#L8](https://github.com/continuedev/continue/blob/5522c6f44ca0ac3528b37244818fbfa39b5af470/core/llm/llms/LMStudio.ts#L8)

LMStudio наследует OpenAI и задаёт адрес /v1/ по умолчанию.

**src/main/llm.ts** — Сохранить единый клиент. Нормализовать завершающий слеш один раз. Тест адресов с /v1 и /v1/, без подмены профиля.

## 12. P0 · LlamaIndex

[run-llama/llama_index · abf5e30743](https://github.com/run-llama/llama_index/commit/abf5e30743f8c2c46fce69c9a935091e10423fb9) · [MIT](https://github.com/run-llama/llama_index/blob/abf5e30743f8c2c46fce69c9a935091e10423fb9/LICENSE) · [llama-index-core/llama_index/core/node_parser/text/sentence.py#L157](https://github.com/run-llama/llama_index/blob/abf5e30743f8c2c46fce69c9a935091e10423fb9/llama-index-core/llama_index/core/node_parser/text/sentence.py#L157)

SentenceSplitter вычитает токены метаданных из размера фрагмента и проверяет остаток.

**src/main/contextBudget.ts** — Учесть системный текст, задание, отзыв, служебную разметку и резерв ответа. При нехватке разделить по разделам. Проверить граничные размеры.

## 13. P2 · Qdrant

[qdrant/qdrant · 9195906acd](https://github.com/qdrant/qdrant/commit/9195906acdca6701c8cff9e348e3779ba7be4a9e) · [Apache-2.0](https://github.com/qdrant/qdrant/blob/9195906acdca6701c8cff9e348e3779ba7be4a9e/LICENSE) · [lib/collection/src/collection/search.rs#L25](https://github.com/qdrant/qdrant/blob/9195906acdca6701c8cff9e348e3779ba7be4a9e/lib/collection/src/collection/search.rs#L25)

search принимает timeout и передаёт ограничение дальше в поиск.

**src/main/retrieval/provider.ts** — Позднее сравнить отдельный сервис с локальным поиском. Ограничить срок запроса и область проекта. Измерить recall@5, RAM и задержку.

## 14. P0 · Zod

[colinhacks/zod · 4690a905c2](https://github.com/colinhacks/zod/commit/4690a905c2364ec0be6293ff663bc61a903b6184) · [MIT](https://github.com/colinhacks/zod/blob/4690a905c2364ec0be6293ff663bc61a903b6184/LICENSE) · [packages/zod/src/v4/core/parse.ts#L71](https://github.com/colinhacks/zod/blob/4690a905c2364ec0be6293ff663bc61a903b6184/packages/zod/src/v4/core/parse.ts#L71) · [манифест](https://github.com/colinhacks/zod/blob/4690a905c2364ec0be6293ff663bc61a903b6184/packages/zod/package.json)

В v4 safeParse возвращает данные или ошибки валидации. В DCH закреплена версия 3.25.76.

**src/shared/taskSpec.ts** — Использовать публичный safeParse имеющейся v3. Проверить strict, границы и неизвестные поля. Внутренние API v4 не заимствовать.

## 15. P1 · XState

[statelyai/xstate · fda13f096f](https://github.com/statelyai/xstate/commit/fda13f096f6e0f42f77d244d733cfb171cf7d809) · [MIT](https://github.com/statelyai/xstate/blob/fda13f096f6e0f42f77d244d733cfb171cf7d809/LICENSE) · [packages/core/src/createActor.ts#L1483](https://github.com/statelyai/xstate/blob/fda13f096f6e0f42f77d244d733cfb171cf7d809/packages/core/src/createActor.ts#L1483) · [манифест](https://github.com/statelyai/xstate/blob/fda13f096f6e0f42f77d244d733cfb171cf7d809/packages/core/package.json)

getPersistedSnapshot делегирует сериализацию логике актора.

**src/shared/jobState.ts** — Сначала типизированные переходы и версия снимка. В просмотренном пакете 6.0.0-beta.12. Решение о зависимости после сравнения со стабильной веткой.

## 16. P0 · p-queue

[sindresorhus/p-queue · 7f272ab5ff](https://github.com/sindresorhus/p-queue/commit/7f272ab5ff2254c0dc2537b7977e88ede1cd55e8) · [MIT](https://github.com/sindresorhus/p-queue/blob/7f272ab5ff2254c0dc2537b7977e88ede1cd55e8/license) · [source/index.ts#L1018](https://github.com/sindresorhus/p-queue/blob/7f272ab5ff2254c0dc2537b7977e88ede1cd55e8/source/index.ts#L1018) · [манифест](https://github.com/sindresorhus/p-queue/blob/7f272ab5ff2254c0dc2537b7977e88ede1cd55e8/package.json)

onIdle требует нулевых pending и размера очереди, AbortSignal обслуживается отдельно.

**src/main/jobQueue.ts** — Версия 10.0.0 требует Node >=22. Проверить process.versions.node внутри Portable. До подтверждения использовать последовательный исполнитель. Проверить отмену ожидающего задания.

