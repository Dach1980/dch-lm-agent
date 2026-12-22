# Расширения MCP и инструменты
Штатные расширения сохраняются в оригинальном Goose. В текущем чате включать только необходимые, не удалять остальные. [Документация](https://goose-docs.ai/docs/category/mcp-servers/).
| Штатное расширение | Назначение и приоритет |
|---|---|
| Developer | чтение/правка файлов, shell и тесты; минимум прав |
| Analyze | структура кода и взаимосвязи; аудит репозиториев |
| Skills | загрузка методик; высокий приоритет |
| Extension Manager | обнаружение и переключение расширений; подтверждать новые |
| Todo | план и контроль этапов с доказательствами |
| Chat Recall / Memory | история / долговременные записи; отдельная проверка изоляции |
| Top of Mind | постоянные короткие правила; расходует контекст |
| Summon | источники знаний, подзадачи; измерять VRAM и контекст |
| Apps / Auto Visualiser | HTML и визуализация проверенных данных |
| Computer Controller | общий контроль, не заменяет COM и инженерный API |
| Code Mode | группировка вызовов через JS; тестировать отдельно |
| Tutorial | обучение Goose; выключать в сложных тестах |

## Подключения
STDIO запускает отдельный локальный процесс; HTTP подключается к уже запущенному серверу. URL /v1 модели не является MCP. Первый вызов — только безопасное чтение. Не считать локальный LLM или project folder песочницей.

| Компонент | Состояние / действие |
|---|---|
| DCH AutoCAD 2023 | PARTIAL: [подробный отчёт](evidence/autocad/README.md); штатный STDIO; acad_status сначала |
| IfcOpenShell IfcMCP / Bonsai | CLI/STDIO проверен; живой Desktop+Qwen не подтверждён: [BIM](evidence/bim/README.md) |
| [GitHub MCP](https://github.com/github/github-mcp-server) | приоритет чтения, fine-grained token только нужным репозиториям, read-only; сеть обязательна |
| [Docling MCP](https://github.com/docling-project/docling-mcp) | кандидат: `uvx --from "docling-mcp[local]" docling-mcp-server --transport stdio`, ENV `DOCLING_MCP_CONVERSION_MODE=local` обязательно; перед установкой закрепить релиз, скачать модели отдельно, проверить офлайн |
| [Playwright MCP](https://github.com/microsoft/playwright-mcp) | кандидат: `npx -y @playwright/mcp@<версия> --isolated`; отдельный тестовый профиль, не подключаться к личной сессии |
| PDF/DOCX/XLSX | проверенные библиотеки PyMuPDF, python-docx, openpyxl, LibreOffice; изъятие текста не равно распознаванию чертежей |
| [Blender MCP](https://github.com/ahujasid/blender-mcp) | кандидат; общая сцена не равна семантике IFC |
| [OpenMetadata](https://goose-docs.ai/docs/mcp/openmetadata-mcp/) / [DataHub](https://goose-docs.ai/docs/mcp/datahub-mcp/) | специализированные каталоги данных, не нужны для простого локального PDF/Excel |

Команды для кандидатов — формы запуска, а не утверждение об установленном ПО. Проверять зависимости, лицензию, версию, сетевой трафик и разрешения; не вводить токены в чат.
