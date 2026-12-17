# DCH-CONNECT-02-DELIVERY · Повтор после сбоя доставки

~~~dch-connect
{"version":1,"id":"DCH-CONNECT-02-DELIVERY","operation":"source-review","revision":"bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9","mode":"report","sources":[{"path":"src/main/index.ts","start":562,"end":603},{"path":"src/main/switch.ts","start":62,"end":79},{"path":"src/main/switch-connect.ts","start":90,"end":97}],"criterion":"Найди, где в коде блокируется повторная отправка Goose после сбоя доставки уже сохранённого отчёта. Различи резерв перед отправкой, локальную запись и отдельную подтверждаемую доставку. Укажи точные строки для каждого вывода. Не проводи испытания и не называй чтение исходников испытанием."}
~~~

Контроль для принятия (только чтение исходников):
- [Резерв до отправки и запрет повтора](https://github.com/Dach1980/dch-lm-agent/blob/bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9/src/main/switch.ts#L67-L79).
- [Подтверждаемая доставка из сохранённого отчёта и блокировка повторного запуска](https://github.com/Dach1980/dch-lm-agent/blob/bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9/src/main/index.ts#L562-L567), [сохранение до доставки](https://github.com/Dach1980/dch-lm-agent/blob/bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9/src/main/index.ts#L596-L602).
- [Неоднозначная доставка: проверка записи вместо вызова модели](https://github.com/Dach1980/dch-lm-agent/blob/bcc9dd84b05ff45fe315ae9d23c43fbbea1e6be9/src/main/switch-connect.ts#L90-L97). Эти ссылки сами по себе не подтверждают запуск Goose или испытание сбоя.
