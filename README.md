# LM Agent 2.0 (фаза 1)

Запуск из исходников (Node.js 18+):
    npm install
    npm run dev        # режим разработки
    npm run build && npm start   # собранная версия
    npm run typecheck ; npm test
    npm run dist       # установщик NSIS (Windows)

В LM Studio: Developer → включите Local Server и загрузите модель с поддержкой tool use.
Чаты и настройки хранятся в папке userData приложения (чаты — по одному JSON-файлу на чат).
