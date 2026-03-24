# BabelDOC Web

基于 `BabelDOC` 的在线 PDF 翻译站点，包含：

- `apps/web`: Next.js 前端
- `apps/api`: FastAPI API + Celery Worker
- `postgres + redis`: 用户、历史任务、任务队列
- `nginx`: 单域名反向代理入口

## 启动

准备环境变量文件，字段参考根目录的 `.env.example`。

然后启动：

```bash
docker compose up --build
```

默认对外入口：

- `80`: Nginx 统一入口

容器内部服务：

- `3000`: Next.js
- `8000`: FastAPI
- `5432`: PostgreSQL
- `6379`: Redis

如果你采用当前默认部署方式，服务器安全组只需要放行 `80`。
如果你后续自己加 HTTPS 终止，还需要放行 `443`。

## 本地开发

前端：

```bash
npm install
npm --workspace apps/web run dev
```

后端：

```bash
uv sync --project apps/api
uv run --project apps/api uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Worker：

```bash
uv run --project apps/api celery -A app.celery_app:celery_app worker --loglevel=info --concurrency=1
```
