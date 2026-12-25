# 手动 AI 修复

代码级停用。budgetAuthorized 固定为 false，inspect 在调用任何 API 前退出，publish 同样拒绝执行。下述流程仅描述以后完成强制计费限额、持久配额和独立复审后的设计。普通 Web CI 成功、失败和 Fork PR 均不能触发模型。未启用 workflow_run 或 pull_request_target。引入新的触发器、目标、权限或文件需要独立安全审查。

## 运行条件

GitHub 要求 [workflow_dispatch 文件存在于默认分支](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)。仅有开发分支 PR 时无法运行。由维护者另行审查是否纳入受保护的默认分支。不得为测试修改 main。见 [授权指南](SECRETS_SETUP.md)。PR #2 增加只读 isolation Job，在固定的基础提交上验证容器，不连接模型。

1. 在 sunmaster1017/sunmaster-ressource 找到开放的同仓库 PR，来源必须为 dev/web-foundation。若 PR 已合并或分支不再有开放 PR，则停止。本版不处理其他来源。
2. 从 Actions → Web CI 复制失败运行 URL 中 runs 后的数字。只接受当前头提交的 push 或关联该 PR 的 pull_request，且 verify 的 Run npm run check 步骤失败。安装失败、取消和过期提交均拒绝。
3. 在 Actions → AI repair → Run workflow 选择 main 作为只读控制代码来源。填写 pr 和 run_id 两个数字。不得从候选分支执行控制代码。
4. 从 Summary 核对工作流、失败 Job 编号、步骤、错误类别。检查三个文件是否适合发送给模型，再批准 ai-repair。每轮独立申请环境。对照测试结果和源提交后决定是否批准 ai-repair-publish。
5. 审核草稿 PR 的 Files changed，核对基线、差异、测试覆盖、依赖和权限。手动复跑 npm ci、npx playwright install chromium、npm run check。确认没有数据外传、弱化断言或行为回退。GITHUB_TOKEN 创建的事件可能不会触发其他 CI，请勿把没有检查视为通过。禁止自动合并。

## 执行与边界

- inspect 只读查询 Actions、PR 和 Git。日志流超过 8 MB 拒绝，仅扫描末尾 64000 字符，输出固定类别或 TS 错误码。不给模型 PR 标题、评论、完整日志或环境信息。来源文件限定 src/main.tsx、src/style.css、tests/checklist.spec.ts，单文件 16000 字节以内。敏感模式命中停止。规则不能识别任意隐写或编码，审批前必须人工检查内容。
- model1/2 各在全新 GitHub 托管 Linux 运行器上执行一次 [Codex Action v1.16](https://github.com/openai/codex-action/tree/72a8252ca7bc8723ad872daa57b92783c378dc11)，CLI 与代理固定 0.180.0。无 checkout、无 npm 步骤，drop-sudo 加 :read-only 限制写入和直接联网。代理负责模型通信。提示禁止工具调用，提示本身不能保证禁用所有只读命令。输出为枚举诊断与精确替换 JSON，最多 5000 字节、3 个文件。模型无法直接写仓库。Action 及其运行依赖属于信任边界。
- verify1/2 在新运行器按 SHA 检出候选，检查干净状态和补丁前后 git diff。测试仅允许追加。固定摘要 Node 24 容器只接收 694c8ce 已审核的两份依赖清单，哈希不符时停止。联网安装期间不传源码、宿主目录、npm 配置或 Token。断开网络并确认连接数为零后才复制候选代码，以 node 用户运行检查。系统依赖安装仍需容器内 root 权限。仅测试返回失败时允许重试，第二轮不传首轮输出。策略拒绝、审批失败或超时停止。结果保存在 Actions Summary 和步骤状态，原始报告不上传。
- publish 仅在有效检查通过、独立环境批准后运行。基于受信任脚本从原始 SHA 重新计算同一补丁，复核最新头、比较文件列表，仅 POST 创建 ai-repair/ci-运行编号 和指向 dev/web-foundation 的草稿 PR。没有更新或强推已有引用、合并、部署操作。GitHub Token 本身不按分支隔离，必须使用仓库规则保护分支。检查与发布间仍存在并发变化窗口。
- 全局串行。拒绝重新运行同一 Actions 执行。按历史标题拦截重复 run，每 PR 至多两个 dispatch，每次最多两轮、每轮模型 6 分钟、验证 15 分钟。拒绝或取消也可能占名额。历史不完整或超过 100 条停止，删除或过期历史会削弱计数，不是永久账本。启用前确保审计保留，达到上限后改为人工处理。发布使用只创建引用作为最后一道防重复措施。

## 失败处理

按 Summary 查看 gate、模型、验证、发布结果。首轮脚本返回 retry=true 时代表验证失败，即使该 Job 正常结束。第二轮仍失败则不发布。安装或隔离失败时停止。查看受信任的步骤状态，在无密钥隔离环境中复现失败。若分支已创建而 PR 失败，先人工比对 SHA 和权限，不覆盖分支。遇到异常立即禁用入口并按授权指南撤权。当前没有真实带密钥的端到端验证记录。
