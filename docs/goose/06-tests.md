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
