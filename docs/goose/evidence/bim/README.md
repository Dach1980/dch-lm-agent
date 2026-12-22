# BIM: Archit, IfcOpenShell, Bonsai, Goose
Исторические источники: [№4 — PR 5](https://github.com/Dach1980/DCH-ConstructDrawingAI/pull/5), [№8 — PR 9](https://github.com/Dach1980/DCH-ConstructDrawingAI/pull/9) на коммите 79ed5f59ac0af3a124137b663379c855fcf03cfc. Синтетические IFC, не проект для строительства.

## 1. Лабораторные прямые испытания
[Полный отчёт №4](pilot/PILOT-STATUS.md) · [Archit↔IFC](pilot/ARCHIT-IFC-PROOF.md) · [IFC↔CIR](pilot/IFC-CIR-PROOF.md) · [MCP и Windows](pilot/MCP-AND-WINDOWS.md).
* Archit 0.7.0, IfcOpenShell 0.9.0.post1: восстановлены помещения/зоны, 11 в доме и 5 на складе, сравнение до/после; модель 36×60 м, 20 колонн и отдельный выход. Сохранены GUID и связи при переносе ворот. Фоновый Blender 4.2.18/Bonsai и нативные чертежи: три листа, экспликация 5 зон/1728 м². Скриншоты GUI в №4 на этом этапе не получены.
* Штатный IfcMCP из IfcOpenShell, 29 инструментов, в реальном Goose CLI 1.63 STDIO восемь операций; чтение 5 пространств и 20 колонн, создание и изменение отдельной модели, проверка после сохранения. [Журнал Goose](pilot/goose-native-evidence.log), [журнал MCP](pilot/ifcmcp-evidence.log). Не было LLM или Desktop. --no-execute выключает произвольный Python, но не является песочницей файлов.
* Причина совместимости пакетов и способ подготовки отдельного venv описаны в указанном отчёте. Для тиражирования нужен единый upstream build.

## 2. Реальное графическое испытание №8
Blender **5.1.2**, Bonsai **0.9.1-alpha261219** (в отличие от №4). В графическом сеансе Linux использован штатный IFC API, затем нативное Save As; модель переоткрыта. Это реально запущенное приложение и API-правка, не автоматическое проектирование Qwen и не имитация GUI.
| Критерий | Подтверждение |
|---|---|
| Склад | 36×60 м; пятно 2160 м²; 5 зон 1728 м², 432 м² незанято (не доказанная площадь проходов) |
| Ворота | X 27→33 м; Y 60 м; сохранены GUID, void и wall |
| Остальная структура | 4 стены, 3 проёма, 3 двери, 20 колонн, 5 пространств, одна этажная сущность |
| Независимый контроль | [JSON до/после](issue-8/results/warehouse/gui-geometry.json) и [лог](issue-8/logs/warehouse-gui-independent.log), [исходный IFC](issue-8/results/warehouse/warehouse-original.ifc), [сохранённый IFC](issue-8/results/warehouse/warehouse-gui-edited.ifc) |
| Чертежи | [план до](issue-8/results/warehouse/gui-plan-before.svg), [после](issue-8/results/warehouse/gui-plan-after.svg), [IFC-план](issue-8/results/warehouse/gui-ifc-plan.svg), [фасад](issue-8/results/warehouse/gui-ifc-facade.svg), [разрез](issue-8/results/warehouse/gui-ifc-section.svg), [экспликация](issue-8/results/warehouse/gui-rooms.csv) |

### Реальные скриншоты интерфейса
[Обзор и дерево IFC](issue-8/figures/bonsai-01-overview.jpg) · [ворота до](issue-8/figures/bonsai-02-before.jpg) · [выбор стены](issue-8/figures/bonsai-03-wall.jpg) · [пространство](issue-8/figures/bonsai-04-space.jpg) · [ворота после](issue-8/figures/bonsai-05-after.jpg) · [русский интерфейс](issue-8/figures/bonsai-06-russian.jpg) · [настройки](issue-8/figures/bonsai-07-settings.jpg). Источник: подлинные снимки X11 из автономного комплекта №8 (SHA256 d7f0554df012ecf5af04d234f036f8fd5527db732217f1796961f972399f7af7), не авторские рекламные кадры.
 
![Исходная сцена](issue-8/figures/bonsai-01-overview.jpg)
![Сохранённая сцена после правки](issue-8/figures/bonsai-05-after.jpg)

## 3. Границы и нерешённое
[Отчёт №8](issue-8/README.md) · [65 пунктов](issue-8/results/acceptance-65-08.json) · [источники](issue-8/results/references.md) · [ранее рассмотренные нормы](issue-8/results/russia.md) (исторический срез, не новая юридическая сверка).
DS2D — нет доступного веса/стенда; Floorplan-generation — исправление сбоя даёт частичные фрагменты, нет доказанной полной/изменённой топологии; Text2BIM — отсутствует лицензированный Vectorworks/Solibri; Archit — координаты операторские. Полноценная живая связка Goose Desktop + Qwen + IFC/GUI не подтверждена. [Программа повторной приёмки](issue-8/inputs/goose/Desktop-acceptance.md). Не утверждать нормативное соответствие, производительность ГИПа или готовность ПД/РД без самостоятельной проверки.
