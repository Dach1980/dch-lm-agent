# Готовые BIM-инструменты и воспроизведение

| Решение | Основание и выбор |
|---|---|
| [IfcMCP в IfcOpenShell](https://github.com/IfcOpenShell/IfcOpenShell/tree/fb3539409ce42573823cdbbb5df9ebed48c01b8f/src/ifcmcp) | LGPL-3.0-or-later, Python 3.11+, STDIO. Прочитано и практически проверено; загрузка, запросы, новая модель, правка свойств и сохранение. Не открывает автоматически окно Bonsai в проверенном варианте. API команд достаточно для нескольких проверенных действий. |
| [Show2Instruct Bonsai MCP](https://github.com/Show2Instruct/bonsai-mcp) | Отдельный мост STDIO → localhost → Blender/Bonsai, заявлены обновление сцены и чтение элементов. Сильнее для GUI; произвольные команды и код означают больший риск. Только анализ исходников; ревизию, условия лицензии и сетевые зависимости надо зафиксировать перед включением. Предыдущий [ifc-bonsai-mcp](https://github.com/Show2Instruct/ifc-bonsai-mcp) не выбран для развёртывания. |
| [Blender MCP](https://github.com/ahujasid/blender-mcp) | MIT; ориентирован на общую сцену, не заменяет граф IFC. Выполнение bpy и необязательные онлайн-интеграции не нужны для проверки IFC; запуск не выполнялся. |
| [OpenAEC: Bonsai IFC validator Skill](https://github.com/OpenAEC-Foundation/Computational-Design-Day-Delft-March-2026/tree/main/.claude/skills/bonsai/agents/bonsai-agents-ifc-validator) | Методика проверки IFC изучена как исходный материал. Совместимость упаковки с Goose, лицензия материалов и выполнение не подтверждены; не загружать весь набор в рабочий профиль. Не заменяет СПДС. |

## Воспроизведение проверенного прямого пути

Декомпрессировать [объекты](https://github.com/Dach1980/DCH-ConstructDrawingAI/blob/79ed5f59ac0af3a124137b663379c855fcf03cfc/docs/research/bonsai-pilot/models/exchange-fixtures.tar.gz) в пустой каталог. Для вычислений использовать IfcOpenShell 0.9.0.post1, Shapely 2.2.0, исходный Archit 0.7.0 на e291337 из [протокола обмена](https://github.com/Dach1980/DCH-ConstructDrawingAI/blob/79ed5f59ac0af3a124137b663379c855fcf03cfc/docs/research/bonsai-pilot/ARCHIT-IFC-PROOF.md). Первые два теста читают базовый архив #2, а не исправленный.

```sh
python docs/research/bonsai-pilot/warehouse_probe.py /path/to/models /path/to/results
python -m ifcopenshell.draw --auto-elevation --auto-section --no-cells --no-arrange-spaces --scale 0.005 /path/to/models/warehouse-changed.ifc /path/to/results/ifc-views.svg
```

Для STDIO нужен **отдельный** venv. На дату прогона имя из документации `ifcmcp[mcp]` не разрешилось; metadata исходников указывает `ifcopenshell-mcp`. Собраны `src/ifc5d`, `src/ifcedit`, `src/ifcquery`, `src/ifcmcp[mcp]` из одного SHA. Установка поверх одного PyPI wheel 0.9.0.post1 не работает без Python-модулей из того же SHA: первоначально отсутствовал `ifcopenshell.util.structural`. Для лабораторной проверки в **изолированном** venv наложен только каталог Python API `src/ifcopenshell-python/ifcopenshell` этого SHA поверх wheel; бинарное расширение осталось от wheel. Это совместимость только ограниченного прогона; для тиражирования использовать единый согласованный upstream build.

```sh
python docs/research/bonsai-pilot/ifcmcp_probe.py /path/to/models/warehouse-original.ifc
```

В Goose Desktop использовать стандартное расширение STDIO в одноразовом профиле: команда — абсолютный путь к Python venv; аргументы `-m ifcmcp --no-execute`; рабочая область — каталог с копиями синтетических данных. Для допуска к живому испытанию нужен изолированный OS-пользователь/VM, иначе этот профиль только разделяет настройки: `--no-execute` выключает произвольный Python, но не ограничивает доступные процессу файлы и не запрещает перезапись через `ifc_save`. Не использовать на рабочих папках и не вводить токены. Использовать режим подтверждения каждого изменения. Запрет внешнего трафика проверять внешней сетевой политикой стенда, localhost оставить разрешённым. Базовую работу через прямой STDIO это исследование подтверждает, интерфейс Goose с Qwen пока нет.

В LM Studio включить локальный сервер и загрузить Qwen с поддержкой tools; в Goose выбрать LM Studio и ровно этот идентификатор модели. Записать идентификатор, контекст и время, зафиксировать вызовы. Сначала «Открой копию warehouse-original.ifc, перечисли зоны и колонны». Затем в новом чате дать обе формулировки из задания №4, проверить IFC и артефакты отдельно, сохранить только новую копию, доказать отказ при выключенном LM Studio и повторить в чистом проекте. Если модель не умеет вызывать инструменты, результат считается BLOCKED (не заменять ответ имитацией).

## Bonsai

В изолированном профиле Blender 4.2.18 установить подписанный хешем ZIP официального [Bonsai 0.9.0.post1](https://extensions.blender.org/add-ons/bonsai/), не включать онлайн-доступ в запуске. Windows workflow и скрипт фиксируют дистрибутивы и пытаются получить реальные снимки. Прямой Linux `blender -b --offline-mode --python-exit-code 9 --python gui/bonsai-headless.py -- /path/to/models` успешно импортировал четыре модели. Флаг офлайн в Blender не заменяет сетевой аудит процесса. 

### Дополнительная проверка оригинальным Goose CLI

Оригинальный [Goose v1.63.0](https://github.com/aaif-goose/goose/releases/tag/v1.63.0), Linux x64, архив SHA-256 `0d05907fc27413e74c9b1cde6d53a3756aeffac6f2ceca17eb161e7030a4ea6e`. Штатный `mcp-probe` открыл реальный сеанс, обнаружил 29 инструментов, прочитал 5 помещений и 20 колонн, записал новую сущность и изменил её. Сгенерированный IFC прочитан после выхода Goose. LLM и графическое окно в этой проверке не использовались.

```sh
python docs/research/bonsai-pilot/goose_ifcmcp_probe.py /path/to/goose /path/to/ifcmcp-venv/bin/python /path/to/models/warehouse-original.ifc
```
