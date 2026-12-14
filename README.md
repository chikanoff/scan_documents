# Сканирование документов

Сервис распознавания документов: веб-интерфейс, API, очередь задач, PostgreSQL и Redis. На сервере всё поднимается через Docker Compose.

Локальный файл — `docker-compose.yml`: сайт на `5173`, API на `8000`, Postgres на `5433`, Redis на `6379`.

Прод на сервере, где уже запущен другой проект, — `docker-compose.prod.yml`. У того проекта nginx занимает порт `8080`. Этот стек публикует только сайт. Postgres, Redis и API остаются во внутренней сети Compose и с хоста не видны. Имя проекта `scan-documents`, поэтому контейнеры и том базы не пересекаются с соседним стеком.

Внутри сети сервисы обращаются друг к другу по имени: `postgres:5432`, `redis:6379`, `api:8000`. Nginx сайта (`frontend/nginx.conf`) проксирует `/api` на `api:8000`. Эти адреса не зависят от порта на хосте.

## Развёртывание на сервере

Нужны Docker и плагин Docker Compose. Каталог проекта — отдельный от уже работающего стека.

```bash
git clone <url-репозитория> scan_documents
cd scan_documents
cp .env.example .env
```

В `.env` задайте то, что контейнеры не переопределяют:

- `WEB_PORT` — порт сайта на хосте. По умолчанию `8081`, потому что `8080` занят другим проектом
- `OPENROUTER_API_KEY` — ключ OpenRouter
- `CHANDRA_BASE_URL` — адрес Chandra OCR, доступный **из контейнеров** `api` и `worker` (IP или DNS сервера, не `localhost` машины, если Chandra запущена на ней же)
- при необходимости `OPENROUTER_MODEL`, `CHANDRA_MODEL`, `CORS_ORIGINS`, `OCR_MAX_LONG_SIDE`

`DATABASE_URL`, `REDIS_URL` и `FILES_DIR` из `.env` внутри Compose перекрываются: база и Redis — сервисы `postgres` и `redis`, файлы — каталог `./data/files` на хосте.

Сборка и запуск:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Сайт: `http://<адрес-сервера>:8081`

Проверка API через nginx сайта:

```bash
curl -sS http://127.0.0.1:8081/api/health
```

Обновление после изменений кода:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Остановка (том Postgres и `./data/files` сохраняются):

```bash
docker compose -f docker-compose.prod.yml down
```

Логи: `docker compose -f docker-compose.prod.yml logs -f api worker web`

## Смена порта сайта

Достаточно поменять `WEB_PORT` в `.env` и пересоздать контейнеры. Образ заново собирать не нужно. Правую часть `8081:80` и `frontend/nginx.conf` не трогайте: nginx внутри контейнера по-прежнему слушает `80` и проксирует `/api` на `api:8000`.

```bash
docker compose -f docker-compose.prod.yml up -d
```

Если выбранный порт занят, `docker compose up` завершится с `port is already allocated`. Возьмите свободный, кроме `8080`.

Порт процесса внутри контейнера (правая часть и `listen` в nginx) менять не нужно, чтобы поставить сайт рядом с другим проектом.
