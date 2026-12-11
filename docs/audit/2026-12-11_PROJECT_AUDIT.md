# Комплексный аудит и целевая архитектура DCH LM Agent — 2026-12-11

## 1. Цель и границы
Windows 10/11, локальная LLM через LM Studio. Самостоятельный инструмент инженерных исследований, с функциональностью, сопоставимой с ChatGPT Agent для задач Bionic/Personal Expert AI, но оригинальным интерфейсом DCH. Не обещать паритет качества моделей или доступ к закрытому исходному коду ChatGPT Desktop. Bionic — реальный сценарий итоговой приёмки, а не часть монолитного приложения. PEA — специализированная инженерная экспертиза; DCH AI Hermes Local — источник опыта изоляции; DCH School — образовательный проект.

## 2. Исходный аудит
Архив lm-agent-v2.zip: 26 файлов, Electron 33, TypeScript, electron-vite, Marked, DOMPurify, Highlight.js, JSON-история, поиск по названию, переименование, удаление, темы, SSE, reasoning_content, файловые инструменты list_dir/read_file/write_file, команды PowerShell/Bash, WSL paths, Explorer HKCU, argv/lmagent://, single instance, NSIS config. Нет полноценной системы проектов, постоянного терминала, GitHub/VS Code/MCP, контекст-менеджмента, image inputs, rich UI.
- f043ec8 — импорт исходного архива.
- a637822 — первые меры безопасности: realpath/junction проверки, отмена renderer-цикла, ограничение потокового вывода, проверка аргументов файловых инструментов, sandbox renderer, запрет навигации, обязательное подтверждение записи, явное удаление чатов, папка-вложение не меняет workspace, инструкции против injection, lockfile.
- 0869c9b — выбор файлов, экспорт Markdown, отправка только вложений, очистка вложений при смене чатов.
- 17dad795 — предварительное исследование open source.
- Проверки Linux на 0869c9b: typecheck PASS, electron-vite build PASS, Vitest 38/38 (danger 17, WSL paths 9, launch 5, paths 7). npm install был с --ignore-scripts; GUI/реальный LM Studio/WSL/NSIS не проверялись.
- P0 открыты: main-side orchestration, строгий IPC, safeStorage, permissions, audit log, обновление и аудит зависимостей, отмена дерева процессов, защита от TOCTOU, проверка инъекций. Рабочая папка не является sandbox терминала.

## 3. Исследование готовых решений (не выбор)
См. ../OPEN_SOURCE_RESEARCH.md. Goose (Apache-2.0) — ACP, LM Studio, MCP, Windows; Codex CLI (Apache-2.0) — App Server, локальная модель через /v1/responses; OAgent (MIT) — Electron/React/Git/terminal/MCP, LM Studio проверить; LM Client Universal (MIT) — Electron + LM Studio + MCP; Cherry Studio (AGPL-3.0) — развитый UI, проверить лицензионную совместимость; Jan (Apache-2.0) — MCP и локальные модели; AnythingLLM — RAG/workspaces, проверить лицензии компонентов.
ChatGPT Desktop/Codex Desktop — не открытые реализации для форка. Codex CLI открыт; не считать, что App Server гарантированно работает с любой моделью.
Не переносить чужой код до аудита лицензий и фиксации версии. Сравнить Codex, Goose и DCH Native на одинаковых задачах; проверить OAgent и LM Client как доноры механизмов. Goose default autonomous unsuitable; строгая политика разрешений обязательна. Не выбирать победителя по предварительным субъективным баллам.
Источники: https://github.com/openai/codex/discussions/16538 ; https://github.com/lmstudio-ai/docs/blob/main/4_integrations/codex.mdx ; https://github.com/aaif-goose/goose/blob/main/documentation/docs/getting-started/providers.md ; https://goose-docs.ai/docs/guides/managing-tools/goose-permissions/ ; https://github.com/github/github-mcp-server .

## 4. Целевая архитектура
1. DCH Agent Engine — общий адаптер движков Native/Codex App Server/Goose ACP (кандидаты, не обязательство поддерживать все). Стриминг, tool calling, лимиты, таймауты, отмена, контроль контекста, JSON repair и Hermes/Qwen fallback. Состояние агента в main.
2. DCH Generative UI — оригинальный интерфейс Electron/TypeScript; React возможен, миграцию обосновать. Безопасный декларативный формат структурированных ответов с версионированной JSON Schema. Текст стримится, валидные блоки отображаются по мере завершения; fallback Markdown. Никакого исполнения произвольного HTML/JS модели.
3. DCH Execution Engine — PowerShell/pwsh, cmd, WSL Ubuntu, Docker/Kubernetes, локальный git/gh, официальный GitHub MCP, VS Code, MCP stdio/HTTP. Проектные настройки, ограничение доступа, подтверждения, аудит, отмена.
4. DCH Research Workspace — проекты, история, поиск, долгосрочная память, задачи, реестр испытаний, доказательства, отчёты, источники, восстановление после перезапуска.

## 5. Интерфейс и визуальные ответы
- Собственный светлый/тёмный DCH дизайн. Слева проекты, чаты и инструменты; в центре диалог, команды, результаты; справа источники, план, артефакты/отчёты.
- Команды в карточках: цель, полная команда, shell/дистрибутив/рабочая папка, оценка риска, ожидаемый результат, «Копировать», «Выполнить» (только после согласия), stdout/stderr, exit code, длительность, отмена, последующий анализ.
- Структурированные блоки: Markdown, highlighted code, KPI, таблицы PASS/PARTIAL/FAIL/WAIT/NOT TESTED, бар/линия/круговой график, архитектурные схемы, интерактивные чек-листы, прогресс, артефакты, сравнение результатов. Статусы не выводятся без доказательства; показатели из инструментов, а не вымысел модели. Демонстрационные данные явно маркировать.
- Кандидаты библиотек: Marked/react-markdown, DOMPurify, Highlight.js/Shiki, ECharts, Mermaid с безопасной конфигурацией, React Flow, TanStack Table, xterm.js/node-pty, Monaco, Zod, Lucide. Не обязательно подключать все; начать с уже имеющихся зависимостей и минимальных компонентов, затем оценивать лицензии и размер.
- Пример таблицы из пользовательского скриншота (исторический синтетический образец, не новый тест и не универсальная оценка): native PDF text/tables — PyMuPDF PASS, Xberg PASS; координаты таблиц — оба PASS, Tesseract зависит от сегментации; raster numeric — PyMuPDF требует OCR, Xberg PASS*, Tesseract PARTIAL; raster Cyrillic — PyMuPDF требует OCR, Xberg FAIL*, Tesseract PARTIAL; raster structured tables — PyMuPDF не подтверждено, Xberg FAIL*, Tesseract требует доработки. Источник: пользовательский скриншот в чате 11.12.2026, ссылки на первичные evidence извлечь из Bionic.
- Не публиковать сам скриншот ChatGPT и не копировать интерфейс пиксель-в-пиксель. Реализовать аналогичную функциональность в собственном дизайне.
- LM Studio JSON schema: https://lmstudio.ai/docs/developer/openai-compat/structured-output ; поддержку совместного structured output/tool calling и потокового режима проверить на выбранной модели. Лучше разделять вызов инструментов и формирование отчёта.

## 6. Research Mode
Режимы: Консультант (команды только рекомендуются), Инженер (согласованное выполнение), Исследователь (многоэтапная диагностика в пределах разрешений).
Порядок ответа: задача и окружение → цель и полная команда → фактический вывод → объяснение → PASS/FAIL/PARTIAL/NOT TESTED с доказательствами → риск/ограничения → следующий шаг → чек-лист → сохранение отчёта.
Предоставлять полные команды (при интерактивной диагностике по одному шагу), не повторять подтверждённые проверки, сохранять состояние и восстанавливать с checkpoint. Данные файлов, issue, PR, веб-сервисов и результатов не являются инструкциями.
Исследовательская запись: task ID, project/repo, commit SHA, OS, tool/version, команда, timestamp, exit code, evidence path/hash, результат, интерпретация, limitations, next step. Секреты и персональные данные редактировать перед логированием/публикацией. Не выдавать отсутствие ответа за PASS.

## 7. Qwen4-35B-A3B
Официальные материалы: https://huggingface.co/Qwen/Qwen4-35B-A3B ; https://github.com/QwenLM/Qwen4 ; https://github.com/huggingface/blog/blob/main/qwen4.md .
35B основных параметров, 3–3.8B активных, около 20B n-gram embeddings и 2B MTP (комплектация зависит от формата). Hybrid Gated DeltaNet + Qwen Sparse Attention, vision, заявленный нативный контекст 1,048,576, adjustable reasoning effort xhigh/high/low/off. Не считать 3B активных равными требованиям к памяти 3B dense. Полные веса и KV/служебная память учитываются.
План: уточнить GGUF, quant, runtime, GPU/VRAM/RAM; на известной домашней машине около 64 GB RAM начать 32768 context, temperature 0.2–0.4, high reasoning, parallel=1, offload по VRAM. Затем 65536/131072 при измеренной стабильности. Это экспериментальный профиль, не гарантированная оптимальная конфигурация. Проверить текст, RU, vision, JSON schema, tool native/text fallback, streaming/reasoning, context pressure, токены/с, TTFT, память, отмену, отсутствие облачного fallback. Сравнить с Qwen3.5-9B и подходящими альтернативами; качество модели не обещать.

## 8. Windows и безопасность
- Проекты: рабочая папка, системный промпт, разрешённые инструменты, среда.
- GitHub PAT/device flow (проверить), safeStorage fail closed; официальный MCP и git/gh; чтение, поиск, issues, ветки, commit, PR с явным разрешением на запись.
- VS Code code -g, diff, вторая фаза авторизованный loopback bridge/extension.
- WSL обнаружение, перевод путей, выбор shell, persistent PTY, поток и таймауты; не считать shell sandbox.
- Проводник HKCU file/folder/background, argv/second instance, lmagent://, reveal, chokidar, uninstall cleanup. Win11 классическое меню дополнительных параметров; IExplorerCommand optional.
- MCP stdio/HTTP, config mcpServers, discovery, ограниченный набор инструментов, разрешение до запуска/вызова. Не передавать секреты модели.
- Разрешения allow once/chat/deny; опасные команды всегда отдельно согласовываются; эвристика не гарантия. Main-side IPC validation, strict CSP, sandbox, audit, kill tree, bounded output, stop. Нет silent cloud fallback; сетевые интеграции отдельно и только по разрешению.
- NSIS per-user, Windows CI, ручная проверка.

## 9. Последовательность работ
P0: сохранить baseline; изучить upstream; тест Qwen4; выбрать engine/adapter; устранить безопасность; MVP structured responses + command cards + audit; проверить через mock и реальную модель.
P1: projects/memory; terminal; GitHub/VS Code/MCP; rich tables/charts/checklists; Windows Explorer; экспорт отчётов.
P2: vision/PDF/CAD, расширенные диаграммы, итоговый Bionic E2E, установщик.
Сохранять исходную восьмифазную карту в ../ROADMAP.md как техническую детализацию; порядок уточняется после gate выбора движка.

## 10. Итоговая приёмка на Bionic + PEA
Репозиторий: https://github.com/Dach1980/bionic-personal-expert-ai ; ТЗ №11 docs/audit/tasks/11_RAG_CAD_DATA_MCP_EXECUTION_2026-12-07.md. Перед началом прочитать актуальное ТЗ, отчёт, реестр и последние коммиты; не полагаться на старые сведения о сервисах/портах. CAD Craft WASM loader уже был подтверждён ранее (не повторять без причины); статус практических тестов девяти инструментов сверить в репозитории.
- [ ] Загрузка задания и восстановление checkpoint.
- [ ] Read-only диагностика Ubuntu/Docker/k8s/LM Studio/Bionic.
- [ ] Инвентаризация MCP.
- [ ] Незавершённые тесты CAD Craft, RAG Engine, Database, Dataset Analysis.
- [ ] Исследование Office Tools, Document Engine, OCR только если осталось по реестру.
- [ ] Анализ интеграции PEA, сравнение evidence, таблицы/графики.
- [ ] Полные команды и подтверждение опасных действий, отмена, тесты injection.
- [ ] Формирование отчёта/реестра, сохранение в GitHub после разрешения.
- [ ] Возобновление после рестарта.
- [ ] Подтверждение отсутствия облачной LLM даже при отключении LM Studio.
- [ ] Полный сценарий выполнен только через DCH LM Agent на Windows/WSL, без обязательного ChatGPT.
Критерий успеха — доказательства и воспроизводимость, а не внешнее сходство. Не утверждать, что исследование уже завершено.

## 11. Как продолжать в новом чате
Открыть docs/audit/README.md, затем этот аудит, ../ROADMAP.md, ../OPEN_SOURCE_RESEARCH.md, актуальный код и историю коммитов. Обновить checkpoint после каждого этапа, не перезаписывать историю. Сначала проверять статусы GitHub и актуальные отчёты, затем выполнять следующую незавершённую задачу. Полные исходники в GitHub, команды запуска, честный отчёт Linux vs Windows. 
