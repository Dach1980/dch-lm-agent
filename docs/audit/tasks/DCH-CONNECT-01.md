# DCH-CONNECT-01 · проверка сохранения шага
Использовать существующую очередь Switch, профиль с локальной LM Studio. Никаких записей, кроме штатного резерва и отдельно подтверждённой публикации ответа. Прочитайте задание, подтвердите только перечисленный фрагмент, затем проверьте ответ. Результат без реального локального Goose остаётся PARTIAL.

~~~dch-connect
{"version":1,"id":"DCH-CONNECT-01","operation":"source-review","revision":"c4d4f0b52b062c1f64308ae18189fbd22a6ad593","mode":"report","sources":[{"path":"src/main/mission.ts","start":109,"end":147}],"criterion":"Найди сокращение подписи шага в уведомлении и место сохранения полного плана. Не запускай тесты; для каждого вывода процитируй точные строки. Полный текст шага и подпись не одно и то же."}
~~~

Ожидаемые ссылки: [сокращение подписи](https://github.com/Dach1980/dch-lm-agent/blob/c4d4f0b52b062c1f64308ae18189fbd22a6ad593/src/main/mission.ts#L111) и [запись плана](https://github.com/Dach1980/dch-lm-agent/blob/c4d4f0b52b062c1f64308ae18189fbd22a6ad593/src/main/mission.ts#L136-L142). Дополнительная ссылка на [полный payload](https://github.com/Dach1980/dch-lm-agent/blob/c4d4f0b52b062c1f64308ae18189fbd22a6ad593/src/main/mission.ts#L120).
