<!-- RDFZ lesson integration -->
# 子域名接入说明

## 运行与能力

本项目为 Next.js 16 服务，package.json 的 build 脚本执行 next build --webpack。保留既有 Next CLI 服务启动配方与全部依赖、锁文件。应用运行在独立子域名根路径 /，现有根路径导航及 Next 资源路径适用，不增加 /lesson-app 前缀。

使用子域名契约，useRuntime=false，不引入 rdfz-runtime/server.cjs。部署配方、capabilities 和 learningDefinition 仅由平台 Opus 目录保存，不得写入用户仓库。本仓库只保存业务代码与开发说明。

当前能力为学生登录加纯交互展示，无提交、持久化或成绩业务，resultsKind 为 none，不创建 learningDefinition。

## 教师入口

本课件没有自定义教师后台或学习结果记录。普通页面 /lesson/<id> 不注入 context.teacher；将来若增加教师结果业务，平台教师入口须走 /lesson/<id>/results，并由服务端校验可信身份。当前子域名服务不使用 context.teacher，而应按逐请求 x-rdfz-user-role 为 teacher 或 author 授权；不得仅凭前端按钮、查询参数或用户提供的身份授权。

## 学生登录和身份边界

全站 StudentIdentity 组件提供显式“学生登录”按钮，仅点击时向 window.parent 发送 { type: 'rdfz:lesson-identity' }。首次访问、会话查询失败及关闭登录框均不自动弹登录框，不阻止实验使用。

组件监听来自 window.parent 的 rdfz:lesson-identity-changed 消息并重新请求 /api/platform-session；窗口重新获得焦点时也刷新身份。消息只触发查询，不直接采信消息中的身份。

GET / 和 GET /api/platform-session 均允许匿名访问。身份接口使用 NextRequest 的逐请求可信头并禁止缓存，不使用邮箱、学号白名单、旧 JWT 或前端 userId。

平台头包括 x-rdfz-user-role（anonymous、guest、student、teacher、author）、x-rdfz-mode（standalone、class、shared），以及已登录时的 x-rdfz-user-id、x-rdfz-user-name、x-rdfz-user-kind、x-rdfz-student-number、x-rdfz-user-group、x-rdfz-school-id、x-rdfz-class-id、x-rdfz-class-name。姓名与班级名使用 decodeURIComponent 解码并处理非法编码。当前仅向前端返回展示所需的身份摘要，不暴露学号、班级或学校信息。

无角色头时回退到本地开发模式；未知角色按匿名处理。本地开发模式不等于平台登录。生产服务必须置于会清理客户端伪造身份头并注入可信头的平台代理之后，不能把直连服务的同名头视为可信凭证。

当前实验参数仅存于组件内存，不自动保存，不提交平台记录。匿名状态与登录身份之间不迁移、不自动认领数据。未来如需本地草稿和服务端记录，必须分开保存并明确展示边界，写操作必须拒绝匿名用户。

## 数据与任务

未来持久化数据统一写入 process.env.DATA_DIR || './data'，平台已按班隔离 /data/app；不得另用源码目录、固定绝对路径或浏览器传入的 userId 决定所有者。异步任务创建时固定作用域、所有者与访客类型；读取结果时重新鉴权。当前没有写操作，也不新增数据文件。

本服务不使用静态托管学习接口 /_learning/state 或 /_learning/complete；当前不存在要映射的学习字段。

## 平台模型与并发

当前没有模型业务，requestedCapabilities 未启用 platformAi，因此页面不调用模型，也不要求 AI 环境变量。

保留未来服务端封装 server/platform-ai.mjs：在经鉴权的服务端请求处理函数中显式导入 chatCompletion，传入 { messages, maxTokens, timeoutMs, signal }，读取返回的 content。不得从客户端组件导入或向浏览器发送密钥。该文件当前没有业务调用方。

若以后启用平台 AI，优先使用平台注入的 OPENAI_BASE_URL 和 OPENAI_API_KEY；封装要求另行设置代理支持的 OPENAI_MODEL，不预设供应商模型。其他供应商接入同样优先读取对应的 <PROVIDER>_BASE_URL 与 <PROVIDER>_API_KEY。当前封装在未配置时明确报错，不静默直连外部供应商。子域名模式不使用旧版 runtimeServices。

任何并发写锁只包裹短暂本地文件读写，模型调用、身份查询及其他耗时网络请求必须在锁外执行。没有请求上下文时不得启动需要平台身份的定时模型任务。

## 验证

候选未修改依赖与锁文件。当前适配环境为只读，未实际执行构建或冷启动；需由平台隔离环境执行既有 build 并验证首页、Next 静态资源、匿名身份接口与登录刷新。还应验证匿名关闭登录框后所有实验仍可交互，以及 student、guest、teacher、author 与缺失角色头时的身份展示。
