# Реестр испытаний (сводка 22.12.2026)
| ID | Проверка | Статус | Первичная фиксация |
|---|---|---|---|
| G16-STOCK | Оригинальный Goose Desktop Windows, один чат/ссылка, стенд GitHub, отказ/черновик PR | PASS на стенде; реальный закрытый GitHub не подтверждён | [Протокол](evidence/stock-desktop/ACCEPTANCE-STOCK-GOOSE.md) |
| G16-CTX | Расхождение контекста и передача tool results | PASS синтетика; причинность живого цикла не доказана | [№16](evidence/stock-context/README.md) |
| SKILL-01 | Goose CLI на Linux находит DCH skill, YAML валиден | PASS обнаружение/схема; NOT TESTED Desktop + Qwen | [журнал](evidence/engineering-review/validation/goose-cli.txt) |
| REC-01 | Проверка 3 синтетических входов, 3 несоответствий | NOT TESTED Qwen | [ожидаемый ответ](evidence/engineering-review/demo/EXPECTED.md) |
| CAD10-MOCK | 6 автоматических mock COM тестов | PASS на Linux | [протокол](evidence/autocad/VALIDATION.md) |
| CAD10-ACP | Оригинальный Goose ACP 1.63 Linux, 10 tools, отрицательные вызовы | PASS для STDIO/ACP; не Windows | [лог](evidence/autocad/goose-acp-linux.log) |
| CAD10-WINCI | Windows job/комплект | BLOCKED до шагов, Wine socket blocked | [протокол](evidence/autocad/VALIDATION.md) |
| CAD10-LIVE | Оригинальный Goose+локальная Qwen+AutoCAD 2023; контур, ось, запись DWG | PARTIAL: фактическая геометрия подтверждена, переподключение FAIL | [разбор](evidence/autocad/README.md) |
| CAD10-PDF | PDF→DXF/AutoCAD, текст и размеры | PARTIAL: геометрическое сходство, текст/ассоциативные размеры не приняты | [разбор](evidence/autocad/README.md) |
| BIM04-IFC | Archit / IFC / CIR / повторное чтение | PASS синтетика; P‑1 отдельно не подтверждён | [доказательство](evidence/bim/pilot/ARCHIT-IFC-PROOF.md) |
| BIM04-MCP | IfcMCP, Goose CLI, 29 tools, 8 операций и сохранение | PASS CLI, NOT TESTED Desktop+Qwen | [лог](evidence/bim/pilot/goose-native-evidence.log) |
| BIM04-BONSAI | Фоновый импорт и нативные листы/экспликация | PASS для подготовленных моделей, GUI на этом этапе BLOCKED | [отчёт](evidence/bim/pilot/PILOT-STATUS.md) |
| BIM08-GUI | Blender 5.1.2/Bonsai 0.9.1-alpha, правка IFC, переоткрытие, геометрия | PASS для API внутри GUI, не LLM | [подробный отчёт](evidence/bim/README.md) |
| BIM08-AI | DS2D, Floorplan, Text2BIM, Qwen | BLOCKED/PARTIAL/FAIL по отдельным пунктам; готовое проектирование не доказано | [матрица 65](evidence/bim/issue-8/results/acceptance-65-08.json) |
| SKILL-AUTOCAD / 8 внешних Recipes | Каталог | NOT TESTED | [навыки](03-skills-catalog.md), [рецепты](04-recipes-catalog.md) |

Новую запись оформлять с датой/версией/коммитом, входом, командой, результатом, источником, хешем, ограничением и следующим конкретным критерием. Сводка не заменяет оригинальные протоколы.

## Практические результаты от 22.12.2026 — новая стадия

[Полный отчёт и артефакты](evidence/practical-20261222/README.md).

| ID | Проверка | Статус |
|---|---|---|
| PDF-01 | mcp-read-pdf 0.1.1 + MCP 1.30.0, русский текст, таблица/растр/план | PARTIAL: текст PASS, структура/растр FAIL; страница 99 false success |
| REPO-01 | Repomix 1.19.0, 22 одинаковых пути, 17 165 → 6 754 o200k токенов | PASS на стенде, не Qwen; сжатие скрывает реализацию |
| WEB-01 | Playwright 0.0.88 + CDP 1.17.0, dchai.ru 1365/800/390 | PASS инструменты, мобильная/средняя ширина сайта FAIL (+21/+89 px) |
| DRAW-01 | Excalidraw MCP create_view/restore/delete, нативные сцены/SVG | PASS локальная лаборатория, Desktop UI не проверен |
| GOOSE-EXT-01 | Original Goose CLI 1.63.0, пять STDIO процессов | PASS обнаружение; PDF/read_me PASS, модель не запускалась |


## Живые испытания Goose Desktop / Qwen от 23.12.2026

**Статус:** короткие сценарии GitHub и Playwright завершены; автономный многошаговый сценарий и причина повторов инструментов не приняты. Источники: результаты PowerShell, сообщения и снимки интерфейса, предоставленные оператором. Модель на снимках: `lmstudio/qwen/qwen4-35b-a3b`. Версии Goose и Playwright на Windows отдельно не сняты. Приватные файлы, скриншоты с локальными путями и секреты в публичный архив не переносились.

| ID | Проверка | Результат |
|---|---|---|
| GH-HTTP-01 | Remote GitHub MCP, PAT, Goose и прямой PowerShell POST initialize | FAIL: 403 в обоих клиентах. REST GET /user с токеном проходит. Точная причина 403 не установлена. |
| GH-STDIO-01 | Официальный GitHub MCP v2.4.2, Docker STDIO | PASS для загрузки образа; оператор получил ответ об аккаунте, видны прямые карточки Get File Contents. |
| GH-READ-01 | Только GitHub Local, Code Mode выключен, чтение одного README | PASS по сообщению оператора: завершённый ответ соответствует независимо прочитанному README. Содержимое raw MCP ответа не приложено; доступ к закрытому репозиторию отдельным контролем не подтверждён. |
| GOOSE-CTX-LIVE-01 | 19 расширений, новый чат, запрос одного README без Code Mode | FAIL: `exceed_context_size_error`, n_prompt_tokens=38891, n_ctx=32768, Goose показывает 128k. Расхождение подтверждено ошибкой движка. |
| GOOSE-LOOP-LIVE-01 | GitHub и Playwright, общий аудит; Code Mode включён | FAIL: не менее восьми похожих JavaScript-вызовов; в раскрытом вызове пять чтений GitHub подряд и возврат результатов целиком. До Playwright на снимке не дошло. |
| GOOSE-LOOP-LIVE-02 | Задание чтения/локальной записи без Code Mode | FAIL на зафиксированном этапе: повтор прямого Get File Contents. Позднее наблюдались файловые/браузерные действия в другой сессии, но её конечное сохранение не установлено. Причина повторов не доказана. |
| PW-LOCK-01 | Playwright при повторном использовании профиля | FAIL: Browser is already in use. Повтор в старом чате после смены команды не помог. |
| PW-LIVE-390 | Новый чат, Playwright `--isolated`, 390×844 | PASS по сообщению оператора: 390→408, +18 px; ссылка «Все публикации ↗». |
| PW-LIVE-800 | Тот же чат, 800×600 | PASS по сообщению оператора: 800→892, +92 px; кнопка `theme-switcher`. |

### Подключение GitHub

Оператор успешно загрузил `ghcr.io/github/github-mcp-server:v2.4.2`, digest `sha256:ee8e77d5aef64020a222d95900fc91064259dfd683b71db315c79a618d8eec97`. Старое HTTP-расширение отключено. Новое расширение GitHub Local, STDIO:

```text
docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN -e GITHUB_READ_ONLY=1 ghcr.io/github/github-mcp-server:v2.4.2
```

Переменная окружения расширения `GITHUB_PERSONAL_ACCESS_TOKEN` содержит PAT без Bearer. Не публиковать секрет и не вставлять его в чат. Рекомендуется ограниченный fine-grained PAT, Contents Read-only, выбранные репозитории и срок действия. Read-only MCP не заменяет ограничение прав токена. Docker MCP использует обычный сетевой GitHub API, а не автономную копию GitHub. [Релиз](https://github.com/github/github-mcp-server/releases/tag/v2.4.2), [настройки сервера](https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md). Платная подписка Copilot [не является обязательной](https://github.com/github/github-mcp-server/issues/660).

Контроль GH-READ-01: «Прочитай файл README.md репозитория Dach1980/ai-research-dch-school через инструмент get_file_contents. Укажи заголовок документа и кратко объясни назначение проекта на русском языке. После получения результата не вызывай другие инструменты и заверши ответ». Получено «AI Research DCH School — public website», корректное резюме документа. Независимая сверка с README, blob `4aeb1a77b48606cbd1e99744b395f05d1cffac68`. Упоминание Supabase отражает содержимое README, а не доказательство текущей серверной архитектуры. Чтение через curl публичных файлов в более раннем обходном сценарии не является тестом MCP.

### Playwright: изоляция профиля и сопоставление результатов

Рабочая команда STDIO:

```text
npx -y @playwright/mcp@latest --isolated
```

После сохранения конфигурации нужен новый чат. Изолированный профиль не использует общее постоянное состояние браузера. [Описание причины блокировки и решения](https://github.com/microsoft/playwright-mcp#isolated). Не требуется завершать все процессы Chrome или удалять пользовательские профили.

| Viewport | Лаборатория 22.12 | Goose / Windows 23.12, по сообщению оператора | Совпадение |
|---|---|---|---|
| 390 | 411 px (+21), .topline a, «Все публикации ↗» | 408 px (+18), left 338 → right 408 | Тот же элемент и тип дефекта |
| 800 | 889 px (+89), .site-header .theme-switcher | 892 px (+92), left 796 → right 892, «◐ Системная» | Тот же элемент и тип дефекта |

Имена скриншотов, сообщённые оператором: `dchai-mobile-390x844.png`, `dchai-800x600.png`. Сами файлы не получены, пиксельная сверка не выполнена. Разница в три пикселя возможна из-за различий среды/шрифтов, причина не проверялась. Первичные независимые материалы: [лабораторный отчёт 22.12](evidence/practical-20261222/README.md).

Рекомендуем исправить адаптивную компоновку строки публикаций и шапки: перенос, корректные flex-размеры и брейкпоинты. Глобальный overflow-x:hidden только маскирует дефект и может обрезать доступ к кнопкам. Рабочий сайт не менялся.

### Что известно о повторных вызовах

Раскрытый JavaScript-вызов в комплексном аудите читал два README, два index.html и main.css. Независимое чтение подтвердило наличие пяти путей; общий объём исходного текста 43 970 символов, не токенов. Содержимое возвращаемого Code Mode результата не видно. Отключение Code Mode само по себе не устранило повтор прямого чтения. Отдельно доказано превышение реального контекста модели при 19 расширениях. Оно не является доказательством причины каждого цикла. Индикаторы Goose 17k/128k и 34k/128k не устанавливают фактическую ёмкость загруженного экземпляра LM Studio.

Следующие проверки:

1. Сверить реальный context_length загруженной модели и объявленный контекст Goose; штатное переопределение `GOOSE_CONTEXT_LIMIT` согласовать с измеренным значением. Не увеличивать загрузку модели без оценки памяти. [Goose](https://goose-docs.ai/docs/guides/sessions/smart-context-management/), [LM Studio](https://lmstudio.ai/docs/developer/rest/list).
2. При необходимости сравнить одинаковый короткий запрос с Code Mode ON/OFF. Сопоставлять сохранённую историю, запрос провайдера и форматированный вход модели по tool call/result ID; не по самоотчёту Qwen.
3. Для диагностики одного чтения официальный GitHub MCP позволяет временно ограничить набор `GITHUB_TOOLS=get_file_contents` ([v2.4.2](https://github.com/github/github-mcp-server/blob/v2.4.2/README.md)). Не удалять штатные расширения и не вводить постоянные искусственные ограничения.
4. Для локальной записи нужен Developer или другой явный файловый инструмент; отдельная пустая папка, синтетические данные, проверка SHA/повторного открытия. Проверка записи в GitHub не входила в текущий тест.
5. Следующий кандидат: Repomix, сравнение одного законченного анализа с уже сохранённой лабораторной базой.

Изменений main, сайта, исходного кода Goose, официальных релизов и платных вызовов не выполнялось.
