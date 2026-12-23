# Навыки Goose и кандидаты DCH
Skill описывает *как* выполнить задачу; MCP выполняет операцию; рецепт задаёт *что* повторять. Навык не обучает Qwen. [Штатные Skills](https://github.com/aaif-goose/goose/blob/v1.63.0/documentation/docs/guides/context-engineering/using-skills.md).

| Проект | Разбор | Статус |
|---|---|---|
| [DCH — инженерная экспертиза](skills/dch-engineering-review/SKILL.md) | Проверка комплектности и согласованности ПД/РД, доказательные цитаты, неопределённость, без записи | PASS обнаружение и загрузка в Windows Goose, 3/3 учебных замечаний в паре с Recipe ([испытание](06-tests.md)); реальная ПД/РД не проверена |
| [AutoCAD-Skill](https://github.com/salahkhafaga1/AutoCAD-Skill) | MIT, методика уточнить → спланировать → выполнить → перечитать → проверить → исправить; проектная память, workflows, schemas, tool_contracts | Авторские mock-тесты и 33 инструмента; live AutoCAD у автора pending по изученному README; проект ориентирован на OpenCode и другой MCP. Не наш протестированный DCH MCP |
| [BIM Skills](https://github.com/chuongmep/bim-skills) | MIT, AutoCAD/Revit/Bonsai/IFC/BCF/IDS, QA/QC и таблицы; часть требует конкретных сервисов | изучены, не проверены |
| [Anthropic Skills](https://github.com/anthropics/skills) | PDF/DOCX/XLSX/PPTX; проверить LICENSE и зависимости каждого используемого навыка | кандидаты, не установлены |
| [Block Agent Skills](https://github.com/block/agent-skills) | библиотека навыков, Apache-2.0 | кандидаты |
| [CAD2BIM](https://github.com/alvin528/CAD2BIM) | промежуточный JSON и детерминированный IFC-экспорт; образец не подтверждает VLM | проверить лицензию, OCR и генерацию |
| [Architect](https://github.com/gaia-computer-technologies/architect) | MIT, инженерные workflows, спецификации, DXF/диаграммы; не доказана совместимость с AutoCAD 2023 | исследование |
| [Gridline](https://github.com/MakeItEzzz555/Gridline) | MIT (проверить отдельные компоненты), JSON→DXF, схемы, ведомости; нативная правка CAD не подтверждена | исследование |
| [skills.sh](https://skills.sh/) | каталог внешних навыков | перед установкой читать файлы и разрешения |

Не копировать сторонние навыки до лицензионной и технической проверки. Сравнить контракт AutoCAD-Skill с нашими 10 вызовами, не считать совместимость доказанной. Начать с собственной методики. Ни один сторонний кандидат не устанавливался в рамках этого аудита. 
