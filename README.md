# Сканирование документов

Сервис распознавания документов: веб-интерфейс, API, очередь задач, PostgreSQL и Redis. На сервере всё поднимается через Docker Compose.

## Состав

| Сервис | Контейнер | Порт на сервере по умолчанию | Зачем публикуется |
| --- | --- | --- | --- |
| `web` | nginx, внутри слушает `80` | `5173` | Сайт. Браузер ходит только сюда, `/api` проксируется на API внутри сети Compose |
| `api` | uvicorn на `8000` | `8000` | Прямой доступ к API. Для работы через сайт не обязателен |
| `postgres` | PostgreSQL на `5432` | `5433` | Доступ к базе с хоста. Приложению внутри Compose не нужен |
| `redis` | Redis на `6379` | `6379` | Доступ к Redis с хоста. Приложению внутри Compose не нужен |
| `worker` | Celery | не публикуется | Обработка документов |

Внутри сети Compose сервисы обращаются друг к другу по имени: `postgres:5432`, `redis:6379`, `api:8000`. Эти адреса заданы в `docker-compose.yml` и `frontend/nginx.conf` и не зависят от портов на хосте.

## Развёртывание

Нужны Docker и плагин Docker Compose.

```bash
git clone <url-репозитория> scan_documents
cd scan_documents
cp .env.example .env
```

В `.env` задайте то, что контейнеры не переопределяют:

- `OPENROUTER_API_KEY` — ключ OpenRouter
- `CHANDRA_BASE_URL` — адрес Chandra OCR, доступный **из контейнеров** `api` и `worker` (IP или DNS сервера, не `localhost` машины, если Chandra запущена на ней же)
- при необходимости `OPENROUTER_MODEL`, `CHANDRA_MODEL`, `CORS_ORIGINS`, `OCR_MAX_LONG_SIDE`

`DATABASE_URL`, `REDIS_URL` и `FILES_DIR` из `.env` внутри Compose перекрываются: база и Redis — сервисы `postgres` и `redis`, файлы — каталог `./data/files` на хосте.

Сборка и запуск:

```bash
docker compose up -d --build
```

Сайт: `http://<адрес-сервера>:5173`

Проверка API через nginx:

```bash
curl -sS http://127.0.0.1:5173/api/health
```

Обновление после изменений кода:

```bash
docker compose up -d --build
```

Остановка (том Postgres и `./data/files` сохраняются):

```bash
docker compose down
```

Логи: `docker compose logs -f api worker web`

## Смена портов

Меняется левая часть записи `ХОСТ:КОНТЕЙНЕР` в `docker-compose.yml`. Правую часть и конфиги приложения трогать не нужно: сайт по-прежнему проксирует `/api` на `api:8000`.

Пример: сайт на `8080`, прямой API на `18000`, Postgres и Redis снаружи не открывать.

```yaml
  postgres:
    # блок ports удалить

  redis:
    # блок ports удалить

  api:
    ports:
      - "18000:8000"

  web:
    ports:
      - "8080:80"
```

После правки достаточно пересоздать контейнеры, образ заново собирать не надо:

```bash
docker compose up -d
```

Сайт будет на `http://<адрес-сервера>:8080`, проверка — `curl -sS http://127.0.0.1:8080/api/health`.

Порт `80` на хосте тоже допустим: `"80:80"` у сервиса `web`. Он должен быть свободен и доступен процессу Docker.

Если на сервере уже заняты `5173`, `8000`, `5433` или `6379`, меняйте только левую часть соответствующей строки. Конфликт виден в выводе `docker compose up` (`port is already allocated`).

### Когда нужна пересборка

Правая часть — порт процесса внутри контейнера. Его имеет смысл менять только если нельзя оставить значения по умолчанию.

Порт API (сейчас `8000`):

1. `docker-compose.yml` — аргумент `--port` у `uvicorn` и правая часть `ports` сервиса `api`
2. `frontend/nginx.conf` — `proxy_pass http://api:8000/api/;`

Порт nginx (сейчас `80`):

1. `frontend/nginx.conf` — директива `listen`
2. `docker-compose.yml` — правая часть `ports` сервиса `web`

Порты Postgres или Redis внутри контейнера в этом проекте не перенастраиваются. Снаружи их достаточно сменить левой частью `ports` или убрать публикацию.

После правок `nginx.conf` пересоберите `web`:

```bash
docker compose up -d --build web
```
