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


### REPO-LIVE-01 — Repomix, Windows / Goose / Qwen (23.12.2026)

**PASS** по результатам оператора и независимой сверке исходника. В двух завершённых вызовах упакован исторический публичный коммит `0ee31406fd268ed530984af8cf6c4b34746ff5c3`, одинаковый фильтр `src/**`, формат JSON. Использован только Repomix, без Code Mode. Версия Repomix на Windows не снята; ранее лабораторно испытана 1.19.0. Сырые журналы MCP и файлы Windows не передавались. Успешный сценарий не доказывает устранение циклов на больших задачах.

| Метрика | compress=false | compress=true |
|---|---:|---:|
| Файлы | 22 | 22 |
| Токены (оценка Repomix) | 19 064 | 6 754 |
| Символы (по сообщению оператора) | 62 024 | 22 425 |

Сокращение относительно несжатого JSON: 64,57% по оценке токенов, 63,84% по символам. Оценки токенов совпали с [лабораторным прогоном от 22.12](evidence/practical-20261222/README.md). Не путать оценку Repomix с реальным токенизатором Qwen или экономией времени/памяти. Лабораторное обычное чтение с заголовками 17 165 токенов (o200k_base) было меньше несжатого JSON; преимущество относится к сжатому режиму.

**Контроль содержательного поиска:** оператор попросил найти в полном пакете обработку некорректного JSON ответа модели, привести фрагмент и последствия без загрузки всего пакета. Goose указал `src/main/llm.ts`, функцию `streamChat`, и верно объяснил тихий пропуск некорректной SSE-строки. Независимая сверка [источника, строки 59–62](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/llm.ts#L59-L62), blob `ec9553528baf4bc5e0279389ac1b25852d383be8`:

```ts
let d
try { d = JSON.parse(data).choices?.[0]?.delta } catch { continue }
if (!d) continue
```

Ответ совпадает по смыслу и последовательности операторов; оригинальные переносы строк в чате не сохранены. При ошибке JSON соответствующая SSE-строка пропускается без диагностики; возможно неполное накопление content/reasoning/tool_calls. Ошибка может возникнуть не только из-за модели, но и из-за транспорта или формата SSE. Это статический анализ **исторического коммита**, не воспроизведённая неисправность текущего Goose/Qwen. Дополнительные упоминания других файлов не оценивались. Точный способ извлечения (grep/read) без сырого журнала не подтверждён.

**Итог:** Repomix рекомендован для первичного обзора больших репозиториев и адресного поиска. Для доказательных выводов читать полный фрагмент исходника, а не только сжатый результат; сжатие убирает детали реализации. Исходные репозитории и рабочий сайт не менялись.


### DRAW-LIVE-01 — Excalidraw Local, Windows / Goose / Qwen (23.12.2026)

**PASS**: локальный MCP запущен, вызов Create View и настоящий виджет Excalidraw в оригинальном Goose Desktop показаны на снимке пользователя. Созданы три цветных блока «Инженер → Goose → Qwen» и две стрелки; русская подпись читается. Повторная правка агентом визуально подтверждена с корректирующим запросом (DRAW-LIVE-02 ниже). Ручное редактирование и сохранение в локальной контрольной точке подтверждены (DRAW-LIVE-03). Штатный экспорт файлов из виджета отсутствует в проверенной версии; повторное открытие и PNG/SVG-экспорт в отдельном локальном редакторе подтверждены (DRAW-LIVE-04). Полная сетевая изоляция не проверена. Входные материалы синтетические; оригинальный снимок с локальной информацией не публикуется.

| Попытка | Фактический результат |
|---|---|
| Каталожный HTTP `https://excalidraw-mcp-app.vercel.app/mcp` | FAIL: Failed to load extension; модель вместо вызова MCP начала генерировать SVG-код. |
| Адрес из [официального README](https://github.com/excalidraw/excalidraw-mcp): `https://mcp.excalidraw.com` | FAIL: Failed to load extension; модель начала выводить JSON-текст. Причина HTTP-отказов точно не установлена. |
| Локальная сборка оригинального [excalidraw/excalidraw-mcp](https://github.com/excalidraw/excalidraw-mcp/tree/157aa23ceb1976008aadc89eb05e3444060f09d6) | PASS: checkout 157aa23…, package 0.3.2, pnpm 10.11.0, Bun 1.3.9. tsc и Vite (147 modules, HTML 450,24 kB), bundling server.js 1,37 MB / index.js 2,28 MB завершены. Предупреждение npm о node-linker не блокировало сборку. |
| Local STDIO, один новый чат, только Excalidraw Local, Code Mode выключен | PASS: карточка Create View, визуальная схема из трёх подписанных блоков, ответ завершён. |

#### Повторяемая настройка локальной версии (PowerShell)

```powershell
git clone https://github.com/excalidraw/excalidraw-mcp.git D:\Projects\Excalidraw-MCP
git -C D:\Projects\Excalidraw-MCP checkout --detach 157aa23ceb1976008aadc89eb05e3444060f09d6
Set-Location D:\Projects\Excalidraw-MCP
npx.cmd -y pnpm@10.11.0 install --frozen-lockfile
npx.cmd -y pnpm@10.11.0 run build
```

В Goose отключить старую HTTP-конфигурацию, добавить Excalidraw Local: Standard IO, timeout 300:

```text
node D:\Projects\Excalidraw-MCP\dist\index.js --stdio
```

Переменные окружения не требуются. Путь адаптировать к выбранной папке установки. Использован официальный способ сборки; никакой форк или изменение ядра Goose не нужны. Локальный процесс MCP не доказывает отсутствие внешних сетевых запросов из виджета; перед использованием закрытой документации нужен отдельный сетевой тест.

Контрольный запрос: «Создай через Excalidraw MCP редактируемую схему из трёх блоков: Инженер → Goose → Qwen. Покажи её прямо в чате. Не выводи JSON или SVG-код». Результат в чате визуально подтверждён, не подменён исходным кодом. Ручное редактирование и локальное сохранение: см. DRAW-LIVE-03.

### DRAW-LIVE-02 — правка схемы агентом (23.12.2026)

- Первая попытка (около 14:43, Хабаровск): Goose сообщил о добавлении четвёртого блока и стрелки. На снимке пользователя видны только три блока, надпись «Проверка» наложена на Qwen; четвёртый блок вне видимой области либо отсутствует. Визуальный критерий FAIL, причина без данных сцены не установлена.
- Корректирующий запрос: «Исправь существующую схему через Excalidraw MCP. Размести четвёртый оранжевый блок „Инженерная проверка“ под блоком Qwen. Соедини их вертикальной стрелкой. Убери наложение надписей. Все четыре блока должны быть полностью видны в пределах изображения. Покажи результат в чате».
- Повторная попытка (15:02–15:04): PASS по двум снимкам оператора. Видны прежние три цветных блока и четвёртый оранжевый под Qwen, вертикальная стрелка с подписью «Проверка результата», читаемые подписи без перекрытий; виджет показывает кнопки Edit и Open in Excalidraw. Модель lmstudio/qwen/qwen4-35b-a3b, одно расширение. Идентификаторы объектов и применение конкретного механизма восстановления сцены по этим снимкам не доказаны.
- Вывод: расширение пригодно для построения и итеративной правки простых схем. Проверять визуальный результат, а не только утверждение модели об успехе. Ручная правка и локальное сохранение проверены далее; отсутствие внешних сетевых запросов не доказано.

### DRAW-LIVE-03 — ручное редактирование и локальное сохранение (23.12.2026)

| Контроль | Фактический результат |
|---|---|
| Edit в Goose | PASS: в 15:08 оператор открыл полноэкранный редактор с инструментами и добавил розовый блок Edit со стрелкой к инженерной проверке; изменение видно на двух снимках. |
| Меню ☰ | В 15:22 видны только ссылки Excalidraw, GitHub, X и Discord. Штатного сохранения файла и PNG/SVG-экспорта в меню данной версии нет. |
| Локальный checkpoint | PASS: в 15:26 оператор получил список из трёх JSON; свежий 9510 байт, обновлён 15:24:50. В 15:28 PowerShell показал 16 объектов с координатами, ID и isDeleted=False, в том числе текст Edit, пять прямоугольников, четыре стрелки и семь текстовых элементов. |
| Отдельный файл .excalidraw | PASS создание файла обходным способом: 30 527 байт, 15:31. Исходный checkpoint не изменялся. Открытие файла в независимом редакторе и экспорт изображения подтверждены в DRAW-LIVE-04 ниже. |

Проверка закреплённого upstream: [меню виджета](https://github.com/excalidraw/excalidraw-mcp/blob/157aa23ceb1976008aadc89eb05e3444060f09d6/src/mcp-app.tsx#L916-L957), [предупреждение об отправке](https://github.com/excalidraw/excalidraw-mcp/blob/157aa23ceb1976008aadc89eb05e3444060f09d6/src/mcp-app.tsx#L125-L187), [запрос к внешнему endpoint](https://github.com/excalidraw/excalidraw-mcp/blob/157aa23ceb1976008aadc89eb05e3444060f09d6/src/server.ts#L582), [FileCheckpointStore](https://github.com/excalidraw/excalidraw-mcp/blob/157aa23ceb1976008aadc89eb05e3444060f09d6/src/checkpoint-store.ts). Кнопка Open in Excalidraw загружает схему на внешний сервер; не использовать для закрытой документации. Локальный STDIO хранит контрольные точки в os.tmpdir()/excalidraw-mcp-checkpoints, с очисткой старых файлов; автономность всей системы не испытана.

Проверенный обходной способ для **синтетической схемы без вложенных изображений** (PowerShell 5+, выбрать checkpoint явно по результатам проверки; имя ниже относится к этому испытанию):
```powershell
Get-ChildItem "$env:TEMP\excalidraw-mcp-checkpoints" -Filter *.json | Sort-Object LastWriteTime -Descending | Select-Object -First 5 Name,Length,LastWriteTime
(Get-Content "$env:TEMP\excalidraw-mcp-checkpoints\592a66ac4557468d81.json" -Raw -Encoding UTF8 | ConvertFrom-Json).elements | Select-Object type,id,text,x,y,isDeleted | Format-Table -AutoSize
$d=Get-Content "$env:TEMP\excalidraw-mcp-checkpoints\592a66ac4557468d81.json" -Raw -Encoding UTF8 | ConvertFrom-Json; $p='D:\Projects\Excalidraw-Lab.excalidraw'; if(Test-Path $p){throw 'File already exists'}; $s=[ordered]@{type='excalidraw';version=2;source='local-goose';elements=@($d.elements);appState=@{viewBackgroundColor='#ffffff'};files=@{}}; [IO.File]::WriteAllText($p,($s | ConvertTo-Json -Depth 100),[Text.UTF8Encoding]::new($false)); Get-Item $p
```

Команда сохраняет копию элементов, не является универсальным экспортёром всех возможных ресурсов или штатной функцией MCP. Сохранение локального файла не требует вызова облачного экспорта. Исходные скриншоты клиента не публикуются.

### DRAW-LIVE-04 — повторное открытие и PNG/SVG-экспорт, Windows (23.12.2026)

Использован официальный отдельный веб-редактор в Docker Desktop, с привязкой исключительно к loopback:
```powershell
docker run --rm -d --name dch-excalidraw-lab -p 127.0.0.1:5187:80 excalidraw/excalidraw:latest
```
Полученный digest образа: `sha256:f7ee194addd607bf831d2af0f0a34463dd4225e426cf35199ef0b12a803398e9`. Для воспроизводимости можно использовать `excalidraw/excalidraw@sha256:f7ee194addd607bf831d2af0f0a34463dd4225e426cf35199ef0b12a803398e9` вместо latest. Для остановки тестового контейнера: `docker stop dch-excalidraw-lab`. [Официальная инструкция](https://github.com/excalidraw/excalidraw/blob/master/dev-docs/docs/introduction/development.mdx#self-hosting).

| Контроль | Результат |
|---|---|
| 16:02, запуск редактора | PASS: в браузере открыт русский интерфейс на http://127.0.0.1:5187; подтверждён снимок и вывод Docker. |
| 16:05, открытие локального файла | PASS: `D:\Projects\Excalidraw-Lab.excalidraw` открылась, пять блоков, четыре стрелки и русские подписи визуально сохранены. |
| 16:07, экспорт изображения | PASS: показано окно с PNG/SVG, фоном, масштабом 1×/2×/3× и флагом встраивания сцены. Оператор прислал оба файла. |
| PNG | PASS визуально: файл 43 329 байт, 700×440, все блоки и стрелки видны, подписи читаемы, края не обрезаны. |
| SVG | PASS структурно: файл 18 843 байта по метаданным вложения, viewBox 0 0 700 440, встроенные шрифты, все русские и латинские подписи найдены. [Сохранённый синтетический SVG](evidence/excalidraw-live-20261223/goose-local.svg) из извлечённого текста вложения, контент сверён по коммиту 3dab2b8. Независимый рендер SVG не выполнялся. |

Рекомендация: PNG 2×/3× для отчётов и вставок на слайды, SVG для масштабируемых схем веб-уроков. Рабочий процесс: Goose + Excalidraw Local → проверка и ручная правка → локальный checkpoint → отдельный .excalidraw → локальный веб-редактор → PNG/SVG. Это **не** штатный экспорт внутри Goose; вызов облачного Open in Excalidraw не применялся. Полная автономность сети и документы с вложенными изображениями отдельно не проверены. Оригинальные скриншоты с интерфейсом пользователя не публикуются.

### DOCLING-LIVE-01 — установка и заполнение параметров Goose (23.12.2026)

Цель: сравнить с испытанием PDF Reader на том же [четырёхстраничном синтетическом PDF](https://github.com/Dach1980/dch-lm-agent/blob/c3f7d25f23fe0104cce352efabbfa54b82b0ea3e/docs/goose/evidence/practical-20261222/pdf/synthetic-project.pdf), blob `047beea0cdb9388c15ae7dd98fa7456f47065911`. Проверить текст на русском, таблицу, растровый скан, подписи на чертеже, не смешивая извлечение текста с распознаванием геометрии.

Рабочий ПК: uvx.exe найден, tesseract в PATH не обнаружен; свободно C: 144,9 GB, D: 658,8 GB (вывод PowerShell оператора). Выбрано отдельное дерево `D:\Projects\Docling-Lab`, без смены глобальных настроек.

**Установка в PowerShell одной командой:**
```powershell
$env:UV_CACHE_DIR='D:\Projects\Docling-Lab\uv-cache'; $env:UV_PYTHON_INSTALL_DIR='D:\Projects\Docling-Lab\python'; $env:HF_HOME='D:\Projects\Docling-Lab\huggingface'; $env:EASYOCR_MODULE_PATH='D:\Projects\Docling-Lab\easyocr'; uvx --python 3.12 --with easyocr --from "docling-mcp[local]==3.5.1" docling-mcp-server --help
```
PASS: 16:21 оператор получил Installed 128 packages in 8.79s и справку docling-mcp-server с STDIO. Время относится только к сообщённой стадии установки, не ко всему скачиванию или OCR.

**Goose → Settings → Extensions → Add custom extension:**
- Name: `Docling Local`.
- Type: Standard IO.
- Timeout: рекомендовано 900 секунд, если доступно; точное сохранённое значение ещё не снято.
- Command:
```text
uvx --python 3.12 --with easyocr --from docling-mcp[local]==3.5.1 docling-mcp-server --transport stdio
```

Переменные окружения: **в интерфейсе Goose вводить имя и значение в разные поля, без знака `=`; после каждой пары нажимать «Добавить»**.

| Поле «Имя» | Поле «Значение» |
|---|---|
| DOCLING_MCP_CONVERSION_MODE | local |
| DOCLING_MCP_DO_OCR | true |
| DOCLING_MCP_OCR_ENGINE | easyocr |
| DOCLING_MCP_OCR_LANG | ru,en |
| DOCLING_MCP_DO_TABLE_STRUCTURE | true |
| CUDA_VISIBLE_DEVICES | -1 |
| UV_CACHE_DIR | D:\Projects\Docling-Lab\uv-cache |
| UV_PYTHON_INSTALL_DIR | D:\Projects\Docling-Lab\python |
| HF_HOME | D:\Projects\Docling-Lab\huggingface |
| EASYOCR_MODULE_PATH | D:\Projects\Docling-Lab\easyocr |

В 16:25 оператор сообщил, что параметры заполнены. Эта первоначальная STDIO-конфигурация впоследствии не прошла handshake (см. DOCLING-LIVE-02). Первый запуск может загружать веса; CPU-настройка предназначена для сохранения VRAM Qwen, фактическое размещение вычислений не измерено. Локальный режим не означает проверенную автономность. Тестировать только синтетический PDF.

Первичные источники: [Docling MCP 3.5.1 README](https://github.com/docling-project/docling-mcp/blob/v3.5.1/README.md), [зависимости](https://github.com/docling-project/docling-mcp/blob/v3.5.1/pyproject.toml), [uv cache](https://docs.astral.sh/uv/concepts/cache/), [uv storage](https://docs.astral.sh/uv/reference/storage/), [EasyOCR config](https://github.com/JaidedAI/EasyOCR/blob/master/easyocr/config.py). По умолчанию Docling MCP использует remote, поэтому `DOCLING_MCP_CONVERSION_MODE=local` обязателен.

### DOCLING-LIVE-02 — живой Windows Goose: переход на локальный HTTP и качество PDF (23.12.2026)

**Настройка транспорта.** На первом STDIO запуске в 16:35 в Goose появился Failed to load extension; журнал оператора: `MCP stdio handshake failed (conflict initialized response id: expected 1, got 0)`. Docling загрузил conversion/generation/manipulation/prompts, после разрыва stdout завершился с OSError [Errno 22] Invalid argument. Это подтверждает сбой начального обмена, не неисправность OCR. Точная причина расхождения идентификаторов не установлена. Переустановка и изменение ядра Goose не требуются для проверенного обходного пути.

**Итоговая рабочая команда (PowerShell, оставить окно открытым):**
```powershell
$env:UV_CACHE_DIR='D:\Projects\Docling-Lab\uv-cache'; $env:UV_PYTHON_INSTALL_DIR='D:\Projects\Docling-Lab\python'; $env:HF_HOME='D:\Projects\Docling-Lab\huggingface'; $env:EASYOCR_MODULE_PATH='D:\Projects\Docling-Lab\easyocr'; $env:DOCLING_MCP_CONVERSION_MODE='local'; $env:DOCLING_MCP_DO_OCR='true'; $env:DOCLING_MCP_OCR_ENGINE='easyocr'; $env:DOCLING_MCP_OCR_LANG='ru,en'; $env:DOCLING_MCP_DO_TABLE_STRUCTURE='true'; $env:CUDA_VISIBLE_DEVICES='-1'; uvx --python 3.12 --with easyocr --from "docling-mcp[local]==3.5.1" docling-mcp-server --transport streamable-http --host 127.0.0.1 --port 5188
```

В 16:37:40 Uvicorn сообщил `Application startup complete`, `Uvicorn running on http://127.0.0.1:5188`. Остановить сервер можно Ctrl+C в том же окне. В Goose отключить первоначальный Docling Local STDIO, не удаляя его настройки. Добавить **Docling Local HTTP**, тип Streamable HTTP, URL `http://127.0.0.1:5188/mcp`, timeout рекомендовано 900 с (фактическое сохранённое значение не снято), заголовки и переменные в Goose пустые: переменные уже переданы серверу. Только новое расширение в новом чате, Code Mode выключен. Стандартный интерфейс сохранён. Локальный адрес не доказывает автономность всей сетевой активности.

**Контрольный PDF:** скачано 89 983 байта, git hash-object совпал `047beea0cdb9388c15ae7dd98fa7456f47065911` (16:33). Оператор в 16:52 сообщил успешное однократное преобразование, `from_cache: false`, `document_key: 57a25c2c0d8c63d79d41319750d85cb5`, затем экспорт Markdown. В 16:56 повторно предоставил полный текст экспорта; исходный протокол всей конвертации не выгружен. Сверка с [эталоном предыдущего теста PDF Reader](evidence/practical-20261222/README.md).

| Контроль | PDF Reader 0.1.1 (лаборатория) | Docling MCP 3.5.1 + EasyOCR (Windows, сообщение оператора) |
|---|---|---|
| Текстовый лист | 5/5 маркеров | PASS: все контрольные значения: 120 м²; 2400 м³/ч; 18,5 м; Ø100 мм и русский текст |
| Таблица | 7/7 текстовых маркеров, но колоночная группировка без строк | PASS: 4 столбца, 2 строки; Воздуховод / Ø250 мм / 18 м; Решётка / 300×200 / 5 шт.; прямой доступ к отдельным ячейкам через якоря по отчёту оператора не сработал |
| Скан | 0/3 маркеров | PARTIAL 2/3: +3,450 и 160 мм совпали, `РАСТР-73` распознан как `РАСТР-7З` (буква вместо цифры) |
| Векторный план | 5/5 текстовых подписей, геометрия не извлечена | FAIL Markdown: 0/5 подписей, лист представлен только placeholder изображения |
| Произвольный рабочий комплект, автономность, геометрия | Не доказаны | Не доказаны |

**Независимый контроль четвёртой страницы через карточку инструмента Goose:** в 17:09 `export_docling_document_to_markdown(document_key="57a25c2c0d8c63d79d41319750d85cb5", page_no=4, max_size=10000)` вернул ровно `{"document_key":"57a25c2c0d8c63d79d41319750d85cb5","markdown":"<!-- image -->"}`. Снимок раскрытой карточки оператора визуально проверен. Не пересказ Qwen и не лимит длины: ответ инструмента действительно не содержит подписей. В других форматах/режимах Docling распознавание чертежа не проверялось; в 3.5.1 штатный экспорт поддерживает page_no и max_size ([код](https://github.com/docling-project/docling-mcp/blob/v3.5.1/docling_mcp/tools/generation.py)). 

**Оценка:** оставить Docling для текстовых документов, спецификаций и OCR с обязательной проверкой чисел/букв. Для векторных чертежей сохранить отдельное извлечение текста из PDF и механизмы работы с геометрией (PyMuPDF или CAD/IFC; PDF Reader как вспомогательный инструмент). Docling не заменяет инженерную экспертизу, чертёжный анализ или проверку норм. Это один синтетический четырёхстраничный образец, не статистика качества на проектной документации. Официальное приложение Goose, main и рабочие документы не изменялись. Полная автономность и отсутствие исходящих запросов не проверены.

### CDP-LIVE-01 — Chrome DevTools на рабочем ПК, dchai.ru (23.12.2026)

Цель: дополнить живые тесты адаптивности Playwright проверкой console/network на публичной главной странице. Предложенная конфигурация стандартного расширения Goose (STDIO, новый чат, только Chrome DevTools, Code Mode выключен):
```text
npx -y chrome-devtools-mcp@1.17.0 --isolated --no-usage-statistics --no-performance-crux
```
[Первичный источник](https://github.com/ChromeDevTools/chrome-devtools-mcp). Параметры изоляции и отказа от статистики/CrUX ранее подтверждены на лабораторном стенде; установленная версия процесса/сохранённые параметры Windows отдельно не сняты.

**PASS по отчёту оператора в 17:19:** открытие https://dchai.ru/, заголовок «Бесплатное обучение искусственному интеллекту — AI Research DCH School»; 26 наблюдаемых GET, 26 HTTP 200, 0 неуспешных запросов, 0 ошибок/предупреждений консоли. Сырой журнал и снимок карточки инструмента не приложены, поэтому это операторский результат с живой Qwen, не новый независимый прогон Dot. Ранее независимо зафиксировано 25/25 HTTP 200 на другом стенде.

| Группа | Наблюдавшиеся ресурсы |
|---|---|
| Страница | / |
| Стили | main.css, home-planet-orbits.css, account.css, theme-system.css, lesson-visual-palette.css, code-blocks.css |
| Скрипты | main.js, supabase-config.js, account-ui.js, language-switcher.js, home-knowledge-map.js, theme-system.js, code-blocks.js |
| Изображения/иконки | site-brand-icon.jpg, titanium-v3 PNG (точный путь в отчёте сокращён), planet-track-a/b/c.svg, favicon.svg |
| Шрифты | 1 CSS Google Fonts и 3 файла WOFF2 (DM Sans, Manrope) |
| Данные | data/catalog/catalog-v3.json, accounts/session/ |

Все перечисленные ресурсы в отчёте имеют HTTP 200. Ответ 200 на неавторизованный запрос accounts/session/ сам по себе не подтверждает утечку или безопасность; содержание ответа и авторизацию в этом испытании не оценивали. Наличие файла supabase-config.js не доказывает использование Supabase как действующего backend. HTTPS и чистая консоль одного прогона не являются доказательством безопасности или корректности всех сценариев. Google Fonts — внешняя зависимость; пригодность при их блокировке не проверялась. Дефекты горизонтального переполнения 390/800 из Playwright остаются открытыми. Рабочий сайт не менялся.

**Рекомендация:** оставить Chrome DevTools для диагностики console/network/performance, Playwright для сценариев и адаптивности. Рекомендуемое отдельное испытание: воспроизвести ошибки кабинета и производительность без входа в реальные аккаунты или изменения сайта.

### CODE-LIVE-01 — попытка контрольного A/B Code Mode (23.12.2026)

Цель: сравнить одну задачу с Code Mode OFF/ON в отдельных новых чатах, фиксируя маршрут вызова, результат и контекст. Не повторять установку и успешные baseline-тесты других расширений. Контроль: прочитать `src/main/llm.ts` из исторического коммита `0ee31406fd268ed530984af8cf6c4b34746ff5c3` через GitHub Local ровно один раз; показать фрагмент обработки некорректного SSE JSON в streamChat. [Эталон, строки 59–62](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/llm.ts#L59-L62).

В 17:26 оператор прислал снимок зацикливания: десять похожих карточек Execute Javascript code с началом URL raw.githubusercontent.com, один индикатор расширения, Qwen4-35b-a3b, UI 6,3k/128k, финального ответа нет. Прямая карточка Get File Contents на этом снимке отсутствует; точные аргументы/результаты вызовов не предоставлены. Оператору предложено остановить текущий цикл и раскрыть последний результат.

**Статус INCONCLUSIVE.** Планировался OFF, но наблюдался JavaScript-маршрут, характерный для Code Mode. Фактическое положение переключателя неизвестно, поэтому считать данный прогон валидным OFF или доказательством причины циклов нельзя. **Уточнение 24.12.2026, 08:46–08:49 (Хабаровск):** оператор раскрыл две карточки из вчерашнего сеанса. Обе содержат один и тот же JavaScript `await fetch(url)` для raw.githubusercontent.com, затем `console.log`; фактический вывод обеих: `error: ReferenceError: fetch is not defined`. Непосредственная причина неудачных попыток доказана: код обращается к недоступному API до отправки сетевого запроса. Согласно [официальной документации, JavaScript interface](https://goose-docs.ai/docs/guides/managing-tools/code-mode/#javascript-interface), Code Mode не предоставляет прямой сетевой доступ, для инструментов используется `tools.call` с найденным точным именем. Ошибка этого сценария не доказывает проблему GitHub PAT или исчерпание контекста; почему модель повторила неудачный код, отдельно не установлено. Причина других ранее наблюдавшихся циклов не считается доказанной. Снимки оператора с локальными данными не публикуются. Контекст UI не равен фактическому входу LM Studio. Следующее испытание: подтвердить OFF прямым вызовом GitHub Get File Contents и точным результатом; затем сравнить с ON при той же модели/настройках. [Документация Code Mode](https://goose-docs.ai/docs/guides/managing-tools/code-mode/). Не менять ядро, не ограничивать функции искусственно; повторять только при необходимости.

### CODE-LIVE-02 — прямая ветвь A (Code Mode OFF, 24.12.2026)

В 08:53–08:54 в новом чате на модели lmstudio/qwen/qwen4-35b-a3b и одном расширении оператор получил правильный ответ на контрольное задание из CODE-LIVE-01. На снимке видна единственная зелёная карточка Get File Contents и завершённый ответ. Фрагмент точно совпадает с закреплёнными строками 59–62, объяснение верное. PASS по визуальному контролю результата; аргументы и сырой вывод карточки не раскрывались. Показание интерфейса Goose 11k/128k (приближённое отображение), тогда как модель самостоятельно написала ~14k/1M — эту оценку не использовать как измерение. Реальные токены LM Studio не сняты.

Следующий контроль B: те же модель, репозиторий, файл, коммит, цель и новый чат; Code Mode ON, с явной инструкцией обнаружить инструмент get_file_contents и вызвать ровно один раз через tools.call, без fetch/curl. Это проверка корректного маршрута, не строго одинаковый prompt: добавлена инструкционная поправка. Сравнение числа видимых вызовов и UI-контекста ориентировочное; универсальную экономию токенов по одному файлу не утверждать.

### CODE-LIVE-03 — ветвь B, Code Mode ON с корректным tools.call (24.12.2026)

**FAIL:** в 09:05 оператор показал не менее четырёх повторных карточек Execute Javascript. В раскрытой карточке использован ровно нужный инструмент `tools.call("githublocal__get_file_contents", {owner:"Dach1980", repo:"dch-lm-agent", path:"src/main/llm.ts", sha:"0ee31406fd268ed530984af8cf6c4b34746ff5c3"})`. Вывод диагностического JavaScript:
```text
typeof: string
length: 81
first 500: successfully downloaded text file (SHA: ec9553528baf4bc5e0279389ac1b25852d383be8)
```
SHA совпадает с [эталонным файлом](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/llm.ts#L59-L62). Тем не менее строка результата не содержит ни одной строки запрошенного исходника. Снимок подтверждает результат именно tools.call, а не произвольного fetch. Финальная корректная цитата не получена, UI 6,2k/128k, два расширения. Точное полное число вызовов не установлено.

**Причина отсутствия текста в ветви B подтверждается исходниками:** в установленной версии GitHub MCP v2.4.2 [repositories.go:1188–1197](https://github.com/github/github-mcp-server/blob/v2.4.2/pkg/github/repositories.go#L1188-L1197) помещает текст файла в ResourceContents, возвращая отдельно строку успеха; [NewToolResultResource](https://github.com/github/github-mcp-server/blob/v2.4.2/pkg/utils/result.go) формирует два блока TextContent и EmbeddedResource. [Goose Code Mode](https://goose-docs.ai/docs/guides/managing-tools/code-mode/) ограничивает доступ скрипта текстовыми результатами, что согласуется с полученными 81 символом. Это вывод из сопоставления живого вывода и первичных исходников; полный необработанный MCP wire-ответ на ПК отдельно не захватывался. Причина повторов модели после неполного результата и других циклов не установлена.

| Вариант | Результат | Показание UI |
|---|---|---|
| A: Code Mode OFF | PASS, один прямой Get File Contents, точный исходник | 11k/128k |
| B: Code Mode ON, явный tools.call | FAIL, не менее 4 повторов, только сообщение SHA, тела файла нет | 6,2k/128k |

Меньшее число в UI у неуспешной ветви не означает экономию при выполнении эквивалентной задачи. Промпты различались инструкцией маршрута, токены LM Studio не измерялись. **Для текущего GitHub MCP и Qwen использовать прямые вызовы без Code Mode.** Для больших репозиториев ранее успешно испытан Repomix. Code Mode с инструментами, выдающими обычный текст, не признан непригодным в целом; отдельное сравнение возможно. Не менять ядро Goose и не ослаблять ограничения JavaScript. Исходные репозитории и пользовательские данные не изменялись.

### SKILL-LIVE-01 / RECIPE-LIVE-01 — DCH инженерная экспертиза на Windows (24.12.2026)

**Навык:** в 09:15 в Goose отображались только goose-doc-guide и web-search. В 09:20 после установки и перезапуска появился `dch-engineering-review`. В 09:24 оператор предоставил карточку Load Skill и ответ: версия 1.0, все 6 этапов, границы локального чтения, без неоснованных нормативов и изменения исходников, корректные четыре статуса и поля таблицы. PASS обнаружение и загрузка; ответ сверён с [SKILL.md](skills/dch-engineering-review/SKILL.md).

Установка глобального навыка (однократная, штатный каталог; если уже есть иной файл, сначала сверить его):
```powershell
$d="$env:USERPROFILE\.agents\skills\dch-engineering-review"; New-Item -ItemType Directory -Force $d | Out-Null; curl.exe -fL "https://raw.githubusercontent.com/Dach1980/dch-lm-agent/82c6b59db5908bf8085e20ce72ec93de337f1535/docs/goose/skills/dch-engineering-review/SKILL.md" -o "$d\SKILL.md"
```
[Штатные каталоги Goose](https://github.com/aaif-goose/goose/blob/v1.63.0/documentation/docs/guides/context-engineering/using-skills.md).

**Рецепт:** скачан [оригинальный ZIP 1.0](evidence/engineering-review/DCH-Goose-Engineering-Review-1.0.zip), 12 044 байта, SHA-256 `b5000ea7922306e9af872b933a5554b9b056a86036af67fc54eaf4e97a170840` совпал, распакован в D:\Projects\Goose-Engineering-Lab\kit. В 09:37 снимок подтвердил импорт [YAML](recipes/dch-project-document-review.yaml) через «Рецепты → Импортировать рецепт → Файл рецепта». Нажать ▶, подтвердить штатное предупреждение только после проверки инструкций и заполнить `review_folder=D:\Projects\Goose-Engineering-Lab\kit\demo\INPUT`, scope по умолчанию. [Официальная инструкция импорта](https://github.com/aaif-goose/goose/blob/v1.63.0/documentation/docs/guides/recipes/storing-recipes.md).

Первая попытка в 09:40 BLOCKED: рецепт наследовал активные инструменты; GitHub Local не читает локальный путь. Модель попыталась вызвать Get File Contents с owner local, затем предложила загрузить документы в GitHub; этого не делали. После включения штатного Developer для локального чтения и отключения GitHub Local/Code Mode повторный запуск в 09:50 завершился отчётом по трём файлам. `EXPECTED.md` находится вне INPUT; оператору предписано не передавать его модели. Полный журнал обращений не приложен, поэтому независимого доказательства, что не открывалась родительская папка или не было исходящих запросов, нет.

**Сверка с [эталоном](evidence/engineering-review/demo/EXPECTED.md) и исходниками:**
| Критерий | Результат |
|---|---|
| Покрытие | PASS по отчёту оператора: 3/3, все три файла названы, значения согласуются с исходниками |
| П1: 2400 против 1800 м³/ч | PASS, подтверждено 600 м³/ч = 25%, точные разделы ТЗ-1 и ПЗ-2, позиция 1 спецификации |
| Решётки: 6 против 5 | PASS, 1 шт.; ссылка на ТЗ-1 и позицию 2 спецификации, дополнительно следовало сослаться на ПЗ-2, где также указано 6 |
| Комплектность | PASS, отсутствует требуемый лист П1-01 ред. 01; расстановка не проверена |
| Совпадения | PASS: рабочие места 24, площадь 120 м², редакция 01, назначение и система П1; желательно отдельно отметить совпадение ПЗ и СПЕЦ 1800 |
| Необоснованные нормы | PASS: нормативные тексты отсутствуют, нормативного соответствия не объявлено |
| Формат | PARTIAL: строки Markdown обёрнуты в inline code/экранированы, таблица замечаний не отрендерилась; З-04 лучше оставить только в «Что не проверено» |
| Целостность | PASS: независимый вывод PowerShell Get-FileHash в 09:51: все три SHA-256 совпали с [манифестом](evidence/engineering-review/validation/input-sha256.txt) |
| Нормативная проверка, сетевые границы, полная трасса, точные токены/число вызовов | NOT TESTED; не переносить результат на реальные проекты |

Контрольные суммы после исследования:
```text
01-TZ.md    0c319b92d56d9a2625de3617fac4a9aa5a98f869103f9f6dddeaf1bb340bbf7d
02-PZ.md    7db8b5469fbe6a8d186c1a2e7905f429b0599fe672836dd1aa1c2a51acc946a6
03-SPEC.csv 010d98d680089df82a2a3afa6a815c6620d236f5861e6f04c53df10e82230137
```

**Результат:** 3/3 эталонных несоответствий (учебный комплект), все входы неизменны. Навык и рецепт рекомендованы для дальнейших испытаний на синтетических текстовых документах. Это не заключение ГИПа и не доказательство работоспособности на полноразмерных сканах, чертежах или нормативных текстах. Рекомендация по следующей редакции — улучшить формат таблицы, отдельно проверять включение Developer и не ограничивать штатный Goose. Исходный SKILL/YAML не изменялись. Снимки пользователя с личными данными/историей не публикуются.

### RECIPE-LIVE-02 — готовый Code Complexity Analyzer (24.12.2026)

Исследован официальный архивный [Technical Debt Tracker](https://github.com/aaif-goose/goose/blob/583482f0b93dd7f33972eade5d6daf3cacda57dc/documentation/src/pages/recipes/data/recipes/technical-debt-tracker.yaml), содержащий 5 подрецептов: complexity, test coverage, documentation, dependency, duplication. Все пять YAML доступны по закреплённому коммиту; полный родительский workflow не запускался. Для ограниченного контекста выбран только [оригинальный complexity-analysis.yaml](https://github.com/aaif-goose/goose/blob/583482f0b93dd7f33972eade5d6daf3cacda57dc/documentation/src/pages/recipes/data/recipes/subrecipes/complexity-analysis.yaml). Его инструкция требует CC > 15, Critical > 2× threshold, High > 1,5×, Medium > threshold. Пользоваться им без изменений исходника; не устанавливать анализаторы или запускать неизвестные команды.

Подготовка отдельной рабочей копии (Windows, 09:55; checkout detached подтверждён оператором):
```powershell
git clone --filter=blob:none --no-checkout https://github.com/Dach1980/dch-lm-agent.git D:\Projects\Goose-TechDebt-Lab; if ($LASTEXITCODE -eq 0) { git -C D:\Projects\Goose-TechDebt-Lab checkout --detach 0ee31406fd268ed530984af8cf6c4b34746ff5c3 }
$d='D:\Projects\Goose-TechDebt-Recipes'; New-Item -ItemType Directory -Force $d | Out-Null; curl.exe -fL 'https://raw.githubusercontent.com/aaif-goose/goose/583482f0b93dd7f33972eade5d6daf3cacda57dc/documentation/src/pages/recipes/data/recipes/subrecipes/complexity-analysis.yaml' -o "$d\complexity-analysis.yaml"
```
Импорт YAML в Goose, repository_path = D:\Projects\Goose-TechDebt-Lab\src\main, complexity_threshold = 15, Developer включён, Code Mode выключен (предписанная конфигурация; сырой журнал не приложен). Отчёт предоставлен оператором в 10:04. В 10:08 локальный `git ls-files src/main` показал 15 файлов, из них 11 исходных и 4 тестовых: danger.test.ts, launch.test.ts, paths.test.ts, wslpaths.test.ts; `git status --porcelain` пуст. Контроль чистоты tracked/untracked рабочего дерева PASS, не доказательство отсутствия всех внешних действий.

| Проверка | Отчёт Goose | Независимая сверка |
|---|---|---|
| Число файлов | 15, 10 исходных + 5 тестовых | PARTIAL: 15 верно, разбивка 11+4 |
| Сильные кандидаты | runTool, streamChat | PASS локализация: [tools.ts:45–83](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/tools.ts#L45-L83), [llm.ts:36–74](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/llm.ts#L36-L74), обе по 6 параметров; действительно ветвления, операции и обработка SSE. |
| Классификация | ~22 и ~18 CRITICAL | FAIL: по собственным правилам рецепта обе оценки Medium, Critical >30, High >22,5. |
| IPC | ~16, High (агрегат, lines 45–107) | FAIL: [несколько отдельных callback](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/index.ts#L45-L107), не одна функция; даже 16 не High. |
| runShell/readAttachment | ~12/~8 Medium | FAIL критерий >15, оба ниже порога. [shells.ts:38–59](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/shells.ts#L38-L59), [explorer.ts:32–46](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/explorer.ts#L32-L46). |
| Количественные метрики | 42 функции, среднее ~4,2, max ~22 | NOT VERIFIED: алгоритм/AST/полный расчёт отсутствуют; приближённые значения не использовать как измеренные CC. |
| Рекомендации | декомпозиция, SSE parsing, стратегии | PARTIAL: пригодны как направления; пример readAttachment по st.size > 0 ошибочно использует размер вместо признака binary (в исходнике проверяется buf.includes(0)), нельзя копировать как готовое исправление. |

**Вердикт:** PARTIAL обзор реальных участков кода, FAIL воспроизводимое измерение и применение собственных порогов. Это подсказки для инженера, не отчёт статического анализатора. Для количественного техдолга нужны детерминированные AST/coverage/duplication инструменты и независимая валидация, иначе не присваивать категории и не заявлять проценты. Исторический исходник не является текущим ядром Goose. Код и рабочие репозитории не изменялись. Полный Technical Debt Tracker и остальные подрецепты — NOT TESTED.

### RECIPE-LIVE-03 — Documentation Quality Analyzer (24.12.2026)

Оригинальный [documentation-analysis.yaml](https://github.com/aaif-goose/goose/blob/583482f0b93dd7f33972eade5d6daf3cacda57dc/documentation/src/pages/recipes/data/recipes/subrecipes/documentation-analysis.yaml), версия 1.0.0, Developer, temperature 0.3. Параметры для испытания: repository_path = D:\Projects\Goose-TechDebt-Lab, check_readme=true, check_api_docs=true, Developer включён, Code Mode выключен; только чтение (предписанная конфигурация). В 10:33 оператор предоставил полный текст отчёта. Сверка Dot выполнена по историческому SHA `0ee31406fd268ed530984af8cf6c4b34746ff5c3`. Это аудит рецепта, не актуальной версии продукта. Сквозная трасса, повторная проверка чистоты локального дерева после данного запуска и git-history checks не предоставлены.

| Тезис | Независимая сверка |
|---|---|
| README 2.0 против package.json 3.7.x | FAIL: [README](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/README.md#L1) прямо называет 2.0 исходной базой; [package.json](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/package.json#L1-L5) содержит version 2.0.0. [Центр аудита](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/docs/audit/README.md) отдельно описывает будущее 3.7.0 и ссылку на другую базу. Рецепт смешал историческое дерево с планом развития. |
| README ссылка на docs/audit/README.md устарела/сломана | FAIL как утверждение о сломанной ссылке: файл получен на том же SHA; удобство навигации — субъективное замечание. |
| Нет описания архитектуры в корневом README | PASS для README: там краткий запуск и ссылки, нет самостоятельного описания main/preload/renderer. Но [комплексный аудит](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/docs/audit/2026-12-11_PROJECT_AUDIT.md) содержит архитектуру исходной базы, границы безопасности и roadmap, поэтому отсутствие технической информации во всём docs не доказано. |
| Нет подробного описания Settings и IPC | PASS локализация: [types.ts](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/shared/types.ts#L1-L4), [preload](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/preload/index.ts), [main](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/index.ts) подтверждают указанные поля и каналы. Предлагаемые отдельные docs/api/IPC.md, docs/api/ipc.md, docs/architecture/OVERVIEW.md не найдены на SHA (404); это не доказательство отсутствия всех альтернативных описаний. IPC — внутренний контракт, а не внешний публичный API. |
| README не объясняет установку/LM Studio | PARTIAL: Node.js 18+, npm install, dev/build/start/dist и включение Local Server с tool-use моделью уже есть. Подробные настройки модели, адресов и внешних зависимостей действительно полезны. @types/node ^20.16.0 — версия деклараций типов, а не доказанный обязательный минимум Node runtime; engines в манифесте нет. |
| Сложный SSE/tool calls без пояснений | PASS: [streamChat](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/src/main/llm.ts#L36-L74) реализует поток, reasoning_content, сбор аргументов инструмента; специальной ветки Qwen не видно и отдельное описание полезно. |
| Русский и английский в документации | PASS факт: [ROADMAP](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/docs/ROADMAP.md) и [OPEN_SOURCE_RESEARCH](https://github.com/Dach1980/dch-lm-agent/blob/0ee31406fd268ed530984af8cf6c4b34746ff5c3/docs/OPEN_SOURCE_RESEARCH.md) на разных языках. Это не автоматически технический дефект; русский сохраняется для целевой аудитории. |

**Вердикт PARTIAL:** полезный предварительный список пробелов и ссылок, но ошибочный ключевой вывод о версии и неподтверждённое обобщение об отсутствии технической документации. Официальный рецепт не заменяет проверку SHA, манифеста, ссылок и полного дерева. Переносить/переименовывать архив аудитов или менять версию/язык по этому отчёту не следует. Ни исходники, ни README контрольного проекта Dot не изменял. Никаких заявлений о фактической текущей версии Goose из этой проверки не следует.

### EXCEL-LIVE-01 — Excel MCP Server, создание XLSX (24.12.2026)

[Upstream](https://github.com/haris-musa/excel-mcp-server), [релиз v2.5.8](https://github.com/haris-musa/excel-mcp-server/releases/tag/v2.5.8), MIT, Python >=3.11. Рабочий ПК Windows, оригинальный Goose Desktop + LM Studio/Qwen; версия Office 2013 со слов оператора, не снята из окна About. Синтетическая смета, без материалов предприятия.

Установка (11:17 оператор: Installed 34 packages, справка CLI stdio/streamable-http):
```powershell
$d='D:\Projects\Goose-Excel-Lab'; New-Item -ItemType Directory -Force "$d\workbooks" | Out-Null; $env:UV_CACHE_DIR="$d\uv-cache"; $env:UV_PYTHON_INSTALL_DIR="$d\python"; uvx --python 3.12 --from excel-mcp-server==2.5.8 excel-mcp-server --help
```

Первая настройка STDIO `uvx --python 3.12 --from excel-mcp-server==2.5.8 excel-mcp-server stdio --allow-dir D:\Projects\Goose-Excel-Lab\workbooks`, timeout 300 и обе переменные UV. В 11:40 скриншот: Failed to load extension; модель предложила Python-код вместо инструментального выполнения в 11:43. **STDIO FAIL**, точная причина не снята, предложенный скрипт не запускать.

Рабочая настройка: запустить в отдельном окне PowerShell, не закрывать его до конца работы:
```powershell
$d='D:\Projects\Goose-Excel-Lab'; $env:UV_CACHE_DIR="$d\uv-cache"; $env:UV_PYTHON_INSTALL_DIR="$d\python"; uvx --python 3.12 --from excel-mcp-server==2.5.8 excel-mcp-server streamable-http --host 127.0.0.1 --port 5189 --allow-dir "$d\workbooks"
```
`Test-NetConnection 127.0.0.1 -Port 5189 | Select-Object TcpTestSucceeded` → True (12:08). Goose: отключить старый STDIO, Add custom extension Name Excel Local HTTP, Type Streamable HTTP, URL `http://127.0.0.1:5189/mcp`, timeout 300, без заголовков и переменных. Code Mode выключен для контрольного запуска (предписанная конфигурация). Первый сервер остановить Ctrl+C после завершения работы. Не открывать его на внешнем сетевом адресе.

Результат 12:19: Goose сообщил, что создан файл Смета.xlsx в workbooks, лист Смета. 12:51 оператор приложил реальный скриншот Excel; проверено визуально, значения совпали, выделенная D5 показывает локализованную формулу =СУММ(D2:D4). 

| Позиция | Количество | Цена руб. | Стоимость руб. |
|---|---:|---:|---:|
| Воздуховод | 3 | 1200 | 3600 |
| Решётка | 5 | 350 | 1750 |
| Клапан | 2 | 2750 | 5500 |
| Итого | | | 10850 |

PASS создание, сохранение, открытие, итоговая формула и числовые значения, видимое оформление заголовков и итога. Формулы D2:D4 и закрепление шапки заявлены Goose, но не видны на данном скриншоте; сырые MCP-вызовы и журнал не представлены. Успех файла подтверждён пользователем, точный сетевой маршрут и процессная трасса не подтверждены независимо. Не считать тест доказательством всех формул, сложных рабочих книг, сохранения макросов, совместимости всех новых функций с Office 2013 либо отсутствия внешней сети. Следующее испытание: изменить B2 (3→4) через MCP, проверить D2=4800/D5=12050, повторно открыть и проверить сохранение формул. Скриншот пользователя не публикуется без отдельной необходимости.

## Итоговая рабочая конфигурация расширений (23–24.12.2026)

| Расширение | Тип | Команда / настройки | Статус живого испытания |
|---|---|---|---|
| GitHub Local | STDIO | `docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN -e GITHUB_READ_ONLY=1 ghcr.io/github/github-mcp-server:v2.4.2`; PAT в переменной окружения расширения, без Bearer | PASS короткое чтение публичного README; закрытые файлы и запись – отдельная приёмка |
| Playwright | STDIO | `npx -y @playwright/mcp@latest --isolated`; отдельный профиль | PASS по отчётам оператора, 390/800; устранён конфликт профилей |
| Repomix | STDIO | `npx -y repomix --mcp`; remote pack, выбор includePatterns, compress и формата | PASS упаковка/сжатие и содержательный поиск; версия Windows отдельно не снята |
| Excalidraw Local | STDIO | `node D:\Projects\Excalidraw-MCP\dist\index.js --stdio`; build 0.3.2 от 157aa23, timeout 300 | PASS схема, правка, локальный файл и открытие/PNG/SVG через отдельный локальный Excalidraw; штатного экспорта в Goose нет |
| Chrome DevTools | STDIO | `npx -y chrome-devtools-mcp@1.17.0 --isolated --no-usage-statistics --no-performance-crux` (рекомендованная конфигурация) | PASS лаборатория и живой отчёт Windows/Qwen: 26/26 HTTP 200; версия процесса отдельно не снята |
| DCH AutoCAD 2023 | STDIO | Установленный bridge 0.1.0; см. [пилот и ограничения](evidence/autocad/README.md) | PARTIAL предыдущие испытания, универсальное проектирование не доказано |
| Code Mode | встроенное | Для GitHub get_file_contents выключить; другие сценарии оценивать отдельно | OFF PASS; ON FAIL: fetch недоступен, tools.call теряет EmbeddedResource (CODE-LIVE-01–03) |
| PDF Reader | STDIO | Отключён | Непригоден как основной инструмент для сканов/таблиц по предыдущему испытанию |
| Docling Local HTTP | Streamable HTTP | 3.5.1 + Python 3.12 + EasyOCR ru,en; `http://127.0.0.1:5188/mcp`, старт сервера и env см. DOCLING-LIVE-02; STDIO выключен | PASS конверсия, текст и таблица; PARTIAL OCR, FAIL подписи чертежа в Markdown |
| Excel Local HTTP | Streamable HTTP | 2.5.8 / Python 3.12, `http://127.0.0.1:5189/mcp`; команда и каталог в EXCEL-LIVE-01; STDIO выключен | PASS учебный XLSX, итоговая формула/открытие; правка и диаграммы впереди |
| Supabase MCP | не используется | Не подключать по текущему решению владельца | N/A |

Включать подходящие инструменты для конкретного задания, не удаляя оригинальную функциональность Goose. Токены, приватные данные и исходные рабочие документы не публиковать. Основная ветка репозитория и рабочий сайт не менялись.
