# dsh-provider-credits

English | [简体中文](README.zh-CN.md)

Shows the remaining balance of the model providers configured in DeepSeek Harness (DSH), on Windows, macOS and Linux.

This is an unofficial plugin. It is not affiliated with or endorsed by DeepSeek.

![Balance panel](docs/images/panel-en.png)

When the sidebar is collapsed, the balance moves next to the message box.

![Balance next to the message box](docs/images/composer-en.png)

## Supported endpoints

The plugin reads the providers and keys that DSH already has, so it normally needs no setup. For each provider it tries the following formats in order and keeps the first one that answers.

| Format | Request | Shows |
|---|---|---|
| DeepSeek | `GET /user/balance` | Balance, one amount per currency |
| OpenRouter | `GET /api/v1/key` | Remaining amount, total usage and limit of the key |
| One API / New API | `GET /v1/dashboard/billing/subscription` and `/usage` | Remaining amount, total usage and limit |
| Custom | Path of your choice | Remaining amount, usage, limit and reset time, from the fields you name |

- The provider must have an API key and a base URL in DSH. The built-in DeepSeek API provider is supported; signing in with a DeepSeek account is not.
- One API and New API sites do not say whether their amounts are USD, CNY or tokens, so these amounts have no currency symbol.
- Providers without a supported endpoint are not shown.

## Requirements

- DSH 0.2.0-rc.2 or later, below 0.4.0. Tested with 0.2.0-rc.2 and 0.3.0-rc.4.
- Git, which DSH uses to install plugins from GitHub.
- For installation on the command line, [pnpm](https://pnpm.io) on the PATH. The desktop application includes it.

## Installation

### In DSH

1. Select **Plugins** in the sidebar, then **Add plugin**.
2. Enter `https://github.com/Gordonynh/dsh-provider-credits` and select **Install**.
3. Select **Enable now**. If DSH says that the plugin loads at the next start, restart DSH.

### On the command line

The command is the same on Windows, macOS and Linux. It applies to DSH in the browser (`dsh web`); for the desktop application, install in DSH as described above.

```sh
dsh plugin --profile web add https://github.com/Gordonynh/dsh-provider-credits
```

If `dsh` is not on the PATH, use `npx @deepseek-ai/dsh` in its place.

## Usage

- The button shows the balance of the provider of the selected model. Select it to see all providers and to refresh.
- Balances are read again after each conversation turn and every 5 minutes.
- `/balance` prints the balances in the conversation. The result is not sent to the model. In a session without messages, the panel opens instead.
- Keyboard: Tab to the button, Enter to open, Tab to **Refresh**, Escape to close.

## Settings

Open **Plugins → Balance**. You can change the refresh interval, the position of the button, and the format of each provider, including **Custom endpoint** and **Do not show**.

![Settings](docs/images/settings-en.png)

The settings are stored in `cordis.patch.yml` of the DSH profile. Replace `web` with `desktop` for the desktop application.

| System | File |
|---|---|
| Windows | `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml` |
| macOS, Linux | `~/.dsh/profiles/web/cordis.patch.yml` |

If the environment variable `DSH_HOME` is set, it replaces the `.dsh` directory. The same settings in the file:

```yaml
- id: provider-credits
  config:
    refreshMinutes: 5        # 1 to 1440
    placement: auto          # auto, sidebar, composer or both
    providers:
      example:               # provider ID in DSH
        format: custom       # auto, deepseek, openrouter, one-api, custom or off
        path: /account/quota
        header: Authorization
        prefix: Bearer       # empty to send the key alone
        remaining: quota.left
        limit: quota.total
        used: quota.used
        period: month        # period of the used amount: month or total
        currency: USD        # currency code or JSON path
        resetsAt: quota.reset
        divisor: 100         # 100 if the amounts are in cents
```

A JSON path names the fields from the outside in, separated by dots. Use numbers for list items, for example `items.0.amount`.

## Privacy and security

- A key is sent only to the origin of its provider's own base URL. Only `https` addresses are used, except for services on your own computer.
- Redirects are not followed, replies are limited to 64 KB, and requests end after 10 seconds.
- Keys are read from the DSH credential store for each request. They are not logged, not stored by the plugin and not passed to the page.
- Detection sends at most four requests per provider. A provider without a supported endpoint is not asked again for 24 hours, unless its key or address changes or DSH restarts.
- The plugin contacts no other service and collects no data.

## Uninstalling

Open **Plugins → Balance** and select **Uninstall**, or run:

```sh
dsh plugin --profile web remove dsh-provider-credits
```

Settings that you saved remain in `cordis.patch.yml` as the entry `provider-credits`; you can delete it.

## Troubleshooting

**DSH reports that the plugin is incompatible after an update.** DSH refuses plugins outside their declared version range; everything else keeps working. Install the latest version of this plugin. If there is none for your DSH version, you can accept the risk for one exact version:

```sh
dsh --version
dsh plugin --profile web allow-version dsh-provider-credits@1.0.0 --dsh-version <DSH version> --accept-risk
```

**No balance is shown.** Check that the provider has an API key under **Settings → Models**, then open **Plugins → Balance**. "No balance endpoint found" means that the service offers none of the supported formats. Select the format yourself if you know it, or set up a custom endpoint.

**The limit is used up.** The panel shows the remaining amount and, if the service reports it, the reset time. Error messages in the conversation come from the service.

## Adding a format

A service with a single endpoint can usually be read with **Custom endpoint**. To add a built-in format, add an entry to `FORMATS` in [`lib/formats.js`](lib/formats.js) with the paths to request and a function that turns the reply into amounts, add its name to `ORDER` and to the labels in [`lib/client.js`](lib/client.js), and add a sample reply to [`test/unit.test.mjs`](test/unit.test.mjs). Please link the official documentation of the endpoint in the pull request.

```sh
npm test
npm install --prefix test
DSH_BIN=<path to @deepseek-ai/dsh/lib/bin.js> npm run test:e2e
```

## Configuring new Claude models in DSH

DSH does not know a Claude model that is newer than its built-in catalog. Without further settings it sends such a model no thinking options, or options of older models that new models reject with status 400. This applies to any Anthropic-compatible address and does not require this plugin.

Add the provider to `cordis.patch.yml` (see [Settings](#settings) for its location):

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

- `forceAdaptiveThinking` sends `thinking: {type: adaptive}` and `output_config.effort` instead of `budget_tokens`.
- `supportsTemperature: false` leaves out `temperature`.
- `reasoningEfforts` lists the levels that the model accepts. Leave out `off` for models that reject `thinking: {type: disabled}`.
- `contextWindow` and `maxTokens` come from the documentation of the model.
- `EXAMPLE_API_KEY` is the name of the key, not the key. Enter the key itself under **Settings → Models**.
- If the file already has an entry `llm-pi-ai`, add the provider to its `providers`.

## License

[MIT](LICENSE)
