# Функции и настройки оригинального Goose Desktop
Срез 22.12.2026; база исходников — [v1.63.0](https://github.com/aaif-goose/goose/tree/v1.63.0), наличие некоторых настроек зависит от версии/платформы. [Полный иллюстрированно оформленный HTML-справочник](evidence/Goose-Desktop-DCH.html) содержит все ранее рассмотренные вкладки, параметры и ссылки, без конкретных характеристик рабочего ПК.

## Интерфейс
| Раздел | Применение |
|---|---|
| Новый чат, история, ветвление | отдельная задача и папка; история не отменяет файловые действия |
| Recipes | воспроизводимые задания с параметрами, инструкциями, расширениями |
| Skills | методика, инструкции и вспомогательные файлы по запросу |
| Apps | локальные HTML-утилиты, проверенные калькуляторы/таблицы |
| Scheduler | запуск проверенного рецепта; не планировать изменения DWG/публикаций без согласия |
| Extensions | штатные и внешние инструменты MCP |
| Settings | провайдер, интерфейс, агент, инструменты, права, конфигурация |

## Основные вкладки
* Models: LM Studio, точный ID фактически загруженной модели. Local Inference, если доступна, — отдельный runtime; не запускать одновременно без измерения ресурсов. Context size, max output, sampling, cache/batch/offload, template и tool calling менять по одному, после базового опыта.
* Chat: Manual Approval для учебных копий и записи; Smart Approval после проверки; видимость thinking — Collapsed, Detailed при диагностике. Project Hints — короткие правила каталога. Голос и внешняя классификация — до проверки локальности выключить.
* Agent: штатный цикл и сжатие контекста; Max turns не считать устранением повторов. External Backend ACP не путать с LM Studio. Slash commands и subrecipes — после проверки.
* Prompts, Keyboard, Auth, App: пользовательский язык, тема, подсказки, горячие клавиши и уведомления. Учётные данные не хранить в рецепте. Не обновляться до контрольной приёмки. Не считать cost tracking измерением экономии.
* Папки Windows по умолчанию: %APPDATA%\\Block\\goose\\config\\config.yaml; data\\sessions, logs, apps; %USERPROFILE%\\.agents\\skills; .goosehints и .agents\\skills в проекте. Сессионные базы и журналы могут содержать конфиденциальные данные.

[SettingsView](https://github.com/aaif-goose/goose/blob/v1.63.0/ui/desktop/src/components/settings/SettingsView.tsx) · [конфигурация](https://goose-docs.ai/docs/guides/config-files/) · [разрешения](https://goose-docs.ai/docs/guides/managing-tools/tool-permissions/) · [история](https://goose-docs.ai/docs/guides/sessions/session-management/).
