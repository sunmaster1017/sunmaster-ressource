# 授权清单

默认关闭。不要把密钥发送到聊天、写入文件、命令行、报告或仓库级 Secrets。此修改不读取或修改任何现有 Secret。

1. 在 Settings → Environments 建立 ai-repair 和 ai-repair-publish。两个环境均仅允许受保护的 main 分支，禁止标签，要求独立审核人、防止自我审批和管理员绕过。保护控制脚本、工作流及分支规则，限制可写人员。若套餐不支持必要保护，保持关闭。
2. 只在 ai-repair 的 Environment secrets 添加 OPENAI_API_KEY，使用专用 OpenAI 项目的受限服务账号，授权必要的模型和 Responses API 调用。发布环境不得放置任何模型密钥。禁止启用 Actions 调试日志。不要配置自定义 PAT。
3. GITHUB_TOKEN 由 GitHub 临时签发。默认权限为空。inspect 读取 contents、actions、pull-requests，模型和验证仅读 contents，report 无权限，publish 读取 actions、写 contents 和 pull-requests。Settings → Actions → General 必须允许 Actions 创建 PR。保持默认令牌只读，不向 Fork 提供秘密或写权限。不允许工作流绕过分支保护。
4. 固定模型 gpt-5-mini、低推理强度、输入大小、时间和次数限制无法保证精确金额。项目预算通知不能作为硬限额。必须由维护者先验证独立计费限额或强制配额、模型访问和审计留存。没有可执行的费用上限时不得启用。工作流无法自行证明外部审批或计费保护已正确设置。
5. 先在隔离演练仓库以合成数据验证固定版本、代理、Docker、审批和日志脱敏。演练仓库需独立审查调整仓库白名单，不要在生产放宽校验。用拒绝审批验证模型不会启动，之后查看模型请求状态和用量，不显示密钥。验证无密钥测试、草稿 PR 和超限拒绝。仅所有控制通过后，在 Settings → Secrets and variables → Actions → Variables 设置非密钥变量 AI_REPAIR_ENABLED 为 true。未设置时不会处理。
6. 撤权时将变量改为 false，禁用工作流、取消在途运行和待审部署，撤销 OpenAI 项目密钥并核查用量。轮换时先停用入口，在环境界面替换专用密钥，验证新配置并吊销旧密钥。若怀疑泄露立即先吊销，限制日志和产物访问并启动事件响应。不要通过输出 Secret 确认其值。

参考 [GitHub 环境保护](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)、[官方 Action 参数](https://github.com/openai/codex-action/blob/72a8252ca7bc8723ad872daa57b92783c378dc11/action.yml) 与 [OpenAI 项目管理](https://help.openai.com/en/articles/9186755-managing-your-work-in-the-api-platform-with-projects)。
