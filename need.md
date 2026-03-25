我想开发一个在线pdf翻译网站,使用开源BabelDOC(已下载到当前文件夹下),网页展示参考 https://app.immersivetranslate.com/babel-doc/ , 从本地上传文件后, 网站中心部分转到select.png页面, 用户可以选择翻译服务.下面是一些细节说明:
1.该网站需要登录, 点击右上角个人中心可跳转个人中心页面
2.翻译服务可在用户中心配置相应api已经对应模型, 用户可以点击选择不同模型, 需要支持openai, gemini, kimi, deepseek, 千文, 豆包等主流ai服务商. 注意: 以后可能会支持更多的翻译服务商, 所以设计时要考虑扩展性。
3.翻译服务下方页面保持原网页展示的布局, 有
4.点击理解翻译后,会有上传文件进度 -> 正在创建任务进度 -> 正在排队进度 -> 解析页面进度 -> 正在解析段落进度 -> 解析公式进度 -> 正在翻译进度 -> 正在排版进度 -> 正在输出pdf. 最后的pdf展示页面如pdf.png所示, 用户可以下载仅译文pdf也可以下载双语pdf.
6.正如网站 https://app.immersivetranslate.com/babel-doc/ 所示, 在上传文件并翻译的下方有如history.png展示的历史记录页面, 用户可以查看之前翻译过的文件和对应的翻译结果。

若下载文件时出现连接超时问题,可为其添加临时代理(127.0.0.1:7890)

服务已经启动并验证通过。现在浏览器直接访问:
http://你的服务器公网IP/

管理命令还是这几条，在目录 /home/wangb/developer/vibe_coding 下执行:
docker compose ps
docker compose logs -f
docker compose down
docker compose up -d

# 在线 PDF 翻译站点实施方案

  ## Summary

  基于现有 BabelDOC Python 项目搭建一个单机可生产使用的 Web 服务，形态为：

  - 前端：Next.js，中文界面，参考 https://app.immersivetranslate.com/babel-doc/ 的首页、服务选择、历史记录、结果页布局，并使用仓库里的 select.png、history.pn
    g、pdf.png 作为视觉参考。
  - 后端：FastAPI 提供认证、用户中心、文件上传、任务管理、历史记录、结果下载接口。
  - 任务执行：Celery + Redis 负责长任务队列和并发执行；任务内部直接调用 BabelDOC 的 Python API，而不是 shell 包装。
  - 数据：PostgreSQL 存用户、服务商配置、翻译任务、任务事件、文件元数据。
  - 存储：本机磁盘持久化上传文件、输出 PDF、任务中间目录；数据库只存路径和元数据。
  - 部署：单域名反向代理，公网仅放行 80/443。3000/8000/6379/5432 仅服务器本机或内网访问，不需要对外放行。

  ## Key Changes

  ### 1. 应用结构

  建立一个 monorepo 结构，至少包含：

  - apps/web: Next.js 前端
  - apps/api: FastAPI 后端
  - infra/: Docker Compose、Nginx/Caddy 配置、环境变量模板
  - storage/: 上传文件、结果文件、本地持久化目录挂载点

  统一用 Docker Compose 启动以下服务：

  - web
  - api
  - worker
  - postgres
  - redis
  - nginx 或 caddy

  ### 2. 认证与用户中心

  按你已确认的方向实现“账号密码”体系：

  - 支持注册、登录、退出、获取当前用户信息
  - 使用 HttpOnly Cookie Session 或 JWT Cookie；这里默认选 HttpOnly JWT Cookie + refresh token
  - 个人中心页面包含：
      - 基本账户信息
      - 翻译服务商配置列表
      - 每个服务商的 api_key / base_url / model / enabled 配置
      - 默认服务商与默认模型选择
  - api_key 在数据库中加密存储，后端读取后解密再用于任务执行

  ### 3. 可扩展服务商抽象

  由于 BabelDOC 原生是 OpenAI-compatible 接口，这里统一设计 provider registry：

  - provider_key: openai | gemini | kimi | deepseek | qwen | doubao | custom
  - 每个 provider 定义：
      - 展示名
      - 默认 base_url
      - 模型拉取/输入策略
      - 是否允许自定义 base_url
      - 请求头附加策略
  - 第一版全部按 OpenAI-compatible 方式接入；Gemini 先按兼容网关/兼容入口处理，不做官方原生 SDK 直连
  - 后续新增服务商时，只需增加 provider metadata 和校验规则，不改任务主流程

  公共接口/类型变更需要明确为：

  - ProviderDefinition
  - UserProviderCredential
  - TranslationJob
  - TranslationJobEvent
  - DownloadArtifact

  ### 4. 上传、任务、进度与结果

  上传后进入“服务选择”页面，用户选择服务商和模型，再点击“理解翻译”。

  任务流设计：

  - 前端上传文件到后端，后端生成任务记录并保存原始 PDF
  - 任务提交到 Celery 队列
  - worker 调用 BabelDOC async/progress API，将原始 stage 映射到产品阶段文案
  - 前端通过 SSE 订阅任务进度；SSE 足够覆盖单向进度推送，复杂度低于 WebSocket

  产品阶段文案按下面映射输出：

  - 上传文件进度
  - 正在创建任务
  - 正在排队
  - 解析页面
  - 正在解析段落
  - 解析公式
  - 正在翻译
  - 正在排版
  - 正在输出 PDF

  实现上用 BabelDOC 原始 stage 做映射：

  - ILCreater + DetectScannedFile + LayoutParser + TableParser -> 解析页面
  - ParagraphFinder -> 正在解析段落
  - StylesAndFormulas + AutomaticTermExtractor -> 解析公式
  - ILTranslator -> 正在翻译
  - Typesetting + FontMapper -> 正在排版
  - PDFCreater + SUBSET_FONT_STAGE_NAME + SAVE_PDF_STAGE_NAME -> 正在输出 PDF

  结果页展示：

  - 原文件名、状态、开始/完成时间
  - 仅译文 PDF 下载
  - 双语 PDF 下载
  - 错误信息与重试入口
  - 若 BabelDOC 未产出某个版本，则按钮禁用并展示原因

  ### 5. 历史记录

  首页下方保留历史记录区域，按用户隔离：

  - 展示最近翻译任务列表
  - 字段包括：文件名、服务商、模型、创建时间、状态、结果入口
  - 支持分页和状态筛选
  - 点击进入任务详情/结果页
  - 失败任务可重试，重试会新建任务，不覆盖旧记录

  ### 6. BabelDOC 集成细节

  后端不通过 CLI 拼命令，而是直接调用 Python API：

  - 构造 OpenAI-compatible translator
  - 传入用户所选 model/base_url/api_key
  - 配置输出目录、工作目录、no_mono/no_dual 等参数，默认同时生成单语和双语 PDF
  - 将 TranslateResult.mono_pdf_path、TranslateResult.dual_pdf_path 持久化到任务记录
  - 对 BabelDOC 抛出的错误进行统一归类：
      - 用户配置错误
      - API 鉴权失败
      - 配额/限流
      - PDF 解析失败
      - 任务取消/系统错误

  ## Test Plan

  必须覆盖以下场景：

  - 用户注册、登录、退出、会话失效
  - 用户只能看到和下载自己的任务与文件
  - 用户配置不同 provider/model 后能成功提交任务
  - OpenAI-compatible provider 配置缺失、无效 key、无效 base_url 的报错
  - 上传 PDF 后进入服务选择页，再提交任务
  - 任务从排队到完成的完整 SSE 进度推送
  - BabelDOC 成功产出单语 PDF 和双语 PDF
  - BabelDOC 某一步失败后，任务状态正确落库，前端展示错误
  - 历史记录分页、筛选、详情跳转
  - 重试失败任务会创建新任务
  - worker 重启后，未完成任务状态恢复为失败或可重试，不出现悬挂中状态
  - 大文件上传限制与非 PDF 文件拦截
  - API key 加密存储与脱敏回显

  ## Assumptions

  - 这是单服务器部署，不做对象存储、CDN、K8s、多副本。
  - UI 默认中文，先不做多语言界面。
  - 登录方式为自助注册的账号密码登录。
  - 每个用户在个人中心维护自己的服务商密钥，不共享平台密钥。
  - 服务商第一版统一走 OpenAI-compatible 抽象，不做 Gemini 官方原生直连。
  - 默认只开放 80/443 公网端口；如果你没有现成反向代理，需要在安全组放行这两个端口。
  - 存储使用服务器本地磁盘；如果以后要迁移到 OSS/S3，需要把文件存储层抽象为 StorageAdapter。

提速:
• 可以，已经做了提速，并且已经部署到运行环境。

  - 单任务并发不再锁死在 1，现在运行态是 QPS=8、翻译线程=4、术语线程=2。apps/api/app/config.py apps/api/app/services/babeldoc_runner.py
  - BabelDOC 的模型、字体、翻译缓存改成了 Docker 持久卷，避免以后重启 api/worker 后又重新下载一轮资源。docker-compose.yml
  - worker 继续保持 solo 池，避免之前 95% 输出 PDF 时的子进程报错。

  我已经确认新运行态生效：task_mode=celery，translate_rate_limit_qps=8，translate_pool_max_workers=4，translate_term_pool_max_workers=2，并且把刚才导出的 333M
  BabelDOC 缓存回灌进了持久卷。你下一次翻译不会再经历模型/字体冷启动，而且正文翻译会并发执行，实际提速幅度取决于 DeepSeek 的响应和限流，但同类 PDF 通常会明显更
  快。