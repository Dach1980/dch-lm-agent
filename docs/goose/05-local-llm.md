# LM Studio и локальная Qwen
Провайдер LM Studio в оригинальном Goose. Подключать только реально загруженную модель, по точному ID. Нативный Windows endpoint обычно 127.0.0.1:1234; адрес WSL bridge не переносить в Windows. Если требуется auth, использовать штатный механизм. Не включать облачный fallback для закрытых данных.

```powershell
(Invoke-RestMethod 'http://127.0.0.1:1234/v1/models').data | Select-Object id
(Invoke-RestMethod 'http://127.0.0.1:1234/api/v1/models').models | ConvertTo-Json -Depth 10
```
Вторая команда зависит от версии сервера; фиксировать context_length фактически загруженного instance и размер окна Goose. Не назначать произвольный огромный контекст без измерения RAM/VRAM.

[Исторический аудит №16](evidence/stock-context/README.md): 128000 vs 16384 воспроизведены на оригинальном бинарнике через GOOSE_CONTEXT_LIMIT; отправка предыдущих tool results доказана синтетическим HTTP backend, который сам требовал повторных вызовов. Прямая причинность живого цикла Qwen **не доказана**. [Сырые данные контекста](evidence/stock-context/context-evidence.json), [wire](evidence/stock-context/wire-evidence.json). Не править ядро и не подменять инструменты искусственными лимитами.
 
Контроль A/B: один чат, один read-only tool, тот же запрос и вход, одинаковая модель/версия, согласованный контекст; сохранить идентификаторы tool_calls, аргументы, tool response и количество повторов. При повторе записи остановить и независимо перечитать состояние. Убедиться, что после отказа LM Studio облачный маршрут не сработал, но не путать отсутствие ответа с полной сетевой изоляцией.

[LM Studio tool calling](https://lmstudio.ai/docs/developer/openai-compat/tools) · [сведения о моделях](https://lmstudio.ai/docs/developer/rest/list) · [Goose context management](https://github.com/aaif-goose/goose/blob/v1.63.0/documentation/docs/guides/sessions/smart-context-management.md).
