# Prosto Apps Catalog

Источник данных для импортируемого виджета магазина Prosto Apps. Магазин читает список из [widgets.json](https://prostodot.github.io/apps-catalog/widgets.json). Каждая запись открывает предпросмотр одной конфигурации виджетов. Сам магазин описан в [store.widgets.json](store.widgets.json).

## Опубликовать виджеты

Добавьте конфигурацию в `widgets/<id>.widgets.json` и её название и описание в `entries.json`. Проверьте конфигурацию командой `node ../apps-plugins/bin/prosto-manifest.mjs validate widgets/<id>.widgets.json` из корня каталога после сборки `apps-plugins`.

```sh
node --test
node scripts/build.mjs
```

Сборка создаёт `dist/widgets.json` со ссылками обмена и `dist/store.widgets.json` с конфигурацией магазина. GitHub Pages публикует эти файлы при обновлении `main`. Команда сборки печатает ссылку для импорта магазина. При изменении самого `store.widgets.json` обновите ссылку на странице Prosto Apps. При изменении списка записей магазин получает их при следующей загрузке коллекции.

Виджеты погоды используют данные Open-Meteo. [Условия использования](https://open-meteo.com/en/terms)
