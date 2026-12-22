# Протокол предварительной проверки комплекта

| Среда | Что действительно выполнено | Результат |
|---|---|---|
| Linux x86_64, Python 3.12 | 6 автоматических тестов с подменой COM: 120 м², отказ без записи, перенос 5000→5500, откат, повтор без дубликата, проверка SHA/handle исходника и финала, чужой DWG/два DWG/занято, смена документа при подтверждении, склад и перенос проёма, установка YAML и удаление только своей записи. | PASS, только имитация COM |
| Официальный Goose ACP 1.63.0 Linux x64 | Нативный бинарник из релиза с хешем `2f0a9b3a75d7fa6d537392171fe9952bc0e3781a750b3783fbe706a081bd9ff7`. Отдельный профиль и процесс MCP из распакованного ZIP, каталог с пробелами и кириллицей, 10 обнаруженных инструментов. `acad_status` и `acad_draw_demo` вернули `WINDOWS_REQUIRED`, ни одного DWG. Запуск модели не выполнялся. | PASS для STDIO/ACP; это не Desktop |
| GitHub Actions Windows | [windows-2022](https://github.com/Dach1980/DCH-ConstructDrawingAI/actions/runs/50617387995) и [windows-2025](https://github.com/Dach1980/DCH-ConstructDrawingAI/actions/runs/50617689584) завершились с failure до появления шагов. Не было лога выполнения тестов и нет данных о причине из журнала job. | BLOCKED, не считать Windows PASS |
| Изолированный облачный Wine 10.0 | Сервер совместимости не смог открыть локальный сокет (`wineserver: socket: Operation not permitted`). Код Windows из ZIP не стартовал в Wine. | BLOCKED, не считать Windows PASS |
| AutoCAD 2023 / оригинальный Windows Goose Desktop / фактическая Qwen | Рабочий ПК не меняли; доступного лицензированного AutoCAD и загруженной Qwen на стенде нет. Нет реальных скриншотов этих приложений, запуска COM, проверки контекста и сохранения/переоткрытия реального DWG. Протокол для рабочего ПК приложен. | Ожидает живой приёмки |

Фрагмент реального ACP-журнала:
```text
Official agent / initialize: {'name': 'goose', 'version': '1.63.0'}
acad_status → WINDOWS_REQUIRED: COM доступен только на Windows.
acad_draw_demo → WINDOWS_REQUIRED: COM доступен только на Windows.
ACP_STOCK_LINUX_PASS: discovery + two negative calls, zero DWG; no Desktop or inference.
```

Первая проверка в Windows: `05-Diagnostics.cmd` должен показать встроенный Python, `pywin32=IMPORTED`, фактический AutoCAD 24.2 или конкретную диагностику отказа, результаты двух GET-запросов к LM Studio. Если COM читается, но Goose не видит `acad_status`, проверьте наличие включённого STDIO-расширения в новом чате и появление вызова в интерфейсе. Если проверка связи не прошла, не переходите к рисованию.
