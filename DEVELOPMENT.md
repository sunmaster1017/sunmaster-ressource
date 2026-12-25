# 本地开发

推荐 Node.js 24 LTS 和 npm 11。在仓库根目录执行 `npm ci`，然后执行 `npx playwright install chromium`。已有 Edge 的 Windows 环境可跳过浏览器下载，在 PowerShell 设置 `$env:PW_CHANNEL='msedge'`。

本机若找不到 npm，当前工作区在仓库旁提供了 npm 11.6.2。在仓库根目录的 PowerShell 会话执行以下命令即可使用。

```powershell
$env:Path="$(Resolve-Path ..\npm-local);$env:Path"
$env:PW_CHANNEL='msedge'
npm.cmd run check
```

## 文件和命令

- index.html、src/main.tsx、src/style.css 实现提交前清单。勾选状态只保留到刷新页面。
- vite.config.ts 启用 React 插件。`npm run dev` 启动开发服务。`npm run build` 输出 dist，`npm run preview` 预览构建。
- tsconfig.json 对应用、测试及 TS 配置启用严格检查。`npm run typecheck` 不生成文件。
- eslint.config.js 配置 TypeScript 和 React Hooks 规则。`npm run lint` 要求零警告。
- playwright.config.ts 在本机 43179 端口预览生产构建。单独测试前先运行 `npm run build`。`npm test` 运行 tests/ 下的交互测试，失败时在 test-results 下保留追踪文件。
- package.json 定义脚本和依赖，package-lock.json 锁定安装版本。`npm run check` 依次检查类型、代码规范、生产构建和浏览器交互，遇错停止。

## AI 辅助开发

在独立分支的仓库根目录启动 Codex，给出需求和可观察的验收条件。Codex 按 AGENTS.md 阅读代码、补测试、修改实现并循环运行检查。可用任务示例为“让清单刷新后保留勾选状态，增加刷新和重置测试，修复失败项并报告最终检查结果”。

.github/workflows/ci.yml 在推送、PR 和手动触发时使用 Ubuntu、Node 24 和 Chromium 重新验证。CI 仅读取代码，不调用模型、不提交修复。npm run check 现在先执行 npm run test:repair，再执行原有检查。只分享脱敏后的错误类别。

独立的手动流程见 [AI_REPAIR.md](AI_REPAIR.md)，启用及撤销见 [SECRETS_SETUP.md](SECRETS_SETUP.md)。repair/policy.mjs 定义校验和报告，driver.mjs 调用 GitHub API，check.sh 在 Linux Docker 中验证候选代码，policy.test.mjs 使用模拟输入。静态检查使用 actionlint 和 bash -n repair/check.sh。不要在包含凭据的本地环境模拟真实模型或发布步骤。
