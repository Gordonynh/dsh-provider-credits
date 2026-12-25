# dsh-provider-credits

[English](README.md) | 简体中文

在 DeepSeek Harness（DSH）中显示已配置模型供应商的剩余额度，适用于 Windows、macOS 和 Linux。

本项目是非官方插件，与 DeepSeek 无隶属关系，亦未获其认可。

![余额面板](docs/images/panel-zh.png)

侧边栏收起时，余额显示在输入框旁。

![输入框旁的余额](docs/images/composer-zh.png)

## 支持的接口

插件读取 DSH 中已有的供应商和密钥，通常无需设置。对每个供应商，插件按下表顺序尝试，并采用第一个有效的格式。

| 格式 | 请求 | 显示内容 |
|---|---|---|
| DeepSeek | `GET /user/balance` | 余额，按币种分别显示 |
| OpenRouter | `GET /api/v1/key` | 该密钥的剩余额度、累计已用、上限 |
| One API / New API | `GET /v1/dashboard/billing/subscription` 与 `/usage` | 剩余额度、累计已用、上限 |
| 自定义 | 自行填写路径 | 剩余额度、已用额度、上限和重置时间，字段自行指定 |

- 供应商须在 DSH 中配有 API 密钥和 API 地址。支持内置的 DeepSeek API 供应商，不支持以 DeepSeek 账号登录的方式。
- One API 与 New API 站点不说明数值的单位是美元、人民币还是 token，因此不显示货币符号。
- 没有上述接口的供应商不显示。

## 系统要求

- DSH 0.2.0-rc.2 及以上、0.4.0 以下。已在 0.2.0-rc.2 和 0.3.0-rc.4 上测试。
- Git。DSH 从 GitHub 安装插件时需要使用。
- 使用命令行安装时，PATH 中须有 [pnpm](https://pnpm.io)。桌面应用已自带。

## 安装

### 在 DSH 中安装

1. 在侧边栏选择「插件」，再选择「添加插件」。
2. 填入 `https://github.com/Gordonynh/dsh-provider-credits`，选择「安装」。
3. 选择「立即启用」。如提示下次启动后加载，请重新启动 DSH。

### 使用命令行安装

Windows、macOS 和 Linux 的命令相同。该命令适用于浏览器中的 DSH（`dsh web`）；桌面应用请按上一节在 DSH 中安装。

```sh
dsh plugin --profile web add https://github.com/Gordonynh/dsh-provider-credits
```

如果 PATH 中没有 `dsh`，请以 `npx @deepseek-ai/dsh` 代替。

## 使用

- 按钮显示当前所选模型的供应商余额。选择按钮可查看全部供应商并手动刷新。
- 每轮对话结束后及每 5 分钟自动刷新。
- 输入 `/balance` 可在对话中显示余额，结果不会发送给模型。在没有消息的会话中，改为打开余额面板。
- 键盘操作：按 Tab 移至按钮，按 Enter 打开，按 Tab 移至「刷新」，按 Esc 关闭。

## 设置

打开「插件 → 余额」，可修改刷新间隔、显示位置以及各供应商的接口格式，包括「自定义接口」和「不显示」。

![设置](docs/images/settings-zh.png)

设置保存在 DSH 配置目录的 `cordis.patch.yml` 中。桌面应用请将 `web` 换为 `desktop`。

| 系统 | 文件 |
|---|---|
| Windows | `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml` |
| macOS、Linux | `~/.dsh/profiles/web/cordis.patch.yml` |

如果设置了环境变量 `DSH_HOME`，则以其代替 `.dsh` 目录。文件中的写法如下：

```yaml
- id: provider-credits
  config:
    refreshMinutes: 5        # 1 至 1440
    placement: auto          # auto、sidebar、composer 或 both
    providers:
      example:               # DSH 中的供应商 ID
        format: custom       # auto、deepseek、openrouter、one-api、custom 或 off
        path: /account/quota
        header: Authorization
        prefix: Bearer       # 留空则只发送密钥
        remaining: quota.left
        limit: quota.total
        used: quota.used
        period: month        # 已用额度的统计范围：month（本月）或 total（累计）
        currency: USD        # 币种代码或 JSON 路径
        resetsAt: quota.reset
        divisor: 100         # 数值以分为单位时填 100
```

JSON 路径由外到内依次写出字段名，以点分隔；列表项使用数字，例如 `items.0.amount`。

## 隐私与安全

- 密钥只发送至该供应商自身 API 地址的同一来源。除本机服务外，只使用 `https` 地址。
- 不跟随重定向；响应不超过 64 KB；请求超过 10 秒即终止。
- 每次请求时从 DSH 凭据存储中读取密钥。插件不记录、不保存密钥，也不将其传给页面。
- 自动识别时，每个供应商最多发送四次请求。未识别到接口的供应商在 24 小时内不再尝试，除非更改其密钥或地址，或重新启动 DSH。
- 插件不访问其他服务，不收集数据。

## 卸载

打开「插件 → 余额」，选择「卸载」；或执行：

```sh
dsh plugin --profile web remove dsh-provider-credits
```

已保存的设置仍留在 `cordis.patch.yml` 的 `provider-credits` 一项中，可自行删除。

## 常见问题

**更新 DSH 后提示插件不兼容。** DSH 不加载超出声明版本范围的插件，其余功能不受影响。请安装本插件的最新版本。如尚无适用版本，可在接受风险的前提下对某一确切版本放行：

```sh
dsh --version
dsh plugin --profile web allow-version dsh-provider-credits@1.0.0 --dsh-version <DSH 版本> --accept-risk
```

**未显示余额。** 请确认已在「设置 → 模型」中填写该供应商的 API 密钥，再打开「插件 → 余额」查看。「未识别到余额接口」表示该服务不提供上述任何一种接口。如已知其格式，可直接选择；也可设置自定义接口。

**额度已用完。** 面板显示剩余额度；服务提供重置时间时一并显示。对话中的错误信息由服务返回。

## 增加接口格式

只有一个接口的服务通常可以使用「自定义接口」读取。如需增加内置格式，请在 [`lib/formats.js`](lib/formats.js) 的 `FORMATS` 中加入请求路径和解析函数，将名称加入 `ORDER` 和 [`lib/client.js`](lib/client.js) 的文字中，并在 [`test/unit.test.mjs`](test/unit.test.mjs) 中加入示例响应。提交合并请求时，请附上该接口的官方文档链接。

```sh
npm test
npm install --prefix test
DSH_BIN=<@deepseek-ai/dsh/lib/bin.js 的路径> npm run test:e2e
```

## 在 DSH 中配置新的 Claude 模型

对于晚于内置目录发布的 Claude 模型，DSH 无法识别。如不另行设置，DSH 不会发送思考选项，或发送旧模型的选项，新模型会以状态码 400 拒绝后者。本节适用于任何兼容 Anthropic 接口的地址，与是否安装本插件无关。

在 `cordis.patch.yml` 中加入供应商（文件位置见[设置](#设置)）：

```yaml
- id: llm-pi-ai
  config:
    providers:
      example:
        displayName: Example
        apiKeyEnv: EXAMPLE_API_KEY
        api: anthropic-messages
        baseURL: https://api.example.com
        reasoning: medium
        compat:
          forceAdaptiveThinking: true
          supportsTemperature: false
        models:
          - id: claude-example-model
            name: Claude Example Model
            contextWindow: 1000000
            maxTokens: 128000
            input: [text, image]
            reasoningEfforts: { low: low, medium: medium, high: high, xhigh: xhigh, max: max }
```

- `forceAdaptiveThinking`：发送 `thinking: {type: adaptive}` 与 `output_config.effort`，不发送 `budget_tokens`。
- `supportsTemperature: false`：不发送 `temperature`。
- `reasoningEfforts`：列出模型接受的等级。模型不接受 `thinking: {type: disabled}` 时，不要列出 `off`。
- `contextWindow` 与 `maxTokens`：以模型文档为准。
- `EXAMPLE_API_KEY` 是密钥的名称，不是密钥。密钥请在「设置 → 模型」中填写。
- 如果文件中已有 `llm-pi-ai` 一项，请将供应商加入其 `providers`。

## 许可

[MIT](LICENSE)
