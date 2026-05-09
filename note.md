# 前端重新编译与重启流程

工作目录：

```bash
cd /home/wangb/developer/vibe_coding
```

本地先执行一次前端生产构建，确认 Next.js 构建、类型检查和页面生成都能通过：

```bash
npm run build:web
```

重建并重启 Docker 中的 `web` 服务：

```bash
DOCKER_BUILD_HTTP_PROXY= DOCKER_BUILD_HTTPS_PROXY= docker compose up -d --build --no-deps web
```

说明：

- 本次直接使用 `.env` 中的 Docker build 代理会导致 Web 镜像内 `npm ci` 报 `ECONNRESET`。
- 临时清空 `DOCKER_BUILD_HTTP_PROXY` 和 `DOCKER_BUILD_HTTPS_PROXY` 后，构建容器可直连 npm registry，Web 镜像可以正常完成 `npm ci` 和 `next build`。
- 使用 `--no-deps` 只重建并重启 `web` 服务，避免同时触发 `api` 等依赖服务重建。
- 不要用本地 `.next` 生成物覆盖 `apps/web/runtime-patch/`。当前 Docker Compose 会把 `runtime-patch` 挂载进容器，其中 API 代理目标是容器网络内可用的 `http://api:8000`；本地 `.env.local` 构建出的代理目标是 `http://127.0.0.1:8000`。

重启后检查容器状态：

```bash
docker compose ps web
```

查看最近日志：

```bash
docker compose logs --tail=80 web
```

检查页面 HTTP 响应：

```bash
curl -I http://127.0.0.1/
curl -I http://127.0.0.1/login
```

本次执行结果：

- `npm run build:web` 成功。
- `web` 镜像重建成功。
- `vibe_coding-web-1` 已重新创建并启动。
- `http://127.0.0.1/` 返回 `200 OK`。
- `http://127.0.0.1/login` 返回 `200 OK`。
