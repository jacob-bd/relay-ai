<p align="center">
  <img src="assets/banner.png" alt="relay-ai banner" width="100%">
</p>

# relay-ai


> Relay any model into any coding agent — launch tools, switch providers, and run local API gateways.

[![npm version](https://img.shields.io/npm/v/@jacobbd/relay-ai)](https://www.npmjs.com/package/@jacobbd/relay-ai)
[![License](https://img.shields.io/npm/l/@jacobbd/relay-ai)](LICENSE)

> ☕ **If you find relay-ai useful, consider [buying me a coffee](https://buymeacoffee.com/jacobbd).**
> It's free and built in my spare time — but testing every provider runs up a real AI bill. A coffee helps me cover it and keep shipping. Thank you! 🙏
>
> <a href="https://buymeacoffee.com/jacobbd"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="42"></a>

📺 **Demos / Use Cases**

| **Codex Usage Limit Lock: Finally Fixed** | **Free AI: All Tools + Agents** | **Free Model Pool** | **Multiple Accounts** | **Remote Codex + Any Model** | **Custom Model IDs** |
|:---:|:---:|:---:|:---:|:---:|:---:|
| [![Codex Usage Limit Lock: Finally Fixed](https://img.youtube.com/vi/llFhe5QKY3c/mqdefault.jpg)](https://www.youtube.com/watch?v=llFhe5QKY3c) | [![Free AI in Claude Code, Codex, Antigravity & OpenClaw](https://img.youtube.com/vi/ShaMPXhFlRo/mqdefault.jpg)](https://www.youtube.com/watch?v=ShaMPXhFlRo) | [![Free Model Pool Demo](https://img.youtube.com/vi/bsbBMykAIfY/mqdefault.jpg)](https://youtu.be/bsbBMykAIfY) | [![Multiple Accounts Demo](https://img.youtube.com/vi/7qdC0aDQ1wc/mqdefault.jpg)](https://youtu.be/7qdC0aDQ1wc) | [![Remote Codex Demo](https://img.youtube.com/vi/KGafe-_rli0/mqdefault.jpg)](https://youtu.be/KGafe-_rli0) | [![Custom Model IDs Demo](https://img.youtube.com/vi/RjqnvFWGEM8/mqdefault.jpg)](https://youtu.be/RjqnvFWGEM8) |

| **Claude Code / Cowork / Desktop** | **Codex CLI & Desktop App** | **Gemini CLI** | **UI & Antigravity** | **Server Gateway** |
|:---:|:---:|:---:|:---:|:---:|
| [![Claude Demo](https://img.youtube.com/vi/IvsUPHLhX0o/mqdefault.jpg)](https://youtu.be/IvsUPHLhX0o) | [![Codex Demo](https://img.youtube.com/vi/42oiOB8IAu4/mqdefault.jpg)](https://youtu.be/42oiOB8IAu4) | [![Gemini Demo](https://img.youtube.com/vi/g7JKvqOHJl4/mqdefault.jpg)](https://www.youtube.com/watch?v=g7JKvqOHJl4) | [![UI & Antigravity Demo](https://img.youtube.com/vi/8vXJ0LfpdoY/mqdefault.jpg)](https://www.youtube.com/watch?v=8vXJ0LfpdoY) | [![Server Gateway Demo](https://img.youtube.com/vi/4CEw0MQUE9I/mqdefault.jpg)](https://www.youtube.com/watch?v=4CEw0MQUE9I) |

**relay-ai** is an interactive CLI — and now a **visual launcher** — that connects AI coding tools to any provider and runs local API gateways on your machine. It supports **Claude Code**, **Claude Desktop (Cowork + Code)**, the **OpenAI Codex CLI**, the **ChatGPT desktop app in Codex mode (macOS + Windows + Linux)**, **Google Gemini CLI**, and **Antigravity CLI / app / IDE**.

> **Deploy with Docker / AI assistants:** To run an always-on **Server + Admin UI** from this repo (`docker compose up`), read **[docs/DOCKER.md](docs/DOCKER.md)** first — it includes questions to ask the user and an exact checklist. The container is **not** full desktop Relay AI (no Claude/Codex/Antigravity app launch inside Docker).

Pick your backend:

- **Your providers** — configure once with `relay-ai providers` (A2Agent, Command Code, ClinePass, Groq, Mistral, Nvidia, DeepSeek, custom OpenAI/Anthropic endpoints, and more)
- **OpenCode Zen / Go** — cloud models with your OpenCode API key (optional; add via `relay-ai providers`)
- **One-time OpenCode import** — bring existing OpenCode provider settings into the registry (`relay-ai providers import`)
- **Google Vertex AI** — Claude on Vertex as a regular provider (`relay-ai providers add vertex-anthropic`) or via `relay-ai server --vertex`, using local gcloud credentials (no API key)

## Prerequisites

- Node.js 22+
- A supported AI coding tool installed (e.g. [Claude Code](https://www.npmjs.com/package/@anthropic-ai/claude-code), [OpenAI Codex](https://www.npmjs.com/package/@openai/codex), or [Google Gemini CLI](https://www.npmjs.com/package/@google/gemini-cli))
- At least one provider configured via `relay-ai providers add` or `import` — **or** an [OpenCode API key](https://opencode.ai/auth) for Zen/Go cloud backends
- [OpenCode CLI](https://opencode.ai) only if you want **one-time import** from an existing OpenCode setup (optional)
- For **Vertex gateway:** [Google Cloud SDK](https://cloud.google.com/sdk) with `gcloud auth application-default login`, a GCP project with Vertex AI enabled, and Claude partner models enabled in that project
- For **Antigravity CLI / IDE:** a Google account is still needed for Antigravity authentication. Do **not** use your main Google account. Use a throwaway or secondary account you can afford to lose.

**A note on providers:** relay-ai keeps your provider list in `~/.relay-ai/providers.json`. Add providers with API keys or device-code OAuth (`relay-ai providers add` / the UI). OpenCode Zen / Go are normal cloud providers (API key from [opencode.ai/auth](https://opencode.ai/auth)). Optional: `relay-ai providers import` once if you already use the OpenCode CLI — OpenCode is never required to run Relay.

**ClinePass:** The CLI and UI expose API-key and Cline account OAuth as two authentication choices for one `ClinePass` provider entry. Both use the ClinePass account's subscription limits. Cline restricts its free-tier models to the Cline IDE extension and CLI, so Relay probes the free bucket on setup and every model refresh and hides the ones Cline refuses — the picker only shows models your account can actually call.

## Installation

To install the CLI globally:

```bash
npm install -g @jacobbd/relay-ai
```

### Upgrading

To upgrade to the latest version:

```bash
npm update -g @jacobbd/relay-ai
```

### Uninstallation

To uninstall the CLI globally:

```bash
npm uninstall -g @jacobbd/relay-ai
```

> [!NOTE]
> If you use a Node version manager like **NVM**, make sure you run the uninstall command using the active Node version that was used to install it (e.g., run `nvm use <version>` first).

To fully remove the tool and all its configuration data, you can delete the configuration directory (`.relay-ai`) on your operating system:

- **macOS / Linux**:
  ```bash
  rm -rf ~/.relay-ai
  ```
- **Windows**:
  - In Command Prompt:
    ```cmd
    rmdir /s /q "%USERPROFILE%\.relay-ai"
    ```
  - In PowerShell:
    ```powershell
    Remove-Item -Recurse -Force "$env:USERPROFILE\.relay-ai"
    ```

## Commands

> **Shorter names:** `relay` and `relayai` are aliases for `relay-ai` — every command below works with any of them (e.g. `relay agy`).

| Command | Description |
|---------|-------------|
| `relay-ai` | Print help (does not launch Claude Code) |
| `relay-ai ui` | **Open the visual launcher** — manage providers and launch any tool from a browser UI. Connects to an already-running Relay UI (tool launches keep one running in the background; `RELAY_AI_NO_UI=1` skips it) |
| `relay-ai ui --server` | **Server + Admin UI** (Docker-friendly) — providers / favorites / gateway only; binds `0.0.0.0` |
| `relay-ai claude` | Pick a provider → launch Claude Code |
| `relay-ai providers` | Add, import, list, remove, and refresh your AI providers |
| `relay-ai models` | Manage favorite models for mid-session `/model` switching |
| `relay-ai subagents` | Manage the separate one-model Codex SubAgent catalog |
| `relay-ai server` | Foreground API gateway (registry providers + optional Zen/Go) |
| `relay-ai server --vertex` | Foreground Anthropic-compatible gateway to Claude on Vertex AI |
| `relay-ai claude-app` | Launch Claude Desktop app with registry providers ([guide](docs/CLAUDE_DESKTOP_SETUP.md)) |
| `relay-ai codex` | Launch OpenAI Codex CLI with registry providers ([guide](docs/CODEX.md)) |
| `relay-ai codex-app` (alias `chatgpt`) | Launch ChatGPT desktop app in Codex mode with registry providers ([guide](docs/CODEX.md)) |
| `relay-ai gemini` | Launch Google Gemini CLI with registry providers |
| `relay-ai agy` | Launch Antigravity CLI with Relay models ([warning + guide](docs/ANTIGRAVITY.md)) |
| `relay-ai antigravity` | Launch Antigravity app with Relay models, macOS ([warning + guide](docs/ANTIGRAVITY.md)) |
| `relay-ai antigravity-ide` | Launch Antigravity IDE with Relay models, macOS ([warning + guide](docs/ANTIGRAVITY.md)) |
| `relay-ai providers auth <id>` | Authenticate an OAuth provider (GitHub Copilot, xAI, OpenAI, ClinePass, Claude Code, Antigravity); add `--new` for a second account |
| `relay-ai providers add <id> --new` | Add a second API-key account of a provider ([guide](docs/ACCOUNTS.md)) |
| `relay-ai providers rename <id> <name>` | Rename any provider; names are unique ([guide](docs/ACCOUNTS.md)) |
| `relay-ai --ai` | Full agent reference for scripts and alef-agent ([guide](docs/AI-AGENTS.md)) |
| `@jacobbd/relay-ai/core` | Embed Relay AI in a Node app in-process — no CLI/UI/server ([guide](docs/CORE.md)) |

## Features

- **Visual launcher UI:** `relay-ai ui` opens a browser dashboard — launch any supported tool with a point-and-click model picker. Pick provider and model in the UI; the terminal opens straight to the running session with no second selection step. Manage providers and favorites without leaving the browser.
- **Docker Server + Admin UI:** `docker compose up` (see **[docs/DOCKER.md](docs/DOCKER.md)**) runs an always-on admin UI + gateway for LAN/home-lab use — providers, favorites, and Start Server without a desktop keychain. Host CLI still launches Claude / Codex / Antigravity.
- **Server tab in the UI:** Run the same API gateway as `relay-ai server` — favorites-only or specific providers, discovery id masking for Claude Desktop / Cowork, local or network listen mode — from a browser form instead of a terminal wizard. Shows live URLs, the API key, and the full model catalog once started, with a one-click Stop.
- **Native provider registry:** `relay-ai providers` stores config in `~/.relay-ai/providers.json` and secrets in the OS keychain — no OpenCode binary required at launch. See **[docs/PROVIDERS.md](docs/PROVIDERS.md)** for a full list of providers and known issues.
- **Multiple accounts and renaming:** Hold two (or more) ChatGPT, Claude, Antigravity, Copilot, xAI, ClinePass, API-key, or OpenCode Zen/Go accounts side by side — each with its own credential, unique name, and models in every picker — and rename any provider. Add one with `--new`, or **Add another account** in the menu or `relay-ai ui`. See **[docs/ACCOUNTS.md](docs/ACCOUNTS.md)**
- **Provider templates:** Add A2Agent, Command Code, ClinePass, Groq, Mistral, Together, OpenRouter, and 15+ SDK-backed providers, plus custom OpenAI/Anthropic-compatible endpoints
- **OpenCode import:** One-time migration from OpenCode (`providers import`); validates API keys and skips placeholders like `anything`
- **OpenCode Zen / Go:** Optional cloud backends when you have an OpenCode API key
- **SDK adapter proxy:** Non-Anthropic providers route through the Vercel AI SDK (same packages OpenCode uses), so Claude Code still speaks Anthropic format. Labeled `(via proxy)` in the picker
- **Favorite models:** Save up to 50 and switch mid-session with Claude Code's `/model` command. Or choose **All provider models** at launch to put one provider's whole catalog in the switcher without saving favorites
- **Test a model before you launch:** A **Test** button sends one short request through Relay and reports the response time, so an access problem shows up before your agent session does. The same Test reads the model's real context size from the server when it states one
- **Custom endpoint tools:** Measure every model's real context size in one click, set sizes by hand, see each model's type (chat, embedding, reranking, safety…), and hide the models you don't use, one at a time or in bulk. See **[docs/PROVIDERS.md](docs/PROVIDERS.md#custom-endpoints)**
- **Company servers with internal certificates:** Opt in to trusting the certificates installed on your computer (`relay-ai providers trust-certs on`)
- **Intelligence score (optional):** Paste your own free Artificial Analysis key on the **Intelligence** page to add a sortable score column to every model list. See **[docs/INTELLIGENCE.md](docs/INTELLIGENCE.md)**
- **Add another account, edit server address:** Configured providers stay in the add list as **Add another account**, and Ollama / LM Studio cards have **Edit server address**
- **Context sizes always shown:** A size the provider did not report is shown as an **estimate**; **Test** confirms real sizes for Ollama, free models and custom endpoints
- **Honest prices:** Prices come from the provider when it publishes them, otherwise from models.dev or the pricing feed; a cross-provider estimate is labelled as one
- **Codex SubAgent:** Build a separate, initially empty one-model catalog for Codex delegation; it never imports or synchronizes with General Favorites
- **Smart model pickers:** Recent models per provider, search for large lists (>25), paginated browse (15 per page)
- **Refresh model lists:** `relay-ai providers refresh-models` updates cached catalogs per provider
- **API server:** Run a local gateway on port **17645** for Claude Code, Claude Desktop, or any Anthropic-compatible client
- **Server wizard:** Filter exposed providers, mask discovery ids for Claude Desktop, optional favorites-only catalog, local vs network listen mode — available in the terminal (`relay-ai server`) or the `relay-ai ui` Server tab
- **Vertex gateway:** Anthropic-compatible Claude on Google Vertex AI using gcloud Application Default Credentials
- **Antigravity CLI / app / IDE support:** Local Cloud Code gateway that puts your Relay models in Antigravity's native model picker. Read the account warning before using it
- **Clean environment isolation:** We strip 17 conflicting env vars (Vertex AI, Bedrock, AWS, Foundry, stale Anthropic config) from the child process only. We never touch `~/.claude/settings.json` (see caveat below)
- **Secure key storage:** Per-provider keys and the OpenCode API key go in the OS credential store (macOS Keychain, Windows Credential Manager, Linux Secret Service) or your shell profile
- **Cross-platform:** macOS, Windows, Linux (Ubuntu, Fedora, distros with GNOME Keyring or KWallet)
- **Dry run mode:** Walk through the full wizard and preview the launch command without starting anything
- **Preference memory:** Last provider and model are pre-selected next time
- **Agent / headless launch:** Boot flags (`--provider`, `--model`), clean NDJSON/JSONL stdout for alef-agent, and `relay-ai --ai` reference — see **[docs/AI-AGENTS.md](docs/AI-AGENTS.md)**

## Supported tools

| Tool | Command | Status |
|------|---------|--------|
| **Visual launcher UI** | `relay-ai ui` | ✅ Supported — browser dashboard for all tools |
| **Docker Server + Admin UI** | `docker compose up` | ✅ Supported — always-on gateway ([guide](docs/DOCKER.md)) |
| Provider registry | `relay-ai providers` | ✅ Supported ([guide](docs/PROVIDERS.md)) |
| Claude Code | `relay-ai claude` | ✅ Supported |
| Favorite models | `relay-ai models` | ✅ Supported |
| OpenCode API server | `relay-ai server` | ✅ Supported |
| Vertex API gateway | `relay-ai server --vertex` | ✅ Supported |
| Claude Desktop (Cowork + Code) | `relay-ai claude-app` | ✅ Supported macOS + Windows + Linux ([guide](docs/CLAUDE_DESKTOP_SETUP.md)) |
| Codex CLI | `relay-ai codex` | ✅ Supported ([guide](docs/CODEX.md)) |
| ChatGPT desktop app (Codex mode) | `relay-ai codex-app` (alias `chatgpt`) | ✅ Supported macOS + Windows + Linux ([guide](docs/CODEX.md)) |
| Google Gemini CLI | `relay-ai gemini` | ⚠️ Experimental, model switching is done via .model prompt |
| Antigravity CLI | `relay-ai agy` | ✅ Supported — use a throwaway Google account ([guide](docs/ANTIGRAVITY.md)) |
| Antigravity app | `relay-ai antigravity` | ✅ Supported macOS + Windows — use a throwaway Google account ([guide](docs/ANTIGRAVITY.md)) |
| Antigravity IDE | `relay-ai antigravity-ide` | ✅ Supported macOS + Windows — use a throwaway Google account ([guide](docs/ANTIGRAVITY.md)) |
| GitHub Copilot OAuth | `relay-ai providers auth github-copilot` | ✅ Device code flow ([guide](docs/SUBSCRIPTION-OAUTH.md)) |
| xAI SuperGrok OAuth | `relay-ai providers auth xai-oauth` | ✅ Device code flow ([guide](docs/SUBSCRIPTION-OAUTH.md)) |
| OpenAI ChatGPT OAuth | `relay-ai providers auth openai-oauth` | ✅ Device code flow ([guide](docs/SUBSCRIPTION-OAUTH.md)) |
| ClinePass OAuth | `relay-ai providers auth cline-pass` | ✅ Device code flow ([guide](docs/SUBSCRIPTION-OAUTH.md)) |

## Setup

### Configure providers

```bash
relay-ai providers          # hub: add, import, list, refresh models
relay-ai providers add      # pick a template or custom endpoint
relay-ai providers import   # one-time migration from OpenCode (optional)
```

Behind a company VPN with an internal certificate authority? Run `relay-ai providers trust-certs on` (or tick **Trust this computer's certificates** on the custom-provider form in `relay-ai ui`) so Relay trusts the certificates your computer already trusts. It is off by default. See [Custom endpoints](docs/PROVIDERS.md#custom-endpoints).

Custom endpoints, Ollama/LM Studio templates, and endpoints at loopback or private IP addresses get a 30-second model discovery timeout across add, edit, import, and refresh. Set `RELAY_AI_CUSTOM_ENDPOINT_MODEL_TIMEOUT_MS` to override this window (1,000–120,000 ms); empty, whitespace-only, or non-finite values use the default. Other cloud templates keep their 10-second timeout. Bulk refresh runs at most three providers at a time, with credentials resolved one at a time.

On first `relay-ai claude` run with an empty registry, an inline wizard walks you through Quick start (Zen), import, or opening `relay-ai providers`.

### OpenCode API key (Zen/Go only)

Grab your key at [opencode.ai/auth](https://opencode.ai/auth) if you use OpenCode Zen or Go (skip for registry-only or Vertex setups).

| Platform | Secure storage | Plaintext fallback |
|----------|---------------|-------------------|
| macOS | Keychain (optional: + `~/.zshrc` auto-load) | Shell profile |
| Windows | Credential Manager | `setx` user env var |
| Linux (desktop) | Secret Service (GNOME Keyring / KWallet) | Shell profile |
| Linux (headless) | n/a | Shell profile |

The key is active in your current session right away, no matter which option you pick. No terminal restart needed.

## Usage

### Visual launcher (`relay-ai ui`)

```bash
relay-ai ui
```

Opens a browser-based dashboard on a random local port. From the UI you can:

- **Launch any supported tool** — app cards for Claude Code CLI, Codex CLI, Gemini CLI, Antigravity CLI, Antigravity App, Antigravity IDE, Claude Code Desktop, and the ChatGPT Desktop app (Codex mode). Select a provider and model in the card, then click **Launch** — a native terminal opens with the selection pre-wired. No second picker in the terminal.
- **Keep your normal models** — on the Claude Code CLI, Codex CLI and ChatGPT Desktop cards, check **Native + Relay models** to keep your normal Claude or Codex models alongside the selected Relay model and compatible favorites. This option is not shown for Claude Desktop.
- **Manage General Favorites** — the sidebar shows your saved favorite models with a slot indicator (Slots used X/50). Favorites launch through all supported agents, including Antigravity.
- **Manage models** — open a provider to Test models, see each model's type and context size (with where each came from: manual, tested/measured, models.dev, estimate or name guess), set sizes or types by hand, and hide models from every picker. Custom endpoints also get **Measure context sizes**. See [Custom endpoints](docs/PROVIDERS.md#custom-endpoints).
- **Manage providers** — add providers from templates, delete providers, and refresh model lists inline, all without leaving the browser. For GitHub Copilot, ChatGPT, xAI, and ClinePass OAuth, the UI displays a one-time device code with **Copy code** and **Open sign-in page** buttons so you can complete sign-in without using the terminal. ClinePass can also be configured with an API key from the same provider card.
- **Compare models by intelligence** — add your own free Artificial Analysis key on the **Intelligence** page and every model list gets a sortable score column ([guide](docs/INTELLIGENCE.md)).
- **Run the Server tab** — configure and start the same gateway as `relay-ai server` (favorites-only or specific providers, discovery id masking, local/network listen mode) and see the resulting URLs, API key, and model catalog right in the browser. Runs in the same process as the UI, so it stops when you close the dashboard. See [Registry gateway (`relay-ai server`)](#registry-gateway-relay-ai-server) below for what each option does.

Press `Ctrl+C` in the terminal where `relay-ai ui` is running to shut down the dashboard server (this also stops the gateway if you started it from the Server tab).

### Launch Claude Code

```bash
relay-ai claude
```

First, Relay asks **Which models do you want in this session?** Choose **Native + Relay models** (the default) to keep your normal Claude models alongside Relay models on your existing Anthropic login, or **Relay models only**. Codex CLI and the ChatGPT app ask the same question. Skip it with `--with-native` or `--relay-only`.

Then pick a provider from your registry (or complete the inline setup wizard). If you've added OpenCode Zen/Go, those appear alongside registry providers like Groq, Nvidia, or DeepSeek. If the model you pick cannot run alongside your normal Claude models, Relay says so and launches it Relay-only.

A session contains exactly what you choose: the picked model plus your favorites, or one provider's whole list with **All provider models**.

`--http-proxy` also selects Native + Relay mode. A selected model does not need to be a favorite:

```bash
relay-ai claude --http-proxy --provider moonshot --model kimi-k3
```

Using `--http-proxy` without a provider/model keeps native Claude as the starting model and adds any compatible saved favorites into Claude Code's normal `/model` picker (alongside your Anthropic subscription models). The temporary local connection is password-protected, uses a per-session certificate, and closes automatically when Claude Code exits. Existing non-local network or corporate proxy settings are rejected with a clear error because proxy chaining is not supported yet.

> **Compatibility:** This mixed Anthropic + Relay mode currently supports Claude Code connected directly to Anthropic. It does not preserve Google Vertex AI configuration. Vertex users should continue using their normal Claude Code launch or Relay-only mode.

#### Favorite models and mid-session switching

Save the models you bounce between:

```bash
relay-ai models
```

Add up to 50 favorites from Zen, Go, or any OpenCode-configured provider. When you have favorites, `relay-ai claude` starts a multi-route proxy automatically. Claude Code's `/model` command lists your starting model plus favorites. Switch live, no restart.

No favorites? Launch works like before: single model, no switch menu. `--dry-run` ignores saved favorites so you can preview a single-model launch.

That built-in favorites catalog applies to **Relay models only** mode. In **Native + Relay models** mode (`--with-native` / `--http-proxy`), compatible favorites also show up in Claude Code's normal `/model` picker next to your Anthropic models.

#### `relay-ai claude` options

| Flag | Description |
|------|-------------|
| `--dry-run` | Run the full wizard but preview the launch command instead of executing |
| `--setup` | Reminder to use `relay-ai providers` for provider setup |
| `--trace` | Write debug logs to `~/.relay-ai/logs/` and show errors on exit |
| `--http-proxy` | Keep the normal Anthropic login/models and add the selected model plus compatible favorites |
| `--with-native` | Answer **Native + Relay models** to the launch question |
| `--relay-only` | Answer **Relay models only** to the launch question |
| `--help` | Show command help |
| `--version` | Show version |

```bash
relay-ai claude --dry-run
relay-ai claude --setup
relay-ai claude --trace
relay-ai claude --http-proxy --provider moonshot --model kimi-k3
```

Claude Code flags and session IDs pass through unchanged:

```bash
relay-ai claude -c
relay-ai claude --resume abc-123
relay-ai claude abc-123
```

**Non-interactive / agent launch** — skip the wizard with boot flags:

```bash
relay-ai claude --provider groq --model llama-3.3-70b-versatile -p "Summarize README.md"
relay-ai claude --model go__deepseek-v4-flash -p "task" --output-format stream-json
```

| Flag | Description |
|------|-------------|
| `--provider` | Boot provider id (skip wizard with `--model` or in print mode) |
| `--model` | Boot model id, or slug `provider__model-id` |

For alef-agent, NDJSON streaming, Codex `exec --json`, and sandbox defaults, see **[docs/AI-AGENTS.md](docs/AI-AGENTS.md)** and run `relay-ai --ai`.

Use `--` when you want every following token passed directly to Claude Code:

```bash
relay-ai claude -- --print "hello"
relay-ai claude -- --dangerously-skip-permissions
relay-ai claude --dry-run -- --print "test"
```

## Server mode

Run relay-ai as a foreground API gateway on port **17645**:

| Mode | Command | Auth | Models |
|------|---------|------|--------|
| **Registry gateway** | `relay-ai server` | Per-provider keys in registry (+ OpenCode key for Zen/Go if exposed) | Providers you configured |
| **Vertex gateway** | `relay-ai server --vertex` | gcloud Application Default Credentials | Claude on Vertex AI |
| **Docker Server + Admin UI** | `docker compose up --build` | `RELAY_AI_SERVER_PASSWORD` + UI / env keys | Same registry gateway, managed in the browser |

> **Claude Desktop (Cowork + Code):** For the automated macOS/Windows/Linux setup, use `relay-ai claude-app`. For manual or network setups, see [docs/CLAUDE_DESKTOP_SETUP.md](docs/CLAUDE_DESKTOP_SETUP.md).
>
> **Docker (recommended for always-on home lab / NAS):** clone this repo → `cp .env.docker.example .env` → set `RELAY_AI_SERVER_PASSWORD` → `docker compose up --build` → open **http://127.0.0.1:8787**. Full playbook for humans and AI assistants: **[docs/DOCKER.md](docs/DOCKER.md)**.

### Docker one-liner

```bash
cp .env.docker.example .env   # set RELAY_AI_SERVER_PASSWORD (and optional OPENCODE_API_KEY)
docker compose up --build
# Admin UI → http://127.0.0.1:8787  ·  Gateway (after Start Server) → :17645
```

### Registry gateway (`relay-ai server`)

Works with any providers in your registry. Zen/Go models appear when you have an OpenCode API key and those providers are exposed.

The wizard asks:

| Prompt | What it does |
|--------|--------------|
| **Configure & start** vs **Start with saved settings** | Full wizard or one-step launch from saved server preferences |
| **Exposed providers** | Limit which providers appear in the catalog (Zen, Go, Groq, OpenAI, etc.) |
| **Mask gateway model ids for discovery?** | Recommended **Yes** for Claude Desktop — hides competitor vendor strings in model ids so discovery works |
| **Expose only favorite models?** | Optional cap at your favorites (manage with `relay-ai models`) |
| **Listen mode** | **Local only** (`127.0.0.1`) or **Network** (`0.0.0.0` + server password) |

The same options are available without a terminal in the [Server tab of `relay-ai ui`](#visual-launcher-relay-ai-ui), which also shows the resulting URLs, API key, and model catalog live.

After you configure the server once, start it without prompts:

```bash
relay-ai server --quick
# same as:
relay-ai server --saved
```

Any one-run server option also skips the wizard:

| Option | Meaning |
|--------|---------|
| `--listen local\|network` | Override the saved listen mode for this run |
| `--providers all\|favorites\|id1,id2` | Expose all providers, favorites only, or a comma-separated provider id list |
| `--free-only` / `--no-free-only` | Enable or disable the free/free-access model filter for this run |
| `--mask-gateway-ids` / `--no-mask-gateway-ids` | Enable or disable discovery id masking for this run |
| `--password <value>` | One-run password for network mode when you do not want to use a saved password |
| `--trace` | Write debug logs to `~/.relay-ai/logs/server-debug.log` and print errors on exit |

Non-interactive shells (scripts, services, CI, pipes) use quick mode automatically. If quick mode resolves to network mode, relay-ai uses `--password` first, then `RELAY_AI_SERVER_PASSWORD`, then a saved server password; without any of those it exits with a clear error instead of prompting.

**Docker:** run Server + Admin UI in a container (env vars, no OS keychain). See **[docs/DOCKER.md](docs/DOCKER.md)** and `docker compose up --build` → http://127.0.0.1:8787.

**Local mode** — point any Anthropic-compatible client at your machine:

```bash
export ANTHROPIC_BASE_URL="http://127.0.0.1:17645/anthropic"
export ANTHROPIC_API_KEY="anything"
```

**Network mode** — other devices on your LAN:

```bash
export ANTHROPIC_BASE_URL="http://<server-ip>:17645/anthropic"
export ANTHROPIC_API_KEY="<server-password>"
```

By default the server password stays in memory only. If you choose to save it, relay-ai stores it in the OS credential store when available, with `~/.relay-ai/config.json` as a fallback.

OpenAI-format models also get an OpenAI-compatible endpoint:

```bash
export OPENAI_BASE_URL="http://127.0.0.1:17645/openai/v1"
export OPENAI_API_KEY="anything"
```

Health check:

```bash
curl -s http://127.0.0.1:17645/health
curl -s http://127.0.0.1:17645/anthropic/v1/models | head
```

The spinner reports how many models loaded and how many came from registry providers.

### Vertex gateway (`relay-ai server --vertex`)

Anthropic-compatible gateway to Claude on Google Vertex AI. No OpenCode API key required.

**Setup:**

```bash
gcloud auth application-default login
export ANTHROPIC_VERTEX_PROJECT_ID="your-gcp-project"   # or GOOGLE_CLOUD_PROJECT
export GOOGLE_CLOUD_LOCATION="global"                   # optional; default: global
relay-ai server --vertex
```

**Default models:** `claude-sonnet-4-6`, `claude-opus-4-6`, `claude-haiku-4-5`

**Shorthand aliases** (for Claude Code `/model` and `settings.json`): `sonnet`, `opus`, `haiku`. Append `[1m]` for 1M context on Sonnet and Opus only (Haiku stays 200k).

**Models:** by default Relay lists the current Claude lineup on Vertex (Opus 5.5, Sonnet 5.5, Haiku 5.5, Sonnet 5, Opus 4.6, Sonnet 4.6, Haiku 4.5). Not every project has every model enabled, so adding the provider sends one small test request per model and keeps only the ones your project allows (organization policy or not enabled → skipped, with the reason; rate limits and outages never remove a model). Manage the list later from `relay-ai providers` → **Google Vertex AI (Claude)**: **Add a model** (tested before saving), **Remove models**, **Check model access** (drops models your project now refuses and offers newly allowed ones, e.g. after an admin approves a model), or **Reset to Relay's latest model list**. The list lives in `~/.relay-ai/vertex-models.json` (format: `assets/vertex-models.example.json`), which you can also edit by hand. Override the config directory with `RELAY_AI_HOME`.

**Vertex as a provider (every launcher):** run `relay-ai providers add vertex-anthropic` once (or add **Google Vertex AI (Claude)** in `relay-ai ui`). It needs the same gcloud login and project variable as above, and no API key. Vertex then appears in every launch picker and in `relay-ai models` favorites, its model list is read live from `~/.relay-ai/vertex-models.json`, and `--vertex` preselects it — so `relay-ai codex-app --vertex --with-native` runs your Vertex Claude models beside native ChatGPT models. In Claude Code's `/model` picker, Vertex models are listed as `anthropic-vertex-anthropic__<model>` so they never collide with the same model from a Claude subscription.

When the gateway is running:

```bash
export ANTHROPIC_BASE_URL="http://127.0.0.1:17645/anthropic"
export ANTHROPIC_API_KEY="anything"
```

**Claude Code tip:** When routing through the gateway, unset native Vertex env vars so Claude Code doesn't bypass the proxy:

```bash
unset CLAUDE_CODE_USE_VERTEX ANTHROPIC_VERTEX_PROJECT_ID CLOUD_ML_REGION
```

## Embedded usage (`@jacobbd/relay-ai/core`)

Node.js applications can embed Relay AI in-process — no CLI, UI, or server — to list the configured model catalog and obtain ready [Vercel AI SDK](https://sdk.vercel.ai) `LanguageModel` instances:

```ts
import { listRelayModels, createRelayModel, isRelayCoreError } from '@jacobbd/relay-ai/core';
import { streamText } from 'ai';

const models = listRelayModels();          // credential-free catalog
const model = await createRelayModel(models[0].routeId);
const result = await streamText({ model, prompt: 'Hello!' });
```

**Route ids** are unconditionally scoped: `` `${providerId}::${modelId}` `` (split on the first `::`; model ids may contain `/` and `:`, e.g. `openrouter::vendor/model:free`). Because they are never bare, a route id persisted by your app stays valid even when a second provider later exposes the same model id.

**Ownership boundary:** Relay AI keeps sole ownership of provider registration, credentials, the OS keyring, and OAuth login/refresh. `createRelayModel()` resolves credentials (refreshing expiring OAuth tokens) at call time and returns only the SDK model — your app never receives or stores credential material. Re-authentication always happens through Relay (`relay-ai ui`), never through the consumer.

**No server required:** the Core API reads the same registry and config as the CLI (`~/.relay-ai`, overridable with `RELAY_AI_HOME`) and never starts a server, opens a browser, or writes to disk. `createRelayModel()` re-reads state on every call, so provider changes take effect without restarting your app. Errors are thrown as `RelayCoreError` with a machine-readable `code` (see `isRelayCoreError`) and never contain credential material.

**Schema compatibility:** Core supports registry schema v1. A registry written by a newer Relay version fails fast with `UNSUPPORTED_REGISTRY_VERSION` — upgrade relay-ai rather than downgrading the file.

**Capability detection:** `capabilities.tools` and `capabilities.vision` are always `'unknown'` today — the cached model catalog carries no tools/vision metadata, and Core deliberately never guesses from a model's name. Don't filter on `=== true` for these two fields; use `capabilities.reasoning` (`'none' | 'fixed' | 'adjustable' | 'unknown'`), which is derived from real provider metadata.

**Full guide:** prerequisites, the complete API and error-code reference, and troubleshooting — see **[docs/CORE.md](docs/CORE.md)**.

## Antigravity CLI, app, and IDE support

Relay AI can launch the Antigravity CLI, standalone Antigravity app, and Antigravity IDE through a local Cloud Code gateway. This lets Antigravity's native model picker show Relay models from your configured providers.

In agy, each model is one row with agy's Low / Medium / High / Max effort slider (plus a separate XHigh row where supported). The Antigravity app folds effort into a Low / Medium / High submenu per model, with XHigh and Max as separate rows. Antigravity IDE lists a model once per effort level instead — its submenu is hidden once the list scrolls — with the model you launch with at every level it supports (e.g. `GPT-6 Sol None` … `GPT-6 Sol Max`) and each of your general favorites at three levels. Models without adjustable effort appear once, and every entry names its provider. Up to 50 entries in total.

```bash
relay-ai agy
relay-ai antigravity
relay-ai antigravity-ide                     # isolated profile (default)
relay-ai antigravity-ide --use-existing-profile # use existing profile, chats & extensions
```

> ⚠️ **Do not use your main Google account with Antigravity support.**
>
> Antigravity still requires Google authentication before it will run. Relay AI routes Cloud Code generation through your local gateway, but the Antigravity CLI, app, and IDE are still Google software and may contact Google for auth, telemetry, updates, or account checks.
>
> This kind of use is probably not what Google intended, may violate Google's terms of service, and could lead to account restrictions or bans. Use a throwaway Google account, a secondary account, or another account you can afford to lose. A free Google account should be enough for authentication. Seriously, don't risk your real Gmail, Workspace, YouTube, Drive, or business account for this.

Read the full setup and risk notes in **[docs/ANTIGRAVITY.md](docs/ANTIGRAVITY.md)** before launching any Antigravity surface.

> ⚠️ **Claude Code and Antigravity sign-ins can get your account banned.**
> Signing in to Claude Code (Anthropic Claude Pro/Max) or Antigravity (Google) through Relay uses a paid subscription outside the vendor's own app. Anthropic actively enforces against this and has taken legal action against other projects; Google has reportedly banned accounts. Possible results are token revocation and account suspension or a permanent ban, and for Google the loss of every service tied to that account. Use an account you can afford to lose (a throwaway account for Google). Relay asks you to confirm this risk before each of these sign-ins. See **[docs/SUBSCRIPTION-OAUTH.md](docs/SUBSCRIPTION-OAUTH.md#claude-code-and-antigravity-sign-in)**.

## OAuth Providers

relay-ai supports OAuth providers that use device-code sign-in, so you can connect an existing subscription without pasting an API key. See **[docs/SUBSCRIPTION-OAUTH.md](docs/SUBSCRIPTION-OAUTH.md)** for setup details.

In `relay-ai ui`, select one of the OAuth providers and click **Get sign-in code**. Relay AI shows the code with a Copy button; click **Open sign-in page**, paste the code in the provider's page, and return to the UI while it finishes connecting.

Device code flows for existing subscriptions:

```bash
relay-ai providers auth github-copilot   # GitHub Copilot
relay-ai providers auth openai-oauth     # ChatGPT Plus / Pro
relay-ai providers auth xai-oauth        # xAI SuperGrok
relay-ai providers auth cline-pass       # ClinePass account
relay-ai providers auth claude-code      # Claude subscription (browser sign-in, paste the code back)
relay-ai providers auth antigravity      # Antigravity (Google account — read the warning below)
```

**More than one account.** Add `--new` to sign in a second account of the same provider (for example a work and a personal ChatGPT), then give each a name you will recognise:

```bash
relay-ai providers auth openai-oauth --new
relay-ai providers rename openai-oauth-2 "ChatGPT (personal)"
```

The same person can't be added twice, expired sign-ins stay visible in `relay-ai ui` with a **Sign in again** button, and the web UI shows who each account is. Details, API-key and OpenCode accounts, and a work + personal ChatGPT walkthrough are in **[docs/ACCOUNTS.md](docs/ACCOUNTS.md)**.

### Codex CLI (`relay-ai codex`)

Launch [OpenAI Codex CLI](https://developers.openai.com/codex/cli) with registry providers. Requires `npm install -g @openai/codex`.

```bash
relay-ai providers add    # Anthropic, xAI, OpenAI, etc.
relay-ai codex            # pick provider + model → Codex TUI
```

### Claude Desktop app (`relay-ai claude-app`)

Launch **Claude Desktop** (macOS, Windows, or Linux) with registry providers:

```bash
relay-ai claude-app
```

This command automates the "Third-Party Inference" (Developer Mode) setup. It temporarily configures Claude Desktop to point at a local gateway, launches the app, and exposes the selected model followed by your available saved favorites (up to 50 models total).

- **Selected + favorites:** The selected model is listed first; duplicates and unavailable favorites are skipped. Claude Desktop ultimately controls which discovered model it activates initially.
- **Effort levels:** Claude Desktop shows an effort slider only for Claude models, so other models with adjustable effort are listed once per level (e.g. `GPT-6 Sol Low`, `GPT-6 Sol High`) — every level for the selected model, medium and the two above it for each favorite. Each entry always runs at its level.
- **Keep the terminal open:** The proxy runs in the foreground.
- **Ctrl+C to restore:** When you're done, press `Ctrl+C` in the terminal to automatically restore Claude Desktop to its normal Anthropic cloud mode.
- **Cleanup:** If the terminal crashes, run `relay-ai claude-app --restore`.

For manual network setups (e.g., remote cloud desktop), you can still use `relay-ai server`. See the full [Claude Desktop Setup Guide](docs/CLAUDE_DESKTOP_SETUP.md).

relay-ai writes a **temporary** profile (`~/.codex/relay-ai-launch.config.toml`) and removes it when Codex exits. After a crash: `relay-ai codex --restore`.

**Sandbox / network:** `relay-ai codex` defaults to **`danger-full-access`** (profile + `-s` flag) so shell tools like `curl`, `nlm`, and npm can reach the network. Override for one session:

```bash
relay-ai codex -s workspace-write
```

Pass Codex flags directly after `relay-ai codex` — you do **not** need `--` before `-s`. Codex’s `--dangerously-bypass-approvals-and-sandbox` also passes through if you need it.

Full details: **[docs/CODEX.md](docs/CODEX.md)** — CLI + desktop app, configs, restore, sandbox, routing.

For agent / alef-agent integration (boot flags, NDJSON, JSONL): **[docs/AI-AGENTS.md](docs/AI-AGENTS.md)** and `relay-ai --ai`.

### ChatGPT desktop app / Codex mode (`relay-ai codex-app`, alias `relay-ai chatgpt`)

> OpenAI merged the standalone Codex app into the ChatGPT desktop app on 2026-07-09 — it's now named "ChatGPT" on disk (bundle id and config format unchanged) and opens in Codex mode for existing Codex users. `relay-ai codex-app` and `relay-ai chatgpt` are the same command.

Launch the **ChatGPT app in Codex mode** (macOS, Windows, or Linux) with registry providers:

```bash
relay-ai codex-app
```

Unattended launches must be fully specified: `relay-ai codex-app --provider <id> --model <id> --with-native --yes` (or use `--relay-only`).

Patches `~/.codex/config.toml` with backup; **Ctrl+C** in the relay-ai terminal asks whether to close ChatGPT Desktop and restore your config (choose "No, keep session running" to decline and keep going). On Windows, Relay escalates to a guarded force-quit if ChatGPT remains in the tray/background before restoring the config. The app keeps Codex's built-in `openai` provider active so existing conversation history remains visible, and routes the selected model through a foreground local proxy. Use `relay-ai codex-app --config` to preview the configuration and `relay-ai codex-app --restore` for recovery.

Relay keeps idle threads loaded for at least 48 hours by default to avoid the desktop app's `thread not found` error. This can block the other device when you switch between phone and desktop. Run `relay-ai codex-app --set-thread-unload-delay-secs 1800` to save a 30-minute delay for future launches. See [switching between phone and desktop](docs/CODEX.md#switching-between-the-phone-and-desktop) for the tradeoff and one-launch override.

On Linux, Relay supports the packaged ChatGPT desktop app at `/usr/bin/chatgpt` or `/usr/lib/chatgpt/ChatGPT`. When launched from an X11/RDP terminal, Relay uses that terminal's window identity to resolve the active display, so the app opens in the current graphical session even when the inherited `DISPLAY` value is stale. Keep the Relay terminal open while using the app; it owns the local proxy.

To configure the model Codex uses when it launches a sub-agent, build the independent catalog before starting Codex:

```bash
relay-ai subagents
```

The catalog starts empty and has one slot. In mixed native/Relay mode, Codex decides when to launch a sub-agent and Relay routes that child to the configured Codex SubAgent model. Enable **Native + Relay models** in the UI, or pass `--with-native` from the CLI. General Favorites and Codex SubAgent are separate lists.

See **[docs/CODEX.md](docs/CODEX.md)** for CLI vs app differences, file ownership, and troubleshooting.

> **Out of ChatGPT usage?** When the signed-in ChatGPT account hits its limit, the app disables Send for every model — Relay models included. **On macOS, Windows and Linux, Native + Relay mode (`--with-native`, or the same option in `relay-ai ui`) keeps Relay models usable automatically** while you stay signed in. In Relay-only mode or if Relay cannot start the app directly, sign in with an API key or another ChatGPT account instead. See [how it works, the risks and the alternatives](docs/CODEX.md#out-of-chatgpt-usage-keep-working-on-relay-models).

> **MCP tools (Context7, chrome-devtools, the built-in browser, etc.) now work with non-native models.** Codex wraps local `[mcp_servers.*]` tools — and the built-in browser, which is itself exposed as an MCP tool — in a proprietary, undocumented format that only Codex's own ChatGPT backend used to be able to dispatch. relay-ai now translates this format on both the request and response side (splitting the model's flattened tool-call name back into Codex's expected `{namespace, name}` shape), so MCP tools and the browser work through any provider relay-ai routes to, not just Codex's native OpenAI/ChatGPT models.
>
> **Image generation (`image_gen`) works in mixed mode (`--with-native`).** Built-in image generation and editing (`POST /v1/images/generations`, `POST /v1/images/edits`) are forwarded to your signed-in ChatGPT account's native Codex backend, including when a Relay model handles the conversation (availability follows the signed-in ChatGPT account). In Relay-only mode (`--relay-only`), image tool calls still return `404 Not Found`.

**Reasoning effort:** Capable models show Codex's native reasoning picker (low/medium/high, etc.). relay-ai maps your choice to each provider's SDK options and preserves existing `model_reasoning_effort` in Codex config. Claude Code `/effort` and the `relay-ai server` gateway use the same mapping — see the [reasoning section in docs/CODEX.md](docs/CODEX.md#reasoning-effort).

### Google Gemini CLI (`relay-ai gemini`)

Launch the [Google Gemini CLI](https://www.npmjs.com/package/@google/gemini-cli) with registry providers.

```bash
relay-ai gemini
```

Pick provider → pick model → Gemini prompt loop opens. Non-interactive tasks with streaming NDJSON are also fully supported:

```bash
relay-ai gemini --provider google --model gemini-2.5-flash -p "Review this file" -o stream-json
```

For agent / alef-agent integration (boot flags, NDJSON): **[docs/AI-AGENTS.md](docs/AI-AGENTS.md)** and `relay-ai --ai`.

## How it works

### OpenCode Zen / Go filtering

When OpenCode Zen is in your registry, `subscriptionFilter` controls which Zen models appear (`free` = free tier only; default = all Zen models). Add or change Zen via `relay-ai providers`.

> **Note on Zen free models:** As of September 2026, OpenCode restricts its zero-cost free-tier models (`*-free`, `big-pickle`) to the official OpenCode client. Calls from third-party tools return `403 OpenCode's free tier can only be used from within OpenCode`, so **Relay hides these ids from the Zen picker and catalog** — a `free` subscription filter therefore lists nothing. OpenCode Go's free models (for example `minimax-m3.1-flash-free`) are served to third-party clients and stay listed. [Maintainer confirmation](https://github.com/anomalyco/opencode/issues/49621#issuecomment-5723383322) · [Issue #49580](https://github.com/anomalyco/opencode/issues/49580#issuecomment-5723289721). Paid OpenCode Zen models and OpenCode Go subscriptions are unaffected.

Zen, Go, OpenRouter, and Command Code gateways can expose both Chat
Completions and Anthropic Messages. Relay uses current model metadata first, so
newly named models are not forced into a provider-wide format. For requests
Relay translates (OpenAI-format models, and any model used from Codex, Gemini,
or Antigravity), an early protocol or gateway error makes Relay retry the same
provider/account/model once on the sibling endpoint before streaming any
output. Successful choices are remembered for 24 hours; two failed attempts
pause protocol retries for five minutes. Authentication, quota, context,
moderation, and cancellation errors do not trigger a retry. Anthropic-format
models in Claude Code, and the server's direct routes, are forwarded untouched
so prompt caching, beta headers, and thinking keep working; they do not retry
on the sibling endpoint.

### Environment isolation

When you launch, relay-ai builds a clean child environment:

1. Removes 17 conflicting env vars from the child process (Vertex AI, Bedrock, AWS, Foundry, stale Anthropic config)
2. Sets `ANTHROPIC_BASE_URL`, `ANTHROPIC_API_KEY`, and `ANTHROPIC_MODEL` for the session
3. Passes `--model <selected>` to Claude Code as a backup override

When Claude Code exits (normal exit, Ctrl+C, terminal close), your shell is unchanged. No cleanup step. No restore needed.

In `--http-proxy` mode, relay-ai does not replace your Anthropic credential. It removes stale third-party endpoint/cloud overrides from the child process, sets a password-protected loopback proxy plus a temporary CA bundle, points Claude Code at a local sentinel Anthropic host (still forwarded to real Anthropic), seeds the gateway models cache so favorites appear in `/model`, and forwards native Anthropic requests—including their original auth and body—unchanged (restoring Host + billing attribution headers on the way out). Only the selected Relay model and compatible favorites are allowed to use registry provider credentials.

**Caveat: Claude Code persists the model.** relay-ai doesn't edit `~/.claude/settings.json`, but Claude Code saves the model you launched with (via `--model` and `ANTHROPIC_MODEL`). A later bare `claude` launch may still show that model, e.g. `anthropic-opencode-go__deepseek-v4-flash` from a prior relay-ai session. To get back to a first-party default, run `claude --model sonnet` (or your preferred Claude model), or remove the `"model"` key from `~/.claude/settings.json`. If you used the favorites switch menu, Claude Code may also cache the gateway catalog at `~/.claude/cache/gateway-models.json`. Delete that file if `/model` shows stale entries from a dead proxy.

### Model compatibility

OpenCode exposes models through different API formats. relay-ai handles them when it can:

| Model format | Examples | How it works | Label |
|---|---|---|---|
| Anthropic native | Claude, Union Alpha, Qwen, MiniMax (Go) | Direct connection | *(none)* |
| OpenAI chat completions | DeepSeek, Kimi, MiMo, GLM, Grok, GPT-4o (OpenCode OpenAI provider) | SDK adapter proxy (Vercel AI SDK) | `via proxy` |
| OpenAI Responses API | GPT-5.4+, GPT-5.5, Codex, o-series (OpenCode OpenAI provider only) | Same proxy; SDK picks Responses API | `via proxy` |
| Gemini native | Gemini (OpenCode Google provider) | SDK adapter, Gemini native API | `via proxy` |
| Other SDK providers | Cerebras, Perplexity, Bedrock, Vertex, Together AI, etc. | Whatever `api.npm` OpenCode assigns | `via proxy` |
| Not in cloud wizard | GPT, Gemini on OpenCode Zen/Go | Use an OpenCode-configured provider instead (OpenAI/Google in OpenCode config) | `not yet supported` |

The SDK adapter proxy starts on a random local port for proxy-routed models and stops when Claude Code exits. Each `relay-ai claude` session gets its own port, so multiple terminals are fine. (`relay-ai server` uses fixed port `17645`. One server instance per machine.)

### Provider notes

**Mistral (free tier):** Rate limits are tight. Expect HTTP 429 during tool-heavy sessions. Claude Code retries with backoff. That's Mistral throttling, not a proxy bug.

**OpenAI (OpenCode-configured provider):** Configure OpenAI in [OpenCode](https://opencode.ai) with your API key, then pick the OpenAI provider at launch. Newer GPT models use OpenAI's Responses API. The SDK picks `responses` vs `chat` from the model ID. OpenCode catalog IDs can differ from API IDs (e.g. `gpt-5.5-fast` maps to upstream `gpt-5.5`). If you see "model not available", run `relay-ai claude --trace` and check `~/.relay-ai/logs/claude-debug.log`.

`CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1` is set for direct (non-proxy) routes only. Proxy sessions keep tool-search betas.

### API key storage

relay-ai uses [`@napi-rs/keyring`](https://www.npmjs.com/package/@napi-rs/keyring) for the OS credential store. On later runs it checks silently. Key found? Wizard skips the prompt.

| Platform | Credential store | Notes |
|----------|-----------------|-------|
| macOS | macOS Keychain | Optional `~/.zshrc` auto-load line for system-wide availability |
| Windows | Windows Credential Manager | `setx` available as plaintext alternative |
| Linux (desktop) | Secret Service API (GNOME Keyring, KWallet) | Needs a running keyring daemon |
| Linux (headless) | Not available | Falls back to shell profile or session-only |

If the native module fails to load, credential store options are skipped and you get shell profile / session-only storage.

## Configuration

**Provider registry** (no secrets in this file):

```text
~/.relay-ai/providers.json
```

Manage with `relay-ai providers`. API keys are stored in the OS keychain (`keyring:provider:<id>`).

**App preferences** — favorites, last provider/model, server settings, optional server password:

```text
~/.relay-ai/config.json
```

Override the config directory:

```bash
export RELAY_AI_HOME="/path/to/your/relay-ai-home"
```

The OpenCode API key (for Zen/Go) and per-provider keys are stored separately, based on what you chose during setup (Keychain, credential store, or shell profile).

## Troubleshooting

See **[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)** for common issues — especially **“Not logged in”** after accidentally choosing **No** on Claude Code’s custom API key prompt.

Docker / container gateway issues: **[docs/DOCKER.md](docs/DOCKER.md)** (ports, LAN advertise, secrets, Compose logs).

## Upgrading from opencode-starter

If you used the old **opencode-starter** CLI, relay-ai migrates automatically on first run:

- Config moves from `~/.opencode-starter/` → `~/.relay-ai/`
- Legacy Keychain / credential-store entries are read and re-saved under `relay-ai`
- The CLI command is now `relay-ai` (not `opencode-starter`)
- Launch Claude Code with `relay-ai claude` (bare `relay-ai` prints help)

The deprecated `OPENCODE_STARTER_HOME` env var still works as a fallback for `RELAY_AI_HOME`.

## Contributing

Private beta right now. Issues and focused PRs are welcome on GitHub.

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before starting. Submit one feature or fix per PR, and discuss large or security-sensitive changes with a maintainer first.

## Support

If relay-ai saves you time or money, you can help cover the AI bills that go into building and testing it against every provider. Any support is hugely appreciated. 🙏

<a href="https://buymeacoffee.com/jacobbd"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="42"></a>

## Disclaimer

This project and its creator have **no affiliation** with OpenCode, Anthropic, Claude, Google, GitHub, OpenAI, xAI, or any other vendor named or integrated here. Trademarks belong to their respective owners.

relay-ai was built for **education and research**, and mostly for fun. It routes inference through services you configure yourself (OpenCode Zen/Go, OpenCode-configured providers, Vertex AI, and gateways you run locally). Use at your own risk.

## Vibe Coding Alert

Full transparency: this project was vibe coded with AI coding assistants. If you're an experienced developer, you might look at parts of this codebase and wince. That's okay.

The goal was to scratch an itch: launch Claude Code and Claude Desktop (Cowork + Code) against OpenCode backends and Vertex without fighting env vars, proxies, and model discovery. The code works. It's not corporate polish.

If something makes you cringe, open an issue or PR. Human expertise is irreplaceable. For the tone and spirit of this section, see [notebooklm-mcp-cli](https://github.com/jacob-bd/notebooklm-mcp-cli) on the same GitHub org.

## License

MIT

### Relay Free Pool (experimental)

Experimental. One virtual model, **Relay Free Pool**, backed by the free models you add. Relay tries them strictly in your priority order and moves to the next only when one fails before any output reaches you. It is available in Claude Code, Codex CLI, the ChatGPT/Codex app, Claude Desktop, Antigravity, and embedded apps through [Relay Core](docs/CORE.md). Manage it with Test and **+ Add to Pool** in the UI, or run `relay-ai pool --help`. A Test uses one small request, and its saved result stays valid until the endpoint changes. See the [Free Pool guide](docs/FREE_POOL.md) for routing, failover, request costs and the CLI equivalents.
