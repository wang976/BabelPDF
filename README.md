# BabelPDF

基于 [BabelDOC](https://github.com/funstory-ai/BabelDOC) 的在线 PDF 翻译站点。项目提供 PDF 上传、翻译供应商配置、任务进度跟踪和结果下载能力，适合用 Docker 部署成一个完整 Web 服务。

代码仓库：<https://github.com/wang976/BabelPDF>

Web 界面参考：<https://app.immersivetranslate.com/babel-doc/>

## 快速体验

1. 准备 PDF，或下载 <https://arxiv.org/abs/1706.03762> 的 PDF 版本。
2. 访问在线体验站点：<http://118.145.95.128/>

## 技术栈

- `apps/web`: Next.js 前端
- `apps/api`: FastAPI API 和 Celery Worker
- `BabelDOC`: PDF 翻译核心，作为 Git submodule 管理
- `PostgreSQL`: 用户、配置和任务历史数据
- `Redis`: Celery 队列和任务状态协作
- `Docker Compose`: 本地和服务器一体化部署

## 项目结构

```text
.
├── apps
│   ├── api          # FastAPI API、Celery worker、数据库模型和业务服务
│   └── web          # Next.js 页面、组件和前端 API client
├── BabelDOC         # Git submodule，后端翻译核心
├── infra           # Nginx、代理桥接等部署辅助文件
├── storage         # 运行时上传文件、输出文件和工作目录
└── docker-compose.yml
```

## 获取代码

首次 clone 时建议直接拉取 submodule：

```bash
git clone --recurse-submodules git@github.com:wang976/BabelPDF.git
cd BabelPDF
```

如果已经 clone 了主仓库，再初始化 `BabelDOC`：

```bash
git submodule update --init --recursive
```

检查 submodule 状态：

```bash
git submodule status
```

当前主仓库会固定 `BabelDOC` 到一个明确的 commit。这样部署和协作时不会因为上游更新导致翻译行为突然变化。

## 环境变量

复制示例文件：

```bash
cp .env.example .env
```

上线前至少修改这些值：

- `POSTGRES_PASSWORD`: 数据库密码
- `DATABASE_URL`: 与数据库密码保持一致
- `SECRET_KEY`: 用于登录会话签名，建议使用 32 字节以上随机字符串
- `ENCRYPTION_KEY`: 可选但推荐设置，用于供应商密钥加密
- `COOKIE_SECURE`: 使用 HTTPS 时设置为 `true`
- `ALLOWED_ORIGINS`: 前端访问域名，多个地址用英文逗号分隔
- `FILE_RETENTION_DAYS`: 上传源文件和翻译结果的保留天数，默认 `30`
- `DEBIAN_MIRROR` / `DEBIAN_SECURITY_MIRROR`: 后端镜像构建使用的 Debian 软件源，Compose 默认使用阿里云镜像
- `PYPI_INDEX_URL`: 后端镜像构建使用的 Python 包索引，Compose 默认使用阿里云镜像
- `PYPI_FILE_BASE_URL`: 后端锁文件中 Python 包文件地址的镜像前缀；应与 `PYPI_INDEX_URL` 属于同一镜像站
- `NPM_REGISTRY`: 前端镜像构建使用的 npm registry，Compose 默认使用 npmmirror

`.env`、上传文件和翻译结果不应提交到 Git。

## Docker 启动

构建并启动完整服务：

```bash
docker compose up -d --build
```

默认访问入口：

```text
http://localhost
```

常用运维命令：

```bash
docker compose logs -f api worker web
docker compose ps
docker compose down
```

自建服务镜像名：

- `babelpdf-api:latest`
- `babelpdf-web:latest`

API 与 Celery worker 共用 `babelpdf-api:latest`，避免重复保存同一套 BabelDOC 和 Python 依赖。

默认端口：

- `80`: Web 入口，Next.js 会把 `/api` 请求转发到后端
- `3000`: 容器内部 Next.js 服务
- `8000`: 容器内部 FastAPI 服务
- `5432`: 容器内部 PostgreSQL
- `6379`: 容器内部 Redis

如果采用当前默认部署方式，服务器安全组只需要放行 `80`。如果在外层增加 HTTPS 终止，再放行 `443`。

## 本地开发

前端：

```bash
npm install
npm run dev:web
```

后端依赖：

```bash
uv sync --project apps/api
```

启动 API：

```bash
uv run --project apps/api uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

启动 Worker：

```bash
uv run --project apps/api celery -A app.celery_app:celery_app worker --beat --loglevel=info --concurrency=1
```

本地运行后端时，需要确保 `DATABASE_URL`、`REDIS_URL`、`STORAGE_ROOT` 和 `BABELDOC_PATH` 指向本机可访问的服务和目录。例如：

```bash
DATABASE_URL=postgresql+psycopg://babeldoc:change-me@localhost:5432/babeldoc_web
REDIS_URL=redis://localhost:6379/0
STORAGE_ROOT=storage
BABELDOC_PATH=BabelDOC
FILE_RETENTION_DAYS=30
```

## 更新 BabelDOC

`BabelDOC` 是 submodule。更新到上游新版本后，需要在主仓库提交新的 submodule 指针：

```bash
git -C BabelDOC fetch origin
git -C BabelDOC checkout main
git -C BabelDOC pull --ff-only
git add BabelDOC
git commit -m "chore: update BabelDOC"
```

如果你需要修改 `BabelDOC` 源码，建议先 fork 上游仓库，把 submodule URL 改成自己的 fork，再在子仓库里提交变更。

```bash
git submodule set-url BabelDOC git@github.com:<your-name>/BabelDOC.git
git add .gitmodules
git commit -m "chore: use forked BabelDOC submodule"
```

## 上传到 GitHub

在 GitHub 创建一个空仓库后，添加远程并推送：

```bash
git remote add origin git@github.com:wang976/BabelPDF.git
git push -u origin main
```

别人拉取项目时使用：

```bash
git clone --recurse-submodules git@github.com:wang976/BabelPDF.git
```

## 贡献者

提交历史使用 GitHub 支持的 `Co-authored-by:` trailer 标记协作作者；Codex 协作提交使用 `Co-authored-by: Codex <noreply@openai.com>`。
