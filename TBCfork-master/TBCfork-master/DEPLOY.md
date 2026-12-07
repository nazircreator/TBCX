# ГАЙД ПО РАЗВЁРТЫВАНИЮ TBC НА GITHUB

Этот гайд описывает пошаговый процесс: создание репозитория → загрузка проекта → настройка CI/CD → запуск на сервере.

---

## 1. СОЗДАНИЕ РЕПОЗИТОРИЯ

### 1.1. На GitHub

1. Открой [https://github.com/new](https://github.com/new)
2. **Repository name**: `TBC` (или любое другое)
3. **Visibility**: `Private` (важно — там будут токены и ключи)
4. **Initialize this repository with**: не ставь галочку (мы зальём сами)
5. Нажми **Create repository**

### 1.2. Инициализация git в проекте

```bash
# перейди в папку проекта
cd /home/sasebro/Программирование/TBC/TBCfork-master/TBCfork-master

# инициализация git
git init

# добавь все файлы
git add .

# первый коммит
git commit -m "init: TBC Telegram Bot Constructor"
```

### 1.3. Загрузка на GitHub

```bash
# подключи удалённый репозиторий (ссылку скопируй со страницы твоего репозитория)
git remote add origin https://github.com/<твой-логин>/TBC.git

# отправь ветку
git branch -M main
git push -u origin main
```

**Если GitHub запрашивает логин/пароль** — используй Personal Access Token:

1. GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens
2. Generate new token → дай права `repo`
3. Скопируй токен
4. При `git push` вместо пароля вставь этот токен

Или используй SSH:
```bash
# если нет SSH-ключа:
ssh-keygen -t ed25519 -C "твой-email@example.com"
cat ~/.ssh/id_ed25519.pub  # скопируй
# GitHub → Settings → SSH and GPG keys → New SSH key → вставь
```

---

## 2. НАСТРОЙКА CI/CD (GitHub Actions)

### 2.1. Файл CI уже существует

В проекте есть `.github/workflows/docker-image.yml`. Он собирает образы API и Frontend и пушит их в GitHub Container Registry (GHCR).

### 2.2. Убедись, что Actions включены

1. GitHub → Твой репозиторий → **Actions** (вкладка сверху)
2. Если видишь "Workflows" — всё ок

### 2.3. Как запустить вручную

1. GitHub → Твой репозиторий → **Actions**
2. Найди workflow "CI – Build & Push Docker Images"
3. **Run workflow** → зелёная кнопка
4. Через ~5-10 минут образы будут в `ghcr.io/<твой-логин>/tbc/api:latest` и `ghcr.io/<твой-логин>/tbc/frontend:latest`

---

## 3. РАЗВЁРТЫВАНИЕ НА СЕРВЕРЕ

### 3.1. Подготовка сервера

```bash
# требуется:
# - Ubuntu 22.04 / 24.04
# - Docker + Docker Compose
# - Git

sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io docker-compose git
sudo systemctl enable docker
sudo usermod -aG docker $USER
# ВЫЙДИ И ЗАЙДИ ЗАНОВО (или `newgrp docker`)
```

### 3.2. Клонирование репозитория

```bash
cd /opt
git clone https://github.com/<твой-логин>/TBC.git
cd TBC
```

### 3.3. Создание .env файла

```bash
nano .env
```

Скопируй и замени на свои данные:
```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=<твой-надёжный-пароль>
POSTGRES_DB=tbcdb
```

### 3.4. Запуск через deploy-compose

```bash
# используй конфиг из папки "развёртка"
cd развёртка
# подставь свои образы, если собирал через CI
# или используй локальные (если сервер тот же)
```

**Вариант A — из GitHub Container Registry (после CI):**

```bash
# войди в GHCR
docker login ghcr.io -u <твой-логин>
# (токен с правами packages:read)

# отредактируй docker-compose.deploy.yml
# поменяй ghcr.io/pivasya → ghcr.io/<твой-логин>

docker compose -f docker-compose.deploy.yml up -d
```

**Вариант B — локальная сборка (без CI):**

```bash
cd ..
docker compose up -d --build
```

### 3.5. Проверка

```bash
curl http://localhost:80        # должно вернуть HTML фронтенда
curl http://localhost:80/api/bots  # должно вернуть []
```

---

## 4. ПЕРВЫЙ ЗАПУСК БОТА

1. Открой в браузере: `http://<IP-сервера>`
2. Нажми **Создать**
3. Заполни:
   - **Имя бота**: любое
   - **Telegram-токен**: получи у [@BotFather](https://t.me/BotFather)
   - **Chat ID админа**: напиши [@getmyid_bot](https://t.me/getmyid_bot), скопируй число
4. Добавь узлы на канвас (хотя бы Старт → Текст → Меню)
5. Нажми **Сохранить и пересобрать**
6. Через 2-4 минуты бот запустится

**Панель статистики бота** будет доступна:
- Через прокси конструктора: `http://<IP>/bots/tbc-bot-1/`
- Напрямую по порту: `http://<IP>:9100/`

---

## 5. РЕКОМЕНДАЦИИ ПО БЕЗОПАСНОСТИ

**Перед продакшеном обязательно:**

1. **Закрой API паролем** — добавь в `nginx.conf` базовую аутентификацию для `/api/`
2. **HTTPS** — через Certbot (Let's Encrypt) или nginx-proxy-manager
3. **Убери порт 5433** из `docker-compose.yml:50` — БД нужна только внутри сети Docker
4. **Смени пароль БД** — используй генератор: `openssl rand -base64 16`
5. **Демо-токен в README** уже удалён? Если нет — сотри: `sed -i '/7892436869/d' README.md`
6. **Регулярно чисти образы**: `docker system prune -af`

---

## 6. СТРУКТУРА ПРОЕКТА (КЛЮЧЕВЫЕ ФАЙЛЫ)

| Файл | Назначение |
|------|-----------|
| `tbc/Program.cs` | Точка входа backend, DI, миграции при старте |
| `tbc/Controllers/*` | REST API |
| `tbc/Services/*` | Бизнес-логика, сборка докера |
| `tbc/Templates/Program.tpl` | Шаблон кода бота (Scriban) |
| `tbc/clientapp/src/` | React-фронтенд |
| `docker-compose.yml` | Локальный запуск |
| `развёртка/docker-compose.deploy.yml` | Продакшен-запуск |
| `.github/workflows/*` | CI/CD |

---

## 7. УСТРАНЕНИЕ НЕИСПРАВНОСТЕЙ

**"Docker API version too old"**:
```bash
# добавь в docker-compose.yml в секцию api.environment:
- DOCKER_API_VERSION=1.44
```

**"Контейнер с именем уже существует"**:
```bash
docker ps -a --filter "name=tbc_Api" --format "{{.Names}}"
docker rm tbc_Api
```

**"Нет прав на docker.sock"**:
```bash
# проверь группу:
ls -la /var/run/docker.sock
# если владелец root:docker — добавь пользователя:
sudo usermod -aG docker $USER
```

**"Бот падает с 401 Unauthorized"**:
Это значит, что Telegram-токен недействителен. Создай нового бота у @BotFather.

**"Панель не отвечает"**:
```bash
docker logs tbc-bot-<id>
# Панель запускается первой, должна быть строчка:
# Now listening on: http://0.0.0.0:8080
```