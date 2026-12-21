# Подключение GitHub и Appwrite (с телефона)

Всё делается в Safari. Приложение GitHub и Appwrite Cloud (cloud.appwrite.io) открываются как обычные сайты.

## 1. GitHub

1. На github.com создайте **пустой** репозиторий (без README), например `startup-life`.
2. Загрузите в него содержимое папки `startup-life` из архива так, чтобы `package.json` лежал в корне репозитория
   (а не в подпапке). С телефона проще всего попросить Claude отправить код в репозиторий.
3. **Settings → Pages → Source: GitHub Actions.**
4. После первого пуша в `main` запустится сборка (вкладка Actions). Сайт появится по адресу
   `https://<ваш-логин>.github.io/<репозиторий>/`.

## 2. Appwrite

1. Создайте проект. **Overview → Add platform → Web**, hostname: `<ваш-логин>.github.io`
   (иначе браузер заблокирует запросы к Appwrite).
2. Запишите **Project ID** и **API Endpoint** (Settings проекта).
3. **Functions → Create function → Connect Git repository**, выберите свой репозиторий, ветка `main`:
   - Root directory: `functions/ai-narrator`
   - Runtime: Node.js 22
   - Entrypoint: `src/main.js`
   - Build commands: пусто
4. **Settings функции → Execute access → добавьте роль `Any`** (позже, на этапе 7, заменим на вход пользователя).
5. **Settings функции → Variables:** `DEEPSEEK_API_KEY` = ваш ключ DeepSeek. Ключ вводится только здесь.
6. Запишите **Function ID**, дождитесь статуса деплоя Ready.

## 3. Связать игру и функцию

В GitHub: **Settings → Secrets and variables → Actions → вкладка Variables** создайте три переменные
(это публичные идентификаторы, не секреты):

| Имя | Значение |
| --- | --- |
| `VITE_APPWRITE_ENDPOINT` | например `https://fra.cloud.appwrite.io/v1` |
| `VITE_APPWRITE_PROJECT_ID` | Project ID |
| `VITE_AI_FUNCTION_ID` | Function ID |

Затем **Actions → Deploy to GitHub Pages → Run workflow**. В игре в разделе «Новости» появится «Тексты пишет ИИ».

## Задания от ИИ

Задания использует та же функция `ai-narrator` и тот же ключ `DEEPSEEK_API_KEY`, новых переменных не нужно. После пуша изменений в `functions/ai-narrator` Appwrite пересоберёт функцию сам (она подключена к репозиторию). Игра запрашивает новый набор раз в 24 часа реального времени, пока открыта вкладка. Пока сохранения хранятся в браузере, запускать генерацию по расписанию на сервере нельзя: она сработает при следующем входе в игру. После этапа 7 (сохранения в Appwrite) это можно перенести в Cron функции.

## Проверка и риски

- Без этих переменных игра работает на встроенных шаблонах событий.
- Пока доступ `Any`, функцией может воспользоваться кто угодно, кто знает её ID, и расходовать ваш баланс DeepSeek.
  Установите лимит расходов в кабинете DeepSeek. На этапе 7 ограничим доступ анонимными сессиями Appwrite.
- Ключ DeepSeek никогда не добавляйте в `.env` и в переменные `VITE_*`.
