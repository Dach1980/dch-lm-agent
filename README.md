# DCH LM Agent 2.0 — исходная база

Запуск из исходников (Node.js 18+):
    npm install
    npm run dev        # режим разработки
    npm run build && npm start   # собранная версия
    npm run typecheck ; npm test
    npm run dist       # установщик NSIS (Windows)

В LM Studio: Developer → включите Local Server и загрузите модель с поддержкой tool use.
Чаты и настройки хранятся в папке userData приложения (чаты — по одному JSON-файлу на чат).

## Документация и продолжение работы

**[Центр аудита и восстановления контекста](docs/audit/README.md)** — обязательная точка входа для новых чатов проекта.

- [Комплексный аудит и целевая архитектура](docs/audit/2026-12-11_PROJECT_AUDIT.md)
- [План разработки](docs/ROADMAP.md)
- [Исследование open-source решений](docs/OPEN_SOURCE_RESEARCH.md)

Цель: локальный инженерный исследовательский агент Windows/WSL с LM Studio; итоговая приёмка на Bionic + Personal Expert AI. Функциональность ещё не завершена.
