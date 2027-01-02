# Changelog

## [Unreleased]

### Fixed

- **Copilot plan changes.** Free Pool no longer carries a Free plan's model access into a paid plan. Refresh the Copilot model list to confirm which models have a zero multiplier.

## [0.23.2] - 2027-01-02

### Added

- **Voight.** Add this prepaid provider with `relay-ai providers add voight` or in **Providers & Keys** to load its models. Thanks to [@Seenfinity](https://github.com/Seenfinity) for [PR #115](https://github.com/jacob-bd/relay-ai/pull/115).

### Changed

- **Model catalog.** Refreshed bundled models.dev pricing, context limits and reasoning levels.

### Fixed

- **Free Pool skips limited offers.** Relay now checks for charges after a free allowance or promotion when reading a provider's model list. Previously saved zero prices from Voight stay out of the pool until a refresh confirms free access.
- **Running sessions respect updated prices.** After a catalog refresh, Free Pool skips models that have become paid or lost their verified free status, even if they passed a test earlier in the session.

## [0.23.1] - 2026-12-31

### Added

- **AI API (aiapi.network).** Add this prepaid provider with `relay-ai providers add aiapi-network` or in **Providers & Keys**. You can select the same Claude model separately through AI API and Anthropic. Thanks to [@deepa-wagent](https://github.com/deepa-wagent) for [PR #114](https://github.com/jacob-bd/relay-ai/pull/114).
- **Nodecode.** Add this prepaid provider with `relay-ai providers add nodecode` or in **Providers & Keys**. Choose Cyber v1 for chat. Nodecode checks your key on the first request. Thanks to [@ThomShark](https://github.com/ThomShark) for [PR #113](https://github.com/jacob-bd/relay-ai/pull/113).
- **Vooqi API (伍六七API).** Add this paid gateway with `relay-ai providers add vooqi` or in **Providers & Keys**. Use a GPT-group API key to list the models you can access. Thanks to [@feng2026-3](https://github.com/feng2026-3) for [PR #112](https://github.com/jacob-bd/relay-ai/pull/112).

### Changed

- **Model catalog.** Refreshed the bundled models.dev catalog for pricing, context limits and reasoning levels.

### Fixed

- **Long Codex conversations on OpenCode Go.** Relay now sends the required session ID when summarizing earlier messages for Codex and its sub-agents. If Go reports that a request exceeds the model's context limit, Relay recognizes the error and tries to shorten the conversation before retrying once.

## [0.23.0] - 2026-12-28

### Removed

- **Google Gemini CLI support.** `relay-ai gemini`, its app card in Relay UI and its guide are gone, as announced earlier. Use Antigravity CLI (`relay-ai agy`) instead. Gemini models still work in every other tool, and your providers and favorites are unchanged.

### Added

- **Windows and Linux support for keeping Send available on Relay models.** Launch ChatGPT Desktop in Native + Relay mode to keep using Relay models when your ChatGPT plan runs out. This also works with Microsoft Store installations. Native models still follow your plan limits. Keep the Relay terminal open for the session.

### Changed

- **Less Relay overhead in Codex and Claude Code.** In local benchmarks, the delay Relay itself adds fell by 6–39% for Codex and 8–38% for Claude Code. The API server and Antigravity add about the same as before, within 1.3 ms. Model response time is not affected.
- **Interrupted replies show an error.** A reply cut off by a dropped connection, a provider error or a missing finish signal no longer looks like a completed answer.
- **Turning tools off is respected.** When a client disables tools for a request, Relay passes that on to providers that support it and drops any tool calls the model makes anyway.
- **Antigravity treats JSON after text as text.** A JSON example that follows an explanation is shown instead of being run as a tool call.
- **Unknown prices are not treated as free.** A model whose input or output price is missing no longer counts as free on that basis.
- **Current AI provider libraries.** New installs already received these versions. Relay is now built and tested with them, so a dropped connection is still reported as an error and a reply is kept when a model calls a tool that was turned off.
- **Updated model catalog.** Refreshed the bundled models.dev data for pricing, context windows and reasoning levels.

### Fixed

- **Stopped requests stop at the provider.** Closing or cancelling a client now ends the provider request as well. Many used to keep running in the background.
- **Unusual tool calls reach your tool.** Blank or repeated tool IDs and unreadable arguments are repaired or handed back so the model can correct itself. At a length limit, only the cut-off call is dropped in most tools.
- **Sign-ins are more reliable.** Expired logins refresh and retry in more places, and a refresh no longer overwrites a newer sign-in.
- **Settings and provider edits are safer.** Simultaneous changes no longer overwrite each other, and Free Pool tests keep newer results.
- **Claude Desktop recovery no longer gets stuck.** `relay-ai claude-app --restore` and the next launch recover after a crash and keep a copy of any file they could not verify. An unreadable settings file is left alone instead of being overwritten. Closing a session also works after Claude Desktop encrypts Relay's temporary profile.
- **Newer Claude models work with a Claude Code sign-in again.** Sonnet 5.6 and Opus 5.6 failed in Codex and other tools with "block_binding: Extra inputs are not permitted". Relay no longer sends that setting to the sign-in or to third-party gateways.
- **Gemini and DeepSeek tool use in Antigravity.** Gemini models such as 2.5 Flash no longer fail after their first tool call. DeepSeek no longer fails when it uses a tool without reasoning first, or in long sessions.
- **Accounts sharing a model name stay separate.** The API server no longer sends one account's request through another.
- **Long sessions use less memory.** Old conversation state is released.
- **Codex phone and desktop handoff.** Removed Relay’s 48-hour minimum for idle conversations, which could block the other device. Codex now uses its own idle delay or your existing setting. No launch options are needed.

## [0.22.24] - 2026-12-27

### Fixed

- **Cut-off answers are no longer reported as finished.** Non-streaming Anthropic Messages responses now return `stop_reason: "max_tokens"` when the model hits its output limit, as streaming responses already do. Thanks to [@pcaarvalho](https://github.com/pcaarvalho) for [PR #109](https://github.com/jacob-bd/relay-ai/pull/109).

### Changed

- **Perplexity requests identify Relay.** New and existing accounts send `X-Pplx-Integration: relay-ai` when listing models and chatting with Perplexity. A saved custom value takes precedence. Thanks to [@qirh](https://github.com/qirh) for [PR #111](https://github.com/jacob-bd/relay-ai/pull/111).
- **Updated model catalog.** Refreshed the bundled models.dev data for pricing, context windows, and reasoning levels.

### Documentation and tests

- The [MartLLM guide](https://github.com/jacob-bd/relay-ai/blob/v0.22.24/docs/PROVIDERS.md#martllm) now links to the live catalog and shows current model IDs. Thanks to [@al-global-tech](https://github.com/al-global-tech) for [PR #108](https://github.com/jacob-bd/relay-ai/pull/108).
- The bf16.ai pricing tests now cover both the standard and Fast variants of DeepSeek V4.1 Flash 1214. Relay continues to read prices from the live catalog. Thanks to [@FiendSaws](https://github.com/FiendSaws) for [PR #110](https://github.com/jacob-bd/relay-ai/pull/110).

## [0.22.23] - 2026-12-25

### Added

- **Scrokroad built-in provider template.** Add Scrokroad via `relay-ai providers add scrokroad` or **Add provider** in `relay-ai ui` (`https://api.scrokroad.com/v1`, live model discovery from `/models`). Thanks to [@pcaarvalho](https://github.com/pcaarvalho) for [PR #106](https://github.com/jacob-bd/relay-ai/pull/106).
- **TrustedRouter built-in provider template.** Add TrustedRouter via `relay-ai providers add trustedrouter` or **Add provider** in `relay-ai ui` to use chat models from many makers with one key. Thanks to [@jperla](https://github.com/jperla) for [PR #107](https://github.com/jacob-bd/relay-ai/pull/107).

### Changed

- **Relay models keep working when your ChatGPT plan runs out, with no flag needed (macOS).** `relay-ai codex-app --with-native`, and **Native + Relay** in `relay-ai ui`, now keep Send available for Relay models automatically. OpenAI's own models still stop until your usage resets. In this mode, closing Relay's terminal also closes ChatGPT. If the new way of starting ChatGPT fails, Relay opens it normally, and it warns you if it can't read the app's usage. The `--codex-usage-unlock` flag is no longer needed: it is still accepted but only prints a notice. See [how it works and the risks](https://github.com/jacob-bd/relay-ai/blob/main/docs/CODEX.md#out-of-chatgpt-usage-keep-working-on-relay-models).
- **Updated model catalog.** Refreshed models.dev metadata for model pricing, context windows, and supported reasoning levels.

## [0.22.22] - 2026-12-24

### Added

- **Experimental: keep using Relay models when your ChatGPT plan runs out (macOS).** The ChatGPT desktop app disables Send for every model once your plan is out of usage, including Relay models that don't use it. `relay-ai codex-app --with-native --codex-usage-unlock` keeps Send available while you stay signed in. OpenAI's own models still stop until your usage resets, and nothing is changed while you have usage left. It is off by default, and we're running it for a while to see how well it works. See [how it works and the risks](https://github.com/jacob-bd/relay-ai/blob/main/docs/CODEX.md#out-of-chatgpt-usage-keep-working-on-relay-models).
- **bf16.ai built-in provider template.** Add bf16.ai via `relay-ai providers add bf16` or **Add provider** in `relay-ai ui` to load its uncensored open-weight models. Thanks to [@FiendSaws](https://github.com/FiendSaws) for [PR #105](https://github.com/jacob-bd/relay-ai/pull/105).
- **MartLLM built-in provider template.** Add MartLLM via `relay-ai providers add martllm` or **Add provider** in `relay-ai ui` to use chat models from many makers with one key. Thanks to [@al-global-tech](https://github.com/al-global-tech) for [PR #104](https://github.com/jacob-bd/relay-ai/pull/104).

### Changed

- **Updated model catalog.** Refreshed models.dev metadata for model pricing, context windows, and supported reasoning levels.

## [0.22.21] - 2026-12-23

### Added

- **Straitly built-in provider template.** Add Straitly via `relay-ai providers add straitly` or **Add provider** in `relay-ai ui` to load the models available to your key. Claude Code lists Straitly and Anthropic separately when both offer the same model. Thanks to [@HashimSyedUBC](https://github.com/HashimSyedUBC) for [PR #103](https://github.com/jacob-bd/relay-ai/pull/103).

### Changed

- **Updated model catalog.** Refreshed models.dev metadata for model pricing, context windows, and supported reasoning levels.

## [0.22.20] - 2026-12-22

### Added

- **AIGROW built-in provider template.** Add AIGROW via `relay-ai providers add aigrow` or **Add provider** in `relay-ai ui` (`https://aigrow.gg/v1`, live model discovery from `/models`). Thanks to [@guglielmo-io](https://github.com/guglielmo-io) for [PR #101](https://github.com/jacob-bd/relay-ai/pull/101). Claude Code’s model switcher keeps AIGROW and Anthropic entries separate when both offer the same model.

### Changed

- **Atlas Cloud API key link.** When you open this link, three fixed UTM tags tell Atlas Cloud that the visit came from Relay AI. The tags are the same for everyone. They do not identify individual users, track Relay usage, or send prompts, API keys, or model activity. Relay makes no new background requests. Atlas Cloud’s [privacy policy](https://www.atlascloud.ai/privacy) applies when you visit its site. Thanks to [@binyangzhu000-sudo](https://github.com/binyangzhu000-sudo) for [PR #102](https://github.com/jacob-bd/relay-ai/pull/102).

## [0.22.19] - 2026-12-21

### Added

- **Hopscotch built-in provider template.** Add Hopscotch via `relay-ai providers add hopscotch` or **Add provider** in `relay-ai ui` (`https://api.hopscotchlabs.ai/v1`, live model discovery from `/models`). Thanks to [@robpalumbowow](https://github.com/robpalumbowow) for contributing [PR #100](https://github.com/jacob-bd/relay-ai/pull/100).

## [0.22.18] - 2026-12-18

### Fixed

- **Gemini Helium.** Relay recognizes both `gemini-helium` and `gemini-4-helium`. The refreshed models.dev catalog includes all five thinking levels for Google's `gemini-helium`, from minimal through xhigh.
- **Mistral 5 Flash and Nano.** Relay now sends the selected reasoning effort (low, high, or max) through the updated Mistral SDK.
- **Cerebras Inkling 2 Small.** The reasoning picker now includes minimal, xhigh, and max alongside the previously available levels.

## [0.22.17] - 2026-12-18

### Added

- **Account-scoped model display names.** Rename or reset a model's label in **Providers & Keys → Models**, `relay-ai ui`, or `relay-ai providers` without changing its model ID, routing, favorites, or the provider's current name. Overrides stay with the provider account and survive model refreshes. Thanks to [@Om-Chavan501](https://github.com/Om-Chavan501) in [PR #98](https://github.com/jacob-bd/relay-ai/pull/98).
- **Cheaper Inference built-in provider template.** Add Cheaper Inference via `relay-ai providers add cheaper-inference` or **Add provider** in the UI (`https://api.cheaperinference.com/v1`). Model discovery requests streaming text models with tool use, keeps Chat Completions models, and preserves per-million input, output, and cache prices. Thanks to [@fab-keak](https://github.com/fab-keak) in [PR #99](https://github.com/jacob-bd/relay-ai/pull/99).

## [0.22.16] - 2026-12-12

### Added

- **Atlara built-in provider template.** Add Atlara via `relay-ai providers add atlara` or **Add provider** in `relay-ai ui` (`https://api.atlara.ai/v1`, live model discovery from `/models`).

## [0.22.15] - 2026-12-10

### Added

- **Atlas Cloud built-in provider template.** Add Atlas Cloud via `relay-ai providers add atlascloud` or **Add provider** in `relay-ai ui` (`https://api.atlascloud.ai/v1`, live model discovery from `/models`). Thanks to [@binyangzhu000-sudo](https://github.com/binyangzhu000-sudo) in [PR #96](https://github.com/jacob-bd/relay-ai/pull/96).

## [0.22.14] - 2026-12-02

### Fixed

- **ChatGPT/Codex app chats no longer get stuck with "Tool result is missing for tool call …".** The app can record a message while a tool is still running (for example the handoff note it adds when a voice session ends, or an image a tool returned during a batch of parallel calls). Relay passed these through in that order, which put a message between a tool call and its result. Claude and other providers reject that, and every later turn in the chat then failed before reaching the provider, whichever model you switched to. Relay now places such messages right after the pending tool results, so affected chats work again without starting over.

## [0.22.13] - 2026-12-01

### Fixed

- **Fixed usage reporting for free accounts.**

## [0.22.12] - 2026-11-25

### Added

- **Manual model support for Google Vertex AI (Claude) in the Web UI.** Enabled the Provider Catalog's **Add model manually** panel for Vertex AI using gcloud Application Default Credentials (no API key required), with automatic Claude display names when left blank and the same validation, `Manual` badge, and removal controls as other providers.

### Fixed

- **Vertex AI model refresh now detects newly allowed and revoked Claude models.** Refreshing Google Vertex AI (Claude) from the Web UI (**Refresh** / **Refresh all**), launch pickers, or `relay-ai providers refresh-models` now probes Vertex AI across your saved list plus any missing entries from Relay's built-in Claude lineup (such as Claude Haiku 5.5), automatically adding newly confirmed models and removing explicitly refused ones while leaving the saved list untouched on auth errors, rate limits, or outages. Added and removed models are reported in both CLI and Web UI refresh feedback.

## [0.22.11] - 2026-11-21

### Added

- **`--pool` flag across every supported tool (including Native + Relay mode).** `claude`, `claude-app`, `codex`, `codex-app` (`chatgpt`), `gemini`, `agy`, `antigravity`, and `antigravity-ide` now all accept `--pool` to launch directly on the Relay Free Pool (even when additive pool inclusion is switched off). Tools that support Native + Relay mode (`claude --pool --http-proxy` / `--with-native`, `codex --pool --with-native`, and `codex-app --pool --with-native`) can now launch on Relay Free Pool alongside native models from both CLI and the Apps & Launch UI, which also adds a **`🏊 Relay Free Pool`** quick-pick button to every tool's model selector. Gemini CLI routes `relay-free-pool` through the shared Core pool model.
- **SSE & WebSocket keepalives during pool failover.** Streaming pool requests now send periodic keepalives after a 1.5s grace period while failing over before content commits — spec-compliant `event: ping` for Claude Code, Claude Desktop, and Server Anthropic; W3C `: keepalive` comments for Codex HTTP and Server OpenAI Chat; and RFC 6455 WebSocket `ping` frames for Codex WebSocket (Mixed mode & `codex-app`) — preventing client headers/read timeouts from aborting failover early. If all members fail after headers are sent, each surface emits its protocol-native stream error event cleanly.
- **Batch pool health check & eviction UX ("Test pool" / "Retest all" + `pool clean`).**
  - The Free Pool UI now includes **Test pool** (tests untested and disabled members) and **Retest all** (re-audits Ready models too while preserving valid receipts on transient 429/5xx/timeouts), with live per-row progress, latency badges, a **Stop** button, and automatic per-provider skipping on rate limits.
  - Separate **Disabled** (provider-rejected) and **Unavailable** (missing from catalog / offline) banners with confirmed batch removal (`Remove disabled (N)…` / `Remove unavailable (N)…`) and highlighted row actions.
  - CLI parity: `relay-ai pool verify --all` (with `SIGINT` handling, skipping unavailable ghosts, preserving Ready receipts on transient errors) and `relay-ai pool clean [--disabled] [--unavailable] [--dry-run]`.

### Fixed

- **Unified pool failover timeouts & context-overflow classification.** Unified `ClaudePoolRuntime` onto shared `DEFAULT_POOL_LIMITS` (`15s` first-content, `20s` idle, `90s` total) and fixed HTTP 400 context-overflow classification to inspect `responseBody` alongside `message`.
- **Permanent test failures now mark pool members `Disabled` immediately, and removing members cleans up `health.json`.** Sanitized `PoolFailure` classifications now propagate out of `probePoolModel`, `verifyPoolMember`, and `testModel` into `PoolHealthStore` for saved pool members, and removing a member clears its persisted disabled record so stale entries never linger or affect re-added models.
- **Rich test-result hover popover across Providers and Free Pool.** Hovering or focusing any test badge (`✓ Passed`, `⚠ No tools`, `✗ Failed`, `⏱ Try again`, `Untested`) or Free Pool member status pill now opens a floating details card showing model availability, tool-call confirmation, confirmed vs. unconfirmed context window size, timestamp/latency, and — on any failure — the last failure reason.
- **Tool-calling check & Free Pool eligibility enforcement.** `testModel()` now requests `relay_pool_probe` directly with `toolChoice: 'required'` (falling back to auto tool choice if a server rejects `required`, then plain chat if tools are unsupported) instead of inviting models to stop after `"OK"`. Candidates whose latest test returned `toolsPassed: false` now display **`⚠ No tools`** on the Free Pool tab (`✓ Chat only` on Providers) and are blocked from being added to the pool (`canAdd: false` + server-side rejection).
- **Gemini proxy deferred headers & disconnect abort.** `startGeminiProxy` now defers `200 OK` SSE headers on pool routes until the first real chunk arrives (returning HTTP 502 JSON on pre-header pool failures instead of fake candidate text) and wires client disconnects into `abortSignal`.

## [0.22.10] - 2026-11-19

### Added

- **Gemini 4 Neon `xhigh` reasoning effort.** Wired `gemini-4-neon` into the same `low | medium | high | xhigh` path as `gemini-4-hydrogen` across Google, OpenCode Zen, GitHub Copilot, and bridged Antigravity routes.

### Fixed

- **Codex built-in image generation and editing (`image_gen`) now work in mixed mode (`--with-native`).** Mixed-mode Codex CLI and ChatGPT Desktop sessions now forward `POST /v1/images/generations` and `POST /v1/images/edits` (with the allowlisted `x-codex-image-turn-id` header) to the signed-in native ChatGPT backend, including when a Relay model handles the conversation. Relay-only mode still returns `404 Not Found`.
- **Multi-image Vertex Claude turns no longer fail with `Bad Request (HTTP 400)`.** Claude routes now cap combined inline image base64 bytes at `18 MB` per request (`10 MB` on reactive retry) so histories with many individually under-10 MB images shrink under Vertex AI's 30 MB / Anthropic's 32 MB request limit while keeping typical 1–3 image turns byte-identical for prompt caching.
- **Google/Vertex JSON-array error bodies (`[{"error": {"message": "..."}}]`) now surface their real error message** instead of collapsing to generic `Bad Request (HTTP 400)`.

## [0.22.9] - 2026-11-17

### Fixed

- **Codex CLI Vertex and single-model proxy launches now pass `contextWindow` into the proxy.** Those paths omitted it, so auto-summarize and overflow trim saw `window <= 0` and skipped; oversized chats could hit the provider untrimmed (the App / favorites paths already passed the window).

## [0.22.8] - 2026-11-17

### Fixed

- **Screenshots returned by Codex custom tools no longer ship as base64 text.** The Responses adapter moved images out of regular tool results but not `custom_tool_call_output` items, which is how `functions.exec` returns `view_image` output. A 1.2 MB screenshot became roughly 855K text tokens and pushed a 1M-context session over the provider limit; the estimator counted it as one image, so the overflow retry resent the same body. Both tool-output shapes now reattach images as real image parts.

### Changed

- **Antigravity and Claude Code OAuth now require typing `agree` to an account-ban disclaimer.** Both the terminal and web UI spell out token revocation, suspension or permanent ban, and for Antigravity the loss of every Google service tied to the account. Sign-in does not start until the user types the phrase; the old boolean confirmation is rejected server-side.

## [0.22.7] - 2026-11-16

### Added

- **`relay-ai --ai` skill documents Codex context management** (auto-summarize triggers, `RELAY_AI_AUTO_SUMMARIZE`, `context_length_exceeded`, oversized images).
- **Codex relay auto-summarize (#94, #95).** When a request would exceed ~85% of the model's window, or a chat switches model vendor (e.g. GPT → Claude) with a large history, relay summarizes the oldest history with the same model and keeps recent turns, tool-call pairs, host context (AGENTS.md, environment) and history-only tool definitions intact. The summary is saved per conversation and reused byte-for-byte while it fits, so prompt caching keeps working. `RELAY_AI_AUTO_SUMMARIZE=off|overflow|all` (default `all`).
- **Live Claude thinking in the Codex app (#93).** Reasoning summaries now stream as they arrive (they were buffered until the turn ended), and first-party Claude routes request `thinking.display: "summarized"` (Opus 4.7+ defaults to hidden).
- **Prompt-cache usage in Codex trace logs (#92):** `usage=in out cacheRead cacheWrite` on every relay response line, streaming and non-streaming.
- **Oversized images are shrunk instead of failing the turn.** Images over Claude's 10 MB base64 limit are resized deterministically with the optional `sharp` dependency (long edge 2576/1568 px); without `sharp` they become a short text note. Any provider's image-size refusal triggers one shrink-and-retry.
- **Images are kept small for every model, not only Claude.** Non-Claude relay routes shrink images over 3 MB (long edge 2048 px) and keep all images in one request under 7 MB together — splitting that budget evenly across images, and only as a last resort turning the oldest into a text note. Some OpenAI-compatible gateways cap request bodies near 10 MB and answer with a misleading `Invalid JSON body`; that, `413` and other "too large" refusals now trigger one tighter shrink-and-retry. Without `sharp`, non-Claude images are left untouched.
- **Text-only models no longer fail on chats that contain images.** When a model refuses images (`not a multimodal model`, `does not support image input`, …) relay retries once with each image replaced by `[image removed: this model can't read images]`, and drops images up front for that model for the rest of the session. Switching an image-heavy chat to a text-only model (e.g. GLM) now just works.
- **Reasoning effort for Qwen3 and newer on OpenAI-compatible servers.** Qwen3+ thinking models (not Instruct/Coder snapshots) served by vLLM, SGLang or similar gateways without models.dev metadata now get none/low/medium/high (default high), sent as `reasoning_effort`. `none` turns thinking off; some servers treat low/medium/high the same.

### Fixed

- **Codex no longer retries an oversized prompt five times (#95).** "Prompt is too long" now reaches Codex as `context_length_exceeded` on stream, thrown-error and non-stream paths; relay first summarizes and retries once under the same response id.
- **The context guard counts tool definitions and learns real token density (#95).** It previously ignored ~120k tokens of tool schemas and assumed 3 chars/token, so a 1.2M-token chat (1.95M chars) was sent untrimmed. Images nested in tool results are counted as images, not base64 text.
- **Compaction trimming no longer counts the tools it strips.**
- **Large Codex WebSocket history frames are accepted** (cap raised from 4 MB to 32 MB, enforced across fragments).
- **"Prompt too long" and image-size errors are never retried on the other protocol** by dual-protocol gateways.
- **Provider errors sent as `{"error": "..."}` or `{"errors": [{"message": "..."}]}`** now show their reason instead of just `Bad Request`.

## [0.22.6] - 2026-11-12

### Added

- **Gemini 4 Hydrogen Extra (`xhigh`) reasoning effort across Core and CLI tools.** `gemini-4-hydrogen*` now exposes `['low', 'medium', 'high', 'xhigh']` in Relay Core (`listRelayModels`, `createRelayModel(..., { reasoning: 'xhigh' })`), Codex CLI / Codex App catalogs (`src/codex/catalog.ts`, `src/codex/favorites-catalog.ts`), Antigravity bridged routes (`src/antigravity/anthropic-to-cloudcode.ts`), Claude Code, and Gemini CLI (`src/gemini-proxy.ts`). To bypass `@ai-sdk/google`'s client-side `minimal | low | medium | high` schema restriction, `withProviderRequestDefaults` ferries `'xhigh'` via an internal request header that `wrapGoogleThinkingLevelFetch` and `createCloudCodeFetch` strip before restoring `generationConfig.thinkingConfig.thinkingLevel = 'xhigh'` on the wire. Gemini 4 Argon and Gemini 3 models keep `['low', 'medium', 'high']`.

### Changed

- Share the process-liveness check used by pool health and Claude pool session locks. This removes duplicate code without changing behavior (PR #91).

### Fixed

- **Antigravity Plan Usage now aligns with Antigravity / AGY and stops duplicating `Gemini 4 models`.** `antigravityUsage()` queries Google's grouped quota endpoint (`v1internal:retrieveUserQuotaSummary`) first and renders the actual `Gemini (5h)`, `Gemini (weekly)`, `Claude / GPT (5h)`, `Claude / GPT (weekly)`, and `Gemini 4 Argon (weekly)` windows; the `fetchAvailableModels` fallback also merges `gemini-4-hydrogen-*` into the `gemini` pool so it no longer renders a duplicate `Gemini 4 models` row.
- **Relay UI Plan Usage rows now label percentages explicitly as `% used`.** Added `used` next to each percentage in `src/ui/public/app.js` and widened the percentage column in `src/ui/public/style.css` so it aligns clearly with the CLI output and distinguishes consumed quota from Antigravity's `% Remaining` display.

## [0.22.5] - 2026-11-09

### Fixed

- **The ChatGPT/Codex desktop app no longer fails every request with "Reconnecting 5/5".** Current Codex app builds add app-generated `function_call_output` items (page context such as `codex_apps_open_page`) that have no `call_id` and no matching tool call. Relay assumed every tool output carried a `call_id`, threw `Cannot read properties of undefined (reading 'lastIndexOf')`, and answered each request with HTTP 500, for every model and provider. Such outputs are now passed to the model as plain context text, and `splitToolUseId` tolerates a missing id.
- **GitHub Copilot models use the context window Copilot reports** instead of a guessed size.

### Added

- **`docs/OPENCLAW.md`: using Relay and the Relay Free Pool as an OpenClaw provider.** Covers gateway authentication, the OpenClaw config, how the pool's per-member context check works, and that reasoning effort is not forwarded on the OpenAI Chat Completions route (it always runs members at their provider default).

## [0.22.4] - 2026-11-08

### Added

- **Relay Free Pool is a launch choice for every launcher in the UI.** Claude Code CLI, Codex CLI, Claude Desktop, ChatGPT/Codex App and Antigravity (app, IDE and CLI) now list **Relay Free Pool** as a searchable model when the pool is on and at least one member has a valid Test result. The CLIs use `--pool`; the apps and Antigravity start on the pool when launched with `--provider relay-free-pool --model relay-free-pool`. Gemini CLI has no pool target and is refused with a clear message.

### Changed

- **The Relay UI that a tool launch starts now closes with it.** Each tool launch (CLI, desktop app or IDE launcher) registers as a user of the background UI; when a launch exits it deregisters, and if the UI was started by a tool launch and no other live launch still uses it, the UI shuts down. A UI started with `relay-ai ui` is never closed automatically, and a killed launcher (SIGKILL) leaves the UI until the next launch prunes its entry.

### Fixed

- **Pool Test results no longer carry a misleading expiry date.** Results never lapsed with time (the code ignored the saved `expiresAt`), but new results wrote "verified + 24h" and the pool API returned it, so the file and API looked as if members had expired. New and loaded results now store a fixed never-expires value and the pool API no longer returns the field.

## [0.22.3] - 2026-11-08

### Added

- **`relay-ai ui stop` command and UI shutdown.** Shutting down a running Relay UI server is now supported directly via `relay-ai ui stop` (as well as `relay ui stop` and `relay ui close`) and via a **Shut down UI** button in the web interface sidebar. When `relay ui` connects to an already-running server (such as one launched by a CLI tool), it now displays instructions on how to shut it down.
- **Clear logs button in Relay Free Pool Activity.** Added a **Clear logs** button to the Pool Activity view that clears `pool-activity.jsonl` on demand and refreshes the log list immediately with toast feedback.
- **Pool activity log shows dates and includes a Refresh button.** Entries in the Pool Activity UI now display both date and time (e.g. `Nov 8, 05:45:50 PM`) with full localized timestamps on hover, and a new **Refresh** button with real-time feedback allows checking the latest log entries on demand alongside automatic 5-second polling while the tab is open.
- **Stable Relay UI port.** `relay-ai ui` now defaults to `127.0.0.1:17646` instead of a random port, so bookmarks and saved browser logins survive restarts. If that port is taken by something else it falls back to a random free port. `RELAY_AI_UI_PORT` pins an exact port (a busy pinned port is an error). Tool launchers start or reuse the UI through the same path, so they use it too.
- **Unhide all button in the model list.** A one-click **Unhide all (N)** button appears next to **Select non-chat** whenever a provider has hidden models, so a bulk hide can be reversed without ticking rows.

### Fixed

- **Keyless custom endpoints and Kilo Code no longer send a fake key.** A custom OpenAI-compatible endpoint added with a blank API key was stored with the placeholder `local` and sent as `Authorization: Bearer local` when listing models and chatting. Strict servers reject that (OVHcloud answers 403, shown as "API key was rejected"; Kilo answers 401). Relay's internal `local` and `anonymous` markers are now never sent as credentials (`src/no-key-sentinel.ts`).
- **Server URL is the last thing a tool launch prints.** The `Server available at <url>` line used to print once before setup output and got buried. Claude Code, Claude Desktop, Codex CLI, Codex App, Gemini and Antigravity now print it at the end of their launch output, once.
- **"Free Models Only" checkbox no longer persists across providers or sections.** Toggling "Free models only" under a provider's model catalog now properly scopes to that provider and clears automatically when switching to a different provider or navigating away to another section.

## [0.22.2] - 2026-11-08

### Fixed

- **Codex Free Pool handles existing threads with native OpenAI state and large images.** Switching an existing Codex conversation to `relay-free-pool` after earlier native OpenAI turns no longer fails with `503 Free pool could not complete this request safely` when the history contains opaque `reasoning.encrypted_content` or undecodable `compaction.encrypted_content` alongside readable messages, and `PoolContinuationStore` now excludes base64 `input_image` payloads from the 4 MB text snapshot cap so multi-image conversations can continue across turns.
- **Free Pool admission errors appear in `relay-ai pool log`.** Route preparation failures thrown during lazy admission are now recorded per member instead of being silently omitted from the pool activity log.
- **No vertical dead space in the Free Pool UI card when the gateway is running.** Scoped `.pool-hint`'s horizontal `flex-basis: 260px` to the effort row so the server-running notice inside the column-layout **Enable Relay Free Pool** card no longer inflates the card height by 260px.

## [0.22.1] - 2026-11-08

### Added

- **Relay Free Pool is a gateway model.** While the pool is enabled and at least one member has a passing Test, `relay-ai server` and the Docker gateway advertise one `relay-free-pool` model on both `GET /anthropic/v1/models` and `GET /openai/v1/models`. It answers `/anthropic/v1/messages` through the Claude pool runtime and `/openai/v1/chat/completions` through the Core pool model, with the same priority order, saved Test receipts, cooldowns and failover as the pool in launched tools. Provider, favorites and free-only server filters do not hide the pool. The pool stays off by default; change its members, then restart the gateway from the Server tab.

### Fixed

- **The Docker and server admin UI can manage the Free Pool.** The Enable checkbox, Test, Add, Remove and reorder controls were hidden in server admin mode even though the pool settings live in the same data volume as the gateway catalog. They are now shown, so the pool can be enabled, tested and edited from the container UI.
- **Plain Chat Completions answers no longer carry `reasoning_content: []`.** When a model produced no reasoning, the OpenAI adapter treated the empty array as reasoning and added the field to every response. It now omits the field unless there is reasoning to show.

### Upgrade notes

- No migration needed. Rebuild or reinstall, enable Relay Free Pool if wanted (it remains off by default), and restart a running gateway after changing pool members so its advertised model list reflects them.

## [0.22.0] - 2026-11-07

### Added

- **Plan usage for signed-in accounts.** Relay can now show how much of each subscription allowance you have used and when it resets: Claude Code (5-hour and weekly), ChatGPT (5-hour, weekly, 30-day), Antigravity (per model group, with Gemini 4 as its own allowance on plans that have one), GitHub Copilot (monthly premium requests) and xAI SuperGrok (weekly limit plus extra usage credits). Usage is checked only when you ask, and once when an account is signed in or first shown; Relay never polls in the background. The last reading is saved in `usage.json` in the Relay folder (no tokens). A failed check keeps the last good reading and says why (sign in again, access denied, rate limited).
  - `relay-ai ui`: each signed-in provider card shows a usage bar per allowance, with percent used, reset time and a **Refresh** button.
  - `relay-ai providers usage [id] [--json] [--saved]` checks now (`--saved` shows the last reading without a network request).
  - Relay Core: `getRelayAccountUsage({ providerIds })` checks on demand; `readRelayAccountUsage({ providerIds, fetchMissing })` returns saved readings with no network request, checking once only for accounts never checked; `supportsAccountUsage(providerId)` says whether an account has usage. Overlapping checks of one account share a single request. See `docs/CORE.md` → Account usage. Alef is the first consumer ([alef-agent#320](https://github.com/jacob-bd/alef-agent/issues/320)).

### Changed

- **Free Pool reordering is instant.** Dropping a row (or using ↑/↓ or Alt+Arrow) updates the list immediately and saves in the background; only the pool list is redrawn, and a failed save restores the previous order. Saving a new order, removing a member, or changing effort or on/off no longer loads the whole provider catalog, which was the cause of the 3–5 second delay.
- **Clearer drop targets in the Free Pool.** While dragging, a line shows where the row will be inserted between two models; dropping onto the middle of another row shows a dashed highlight, meaning the dragged model takes that row's position.

### Fixed

- **xAI usage matches Grok's own usage page.** xAI leaves out fields whose value is zero, so a missing percentage now reads as 0% used instead of unknown. The allowance is labelled **Weekly limit**, and the prepaid balance appears as **Extra usage credits** in US dollars. The bar stays percentage-only because xAI does not report a credit total.
- **GitHub Copilot free plans** no longer show premium requests as 100% used when the plan includes none.
- **The configured server address is visible.** Ollama, LM Studio and other providers whose address can be edited now show the current address on their provider card and next to **Edit** in the card's settings, instead of only inside the edit form.

### Upgrade notes

- No migration needed. `usage.json` is created on the first usage check. Embedded Core consumers should feature-detect `readRelayAccountUsage` when they may load an older Relay.

## [0.21.2] - 2026-11-07

### Added

- **Relay UI stays available while you use a tool.** Launching Claude Code, Codex, the ChatGPT or Claude apps, Gemini or Antigravity now makes sure a Relay UI server is running, so you can change providers, favorites or the pool live. It starts quietly in the background (no browser window), keeps running after the tool exits, and is reused by later launches. The terminal shows its address before the tool starts. Set `RELAY_AI_NO_UI=1` to skip it; non-interactive runs and `--dry-run` never start it.
- **`relay-ai ui` connects to a running UI.** If one is already running, the command opens your browser on it and leaves it running instead of starting a second one. Otherwise it starts a new one as before. Either way, the last line of output is `Server available at http://127.0.0.1:<port>`.
- **Drag to reorder Free Pool members.** In `relay-ai ui`, hold a pool row by its grip and drop it where you want it. Alt+Up / Alt+Down moves the focused row. The pool API's `move` action now also accepts an absolute `toIndex`.

### Fixed

- **Relay Core reports renamed providers by the name you chose.** `listRelayModels()` used the provider template's short label for `providerShortName`, so two accounts of one provider (e.g. two Antigravity sign-ins) looked identical in embedded consumers such as Alef, and renames never showed. A renamed provider, or a numbered extra account, now reports its own name. Providers you never renamed keep the compact template label.

### Upgrade notes

- No migration needed. Embedded consumers pick up renamed provider names the next time they read the catalog.

## [0.21.1] - 2026-11-07

### Fixed

- **`relay-ai ui` no longer crashes after a model Test.** Measuring context size aborts the probe after the first text token; the AI SDK's sibling promises still rejected with `AbortError`, and that unhandled rejection killed the UI process. Those rejections are swallowed (same pattern as the pool SDK route), and a self-initiated abort still counts as chat.
- **Test-result toasts are readable in light mode.** The toast used a hardcoded dark background while light mode uses dark text, so it looked like a solid black bar. Toasts (and the Free Pool advanced menu) now use theme surface/text tokens.
- **Intelligence scores match dated Artificial Analysis checkpoints.** Providers often keep the marketing id (e.g. NVIDIA `deepseek-ai/deepseek-v4.1-flash`) while Artificial Analysis scores a dated default (`deepseek-v4-1-flash-1017`). Relay now bridges that gap and strips `:batch` / leading `~`, without guessing effort variants (`-high`, `-non-reasoning`). Artificial Analysis's free list still only covers on the order of ~100 scored entries.

### Upgrade notes

- No migration needed. Restart `relay-ai ui` (or reinstall/link) to pick up the fix. Existing Artificial Analysis scores do not need a re-download.

## [0.21.0] - 2026-11-06

### Added

- **Add another account from the provider itself.** A provider that is already set up now stays in the Providers page's "available" list as **Add another account** (API-key providers and OAuth sign-ins). The same-credential and same-person checks still refuse duplicates.
- **Edit server address.** Ollama, LM Studio and other providers that ask for a server address when added can now change it from their card. Relay checks the new address, reads its models, and keeps the old address if that fails. Provider id, key and favorites are untouched.
- **Claude Code and Antigravity sign-ins are listed again** in the web UI and the terminal menu, with their logos and the existing account-ban confirmation. Docs now lead with the ban risk.
- **Context sizes are always shown, and labelled "estimate" unless the provider reported them.** ClinePass sizes are filled from Cline's public model catalog by exact name, falling back to models.dev. A passing **Test** also checks the context size for free models and custom endpoints.
- **Optional intelligence score (Artificial Analysis).** A new **Intelligence** page in `relay-ai ui` lets you paste your own free Artificial Analysis key (stored in your system credential store). Relay downloads the scores to your computer once a day or on **Refresh now**, and shows an `IQ` badge beside each model whose name matches exactly, with a tooltip explaining the score and crediting artificialanalysis.ai. Free plan: about 4 of the 100 daily requests per refresh.
- **Test now also checks tool support gracefully.** A model that chats but cannot call tools (for example `gemma3:4b` on Ollama) now passes as chat-only instead of failing. Ollama models also get their real context size from the local server on Test.

### Changed

- **Pool Activity has its own page.** The Relay Free Pool's "Recent activity" log moved from the Free Pool screen (where it pushed the free-model list down) to a separate **Pool Activity** page in the sidebar.

### Fixed

- **Native + Relay checkbox in the web UI now works (Codex) and the Server autostart checkbox works.** `app.js` is an ES module, so inline `onchange` handlers need `window.*` exports; `setCodexNativeMode` and `setServerAutostart` were missing, so the choice never reached the server (it threw a `ReferenceError` in the console). The launch-card outside-click handler now also lets the label activate its checkbox before re-rendering the cards. A new test verifies every inline handler is exported.
- **Secondary (numbered) provider accounts now show the same logo as the main provider.** For example `openai-oauth-2` fell back to a plain initial because the `-2` suffix was not stripped before the `-oauth`/`-api` lookup, so it missed the OpenAI mark. The logo lookup and the background palette hash now normalize the `-N` suffix first, so every second account (not only OpenAI) shares its provider's logo and colours.
- **Deleting or renaming a provider in the web UI now keeps favorites in sync.** Deleting a provider removes its favorites immediately in the UI and from saved preferences (stale entries previously lingered), and renaming updates the name map and re-renders the favorites and Codex subagent lists.
- The model table was capped at 960px and the Model column swallowed the width; columns now share the space and the price column no longer stacks.
- **Mark free** is hidden on models that are already free (still shown to un-mark your own).

### Upgrade notes

- No migration needed. Restart Relay (`relay-ai ui`, server or CLI) to pick up the changes.
- Claude Code and Antigravity sign-ins carry an **account ban risk** (Anthropic and Google may suspend or ban accounts used this way). Relay asks you to confirm before each sign-in; see `docs/SUBSCRIPTION-OAUTH.md`.
- The Intelligence page is optional and needs your own free Artificial Analysis key. Nothing is downloaded until you add one.

## [0.20.0] - 2026-11-05

### Added

- **Relay Free Pool (experimental).** One virtual model, **Relay Free Pool**, backed by the free models you add. Relay tries them strictly in your priority order and moves to the next only when one fails before any output has been committed.
  - Available in Claude Code, Codex CLI, the ChatGPT/Codex app, Claude Desktop and Antigravity (CLI, app and IDE), and in embedded apps through Relay Core, where `listRelayModels()` lists **Relay Free Pool** and `createRelayModel('relay-free-pool::relay-free-pool')` returns a model that fails over across your members (see `docs/CORE.md`). Turn it on once and it is offered in every supported launch; pick it to use it.
  - The pool advertises the largest member's context window minus a 10% reserve, so one small member never caps a pool of large models. Each request is still checked against every member's own window, and a member too small for it is passed over for that request.
  - Manage it on the **Free Pool** page in `relay-ai ui`, or with `relay-ai pool add`, `pool move`, `pool test`, `pool verify`, `pool enable`, `pool disable`, `pool status` and `pool candidates`.
  - Members are free models: zero-price catalog entries, your own local or LAN endpoints, and provider free access with no billing path. **Mark free** on the Providers page declares a model free yourself, and it still needs a Test before it routes.
  - A Test sends one small request (up to 1024 output tokens); for the pool it must also produce a harmless tool call, so text alone is not enough. The saved result does not expire with time; it stays in force until the endpoint changes or the member is removed.
  - A member the provider says is gone (model retired, free promotion ended, not in your plan) is shown **Disabled** with the reason and skipped by every launcher until a passing Test. Rate limits, server errors, timeouts and rejected requests only cool it down temporarily.
  - Failover is bounded: at most 8 attempts, 20 seconds to first content, 20 seconds idle, 60 seconds total and a 64 KB buffer before output is committed. A rate limit or exhausted credit cools the whole provider account.
  - `relay-ai pool log` shows the current model and each failover, `-f` follows and `-v` prints every request. `relay-ai pool fail` and `relay-ai pool force-fail` simulate failures before any request is sent.
  - Limits: the order is strict, with no balancing; failover is impossible after the first byte reaches the client; free models differ in quality; and the feature is experimental.

- **Free Pool page.** A separate page in `relay-ai ui` lists free models with their account, context size, price and Test result, and shows members in priority order. From there you can Test a model, add or remove members, reorder them, choose the pool effort, measure a context size, read Disabled reasons and see recent activity. The page also has the toggle that adds Relay Free Pool to launches.

### Changed

- **The provider models page is easier to read.** The Model column no longer gets squeezed, the price column is wider and now holds the **Mark free** override, and **Test** sits above its result in one column with evenly spaced row actions.
- **A model Test checks responsiveness only.** Test now sends one small request and reports whether the model answered and whether it produced a valid tool call. It no longer measures the context window as a side effect. Use **Measure context sizes** (Providers page, Free Pool page, or `relay-ai pool context`), which is now also available for free models because the pool needs a trusted size. Built-in paid models still refuse it, since the probe asks for an oversized output.

### Fixed

- **Codex usage limits terminate the request.** Relay now returns a failed Responses event or HTTP 429 when an upstream reports a usage limit, rather than rendering the error as a successful assistant message. Codex SDK calls, including compaction, make one upstream attempt per client request; automatic SDK retries are disabled. A client can still issue a separate retry.
- **Remote compaction works on ChatGPT-login and OpenAI routes.** Codex asks for its compaction summary in a request that those backends reject unless it is streamed. Relay now streams that request over both HTTP and WebSocket, so a long thread gets its compaction item instead of growing until it can no longer continue. A stream error now fails the compaction instead of saving a placeholder summary over the thread's history.
- **Non-streaming calls work on ChatGPT-login models.** Those backends reject a non-streaming request outright, so the server OpenAI-compatible endpoint, Codex `stream: false` requests, Gemini CLI non-streaming `generateContent` and Antigravity non-streaming gateway requests could fail with HTTP 400. Relay now streams internally for those models and collects the same response fields. Other models are unchanged.

### Upgrade notes

- No migration needed. Existing providers, credentials and favorites keep working.
- Older Relay processes should be restarted before using the pool: the shared pool health file now records quota and disabled entries, and a build that predates them treats the file as corrupt (the pool fails closed rather than ignoring a cooldown).

## [0.19.0] - 2026-11-03

### Added

- **Real context sizes for custom endpoints.** Many self-hosted and company gateways report no context window, so Relay used to guess. A model **Test** now also asks the server for its real limit: Relay sends one extra request with an impossibly large output length, and servers that refuse it usually state their actual maximum (for example vLLM's `max_model_len=40960`). That size is saved and labelled **measured**. Nothing large is ever sent, and the check never runs on its own. Custom endpoints also get a **Measure context sizes** button on their model list: it checks every visible model three at a time, after a confirmation, with a running count, Cancel, and a summary at the end.
- **Set a context size by hand.** The pencil beside any model's context size accepts a number with K or M (for example `128K` or `1M`), with save, cancel and reset. A size you type is labelled **manual** and always wins: a later measurement never replaces it, and it survives model refreshes. In the terminal: `relay-ai providers` → provider → **Test a model / set context size**.
- **Better size guesses for custom endpoints.** When a custom endpoint reports no size, Relay uses the size models.dev lists for that model across vendors (the most common value, the smaller one on a tie) instead of a generic default. These guesses are labelled **estimate**, with a tooltip saying the server may run a smaller limit. Built-in providers keep their existing behavior.
- **Hide models you don't use.** An eye icon on each model in the Providers page hides it from every launch picker, **All provider models**, favorites, the server gateway and Core. Hidden models stay listed (dimmed) on the Providers page so you can bring them back, and a refresh never un-hides them.
- **Model Type column.** Every provider's model list now shows what each model is for: Chat, Embedding, Reranking, Classifier (safety), Image, Video or Audio. The type comes from, in order: your own choice (pencil), a Test result, models.dev, or the model's name (for example `embed`, `rerank`, `guardian`, `instruct`, or a known chat family such as Qwen, Llama, Gemma or DeepSeek). Each type shows where it came from: **manual**, **tested**, **models.dev** or **name guess**. A passing Test marks a model as tested Chat, and a server that refuses chat marks it Not chat. Safety, image, video and audio names keep their type even when the model answers a chat request.
- **Select and hide in bulk.** Checkboxes on each row, a **Select non-chat** button that ticks every visible model whose type is known and is not Chat, and a bar to **Hide**, **Unhide** or **Clear** the selection. Nothing is hidden until you confirm with Hide.
- **Trust this computer's certificates (opt-in).** Company servers signed by an internal certificate authority failed in Relay even though the browser trusted them, because Node only trusts its own bundled list. Turn on **Trust this computer's certificates** on the custom-provider form in `relay-ai ui`, or run `relay-ai providers trust-certs on`, and Relay also trusts the certificates installed on your computer. It is off by default, saved in `~/.relay-ai/config.json`, and can be turned off with `relay-ai providers trust-certs off`. When adding a provider fails on an untrusted certificate, Relay says so plainly and offers to turn it on and retry. Requires Node 22.19 or newer (or start Relay with `NODE_USE_SYSTEM_CA=1`).
- **Claude Code accepts `--with-native` and `--relay-only`**, matching Codex and the ChatGPT app, so the launch-mode question can be skipped.

### Changed

- **One launch question, asked first, in every tool that can mix in its own models.** Claude Code, Codex CLI and the ChatGPT app now all ask **"Which models do you want in this session?"** before anything else, with **Native + Relay models** (the default) or **Relay models only**. Claude Code used to ask this after the model was picked; if the model you pick cannot run alongside your normal Claude models, Relay now says so and launches it Relay-only. The UI launch cards use the same **Native + Relay models** label (the defaults are unchanged).
- **A launch lists only what you asked for.** Picking one model now puts exactly that model, plus your favorites, in the session (plus your normal models in Native + Relay mode). **All provider models** puts the whole provider in. Codex mixed mode, the ChatGPT app without favorites, and Gemini CLI used to also add the starting provider's other models on their own, which filled the switcher with models you did not choose.
- **Custom Claude-style endpoints send the key two ways.** Some gateways accept only `Authorization: Bearer` and reject `x-api-key`, others the reverse. Relay now sends both for custom Anthropic endpoints, everywhere, so either kind works on the first try. A single-model Claude Code launch to a custom Claude-style endpoint now goes through Relay's local pass-through, so the endpoint's custom headers are sent too.
- **Clearer model Test errors.** A Test that fails because the endpoint does not serve that model (a 404 such as `unsupported_path`) now says so and suggests trying the same model through the provider's other endpoint, instead of the generic "could not respond". A 403 saying the subscription does not include the model now reads "Your plan doesn't include this model." instead of a key or sign-in hint. Raw server text is still never shown, because it can contain keys.
- The Antigravity favorites option is now named **⭐ Favorites Catalog**.

### Fixed

- **Claude Code no longer treats a mid-size model as 1M.** Claude Code knows only two windows for outside models: 200K, or 1M when the model name ends in `[1m]`. Relay used to add `[1m]` to every model above 200K, so a 262K model showed "930k left", would not compact until near 1M, and could overflow the server long before that. A model now gets `[1m]` only when its window is 1,000,000 or more and the size is confirmed (reported by the provider, measured, typed by you, or from a built-in provider). One-model launches still pass the exact size, so a 262K model shows 262K; in a model-switching session it shows 200K, which compacts early but never overflows. A custom-endpoint size that is only an estimate is treated as at most 200K until a Test confirms it.
- **ChatGPT desktop app: a second launch no longer loses your original settings.** Relay checked whether ChatGPT was running by asking macOS for a process named "ChatGPT", which also matched an unrelated system helper. Relay could then believe the app was still open, skip restoring your configuration, and save the temporary Relay configuration as your "original". Relay now checks the ChatGPT app's own executable.

### Upgrade notes

- No migration needed. Hidden models, measured and manual sizes, and model types are stored per provider in `~/.relay-ai/providers.json` and survive refreshes.
- Certificate trust stays off unless you turn it on.

## [0.18.1] - 2026-11-03

### Fixed

- **Overlapping tool calls no longer produce malformed streams in Claude Code.** The shared SDK-to-Anthropic converter now waits for each tool call's complete arguments before emitting its response block. Previously, a second tool call could close the first block before its arguments arrived, causing empty tool inputs and an "already-closed content block" stream error. Observed with OpenRouter's Crouton Alpha; the fix applies to every provider using this converter, including the server gateway. Text and reasoning still stream normally; tool previews appear once their arguments are complete. Native Anthropic pass-through and other protocol converters are unchanged.

- **Relay-exclusive Claude Code launches use client-side auto checks by default.** Relay stops requesting unavailable server-side classification, avoiding the gateway classifier-billing notice. Auto mode remains enabled and separate classifier calls still consume provider usage. Explicit server-check overrides are respected; native and mixed launches keep their existing behavior.

### Upgrade notes

- No migration or manual configuration needed. Restart Relay-exclusive Claude Code sessions to use the new default.

## [0.18.0] - 2026-11-02

### Added

- **Test a model before launching an agent.** The UI now offers **Test** beside models in provider catalogs, General Favorites and Codex SubAgent. It sends a short inference request through Relay's runtime using that provider account's credential, reports response time, and distinguishes access errors, rate limits, exhausted credits and connection failures. Tests have a 30-second request deadline, no automatic SDK retries, and cancel when the browser disconnects. An empty or incomplete text response does not pass. The button reads **Responded (1.4 sec)** on success and keeps the latency in its tooltip. This checks basic responsiveness, not tool use or coding quality, and consumes provider quota.
- **All provider models at launch.** Every model picker now offers **All provider models (favorites will not be used)** for Claude Code, Codex CLI, the ChatGPT/Codex app, mixed native + Relay mode, Gemini CLI and Antigravity. It adds every model from the chosen provider to the mid-session switcher (up to the 50-entry catalog cap) without changing saved favorites, which are skipped for that launch only. Previously the desktop app ignored the option and silently fell back to saved favorites, and mixed mode stopped at 20 entries.
- **A2Agent is a supported provider.** Add it with `relay-ai providers add a2agent` or **Add provider** in `relay-ai ui`, using a key from your A2Agent dashboard. Relay reads the live catalog from `api.a2agent.me` and keeps exact model-id casing (for example `MiniMax-M3`). Claude Code uses A2Agent's Anthropic Messages endpoint; Codex, Gemini, Antigravity, the server gateway and Core use OpenAI Chat Completions, because A2Agent's Anthropic streaming omits a field that strict SDK clients reject. Every model Relay lists was checked against both endpoints. The UI shows A2Agent's official mark, and [docs/PROVIDERS.md](docs/PROVIDERS.md) covers setup, billing and caching. Thanks to [@yibeibingmrishi](https://github.com/yibeibingmrishi) for the issue, for supporting Relay as a provider, and for providing API access to test against.
- **Price estimates are labelled.** When a provider publishes no price, the UI shows a reference estimate from another provider's published rates and marks it as an estimate, with a tooltip explaining that prices can differ from the provider's own page and promotions. Relay now records the source of every price it displays: the provider's catalog, models.dev, or the pricing feed. A provider's own price always wins; free-model classification uses real prices only, never an estimate.

### Fixed

- **Antigravity no longer pauses about 18 seconds before every turn.** Each message waited on a fixed, context-independent MCP initialisation barrier (the UI showed "Initializing MCP servers") before the first model request. Relay's experiments payload advertised `mcp-lazy-load-tools`, a name Antigravity's binary has never contained, so the deferral never engaged. It now sends `enable-mcp-non-blocking-turn-load`, which is present in the binary and keeps MCP tool loading off the blocking turn path. Verified live: consecutive turns dropped from 18.0 s each to no measurable delay, and all MCP servers and tools remained visible. The enablement flags were kept, because removing them hides MCP entirely.
- **OpenAI prompt caching now works through Relay's own gateways.** The Claude proxy, Gemini proxy, Antigravity gateway and server gateway now pass a stable conversation id with each request, so ChatGPT-login and OpenAI routes receive a prompt-cache key. Before this, only Core could opt in, so every turn through those launches was billed and prefilled in full. Relay also preserves cache-read and cache-write counts in the Anthropic and OpenAI usage shapes it returns, so Claude, Codex, Gemini and Antigravity status lines show cache reads instead of zero.
- **A dual-protocol provider that returns a malformed stream is retried.** If a provider answers in the selected API dialect with a stream its SDK cannot parse (for example an Anthropic `content_block_start` without the required `text` field), Relay now treats it as a protocol mismatch and tries the provider's other protocol, instead of failing the turn.
- **Sidebar navigation works on the first click.** Favorites, Apps & Launch and the other sidebar destinations now select a single panel instead of combining browser anchor scrolling with a separate scroll-based highlight. The selected link, visible section and keyboard focus stay aligned, including when leaving a provider's model browser. Direct links, repeated clicks, Back/Forward and delayed catalog loading use the same navigation state.
- **Provider model counts and browsing exclude blocked and non-chat entries consistently.** Provider cards, CLI provider lists and browsing, and refresh summaries now count the usable coding-model catalog rather than mixing it with the raw discovery cache. This fixes cases such as Groq showing 12 entries on its card while only five appeared in the usable list. The full provider response remains cached.
- **UI key replacement verifies the stored and effective credential.** After confirming a replacement, Relay reads the saved key back and checks that its credential resolver selects it before reporting success. A failed read-back or another setting overriding the saved key now produces an explicit error instead of a misleading success message. Regression coverage verifies that refreshing with an entered key leaves the old key intact until replacement is confirmed, then model tests use the new key immediately.
- **Core accepts API-key-optional providers without a stored key.** Anonymous providers, including numbered Kilo accounts, follow their provider template's optional-key setting rather than failing credential lookup before inference.
- **Codex streams that stay connected but never finish no longer hang forever.** The stall watchdog used one timer that any stream part reset, so a provider that kept delivering contentless parts could hold a turn open indefinitely (seen live: 740 seconds on a ChatGPT-login model, ended only by restarting). There are now two limits: **120 seconds without any upstream activity** (any byte on the connection counts, not only a parsed stream part, so a quiet-but-alive provider is no longer mistaken for a dead one), and **10 minutes without content progress** (text, reasoning, tool-call input or a finish). Each fails with its own message. Both are configurable with `RELAY_AI_STREAM_IDLE_TIMEOUT_MS` and `RELAY_AI_STREAM_PROGRESS_TIMEOUT_MS` (milliseconds); see [docs/CODEX.md](docs/CODEX.md). A provider that sends no bytes at all while it reasons still needs a larger idle limit.
- **Anthropic-compatible model discovery follows pagination (#87).** Discovery made a single request and read only the first page, so a gateway with a paginated catalog silently left later models out of the picker. It now follows `has_more` / `last_id` with `after_id`, drops repeated ids, shares one timeout across all pages, and stops on a repeated cursor or after 50 pages. If a later page fails or the server's pagination is inconsistent, the models already found are kept and Relay warns that the list may be incomplete (in `providers add`, `providers edit`, `providers refresh` and `relay-ai ui`) instead of presenting it as complete. The first request is unchanged, so servers that do not paginate behave exactly as before. Applies to custom Anthropic endpoints, registry refresh and key validation on import. Checked live against the Anthropic API with a forced small page size.

- **Codex app and CLI: OpenAI prompt-cache identity now survives Relay routing.** Selecting a ChatGPT-login or OpenAI model as a Relay route (for example `openai-oauth__gpt-6.1-sol`) used to create one language model per route when the proxy started, with no conversation id. Every request then went out without a `prompt_cache_key` or the ChatGPT `session_id` header, so the backend lost conversation affinity and served cold prompts. In the 2026-11-02 session the natively forwarded model reused about 99.8% of input from cache; after switching to the Relay alias, 39 of 56 requests reported zero cached tokens and uncached input rose from roughly 0.5M over 105 minutes to 5.9M in 10 minutes. Relay now resolves the conversation id from request headers or Codex's `client_metadata` and keeps one model per route and conversation, so the cache key and session header stay stable across turns and reconnects. A request without a conversation id still uses the launch-time model.
- **Claude Code no longer leaves a Relay model as your default.** Claude Code saves the model it launched with to `~/.claude/settings.json`, so a later bare `claude` started on an alias such as `anthropic-a2agent__DeepSeek-V4.1-Flash-1017[1m]` and failed (for example `--advisor opus`: the model does not support the advisor tool). Relay now records the `model` setting before launching and, when the session ends, restores it if it was left as a Relay alias. Nothing else in the file is changed, and a non-Relay model you chose during the session is respected.
- **Context and compaction follow the selected model again.** Relay no longer writes the launch model's `model_context_window` and `model_auto_compact_token_limit` into `~/.codex/config.toml`. Those values pinned whichever model was selected at launch, so an in-app model switch kept the old window: a 500K GPT-6.1 Sol thread was observed running with a 190K window (left over from a 200K model) and auto-compacting at about 180K, which reset the conversation twice and discarded cache continuity. Codex now uses each model's own window from `model_catalog_json`. Restore leaves values you set yourself untouched, while recovery files written by earlier sessions still revert the values they added.

### Changed

- **Provider refresh feedback explicitly describes catalog discovery.** **Test & Refresh** continues to use the entered key and offers to save/replace it after confirmation. Its feedback now says the catalog was refreshed, and its tooltip directs users to a model's **Test** action to verify inference access. A successful model-list request alone does not establish that a model can answer.
- **`--trace` keeps the previous Codex proxy log.** Relaunching used to delete `codex-proxy-debug.log`, which erased the evidence of a hang when you restarted to recover. The log is now moved to `codex-proxy-debug.prev.log` (one previous copy; a near-empty launch stub never replaces it).
- **Codex proxy progress lines show stream part types.** Each `response progress` line ends with `parts=[type:count,...]` for the parts received since the last report, which distinguishes a silent stream from one that keeps sending contentless parts.
- **Antigravity tracing names the tools the model was given.** `--trace` now logs the declared tool names for each request (not their schemas or arguments), which makes it possible to tell a missing tool from a model that chose not to call one. The trace also records that an empty `fetchAdminControls` response is expected on a consumer account, so the "admin controls not applicable" line is no longer mistaken for a fault.

- **Cache reads are visible without being treated as free.** Relay reports prompt-cache hits as `input_tokens_details.cached_tokens`, with `input_tokens` still the full prompt. Cached input lowers the price of a turn but still counts toward the provider's usage window, so a long tool loop can exhaust a ChatGPT allowance even at high cache reuse. Diagnostics now show the split so this is visible before the window is gone.

### Upgrade notes

- Nothing to migrate: saved credentials, provider ids, favorites and pricing caches keep working. The 0.17.1 tag was never published; its fixes (Codex stall timers and Anthropic catalog pagination) ship here.
- **All provider models** is a launch-time choice. It does not edit your favorites and is not saved; pick a single model next time to return to the saved favorites catalog.
- Hosts embedding Core still need to pass a stable `sessionId` per conversation for OpenAI prompt caching. Relay's own launches now do this automatically.

- No migration. Existing `config.toml` values from earlier Relay sessions are reverted by their restore files; remove `model_context_window` or `model_auto_compact_token_limit` yourself only if an old session was interrupted and left one behind.


## [0.17.0] - 2026-10-29

### Added

- **Multiple accounts of any provider.** Sign in two ChatGPT, Claude, Antigravity, GitHub Copilot, xAI or ClinePass accounts; add two keys for Groq, Mistral, OpenRouter, Anthropic, Google and the other key-only providers; or add a second OpenCode key. Every account is its own provider entry with its own credential-store item, its own unique name and its own models in every launch picker and in favorites — the first account is never touched. Use `relay-ai providers auth <id> --new` (sign-in providers), `relay-ai providers add <id> --new` (API keys), **Add another account** in the `relay-ai providers` menu, or the **Add another account** button on a card in `relay-ai ui`. Second accounts get ids like `groq-2` / `openai-oauth-2` and numbered default names ("Groq 2", "ChatGPT 2"); Relay never names an account after its email. See **[docs/ACCOUNTS.md](docs/ACCOUNTS.md)**.
- **Second OpenCode Zen + Go accounts.** A second OpenCode key adds a numbered **OpenCode Zen 2 + OpenCode Go 2** pair that shares its own credential item (`opencode-2`, …). The first account keeps the global key and a numbered account never falls back to it; the same key twice is refused; removing the pair deletes the shared key with its last member; **Change API key** on a numbered account changes its own key (in the CLI and the web UI).
- **Rename any provider.** `relay-ai providers rename <id> <name>`, **Rename provider** in the menu, or **Rename Provider** in `relay-ai ui`. A rename changes only the display name — ids, saved credentials and favorites keep working. Provider names are now **unique** (ignoring capitalization and spacing): renaming to a taken name, or adding/editing a custom endpoint with one, is refused, and adding a provider whose name is taken numbers it. Existing duplicate names are numbered once, the first time the registry loads. Names you chose survive signing in again, replacing a key and re-importing.
- **See who is signed in.** Provider details and web-UI cards show an **Account** row (email or plan where the sign-in reveals it) so you can choose a name; GitHub Copilot's username is still never sent to the browser.
- **The same account can't be added twice.** Matched by user id, then email, then GitHub login (Claude Code and ClinePass by account id); a ChatGPT workspace id alone never counts. The message explains how to add a different account (switch accounts in the browser or use a private window). An identical API key for the same server is refused too.
- **Expired sign-ins stay visible in `relay-ai ui`.** An account whose stored sign-in can no longer be refreshed now appears as **Sign-in expired** with a **Sign in again** button (and can still be renamed or removed) instead of silently disappearing.
- **Claude Code and Antigravity sign-in from `relay-ai ui`.** Both are behind an account-risk confirmation that the server enforces. Claude's sign-in page opens from a button and you paste Anthropic's code into the card; Antigravity returns to Relay on your own machine. A **Copy sign-in link** button lets you finish a sign-in in a private window or another browser.
- **"Replace the sign-in?" confirmation.** `relay-ai providers auth <id>` and **Sign in again** now name the provider and account about to be overwritten and ask first (default no, interactive terminals only). Adding another account never asks.
- **Live prompt-cache check.** `npm run test:live:cache` (opt-in, excluded from `npm test`) sends five requests per route through Core against your real registry and credentials and prints how many tokens were read from the provider's cache. The Responses WebSocket debug log also prints usage token counts (numbers only).

### Changed

- **Claude Code sign-in uses Claude Code's current endpoints.** Sign-in opens `claude.com/cai/oauth/authorize`, and code exchange and refresh use `platform.claude.com/v1/oauth/token`, as Claude Code 2.1.312 does (read from its binary and verified live: refresh and a full sign-in). Refresh deliberately sends no `scope` — Anthropic rejects it with `invalid_scope`. The pinned Claude Code version Relay presents moves from 2.1.195 to 2.1.312 and now lives in one place. Existing sign-ins keep working.
- **Provider behavior is keyed on the provider kind, not the raw id.** OAuth refresh, Claude billing/identity, ClinePass, Antigravity, OpenRouter quirks, models.dev lookups, Zen/Go rules and picker names all follow the kind (`groq-2` behaves like `groq`), enforced by a guard test. Internal, with no behavior change for single-account setups.
- **Provider menus.** The Zen/Go screen lists numbered accounts; the `auth` help text now names Claude Code and `--new`.

### Fixed

- **Core: OpenAI prompt caching.** Core never sent OpenAI a cache key, so a repeated agent prompt was paid at full price every turn on the ChatGPT-login and OpenAI routes. When a host passes `sessionId` to `createRelayModel` (Alef does), OpenAI routes now send a hashed `prompt_cache_key`, and ChatGPT-login routes also send a UUID-shaped `session_id` header so the backend keeps the conversation on one machine. Measured live on `gpt-5.6-terra`: about 96% of a 13.5k-token prefix is read from cache on every call after the first (8 of 8), versus no reads without them. The raw session id never leaves your machine, and nothing changes when no `sessionId` is given. The first repeat of a brand-new prompt can still read 0 because the backend takes a moment to make a new prefix available. Measured the same day through Core: Claude routes (already marked) ~100%; OpenCode Go GLM/Kimi hit on their own; Gemini through Antigravity caches identical repeats but not a growing conversation (Cloud Code has no cache control); Claude through OpenRouter or Bedrock, DeepSeek/Kimi/GLM on their own APIs and Qwen were not measured. See [Prompt caching](docs/CORE.md#prompt-caching).
- **Numbered anonymous providers failed credential lookup, and the Zen free-tier rule missed numbered Zen accounts.** Both now follow the provider kind.
- **Concurrent sign-in refreshes could spend a one-use refresh token twice.** Relay now takes a per-account lock, re-reads the credential store, and uses the result another process already produced; a stale or crashed lock is broken, and a wait that runs too long proceeds instead of blocking a launch. A permanently refused refresh (reused, expired or invalidated token) now says "Sign in again: relay-ai providers auth <id>".
- **Antigravity's terminal sign-in and Claude's pasted code now verify `state`.** A response that does not carry the state the sign-in sent is rejected before any token exchange, and a Google authorization error is surfaced.
- **Two Claude accounts no longer collide in the model list.** A numbered account's `claude-*` model ids are scoped to it; the first account keeps the plain ids. Antigravity routes carry their own provider id, so each account has its own alias and token refresh.

### Upgrade notes

- Nothing to migrate: saved credentials, provider ids and favorites keep working. The first load numbers any providers that already shared a display name ("Groq", "Groq 2").
- Hosts that embed Core and want OpenAI prompt caching should pass a stable `sessionId` per conversation. A host that pins `@jacobbd/relay-ai` with a caret on a 0.x version stays on that minor series — bump the range to pick up 0.17.

## [0.16.1] - 2026-10-28

### Fixed

- **`--with-native` lists all of the starting provider's models.** Mixed native + Relay mode showed only the model you launched with plus your favorites, while the Relay-only launch lists the provider's whole catalog — so `relay-ai codex-app --vertex --with-native` offered one Vertex model instead of all of them. Mixed mode now adds the starting provider's other models after your favorites, within the existing 20-model Relay limit; favorites always keep their slots and the extra models never produce "skipped favorite" warnings. Applies to the ChatGPT/Codex app and Codex CLI.

## [0.16.0] - 2026-10-28

### Added

- **Claude on Google Vertex AI is now a regular provider.** Add it once with `relay-ai providers add vertex-anthropic` or as **Google Vertex AI (Claude)** in `relay-ai ui`; it uses your gcloud login and `ANTHROPIC_VERTEX_PROJECT_ID`, with no API key. Vertex then appears in every launch picker (ChatGPT/Codex app, Codex CLI, Claude Code, Gemini CLI, Antigravity, Claude desktop, the gateway) and can be saved as a favorite. Its models are read live from `~/.relay-ai/vertex-models.json`, so edits apply on the next launch without a refresh.
- **Manage Vertex models from the CLI.** `relay-ai providers` → **Google Vertex AI (Claude)** now offers **Add a model** (one small test request confirms your project can use it before it is saved, with Google's reason if not), **Remove models**, **Check model access**, and **Reset to Relay's latest model list**.
- **Vertex keeps only the models your project can use.** Projects enable different Claude models, and organizations can restrict them by policy. Adding the provider (CLI or `relay-ai ui`) now sends one small request per model and skips the ones Google explicitly refuses — blocked by an organization policy, or not found / not enabled — and tells you which and why. **Check model access** re-runs this later: it drops models your project now refuses and offers defaults that became available, without re-adding models you removed yourself. Rate limits, outages and timeouts never remove a model, and a credential or project-wide error changes nothing. The defaults are now the current Claude lineup — Opus 5.5, Sonnet 5.5, Haiku 5.5, Sonnet 5, Opus 4.6, Sonnet 4.6 and Haiku 4.5 — instead of Sonnet 4.6, Opus 4.6 and Haiku 4.5; a saved list is never overwritten.
- **`--vertex` works with native models.** With the provider added, `relay-ai codex-app --vertex` and `relay-ai codex --vertex` preselect it in the normal launch, so `--with-native` runs Vertex Claude beside native ChatGPT models and favorites and `--yes` work. Without the provider, `--vertex` keeps its dedicated Vertex-only launch.
- **Vertex Claude models get their full effort ladder.** Claude 5.x on Vertex offers Low through Max (previously Low / Medium / High), read from Anthropic's models.dev entries.

### Fixed

- **Claude 5.x models report a 1M context window.** Relay's built-in rules stopped at Claude 4.x, so Sonnet 5 / 5.5, Opus 5.5, Haiku 5.5 and Fable fell back to 200k wherever no catalog supplied a size (Vertex, for one), triggering early compaction. `relay-ai server --vertex` also accepts `[1m]` ids for every 1M model, not just Sonnet 4.6 and Opus 4.6.
- **ChatGPT/Codex app error lines name the real route and reason.** A failing Codex sub-agent turn was printed under the native model id Codex requested (e.g. `gpt-5.6-terra: { (HTTP 429)`), although it ran on the configured Codex SubAgents model, and providers that return a raw JSON error body (Google Cloud Code / Antigravity) showed only its first line, `{`. Lines now read like `sub-agent (gpt-5.6-terra) → antigravity/gemini-3.8-flash-medium: Resource has been exhausted (HTTP 429)`.
- **Prompt-cache hits are reported to the ChatGPT/Codex app.** Relay responses now include `input_tokens_details.cached_tokens`, so cache reads show up in Codex usage and in `--trace` body dumps.
- **Claude Haiku 4.5 no longer offers effort levels Anthropic rejects.** Anthropic's own models.dev entry gives Haiku 4.5 (and Sonnet 4.5) a thinking budget but no `effort`, so Relay fell back to resellers that expose their own effort abstraction and then sent `effort`, which Anthropic refuses with "This model does not support the effort parameter". For Anthropic API-key, Claude subscription and Vertex routes, an own entry that lists reasoning controls without `effort` is now final. Other vendors are unchanged.
- **Vertex Claude models no longer collide with the same model from a Claude subscription in Claude Code.** Both used the bare `claude-*` id, so one silently replaced the other in the `/model` picker and could route requests through the wrong account. Vertex models are now listed as `anthropic-vertex-anthropic__<model>`.

- **Claude models now use prompt caching outside Claude Code.** Anthropic caches only the prompt prefixes a request marks, and Relay never marked any when it translated requests for the ChatGPT/Codex app, Codex CLI, Gemini CLI, Antigravity or the gateway. Every turn re-read the full tool list and history at full price and latency — the Codex app alone sends about 120k tokens of tool definitions per turn. Relay now marks the last tool, the system prompt and the latest user/tool turns (Anthropic's four-breakpoint cap) for Claude by API key, Claude subscription, Vertex AI and OpenCode Zen; breakpoints a client already placed are kept as-is. Verified live on Vertex AI: a repeated 6.8k-token prompt went from 6.5 s to 1.0 s, served from cache. Claude via OpenRouter or Bedrock is not covered yet.
- **ChatGPT Desktop no longer fails Ctrl+C cleanup with "did not exit after graceful shutdown" on macOS.** Session shutdown waited only 5 seconds for the app to quit, while ChatGPT for macOS can take longer to settle an active Codex task; launch-time restarts already allowed 30 seconds. Every quit wait now uses the same per-platform window (30 s on macOS, unchanged elsewhere). macOS still never force-quits the app.

## [0.15.18] - 2026-10-25

### Fixed

- **OAuth Responses WebSocket no longer crashes after the stream closes.** Frames that arrived after a response finished, or after a cancel, abort, or failure, were written to an already-closed stream, causing `ERR_INVALID_STATE: Controller is already closed`; a socket that opened late could also send a cancelled request. Relay now discards late frames and closes a late-opening socket without sending. Thanks to @ariran5 ([#86](https://github.com/jacob-bd/relay-ai/pull/86)).
- **Images returned by tools now reach vision models as images.** Relay used to serialize tool-result images as base64 text, so screenshots and rendered pages could not be read. Tool results now keep text, image bytes, MIME types, URL images, and tool-call identity. Thanks to @ariran5 ([#85](https://github.com/jacob-bd/relay-ai/pull/85)).

## [0.15.17] - 2026-10-19

### Fixed

- **OpenCode Go free models were wrongly hidden.** The Zen free-tier rule (`*-free`, `big-pickle` blocked outside the OpenCode client) was also applied to the Go provider, removing working models such as `minimax-m3.1-flash-free`, `longcat-2.5-preview-free` and `beam-free` from every picker. Verified live: Go returns 200 for these (Relay already sends the required `x-opencode-session` header), while the same ids on Zen return the 403. The rule now applies to Zen only. Docs corrected.
- **Codex/ChatGPT desktop app: "Error submitting message — thread not found" after a conversation sat idle.** The app unsubscribes from a conversation when you switch away but keeps treating it as loaded, while Codex's backend unloads it after 30 minutes; the next message then failed until the app was restarted. `relay-ai codex-app` now sets `thread_unload_delay_secs` to 48 hours in `~/.codex/config.toml` for the session. A longer value you set yourself is kept, a shorter one is raised to 48 hours, and your original value (or its absence) is restored on exit and by `--restore`. See `docs/CODEX.md` for how to raise it.

## [0.15.16] - 2026-10-17

### Added

- **Full support for Google Gemini 4 Argon preview models.** `gemini-4-argon-low`, `gemini-4-argon-medium`, and `gemini-4-argon-high` are now fully supported across Relay's Cloud Code Assist gateway, CLI proxy, and Antigravity launchers with full `thinkingLevel` reasoning controls.
- **Unified model catalog discovery across Cloud Code endpoints.** Antigravity OAuth model refresh now queries and merges available models across both `daily-cloudcode-pa.googleapis.com` (for preview models) and `cloudcode-pa.googleapis.com` (for standard models), preventing missing preview model entries.

### Fixed

- **Cloud Code Assist client header identification.** Updated `ANTIGRAVITY_USER_AGENT` to include the `aidev_client` identifier and modern changelist (`cl=997489728`). This fixes Google Cloud Code Assist filtering out Gemini 4 Argon preview models during model discovery and returning HTTP 404 on `streamGenerateContent`.

## [0.15.15] - 2026-10-14

### Added

- **Antigravity IDE can run with your existing profile.** `relay-ai antigravity-ide --use-existing-profile` launches your normal Antigravity IDE — existing chats, extensions, settings, and signed-in Google account included — against the Relay Cloud Code gateway. Relay locks the profile, waits for a running IDE to exit, applies only the gateway URL (JSONC-preserving) and the launch model, then restores the original settings and model pick when the IDE closes, printing a confirmation. Ctrl+C asks first ("Close Antigravity IDE and restore your normal configuration?"); the isolated Relay profile remains the default. An interrupted session is repaired on the next launch, or with `relay-ai antigravity-ide --restore`.
- **`relay` is a new CLI alias** for `relay-ai`, alongside `relayai`.

### Changed

- **The `relai` alias was removed.** Use `relay` or `relayai`.

## [0.15.14] - 2026-10-09

### Fixed

- Gemini workers launched through Codex's Antigravity bridge now receive a 65,536-token output budget when Codex omits its cap, avoiding the Anthropic SDK's 4,096-token fallback. Explicit caller limits are preserved.
- Replayed Cloud Code tool history without a Gemini thought signature uses Google's documented history-migration marker; genuine signatures remain intact, including Codex custom and tool-search calls.
- Responses stopped by an output limit or content filter report `response.incomplete` instead of successful completion. Tool batches from an incomplete generation are not executed. Traces and route audits record the incomplete outcome, and WebSocket continuations retain the partial response.

## [0.15.13] - 2026-10-08

### Fixed

- **Claude subscription models work through embedded Core without caller workarounds.** The shared model factory now adds the Claude Code billing system line, account/device/session metadata and OAuth beta flags on every generated or streamed request. This fixes Haiku 5.5 returning HTTP 429 with the generic message `Error` in Alef while working through Relay's Codex transport. Existing instructions, cache controls and custom beta flags are preserved; pre-applied billing identity is not duplicated.
- **Core shares provider request defaults with SDK-backed launchers.** OpenAI requests stateless encrypted reasoning for later turns, Google requests thought summaries (including native Cloud Code models), and Alibaba/DashScope receives a continuation after trailing tool results. Explicit caller options still override defaults. The Alibaba workaround moved from the Claude request translator to the shared model boundary.
- **Anthropic SDK OAuth refreshes and retries once after HTTP 401.** The refreshed token is retained for subsequent calls on the model. Other HTTP failures do not trigger credential refresh, and a second 401 fails without a refresh loop.
- **Request-level Core parity regressions are covered through real SDK models**, including text generation, streaming, tool turns, API-key isolation, caller overrides, cache controls and OAuth retry limits, with no production credentials or network calls in the tests.
- **The refreshed catalog retains explicit coverage limitations for Mistral-hosted GLM and Labs Leanstral.** Their effort mappings remain unverified; the reasoning coverage check names these entries rather than claiming unsupported wire values work.

## [0.15.12] - 2026-10-08

This tag was not published: CI stopped on newly refreshed Mistral reasoning declarations. Its Core parity fixes are included in 0.15.13.

## [0.15.11] - 2026-10-08

### Fixed

- **Antigravity CLI tool declarations no longer fail with invalid JSON Schema on Claude Code and Copilot routes.** Cloud Code encodes size limits such as `list_resources`'s `minLength` as strings. Relay converts these limits to numbers and applies the existing provider-specific schema normalization to both streaming and regular requests. Covered by the captured declaration and regression tests; confirmed live with Haiku 5.5.
- **Embedded consumers pick up OAuth credentials refreshed from another process on the next model creation.** Relay previously cached Keychain reads for the process lifetime, so applications such as Alef could keep using an old token or a cached missing credential after a CLI sign-in or refresh. Each OAuth credential resolution now re-reads Keychain, while subsequent account-id and provider-data reads reuse that lookup. Forced refresh also re-reads the stored credential before attempting renewal. API-key caching is unchanged.

## [0.15.10] - 2026-10-06

### Added

- **Enterprise-account warning before Antigravity sessions.** Relay now detects when an Antigravity surface is signed in with a Gemini Enterprise (work) account — from the CLI's own onboarding cache before launch, and from the `entitlement.userTier` carried in gateway traffic once a session starts — and asks before proceeding: `Antigravity is signed in with a Gemini Enterprise (work) account. Relay routes this session's model calls to <provider>; using a company account with relay may violate your organization's usage policy. Proceed?` (default: No). The warning explains how to avoid it (sign in with a personal account in the client, or set `AGY_ACCOUNT`), the observed tier/project is remembered so the next launch gates up front even without the cache, and non-interactive launches log the warning and continue rather than blocking. The app and IDE surfaces use Relay-owned isolated profiles, but the same detection runs on their gateway traffic. Nothing here reads tokens or credentials.

### Changed

- **The redundant "Launch \uXXXX? Yes/No" confirmation is gone from every interactive launcher** — Claude Code, Codex CLI, ChatGPT desktop app, Claude Desktop app, Gemini CLI, Antigravity CLI, and Antigravity IDE. After picking a provider and model you're already committed; relay now launches immediately. This affects only the interactive wizard: non-interactive and flag-driven launches (`--provider`/`--model`, `--trace`, server quick-start, JSONL/NDJSON `-p` mode) behave exactly as before.
- **Picking "⭐ Favorites Catalog" now opens the same "Which model?" picker you get for a provider — scoped to your favorites.** Recently used favorites appear first (marked `recent`), followed by `Browse all models →` (with search once the list is long), `↻ Refresh models`, and `← Go back` to the provider list. The model you launch becomes the starting model for the favorites switch catalog, and — per agent — the next Favorites launch preselects it: `lastCodexProvider`/`lastCodexModel` (Codex CLI and ChatGPT desktop app), `lastGeminiProvider`/`lastGeminiModel`, `lastAntigravityProvider`/`lastAntigravityModel`, `lastProvider`/`lastModel` (Claude Code), and dedicated `lastClaudeAppProvider`/`lastClaudeAppModel` keys for the Claude Desktop app. This also replaces the brief "launches straight on your last-used model" behavior from the unreleased 0.15.10 build. The favorites entry is now shown in Codex mixed mode ("Relay + native models") as well, so every interactive launcher offers it.
- **All Relay timestamps now use the system's local time instead of UTC.** Terminal `[relay-ai] model: message` stream/error lines and every `--trace` debug log (`claude`/`proxy`/`codex-proxy`/`gemini`/`provider`/`ui`/`server`/`antigravity`) render as `YYYY-MM-DD HH:MM:SS`, so what you see matches the clock on your wall. Timestamped artifacts that are written to disk and parsed — session locks (`startedAt`), registry metadata (`fetched_at`, `pricingCacheAt`, `addedAt`, `validatedAt`, `importedAt`, `capturedAt`), the route audit JSONL, and Codex proxy event stream — use local ISO-8601 with an explicit offset (`2026-10-05T14:23:11.204-04:00`), keeping them unambiguous across timezones and DST while still parsing with `Date.parse`. Previously every timestamp was UTC ISO-8601 (`2026-10-05T14:23:11.204Z`), which made it impossible to tell when a live error actually happened without doing timezone math.

### Fixed

- **The Claude Desktop app's favorites picker now remembers its last-used model.** Claude Desktop previously wrote its selection to the shared Codex slots, so launches from the app could overwrite the Codex CLI / ChatGPT desktop app's remembered model, and its own favorites launches never recorded the last-used favorite. It now uses dedicated `lastClaudeAppProvider`/`lastClaudeAppModel` preferences, written on every launch including favorites, so the favorites picker preselects the model you actually used last in Claude Desktop.

## [0.15.9] - 2026-10-05

### Fixed

- **Codex sub-agents on thinking-mode models no longer fail with `The reasoning_content in the thinking mode must be passed back to the API`.** Codex routes sub-agent freeform tools (`exec`, `apply_patch`) and deferred tool discovery through `custom_tool_call` and `tool_search_call` history items. Relay replayed those turns without the model's reasoning text, so upstreams that require prior thinking to be echoed back (e.g. DeepSeek V4.1 Flash on OpenCode Go) rejected every continued sub-agent turn with HTTP 400, and Codex retried in a burst. Relay now attaches pending reasoning to `custom_tool_call` and `tool_search_call` turns exactly as it already did for `function_call`. Covered by regression tests, and verified by replaying a failing 303-item sub-agent request offline: the upstream payload now carries `reasoning_content` on every tool-call turn where Codex replays reasoning text.

## [0.15.8] - 2026-10-04

### Fixed

- **Relay sub-agents retain shell access in Codex CLI and the ChatGPT desktop app.** Codex's code-mode tool set declares its custom `exec` tool inside the `functions` namespace. Relay previously dropped that tool when translating namespace definitions and could return attempted calls as ordinary function calls, causing immediate `aborted` results. Relay now preserves nested custom tools, returns the custom call format Codex expects, and retains their identity through conversation replay and deferred tool discovery. Verified with regression tests and a live Codex CLI parent/sub-agent probe routed to the configured Relay model, with both shell commands completing successfully.

## [0.15.7] - 2026-10-03

### Fixed

- **Mid-session switches from Gemini to OpenAI native models (Sol, Luna) no longer fail with `[string_above_max_length] Invalid 'input[...].call_id': string too long`.** Relay carries Gemini thought signatures across turns by encoding them into the Anthropic tool-use ID / Responses `call_id` suffix (`__ts__...`). When a mixed Codex session switched from a Gemini model to a native OpenAI model, the replayed history carried those long call IDs (~300+ characters) to OpenAI's native Responses API, which strictly enforces a 64-character ceiling on `call_id` and rejected the request with HTTP 400. Relay now strips tool signature suffixes from both function calls and outputs in `prepareNativeCodexBody` before forwarding to OpenAI, restoring the raw identifier while keeping calls and results cleanly matched.
- **Custom and local gateway model discovery now allows up to 30 seconds across add, edit, import, and refresh.** Previously, model discovery for custom endpoints shared the generic 10-second timeout, which rejected valid cold-start local servers or browser-backed gateways. The probe window is now 30 seconds for custom endpoints (`custom-openai`, `custom-anthropic`), Ollama/LM Studio templates, and loopback/private IP endpoints. Operators can override this window via `RELAY_AI_CUSTOM_ENDPOINT_MODEL_TIMEOUT_MS` (clamped to 1,000–120,000 ms; empty or non-numeric values safely fall back to 30 seconds). Remote cloud templates continue using the 10-second default. Thanks to Math Shamenson ([@insane66613](https://github.com/insane66613)) in [PR #81](https://github.com/jacob-bd/relay-ai/pull/81).
- **Bulk provider refresh now runs with bounded concurrency instead of sequential blocking.** Refreshing all provider models now dispatches network catalog requests in parallel batches of up to three providers at a time while keeping credential resolution strictly sequential, preventing multiple unreachable endpoints from stalling the CLI or Web UI for minutes.
- **Model discovery timeout detection now inspects request abort state instead of error string matching.** Stalled response-body reads on successful connections now reliably report connection timeouts rather than ambiguous parsing errors, while connection resets on error responses preserve their HTTP status codes so cached model lists are not erroneously discarded.

## [0.15.6] - 2026-10-01

### Added

- **Model-availability probing now runs on a shared runner any provider can plug into.** `registry/probe-models.ts` owns the "send one minimal request per candidate model, classify the answer" flow: a provider supplies which models to probe, the request itself, and a classifier, while the runner handles pacing, abort semantics, and never shrinking a catalog on transient errors. Command Code's plan gating moved onto it unchanged, and ClinePass's free-model check is the second consumer — future providers that gate models by plan or client identity plug their classifier in the same way.

### Changed

- **Command Code plan probing now runs on the shared runner.** No behavior change: only an explicit `MODEL_NOT_IN_PLAN` rejection removes a model, every ambiguous failure (outages, rate limits, other 403s, network errors) keeps it listed, and a pass can never return an empty catalog.

### Fixed

- **Cline's free-tier models that are restricted to the Cline IDE/CLI no longer appear as selectable ClinePass models.** Cline answers external callers for them with `403 ... only available via Cline product surfaces` (their docs: free models are only available in the Cline IDE extension and CLI). Relay now probes the free bucket on provider setup and every model refresh — one request at a time with the account credential — and hides only the models that come back with that explicit rejection. Rate limits, outages, network failures and other 403s keep the model listed, and an account-level rejection (no subscription / rejected credential) pauses the whole pass without removing anything. Because the check runs on every add and refresh, a rotating free lineup re-evaluates itself without a Relay update. ([Issue #80](https://github.com/jacob-bd/relay-ai/issues/80))

## [0.15.5] - 2026-09-30

### Fixed

- **Claude models in the Codex / ChatGPT desktop app no longer fail with `input_schema does not support oneOf, allOf, or anyOf at the top level`.** The Anthropic Messages API strictly requires tool parameters to have `type: 'object'` at the top level and rejects root `oneOf`/`anyOf`/`allOf` schemas with HTTP 400. Because the Codex desktop app injects tools on every turn (including `mcp__codex_app__automation_update` and related multi-variant schemas), turns on Claude models (e.g. Haiku 4.5, Sonnet 5.5, Opus 5) aborted before streaming started. Relay now flattens root-level unions into standard object schemas across all providers that forbid them (Anthropic, Vertex Anthropic, Bedrock, OpenRouter, Google, xAI), while preserving native schema fidelity for OpenAI and Azure.
- **Root union flattening preserves required properties and discriminators accurately.** Flattening recursively resolves local `$defs` references, merges common properties, and computes the exact intersection of required fields across union branches without dropping keys when branches use nested wrappers. Discriminating fields (`const`/`enum`) across variants are unioned (supporting string, numeric, and boolean scalars), conflicting property types are wrapped in child `anyOf` definitions, and `additionalProperties: false` is strictly preserved when all branches are closed.
- **Relay models in mixed Codex mode are no longer misrouted to OpenAI's native server.** In mixed mode, `classifyCodexDispatch` checked `nativeModelIds` before `relayRoutes`. If a prior or concurrent Codex App session left catalog entries in `~/.codex/config.toml`, `codex debug models` reported those Relay slugs back to the CLI, causing Relay to misclassify its own models (e.g. `claude-code__claude-haiku-4-5-20251001`) as native OpenAI models and forward them to ChatGPT's WebSocket, which rejected them with HTTP 400. Relay now prioritizes `relayRoutes` and sanitizes double-underscore Relay slugs from native catalog snapshots.

## [0.15.4] - 2026-09-29

### Added

- **A live reasoning harness proves advertised effort rungs work upstream.** `npm run test:live:reasoning` first resolves every advertised level across your whole registry through the same request gate the apps use (offline), then — only when you opt in with `REASONING_LIVE_FILTER=<provider>` or `REASONING_LIVE_ALL=1` — sends one minimal request at each provider's highest rung through the real pipeline and reports what each upstream accepted. Auth/quota/rate-limit responses are reported as skips, so an expired credential can never masquerade as an effort failure. Live calls read one keychain item per provider, which is why they are never implied by a bare run.
- **Reasoning coverage check (`npm run test:reasoning`).** A test walks every provider Relay supports against the models.dev snapshot and fails when a model declares effort levels Relay cannot offer, with a documented, reasoned exclusion list for providers whose wire mapping is not verified yet (DeepInfra, Alibaba / Qwen Cloud, Cohere, Together). A new model that ships with declared effort levels now shows up as a failing row instead of surfacing weeks later as a missing slider.

### Changed

- **Every provider reads its own models.dev row now.** Relay's provider→models.dev map was missing entries for Moonshot (CN and Global), Kimi Code, Zhipu, Kilo Code, ClinePass, Cloudflare and GitHub Copilot, and Claude Code — those providers resolved metadata through a cross-bucket intersection where one reseller declaring fewer levels (or different ones) suppressed everyone's. They now prefer their vendor's own row like the other providers, which is what restores e.g. Moonshot Global's declared Kimi top rung.
- **Effort levels now come from each model's own declarations everywhere — not from per-model lists.** Every provider family resolves its ladder as *verified family ladder ∪ models.dev-declared levels*, filtered down to what the family's wire can actually send (a level that would be silently downgraded is dropped, never sent as something weaker). New models get their true ladders without a Relay update, and several existing gaps close: Claude models gain the `xhigh`/`max` rungs they declare (Opus 4.8/5, Sonnet 5, Fable), Gemini 3.x gains `minimal`, Kimi gains its declared top rung (shown as XHigh, sent as `max`), direct-DeepSeek gains declared `low`, and Groq / Cerebras / Perplexity models gain their declared effort levels. DeepSeek's non-Go top rung also relabels from Max to XHigh, matching the label the Codex app accepts.
- **OpenCode Zen free-tier models are hidden from Relay.** OpenCode blocks its zero-cost free models (`*-free`, `big-pickle`) outside its own client, so calls from Relay return `403 OpenCode's free tier can only be used from within OpenCode`. They are no longer listed anywhere — Zen and Go alike — instead of being offered and failing. Paid Zen models and OpenCode Go are unaffected ([maintainer confirmation](https://github.com/anomalyco/opencode/issues/49621#issuecomment-5723383322)).

### Fixed

- **Credential reads no longer hammer the macOS keychain.** One credential resolution reads the same account up to three times (token, account id, provider data), and macOS prompts on every read the item's ACL has not pre-authorized — a multi-provider run could mean dozens of password prompts. Keychain reads are now memoized per process, and every write or delete (including OAuth token rotation) drops the cached entry, so a refreshed token or a newly saved key is never served stale.
- **Claude effort now actually reaches the model.** The selected effort was sent nested inside `thinking`, where the provider SDK's option schema silently stripped it before the request left Relay — every Claude effort choice was a no-op. It now rides the SDK's top-level `anthropic.effort` (emitted as `output_config.effort`) alongside adaptive thinking. `claude-opus-5`-style names (no minor version) are also recognized as adaptive-thinking models now.
- **Grok (xAI) works again in the Codex app instead of failing with `[invalid_client_tool_schema]`.** xAI rejected the whole request because one of the app's tools (`mcp__codex_app__automation_update`) declares its parameters as a root union instead of a plain object, and tool definitions ride on every request — so every grok turn, including plain chat, died before generating a token. Relay now restructures such roots into one object schema for xAI routes, keeping field descriptions and merging the mode-specific values.
- **Grok 4.6 and 4.7 get their reasoning-effort levels.** xAI effort ladders are now read per model from models.dev instead of a fixed list: grok-4.6 / grok-4.7 offer Low / Medium / High / XHigh (default High), and grok-4.3 / grok-4.5 pick up their documented Medium rung. New xAI models appear without a Relay update; the hand-written list remains only as a fallback when no metadata is available.

## [0.15.3] - 2026-09-28

### Added

- **Relay Core can diagnose Antigravity implicit-cache misses.** Opt-in `onDebug` output now includes section and contents-prefix fingerprints, request and retry correlation, endpoint timings, raw token counts that distinguish missing cache usage from zero, and completed/failed/cancelled response outcomes. Prompts, tool schemas, credentials, project/account identifiers and response text stay out of diagnostics. Logging is off by default, and Antigravity session/request-ID behavior is unchanged. These diagnostics help investigate cache misses; they do not guarantee or force Google cache hits. ([Issue #79](https://github.com/jacob-bd/relay-ai/issues/79))
- **A custom fetch hook for embedded Antigravity callers.** `createRelayModel(routeId, { fetchImpl })` can use a host-supplied transport for every Cloud Code inference attempt, including endpoint failover and OAuth-refresh retries, without changing global fetch. The hook receives authenticated requests and full bodies, so it must be trusted. See [the Core integration guide](docs/CORE.md#antigravity-cache-diagnostics-and-custom-transport).

## [0.15.2] - 2026-09-26

### Changed

- **The Antigravity app folds effort into a submenu.** Each model with adjustable effort is now one row with a Low / Medium / High submenu on hover — matching how Antigravity shows Google's own models — with XHigh and Max as separate rows where supported. Previously the app listed every effort level as its own row. Antigravity IDE keeps one row per level, because its submenu is hidden once the model list is long enough to scroll. The agy CLI's effort slider is unchanged.

### Fixed

- **Mixed ChatGPT desktop mode starts again after the macOS app update.** ChatGPT moved its embedded Codex CLI from `Contents/Resources/codex` to `Contents/Resources/codex-cli/bin/codex`. Relay now finds the new packaged launcher and still supports older app installs. The Windows and Linux packages checked with this update retain their existing runtime paths.
- **Codex app follow-up turns retain their conversation history on Relay routes.** When Codex sends only a new user message with `previous_response_id`, Relay now restores the earlier input and reply from the active WebSocket session before forwarding it. Full-history replays stay intact, and missing response state returns a clear error instead of silently starting without context. Compaction responses become the starting summary for later turns. ([Issue #78](https://github.com/jacob-bd/relay-ai/issues/78))

## [0.15.1] - 2026-09-25

### Fixed

- **Codex app no longer hits `Recursive JSON schemas are not currently supported` with Meta's Muse Spark (via Command Code).** When the Codex app includes its own tool group — e.g. on its startup warm-up, before you type anything — the request failed with HTTP 400. One of those tools (`request_environment_input`) describes an "any value" field that refers to itself, and Meta rejects any tool definition with such a loop. Relay now flattens a looping definition before sending it (the looping part becomes "any value", which means the same thing), for every provider except OpenAI's own models, which accept loops. Tool definitions without a loop are sent unchanged. This covers the Codex app, Codex CLI and Claude Code routes.
- **`relay-ai codex-app --relay-only` no longer refuses to start when a favorite comes from a sign-in provider.** With a favorite from Antigravity (Google sign-in) or a Claude sign-in provider, the launch stopped with `Relay proxy does not advertise catalog model antigravity__…`: the model list named the entry `provider__model`, but Relay registered its route under an internal name. The route now uses the same name. `relay-ai codex` had the same mismatch, where it failed quietly — that favorite couldn't be used — and is fixed too. Mixed mode was not affected.

### Docs

- **"Out of ChatGPT usage?" workarounds for the Codex app** ([docs/CODEX.md](docs/CODEX.md#out-of-chatgpt-usage-keep-working-on-relay-models)). When the signed-in ChatGPT account hits its limit, the Codex app blocks Send for every model, Relay models included. Two tested ways to keep working on Relay models: sign in with an API key in Relay-only mode, or sign in with another ChatGPT account that has usage left.

## [0.15.0] - 2026-09-25

### Added

- **Antigravity lists every effort level of your launch model.** Antigravity has no reasoning-effort control, so Relay now lists a model once per effort level: the model you launch with appears at every level it supports (GPT-6 Sol shows `None` through `Max`), and each favorite appears at three levels — medium and the two above it (e.g. `Medium / High / XHigh`), topped up from below when a model has fewer. Models without adjustable effort appear once. Previously every Antigravity model silently ran at `high`. This applies to Antigravity IDE and the Antigravity app; the agy CLI works differently (next entry).
- **agy CLI: one row per model with a native effort slider.** agy folds entries that differ only by effort into one picker row with its Low / Medium / High / Max slider, so each model now appears once with that slider, plus a separate `XHigh` row when the model supports it (agy's slider has no XHigh position; `None` is left out). agy opens on your launch model at Medium. Relay's agy entries no longer borrow Antigravity's native model slots, which grouped unrelated entries into mislabeled sliders.
- **Claude desktop lists effort levels for non-Claude models.** Claude desktop only shows an effort slider for Claude models, so other models with adjustable effort are listed once per level (e.g. `GPT-6 Sol Low`, `GPT-6 Sol High`): every level for your launch model, medium and the two above it for each favorite. Each entry always runs at its level. Claude models are unchanged.
- **"↻ Refresh models" in every launch picker.** After choosing a provider in `relay-ai claude`, `agy`, `antigravity`, `codex`, `chatgpt`/`codex-app`, `claude-app` or `gemini`, the model list offers a refresh that fetches the provider's latest models and reopens the list — no need to quit and go through `relay-ai providers`.

### Changed

- **Up to 50 favorites (was 20).** The favorites cap and the model catalog every tool receives went from 20 to 50 entries. In Antigravity, effort levels count toward the 50.
- **Antigravity uses your general favorites.** The separate Antigravity Favorites list (limited to 6) is gone. On first run, any Antigravity favorites you had are merged into your general favorites (duplicates skipped). `relay-ai favorites --agy` still works and opens the general list, and the Antigravity Favorites panel is removed from `relay-ai ui`.
- **Antigravity model names always show the provider.** Every Relay entry now reads `Model (Relay - Provider)`, e.g. `gemini-3.8-flash (Relay - Google Gemini)`, so the same model reached through two providers is easy to tell apart. Previously the provider appeared only when two names collided.
- **`--trace` logs each Antigravity request's settings.** The debug log now shows the model ID and generation settings of every request, so you can confirm which effort level a message actually used.
- **Antigravity CLI, app and IDE are no longer labeled experimental** in the README. The throwaway-Google-account warning stays.
- **Providers are listed A to Z in `relay-ai ui` and the server setup.** The Providers tab (configured and available providers, with custom endpoints last) and the `relay-ai server` / Server tab provider list were in insertion order.
- **Antigravity is no longer limited to 7 models.** The limit came from Antigravity IDE hiding any picker entry whose ID contains an underscore, not from its native model slots. Relay now gives entries past the first seven hyphen-only IDs, so the full catalog shows up.

### Fixed

- **GPT-6 Sol (and other new OpenAI models) get reasoning-effort controls over ChatGPT login.** New models from the ChatGPT model list were marked "non-reasoning" by a name rule that only knew `gpt-5.x`, so Claude desktop and Antigravity sent no effort at all and OpenAI fell back to its default. Relay now takes this from models.dev, and fixes already-saved model lists without needing a refresh.
- **OpenAI models newer than Relay's built-in table get their full effort range.** Models missing from the hand-written per-model table were limited to low / medium / high. They now use the levels models.dev declares (GPT-6 Sol: none, low, medium, high, xhigh, max), so a new OpenAI release no longer needs a Relay update.
- **One reseller no longer narrows a model's effort levels for everyone.** When providers on models.dev disagreed, Relay kept only the levels all of them listed, so a single reseller listing low / medium / high hid `none`, `xhigh` and `max` for OpenAI itself. The serving provider's own models.dev entry now wins; the shared intersection still applies to providers without one. ChatGPT-login models now read OpenAI's own entry.
- **Antigravity IDE and app open on the model you launched with.** The IDE remembers your last pick by a hidden model code, and Relay reassigns those codes every launch, so it could reopen on a different model (e.g. you launch GPT-6 Sol and it opens on another favorite). Relay now clears that remembered pick in its own Antigravity profile before each launch. The Antigravity app has the same issue and gets the same fix: Relay removes its remembered pick (one line in `~/.gemini/antigravity/antigravity_state.pbtxt`, a file the app shares with non-Relay use) before launching it.
- **Claude desktop no longer shows "Gateway returned an error" for ChatGPT-login models.** ChatGPT's login backend only accepts streaming requests, and Claude desktop's startup check (plus a background request on each model switch) is non-streaming, so it failed with `Invalid JSON response (HTTP 200)`. The gateway used by `relay-ai claude-app` and `relay-ai server` now streams behind the scenes for those models and returns one reply, as `relay-ai claude` already did. Chat itself was unaffected.
- **Claude desktop's catalog warning shows the real limit.** It said favorites were skipped beyond a 20-model limit; the limit is 50.
- **The README's Antigravity setup link works.** It pointed at a `docs/ANTIGRAVITY.md` that didn't exist; the page now exists and documents the model list and effort levels.

## [0.14.0] - 2026-09-24

### Added

- **Command Code (and other openai-compatible) models get a reasoning-effort slider from models.dev.** Relay used to derive effort levels only from a handful of hard-coded model-family rules, so newer models like `meta/muse-spark-1.3-contributor` showed no effort control in Codex App. Relay now reads the declared effort levels straight from models.dev — matched by full model id across aggregator catalogs (nano-gpt, kilo, openrouter, …) so proxied ids resolve even when the clean vendor bucket doesn't list them — for the `@ai-sdk/openai-compatible` route. Levels are taken verbatim (an undeclared level is never substituted onto a legacy value), the verified DeepSeek/Kimi/GLM/OpenAI/etc. rules are untouched, and a model whose sources genuinely disagree on effort gets no control rather than a guess.

### Changed

- **The bundled models.dev snapshot refreshes on launch only when stale.** Relay now refreshes its models.dev capability cache in the background only when the cache is older than 24h (and never on `--dry-run`), instead of attempting it on every launch. The bundled snapshot is refreshed and validated at release time so fresh installs start current.

### Fixed

- **Switching to a Gemini model with MCP tools loaded no longer fails with a schema error.** Gemini's API rejects array tool-parameters that omit an `items` schema (`function_declarations[..].parameters ... items: missing field`). Relay now fills in a permissive `items` (and handles `prefixItems`) so the tool schemas Claude Code and MCP servers emit are accepted.

## [0.13.0] - 2026-09-23

### Added

- **Shorter CLI names: `relayai` and `relai`.** Both run the exact same CLI as `relay-ai` (same commands, flags, config, and `~/.relay-ai` home). The `--help` screen documents them under `Binary aliases`, and the agent skill reference mentions them too.

## [0.12.11] - 2026-09-23

### Fixed

- **GPT-6 Luna and Sol work over OpenAI OAuth again.** The ChatGPT Codex backend gates new models behind a minimum Codex client version sent as the `version` header, and Relay's hard-coded `0.153.4` was rejected with `The 'gpt-6-luna' model is not supported when using Codex with a ChatGPT account` (HTTP 400). Relay now resolves that version at runtime — npm latest for `@openai/codex`, then the installed Codex CLI, then the bundled fallback (now `0.155.1`, verified live) — so the next model gate no longer needs a Relay release. The Codex model-list refresh also sends the resolved Codex version as `client_version` instead of the Claude version. ([Issue #77](https://github.com/jacob-bd/relay-ai/issues/77))

### Removed

- **Installing Relay no longer pulls in the dead Vercel v0 package.** `@ai-sdk/vercel` was only the connector for Vercel's old v0 model API, which Vercel has removed. Relay still uses the Vercel AI SDK (`ai` and the `@ai-sdk/*` provider packages). That unused package made `npm install` print a deprecation warning that looked like a Relay failure.

## [0.12.10] - 2026-09-22

### Fixed

- **DeepSeek and Kimi on Command Code now get a reasoning-effort slider in Codex App.** Command Code catalogs those models with a vendor prefix (`deepseek/deepseek-v4.1-flash`, `moonshotai/Kimi-K3`). Relay only recognized the bare id, so the catalog advertised no effort levels and the app showed a fixed value with no selector. Recognition now tolerates a `vendor/` prefix. Command Code advertises the same `low / medium / high / xhigh / none` ladder OpenCode Go uses for DeepSeek, and sends the real `low` and `medium`. Kimi advertises `low / medium / high`. ([Issue #76](https://github.com/jacob-bd/relay-ai/issues/76))
- **Interactive Claude Code can talk to Command Code while the Artifact tool is loaded.** Command Code rejects the JavaScript NUL escape `\0` inside a regex character class, and Claude Code's Artifact tool uses that pattern on file paths, so every interactive turn died with HTTP 400 before a token was generated. Relay rewrites `\0` to `\x00` in tool-schema patterns, which every regex engine reads as the same character. The rewrite now also runs for embedded Core (`@jacobbd/relay-ai/core`), not only the CLI proxies. ([Issue #75](https://github.com/jacob-bd/relay-ai/issues/75))

## [0.12.9] - 2026-09-20

### Fixed

- **Images returned by tools no longer blow up the context window.** Codex's `view_image` and screenshot tools return images inside a tool output, and Relay serialized tool outputs as text, so a 3.8 MB screenshot shipped as megabytes of base64 and one thread grew to 3.4M tokens against DeepSeek's 1M window, failing every turn with HTTP 400. Images are now split out of the tool result and re-attached as a follow-up message the provider reads as an image. Replayed against the same thread, the payload dropped from 3.4M tokens to 765K and the request succeeds.
- **The context guard can always shrink an oversized request.** Image parts are measured by vision cost instead of base64 bytes, so a screenshot no longer makes Relay trim conversations that actually fit, and the last-resort clipper now caps oversized tool-result payloads too (one huge tool output could previously make a request unshrinkable and send it upstream as-is).
- **Long provider errors are no longer hidden.** Provider messages over 240 characters were replaced with a generic "Upstream model request failed."; the real text (for example, the exact requested-versus-allowed token counts on a context-length rejection) now reaches the client.

## [0.12.8] - 2026-09-19

### Fixed

- **Codex App now shows the reasoning-effort slider for DeepSeek V4 models on OpenCode Go.** The app builds that slider from its own fixed ladder (`low`, `medium`, `high`, `xhigh`) and silently drops any effort outside it, so the `high / max / none` set Relay advertised rendered no control at all, just a "Medium" label. On OpenCode Go/Zen, DeepSeek now advertises `low / medium / high / xhigh / none` and sends the real `low` and `medium` values (verified live against the gateway; other DeepSeek routes keep the legacy collapse of low/medium into high). The top rung is `xhigh`, which sends the same wire value as the `max` the slider cannot render.
- **GLM-5.3 models are recognized as reasoning models again.** The GLM rule matched only 5.2 ids, so `glm-5.3` and `glm-5.3-flash` were cataloged without effort levels and the app showed a fixed "Medium" with no selector. They now advertise `low / medium / high / xhigh` (`xhigh` maps to the wire `max`, the same label convention as GLM-5.2), and Relay forwards the full ladder the gateway accepts.
- **Reasoning levels named `off` are now advertised as `none`.** Codex App's effort vocabulary (`none, minimal, low, medium, high, xhigh, max, ultra`) has no `off`, and the unrecognized value disabled its effort control for that model even though Relay maps both names to the same request. DeepSeek and Mistral now use `none`; `off` still maps for older cached catalogs.

## [0.12.7] - 2026-09-19

### Fixed

- **DeepSeek V4.1 models on OpenCode Go now expose Codex's reasoning-effort selector.** Relay's DeepSeek recognition matched only `deepseek-v4-flash`, `deepseek-v4-pro`, `deepseek-reasoner`, and `deepseek-chat`, so `deepseek-v4.1-flash` was cataloged with a single `none` effort level and every effort request mapped to nothing. Version matching is now prefix-based (`deepseek-v4.x-flash/pro`), and DeepSeek's thinking/effort request options are keyed to the route's own provider ID instead of hardcoded `openaiCompatible`/`deepseek` keys that the OpenCode Go SDK instance never read — the effort previously never left Relay on Go routes, including for `deepseek-v4-flash`.
- **Reasoning effort selected for a favorite model in Codex App is actually sent.** Mixed and favorites routes dropped their `supportedParameters`, `reasoning`, and `interleavedReasoningField` metadata when the proxy routes were built, so effort translation silently no-opped for any model whose vocabulary comes from provider metadata (OpenRouter, for example). The picker offered the levels; the request never carried them.
- **A Codex continuation carrying a tool result plus a user message no longer fails with HTTP 400.** Relay rebuilt the prior conversation only when every input item was a tool output; a batch mixing a tool result with a message typed while the tool was running skipped the rebuild and forwarded an orphaned tool result with no matching call. A batch is now treated as a delta whenever it contains tool outputs and does not replay the assistant's tool calls.
- **Relay-generated tool-search and custom-tool-call items now carry native Codex item ID prefixes.** Tool searches were emitted with `fc_` IDs and custom tool calls also used `fc_`, while native Codex requires `tsc_` and `ctc_` respectively — switching a thread from a Relay model to a native model failed with `Invalid 'input[N].id' ... Expected an ID that begins with 'tsc'`. Item IDs are now resolved from the tool's output kind when the call starts, keeping the ID prefix and the final item type in lockstep.

## [0.12.6] - 2026-09-19

### Fixed

- **Provider import works with OpenCode v2 while preserving OpenCode v1 compatibility.** Relay now recognizes both server generations, starts the temporary OpenCode server with isolated authentication, and reads v2's split integration, model, and provider APIs instead of the removed `/config/providers` endpoint. OpenCode's native provider packages, upstream model IDs, endpoint settings, context limits, and cache pricing are translated into Relay's existing provider format. API keys retained in OpenCode's legacy `auth.json` after migration and environment-backed credentials remain importable; credentials held only in OpenCode v2's private database are never accessed, and Relay instead reports the affected provider with a direct `relay-ai providers add` recovery path.

## [0.12.5] - 2026-09-16

### Fixed

- **Union Alpha and newly named models no longer fail when a dual-protocol gateway has stale format metadata.** Relay now detects an early protocol or gateway rejection on OpenCode Zen/Go, OpenRouter, and Command Code, retries the same account and model through the sibling API before committing streamed output, and remembers the successful protocol for 24 hours. Authentication, quota, context, moderation, and cancelled requests are returned without a duplicate call; if both protocols fail, retries pause briefly to avoid hammering the provider.
- **An empty stream from a gateway no longer surfaces as an error.** OpenCode Go's `union-alpha` answers roughly 4 in 10 streaming requests with HTTP 200 and no body. Relay's Anthropic pass-through now detects that before sending anything to the client, retries the same request once without streaming, and replays the answer as a normal stream, so Claude Code no longer shows "Streaming response ended before any complete data was received".
- **Protocol recovery is consistent across translated routes.** Every request Relay translates through the AI SDK (Claude Code with OpenAI-format models, server mode, Codex, Gemini, and Antigravity) shares the same protocol-aware routing and cache, so a model added later by a supported provider does not require a code change or manual endpoint override. Anthropic-format models in Claude Code and the server's direct routes stay untouched pass-through, keeping prompt caching, beta headers, and thinking.

### Known issues

- **OpenCode Go's `union-alpha` streams are unstable right now.** Measured against the provider directly, with Relay out of the path, roughly 4 in 10 streaming requests to `/v1/messages` return HTTP 200 with an empty body, and `/v1/chat/completions` returns HTTP 500 for this model. It is a newly released model and most likely still under load, so this is expected to settle on the provider's side. Relay's pass-through recovers from the empty streams automatically (see above); sessions that use Relay's translated path — Codex, Gemini, and the API server — still rely on the client's own retry, so an occasional "reconnecting" or "stream ended" notice there is the provider, not Relay.

## [0.12.4] - 2026-09-14

### Fixed

- **OpenRouter no longer receives Codex's blind 65,536-token budget.** The Responses translator already omits the cap for OpenRouter routes; a final HTTP-boundary guard now removes that exact value if any alternate or stale route still passes it through, preventing low-limit keys from receiving HTTP 402 before generation.
- **OpenRouter accepts long Codex App MCP tool names.** Namespace flattening now aliases names above the 64-character provider limit with a stable digest and restores the original namespace/tool identity when the model calls it, preventing HTTP 400 failures from oversized function names.
- **Codex traces now show the token budget at both boundaries.** HTTP and WebSocket `--trace` logs and body dumps record the incoming `max_output_tokens` and translated `maxOutputTokens`, making provider-budget mismatches diagnosable without exposing credentials.

## [0.12.3] - 2026-09-13

### Fixed

- **`relay-ai claude-app` launched Claude Desktop with no models and no error when the app was pinned to first-party mode.** Claude Desktop only honors the third-party gateway config while its own `deploymentMode` is not `"1p"` in `Claude-3p/claude_desktop_config.json` — a value the app writes itself whenever you sign back into claude.ai, and that our own revert instructions also set deliberately. While pinned, the app boots against claude.ai instead of the relay proxy: no request ever reaches the proxy, so nothing in the terminal or the app surfaces an error, and the model picker (including OAuth models like GPT-5.6 Luna) never shows relay models at all. `relay-ai claude-app` now switches `deploymentMode` to `"3p"` for the session and restores your previous value on `Ctrl+C` or `--restore`.
- **A `claude-app` cleanup failure (e.g. a full disk) could crash instead of exiting cleanly, and skip later restore steps.** Session cleanup restores `_meta.json`, restores `deploymentMode`, and removes the lock file in sequence; one step throwing used to abort the rest, and an exception during the `Ctrl+C` exit handler surfaced as a raw Node crash trace rather than a clean error. Each step now runs independently and failures are logged instead of propagating, so a disk-full mid-cleanup restores everything it still can and reports what it couldn't.

## [0.12.2] - 2026-09-11

### Fixed

- **Provider error messages lost their reason.** Relay kept only the first line of every upstream error, and providers often put the reason on the lines after it. OpenRouter's data-policy rejection showed "…We removed them for the following reasons (an endpoint may have matched multiple reasons):" with nothing after the colon, dropping "Paid model training violation (account settings)". Provider-written messages now keep every line, joined into one, in Codex, Gemini CLI, Antigravity and the Relay gateway (`relay-ai server` and the UI's Server tab). Relay's own internal error messages are still trimmed to their first line. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))

## [0.12.1] - 2026-09-11

### Fixed

- **The Codex route audit recorded most provider errors as HTTP 500.** The SDK reports most upstream failures as a stream error part, and the audit guessed the status from that part's formatted message, which only recognized 400 and 429. A credit rejection (402), a blocked model (403) and a data-policy rejection (404) all showed up as `500`, so `codex-route-audit.jsonl` could not tell an account problem from a Relay failure. The audit now records the provider's own status code from the error. Error messages shown in Codex and routing are unchanged. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))

## [0.12.0] - 2026-09-10

### Added

- **Command Code is now a builtin provider.** Add it with `relay-ai providers` → **+ Add a provider** → **Command Code** and paste your API key. No base URL to type, no second binary to run. Every Command Code plan except Go can call the Provider API. See [docs/PROVIDERS.md](docs/PROVIDERS.md) for the plan and model breakdown. ([Issue #66](https://github.com/jacob-bd/relay-ai/issues/66))
  - **Two protocols from one provider entry.** Command Code accepts Claude models only on its Anthropic-schema `/messages` endpoint and every other model only on its OpenAI-schema `/chat/completions` endpoint. Relay pins the correct protocol per model. This is why it ships as a builtin rather than a custom endpoint, which speaks one protocol or the other and cannot cover both.
  - **Only the models your plan can call are listed.** Command Code gates models by plan without following model family: on GOAT, `gpt-5.6-sol` works while `gpt-5.5` does not, and `gemini-3.8-flash` works while `gemini-3.5-flash` does not. No endpoint reports your plan, so Relay sends one minimal request per model when you add the provider or refresh its models, and drops the ones your plan rejects. Gated models are refused before they generate anything. Verified against a GOAT subscription: 50 models, matching Command Code's published GOAT roster exactly. Adding or refreshing takes roughly 20 to 30 seconds; refresh again after changing plans.
  - **A provider outage does not shrink your catalog.** Only an explicit `MODEL_NOT_IN_PLAN` rejection removes a model. Command Code's HTTP 503 for an overloaded upstream keeps it listed.
  - **The Go plan is not supported.** It works only through the private endpoint the Command Code CLI uses, which rejects requests that do not carry the CLI's own identifying headers. Reaching it would mean impersonating the CLI to bypass a control the vendor added deliberately, which also risks the user's account.

### Fixed

- **Gemini rejected every request in a Codex session.** Codex declares optional list arguments as a union type (`type: ["array", "null"]`), which the Google AI SDK converts into a schema whose `items` has no parent `type`. Gemini rejected the whole tool list with `field predicate failed: $type == Type.ARRAY` (HTTP 400), so plain text prompts failed exactly like image prompts did. Union types are now collapsed before the schema reaches Google and Vertex routes; other providers are untouched, since the union form is correct and required for strict OpenAI schemas. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))
- **OpenRouter returned HTTP 402 on trivial prompts.** Codex requests a blind 65,536 output tokens regardless of the model's real limit, and OpenRouter reserves credit for the full amount before generating — so accounts with usable credit were rejected with "requires more credits, or fewer max_tokens". Relay no longer forwards that cap to OpenRouter routes and lets the provider apply the model default. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))
- **Codex Sub-agents fell back to native as designed.** In mixed mode, any request Codex marked as a Sub-agent was rejected with HTTP 503 when no Relay Sub-agent model was configured — including Codex's own internal `codex-auto-review` agent, which failed on every turn. A marked Sub-agent now uses the configured Relay Sub-agent when there is one, and otherwise routes normally: native model IDs and Codex-internal aliases go to Codex, Relay model IDs go to Relay. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))
- **Route audit reported failed turns as successful.** The SDK reports most upstream failures as a stream event rather than an exception, so `codex-route-audit.jsonl` recorded `outcome: "ok"` for sessions that failed on every request — the opposite of what the log is for. Failed and aborted streams are now recorded as errors with the upstream status. ([Issue #72](https://github.com/jacob-bd/relay-ai/issues/72))
- **Contributors: `npm test` no longer reads or writes your real `~/.relay-ai`.** The repository had no `vitest.config.ts`, so any test that did not set `RELAY_AI_HOME` itself operated on the developer's live preferences and provider registry, rewriting `config.json` on every run. A new setup file points each test file at a throwaway app home and clears the legacy `OPENCODE_STARTER_HOME` override, and `tests/config-isolation.test.ts` fails if that ever regresses. This never affected installed copies of Relay, only people running the test suite from a clone.
- **Zen/Go model refresh no longer depends on the installed OpenCode cache.** Live model IDs still come from the OpenCode backend, while names and capability metadata are fetched from Relay's direct models.dev catalog. New models such as DeepSeek V4.1 Flash now appear correctly even when the installed OpenCode version is outdated. ([Issue #73](https://github.com/jacob-bd/relay-ai/issues/73))

## [0.11.1] - 2026-09-08

### Added

- **Manually add models missing from a provider's catalog.** The Providers page and `relay-ai providers` wizard offer **Add model manually** for API-key OpenAI-compatible, Anthropic, OpenAI, and OpenRouter providers. Enter an exact model ID, optional display name and optional context size. **Test & Add** uses the provider's existing credentials for three small streamed requests: generation, a harmless tool call with automatic tool selection, and a tool-result continuation. Failed or incomplete responses are not saved. Manual entries are stored separately, survive model-list refreshes, and appear in launch catalogs, favorites, the gateway, and embedded Core. Both interfaces support removing a manual entry. Unknown pricing, vision support, and unspecified context sizes are not claimed as verified capabilities.

### Fixed

- **GPT Astra with OpenAI OAuth:** update Relay's Codex Responses-Lite version header from `0.144.1` to `0.153.4`, which passed a live Astra request after the old header was rejected. The Claude adapter now preserves the original upstream status and message when collecting a streamed response instead of replacing it with `502 No output generated`. Thanks to the Issue #68 reporter for the testing tips that helped identify the fix. ([Issue #68](https://github.com/jacob-bd/relay-ai/issues/68))
- **Codex App WebSocket framing:** correctly handles control frames, multiple frames received in one network chunk, and fragmented request messages. This prevents valid Windows ChatGPT/Codex requests from being dropped or parsed as invalid JSON, avoiding the reconnect loop reported in [Issue #72](https://github.com/jacob-bd/relay-ai/issues/72).
- **Codex App image input:** preserve Responses API `input_image` parts when translating requests to external providers, so image prompts are no longer silently reduced to text-only prompts.
- **Codex provider failures:** emit a proper Responses `response.failed` event for upstream errors, so capability failures such as “No endpoints found that support image input” are shown to the user instead of appearing as a blank response or successful empty turn.
- **Windows ChatGPT cleanup:** when ChatGPT remains alive as a tray/background process after Ctrl+C, Relay now escalates from graceful shutdown to a guarded force-quit before restoring `config.toml`. Help and `--restore` paths also skip the background models.dev refresh, preventing a Windows Node/libuv shutdown assertion.
- **Blank manual-model context:** optional context input is now omitted when blank or undefined, instead of being converted to `NaN` and rejected by the model registry.

## [0.11.0] - 2026-09-07

### Changed

- **Vercel AI SDK v7.** Relay now uses `ai` ^7 and matching `@ai-sdk/*` majors so embedded Core models emit `specificationVersion: 'v4'` and share one SDK generation with consumers already on v7 (for example Alef). Node.js 22+ is required. SDK call params use `instructions` instead of `system`, streaming uses `result.stream`, and image parts are `file`. Anthropic and Codex wire formats are unchanged. Venice is routed through `@ai-sdk/openai-compatible` instead of the v6-era `venice-ai-sdk-provider` package. `@ai-sdk/vercel` remains bundled but is deprecated upstream (its v0 API is gone); Relay has no Vercel template. ([Issue #71](https://github.com/jacob-bd/relay-ai/issues/71))

## [0.10.1] - 2026-09-07

### Changed

- **Antigravity's compact label is now `Antigravity`.** `providerShortName` returned `Cloud Code Assist`, which is both longer than necessary and not the name any surface actually uses for this provider — an embedded Core consumer showing compact labels still ended up with a long, unfamiliar string. The provider's full `name` is unchanged, so nothing that displays the long form is affected.

## [0.10.0] - 2026-09-07

### Added

- **OpenCode Go conversation sessions.** Relay now forwards a stable conversation identifier as `x-opencode-session` on every OpenCode Go request, resolved from the client's own native session/thread/conversation headers or request metadata, and carries a truthful `relay-ai/<version>` user agent. When a per-request call has no client identifier (for example a client's pre-conversation availability probe), Relay fabricates a fresh unique per-request id so Console Go accepts it; a per-request id is unique and never blends two conversations the way a shared per-process id would. Embedded Core opts out of fabrication (its model can be reused across conversations) and adds an optional `sessionId` to `createRelayModel(...)`. Wired through the Claude Code proxy, transparent proxy, `relay-ai server`, Codex Responses, Gemini, and Antigravity transports. See [docs/OPENCODE-GO-SESSIONS.md](docs/OPENCODE-GO-SESSIONS.md). ([Issue #69](https://github.com/jacob-bd/relay-ai/issues/69), [Issue #70](https://github.com/jacob-bd/relay-ai/issues/70))

### Fixed

- **Antigravity multi-model switching now works on newer `agy` versions.** Relay gated switching behind a hand-maintained list of tested `agy` versions, so any release past the last-listed one silently dropped to single-model mode — only the launch model in `/model`, favorites not exposed — even when Antigravity's internal slot config was unchanged. Relay now trusts its slot-config shape validation as the real gate: an unlisted version whose shape still matches keeps multi-model switching, while genuinely changed layouts and known-incompatible versions still fall back safely.
- **Antigravity now sends the OpenCode Go session header it computes.** The Cloud Code gateway built its `streamText`/`generateText` calls by listing fields explicitly and omitted the request headers, so `x-opencode-session` and the Relay user agent were computed and then dropped on the `relay-ai agy` transport.

## [0.9.8] - 2026-09-02

### Added

- **Compact provider labels for embedded Core consumers.** `listRelayModels()` now includes `providerShortName` for space-constrained model lists, with a fallback to `providerName`. Built-in long provider names expose concise labels without changing their existing display names. ([Issue #67](https://github.com/jacob-bd/relay-ai/issues/67))

## [0.9.7] - 2026-08-30

### Fixed

- **`relay-ai codex-app` now closes ChatGPT Desktop before restoring Relay's temporary Codex configuration.** Relay waits for Desktop to exit before restoring the config and stopping its proxy; if Desktop does not exit, it reports recovery instructions instead of claiming cleanup completed. ([Issue #65](https://github.com/jacob-bd/relay-ai/issues/65))

## [0.9.6] - 2026-08-20

### Fixed

- **macOS ChatGPT Desktop restarts now identify the main process reliably.** Relay uses a full `ps` process snapshot and the exact installed executable path, while excluding helper processes, unrelated applications, and Relay's own PID. Thanks to [@Derivedbetter](https://github.com/Derivedbetter) in [PR #64](https://github.com/jacob-bd/relay-ai/pull/64) for the fix and live reproduction.
- **Codex Desktop launches are safer across startup, identity, and shutdown.** Relay waits for the app to become ready, preserves the correct external runtime identity, and keeps unattended shutdown and macOS lifecycle handling fail-closed. Thanks to [@Derivedbetter](https://github.com/Derivedbetter) in [PR #53](https://github.com/jacob-bd/relay-ai/pull/53).
- **External Codex Responses WebSocket sessions now remain persistent across turns.** Relay keeps the connection alive for follow-up requests and preserves the expected close behavior for overlapping requests. Thanks to [@jacob-bd](https://github.com/jacob-bd) in [PR #58](https://github.com/jacob-bd/relay-ai/pull/58), addressing [Issue #55](https://github.com/jacob-bd/relay-ai/issues/55).
- **Codex WebSocket tool continuations now preserve response context.** External `previous_response_id` state is retained per connection with bounded history and orphaned continuations are rejected before reaching the provider; native persistent connections reset per-turn completion state correctly. Thanks to [@jacob-bd](https://github.com/jacob-bd) in [PR #62](https://github.com/jacob-bd/relay-ai/pull/62), addressing [Issues #57](https://github.com/jacob-bd/relay-ai/issues/57) and [#59](https://github.com/jacob-bd/relay-ai/issues/59).

## [0.9.5] - 2026-08-17

### Fixed

- **`relay-ai codex --with-native` now works on Windows.** Mixed mode located the npm-installed `codex.cmd` shim and then invoked it through Node's raw `execFileSync`/`execFile`, which cannot execute a `.cmd` and failed with `spawnSync codex.cmd EINVAL` before Relay could capture the native model catalog. Codex CLI discovery, the mixed-mode probe, native-catalog capture, and launch all route through `cross-spawn` — already a Relay dependency, already used by the Claude and Antigravity launchers for exactly this — so argv is preserved without a `shell: true` path and hand-written `cmd.exe` escaping. *Verified on a real Windows 10.0.26200 install; the `.cmd` shim integration tests cover spaces, quotes, percent variables, metacharacters, empty strings, Unicode, and trailing backslashes, and they only execute on Windows.*
- **The ChatGPT desktop app installed from the Microsoft Store is now discovered.** `findEmbeddedCodexBinary()` was gated to macOS and Linux, so a Store install reported the embedded Codex runtime as missing and mixed Desktop mode was unavailable. Relay now resolves the package install location through `Get-AppxPackage`, and because Windows refuses to execute a child process directly out of `WindowsApps`, copies the version-stamped binary into `~/.relay-ai/codex/embedded-runtime/{package}/codex.exe` before running it. Unpackaged Windows installs and the macOS/Linux paths are unchanged. *Verified live against `OpenAI.Codex_26.810.7004.0_x64`: direct execution from `WindowsApps` fails, and the cached copy runs as `codex-cli 0.148.0-alpha.9`.*
- **Tool parameters named after JSON Schema keywords are no longer deleted for Antigravity/Cloud Code models.** The Anthropic-to-Cloud-Code translator walked the whole schema stripping draft-meta keys, and could not distinguish a *keyword* named `type`, `items`, `title`, `format`, or `pattern` from a *tool's own property* with that name, so any such parameter was silently dropped and the tool then misbehaved. Property maps are now recursed as values rather than treated as keyword space. Schema type enums, nullable unions, enum values, tuple `items`, and local `$ref`s are normalized into the Cloud Code Schema dialect, and the nonstandard Codex `encrypted` annotation is stripped recursively.
- **`thinkingBudget: 0` is no longer sent to Cloud Code models.** Current Gemini models reject it outright. Cloud Code thought text was already suppressed on the response path, so removing the flag does not surface reasoning to the client.
- **Deprecated Antigravity model ids now resolve to the model Google actually serves.** Google's live catalog marks `gemini-3.1-pro-high` deprecated with `newModelId: gemini-pro-agent`; Relay discarded that redirect, so the friendly Pro High entry returned HTTP 400 while `gemini-pro-agent` worked. The picker/catalog id stays stable while requests route through the canonical upstream id. Redirect chains are followed defensively and stop on a cycle.
- **Two providers offering the same model name no longer collide in Codex routing.** `findCodexProxyRoute` ignored the provider half of a `provider__model` catalog id and matched on the bare model name, so a duplicate name routed to whichever provider appeared first. The provider prefix is now honored before the existing unqualified lookup, including when wrapped in a Codex app catalog slug.
- **Switching from a Relay model to a native OpenAI model mid-session no longer discards the conversation.** Relay-backed models must synthesize remote-compaction items because they cannot mint OpenAI-authenticated `encrypted_content`; OpenAI cannot verify that item and rejected the request with HTTP 400 `invalid_encrypted_content`. Relay's own version-marked compaction item is converted to readable message history before the request crosses the native boundary, over both HTTP forwarding and initial/subsequent Responses-Lite WebSocket frames. Genuine OpenAI encrypted compaction items are forwarded byte-for-byte, and the compaction decoder now requires its own version marker so a foreign payload is never mistaken for Relay's.
- **External models in the Codex desktop picker are no longer told they are Codex.** Relay builds external catalog entries from a native Codex instruction template that opens `You are Codex, an agent based on GPT-5...`, so Gemini and Claude received a contradictory identity along with a `comp_hash` that no longer described the instructions being sent. The identity claims are removed and the stale hash is dropped; generic Codex workspace and tool guidance is kept, and native entries are untouched. Stripping preserves markdown structure: a sentence-initial `As Codex,` is handled before the general rule, which otherwise consumed the blank line after a heading and produced `# Personality, you are an excellent communicator...` in the instructions sent to every external model.
- **An unattended `codex-app` session can now be stopped.** `--yes` suppressed the launch and restart confirmations but not the two shutdown prompts, so `SIGINT` asked *"Close ChatGPT Desktop and restore your Codex config?"* with no terminal to answer it: a supervisor could start a session but not reliably stop one, and on Windows `SIGINT` is the only realistic stop signal. Under `--yes`, `SIGINT` now behaves like `SIGTERM` and the app closes without asking. Interactive sessions still prompt.

### Added

- **`relay-ai codex-app --yes` / `-y` for unattended launches.** Scheduled and background launches previously stalled on interactive confirmations, so the process looked started but never patched the Codex config or opened the app. To keep an unattended launch from relying on saved or default choices, `--yes` requires `--provider`, `--model`, and either `--with-native` or `--relay-only`, and refuses to run if any is missing. It is rejected together with `--vertex`, whose flow remains interactive.

### Thanks

- Ronald Hickman ([@Derivedbetter](https://github.com/Derivedbetter)) contributed the Windows Codex fixes, the Cloud Code schema translation work, the Antigravity model-alias fix, the Codex routing and compaction fixes, and the unattended launch flag across [#44](https://github.com/jacob-bd/relay-ai/pull/44), [#45](https://github.com/jacob-bd/relay-ai/pull/45), [#46](https://github.com/jacob-bd/relay-ai/pull/46), [#47](https://github.com/jacob-bd/relay-ai/pull/47), [#48](https://github.com/jacob-bd/relay-ai/pull/48), [#49](https://github.com/jacob-bd/relay-ai/pull/49), [#50](https://github.com/jacob-bd/relay-ai/pull/50), and [#51](https://github.com/jacob-bd/relay-ai/pull/51).

## [0.9.4] - 2026-08-15

### Fixed

- **Claude Code model switches now recalculate context windows.** Gateway sessions no longer pin `CLAUDE_CODE_MAX_CONTEXT_TOKENS` to the launch model or inherit a stale parent-shell value, so live switches between native Claude and Relay 1M models can use the correct window instead of triggering premature compaction or a compaction loop. Relay's `[1m]` model identity remains intact.

## [0.9.3] - 2026-08-14

### Fixed

- **Custom endpoint headers are no longer dropped when a model list is refreshed.** `addCustomEndpointProvider` passed `api.headers` when it first fetched models, but `refreshApiListProvider` called `fetchAnthropicModels` and `fetchTemplateModels` without them. A backend whose account is identified by a static header (a plan or tenant header) therefore worked when added and broke the first time its models were refreshed.
- **Two custom Anthropic backends on one gateway no longer cross-wire credentials.** `aliasModelId()` returned any id beginning `claude-` unchanged, so two custom backends against the same upstream produced *identical* route ids: `buildCatalogRoutes` dropped the second as a duplicate and the proxy's alias map collided, silently sending one account's requests through the other's API key. Custom providers (`custom-*`) now get their `claude-*` ids scoped to `anthropic-{providerId}__{modelId}` like every other provider. Built-in `anthropic` and `claude-code` are unchanged, so no existing favorite, `~/.claude/settings.json` value, or gateway discovery cache is invalidated on upgrade.
- **A custom backend served over local HTTP can be refreshed.** Permission to use `http://` was granted interactively at add time and never persisted, and refresh re-validated with `allowInsecureLocal` derived from a provider template — which a custom backend does not have. Every local custom backend failed with "Only HTTPS URLs are allowed" on refresh. Custom backends now receive the same grant on refresh that they received on add; this does not widen the guard, which still rejects `http://` unless every resolved address is loopback or private.

- **Luna (`gpt-5.6-luna`) tool calls no longer arrive with empty arguments.** Responses-Lite frames can omit required fields on *every* frame of a function call — `output_item.added` and `output_item.done` without `id`/`arguments`/`status`, and argument deltas without `item_id`/`output_index`. Relay minted a fresh item id per frame, discarded the accumulated argument deltas, emitted a completed tool call with `arguments: ""`, and then suppressed recovery from `response.completed.output` because that call id was already marked done. The WebSocket adapter now keeps durable per-call state (item id, call id, name, accumulated deltas, completion state), reuses one item id across `added`/`delta`/`done`, completes from the accumulated deltas when `done` omits them, and defers to the authoritative `response.completed` output rather than fabricating an empty call.
- **Concurrent Luna function calls no longer cross-contaminate.** A call is identified by `call_id` first, then item id, then — only for the call *currently open* at that index — `output_index`. Providers that reuse or restart `output_index` across sequential calls, and argument deltas that carry no identity at all, now land on the right call instead of the oldest one at that index.
- **A function call that never receives arguments is reported, not invented.** When neither argument deltas nor `response.completed.output` ever supply an argument string, Relay emits an `incomplete_function_call` error instead of completing the call with `arguments: ""` — which is not valid JSON and is the exact failure this normalization exists to prevent. This holds on the recovery path too: `response.completed.output` is authoritative for a call's identity but may still omit its arguments.
- **Concurrent requests on one Cloud Code Assist model both recover from an expired token.** Two in-flight requests that sent the same expired token and both received 401 shared one deduplicated refresh; the first retried and updated the shared token, then the second compared the refreshed token against that already-updated shared value, skipped its own retry, and returned its original 401. Each request now tracks the token it actually sent, so every 401'd request gets exactly one retry with the refreshed credential.
- **Cloud Code Assist inference now uses the documented ordered endpoint fallback.** `streamGenerateContent` and `generateContent` were frozen to the first base URL, so authentication could succeed through a fallback endpoint while every inference request failed against the first. Both paths now walk the endpoint list in order on network failures and endpoint-specific statuses (404, 408, 429, 5xx), decide before reading any response body so a streaming response is never abandoned mid-flight, never replay a client-error request across every endpoint, stop immediately on abort, and keep the one-refresh/one-retry limit for 401. A credential refresh resumes the fallback *at* the endpoint that returned 401 rather than ending it, so a refreshed request whose endpoint is down still reaches the remaining endpoints — without replaying the ones that already failed for their own reasons.
- **`onDebug` now works on Cloud Code Assist routes.** The specialized transport returned before forwarding the hook, so a documented Core diagnostics option silently did nothing there. Its messages report endpoint host, attempt number, status, byte counts, and error *names* only — never credentials, prompts, tool arguments, or response bodies.
- **OpenAI reasoning levels are now per-model and sourced from OpenAI's documentation** (verified 2026-08-14) instead of inferred from model-name families. Each model id carries its own documented level set *and* default: `gpt-5.2`/`5.4`/`5.5` offer `none…xhigh`; the `gpt-5.6` line adds `max`; the Pro variants (`gpt-5.2-pro`, `gpt-5.4-pro`, `gpt-5.5-pro`) offer only `medium`/`high`/`xhigh`, with `gpt-5.5-pro` defaulting to `high`; `gpt-5-pro` offers only `high`; and `gpt-5.1`, `gpt-5.2-codex` and `gpt-5.3-codex` are recognised instead of falling through. Levels are sent verbatim or omitted — never substituted.
- **A base model's capabilities no longer leak into its named descendants.** Matching is on the exact model id, with a dated snapshot suffix (`-2026-04-23`) as the only alias. Prefix matching had given every `gpt-5.x-*` id its base model's set, so the Pro variants advertised and sent `none`/`low` that OpenAI rejects, `gpt-5.2-codex` inherited an unsupported `none`, and `gpt-5.2-chat-latest` — a chat model with no reasoning at all — was reported as adjustable.
- **The capability table and the request mapper now share one "does this model reason" signal**, so the mapper can no longer build a `reasoning_effort` for a model the catalog reports as non-reasoning.
- **OpenAI reasoning now uses the same transport decision as model construction.** The capability check used a narrower "prefers Responses" rule than the factory's actual endpoint choice, so models like `gpt-5.2` were served over Responses yet reported as having no adjustable reasoning at all, and Core rejected every level for them.
- **The reasoning picker no longer offers levels a provider cannot express.** Advertised levels are filtered through the same mapper that builds the request, so a level that maps to nothing — or to bytes another level already sends — can never be shown. On a 387-route local registry this removed 25 dead choices across 13 routes: every `@ai-sdk/alibaba` reasoning model (whose GLM/DeepSeek/Kimi levels had no mapping at all) and xAI's `none`.
- **Cloud Code models report the reasoning capabilities Core actually honors.** `listRelayModels()` classified them by the provider's registry package (`@ai-sdk/openai-compatible`) while `createRelayModel()` builds them with `@ai-sdk/google`, so Gemini routes were reported as `fixed` with no levels even though Core accepted `low`/`medium`/`high`. Both paths now resolve the package the same way.
- **xAI reasoning levels are now transport-specific**, matching the installed adapter's documentation: chat models offer `low`/`high`, Responses models offer `low`/`medium`/`high`. Previously `medium` was offered everywhere and silently arrived as `low`, and `none` was offered although xAI has no such value.

### Added

- **Custom backends can be edited instead of deleted and re-added.** `relay-ai providers` shows **Edit backend settings** for a custom backend (replacing "Change API key" for those entries only), and the web UI gains an **Edit Backend Settings** form on custom provider cards. Display name, base URL, API key, and headers are all editable. The provider id never changes on rename, so favorites, saved launch defaults, and the stored credential all keep resolving. A name-only edit makes no network call. A blank API key keeps the stored key — the stored key is never sent to the browser. Supplying headers replaces the whole set and an empty set removes them all, so a header can actually be deleted. On a failed connection test the settings can still be saved, with the previous model list preserved and reported as stale; a *refusal* (unknown provider, non-custom provider, blocked URL, credential-store failure) never offers that choice, because it could never succeed.
- **Several custom backends may point at the same base URL.** This is the supported way to run two accounts on one gateway, distinguished by API key or by a static header. Each instance gets its own provider id, its own stored credential, and its own model list. Only an exact match on URL *and* key *and* headers is treated as an accidental duplicate — it is reported before any network call and can be confirmed through, in both the CLI and the browser. Differing key or headers proceeds with no prompt. *Verified against live HTTP endpoints and at the route-construction level, including that two same-model Anthropic backends both survive into the catalog with separate credentials; a launch of Claude Code against two real Anthropic-compatible gateways was not performed.*
- **Provider-neutral reasoning contract in the embedded Core API.** `createRelayModel(routeId, { reasoning })` takes a level from the route's own `capabilities.reasoningLevels` and translates it into that route's request options inside Relay — an OpenAI `reasoning.effort`, a Gemini `thinkingConfig`, an OpenRouter `reasoning` object, and so on. Embedding applications never write provider-specific `providerOptions`. The level is validated against the route's real capabilities **before** mapping, so a level the route cannot express fails with `UNSUPPORTED_REASONING_LEVEL` (naming the levels it does have) rather than being substituted with the nearest available value — the CLI picker's nearest-value behavior is deliberately not the embedded contract. A per-call `providerOptions` passed to `streamText`/`generateText` still wins.

### Docs

- **`docs/CORE.md` documents `CreateRelayModelOptions`**, the reasoning contract, and the real `onDebug` scope. It no longer claims every `createRelayModel()` result is exactly the generic `createLanguageModel()` product — Cloud Code Assist routes use a specialized native transport, and a reasoning level returns a wrapped model.
- **The 0.9.2 Luna claim is qualified.** That fix, and this one, are proven against realistic synthetic fixtures that reproduce the production symptom; the exact production frame bytes were never captured and no live Luna canary was run. Luna, Cloud Code Assist, and the other OAuth providers are separate transports — this work does not establish that "all OAuth is fixed."

## [0.9.2] - 2026-08-13

### Fixed

- **Embedded Core now supports OAuth Cloud Code Assist routes.** `createRelayModel()` returns a native Google LanguageModel that calls Cloud Code Assist with the stored OAuth token and project id, instead of launching a local proxy.
- **Core no longer sends cloud-code models to an empty OpenAI-compatible `/chat/completions` URL.** Those routes are discriminated by provider id, OAuth auth, and `modelFormat: 'cloud-code'` before the generic factory path.
- **Streaming, tools, OAuth refresh, and Gemini signature round-tripping are covered.** The Cloud Code transport unwraps Assist envelopes, retries a 401 once, forwards AbortSignal, and preserves thought signatures across tool loops.
- **OpenAI OAuth Luna (`gpt-5.6-luna`) now streams text and tool calls through Core.** `createRelayModel('openai-oauth::gpt-5.6-luna')` consumed by AI SDK `streamText()` was completing with usage and OpenAI provider metadata but no assistant text or tool calls. Responses-Lite WebSocket frames that omit SDK-required fields (`item_id`, `output_index`, function-call `id`/`arguments`/`status`) were forwarded unchanged; `@ai-sdk/openai` classified them as `unknown_chunk` and kept only `response.completed` usage. The WebSocket adapter now fills those fields and recovers final `response.output` when no deltas were forwarded. This is a separate transport bug from Cloud Code Assist — other OAuth providers are unchanged. *(Qualified in 0.9.3: proven against realistic synthetic fixtures matching the production symptom, not against captured production frame bytes, and not confirmed by a live Luna canary. 0.9.3 fixes a further incomplete-frame case this change did not cover.)*
- **Core can take an optional sanitized `onDebug` hook.** Diagnostics report event types, field names, counts, and lengths only — never credentials, prompts, or response bodies.

## [0.9.1] - 2026-08-13

### Fixed

- **General OAuth catalog and UI visibility.**

## [0.9.0] - 2026-08-12

### Added

- **Codex mixed native/Relay launches** — Codex CLI and the ChatGPT desktop app can load the selected Relay model alongside Codex's native model catalog, while Relay keeps native and Relay requests on their correct routes.
- **Codex SubAgent catalog** — users can build a separate, initially empty catalog from the CLI or Relay UI. It has one slot, does not import or synchronize with General Favorites, and routes every Codex-marked sub-agent to the configured Relay model.
- **Linux ChatGPT/Codex desktop support** — `relay-ai codex-app` and `relay-ai chatgpt` now discover and launch the Linux ChatGPT desktop package, including its embedded Codex runtime. On X11/RDP, Relay resolves the display that owns the launching terminal so the app opens in the active graphical session.

### Fixed

- **Codex SubAgents worker boundary** — marked Codex child requests no longer receive collaboration-management tools, preventing recursive worker deployment while preserving repository tools.
- **Codex SubAgents payload routing** — HTTP and Responses-Lite WebSocket child requests now resolve and normalize collaboration payloads before the Relay model is contacted.
- **Plaintext Codex SubAgents results** — valid text-only collaboration envelopes are accepted without duplicating their payload or rejecting the worker result.
- **Deterministic Codex SubAgent selection** — every Codex-marked child uses the one configured Relay model; Relay no longer creates model-specific files in `$CODEX_HOME/agents` and removes only stale Relay-managed definitions.
- **Linux desktop restart behavior** — ChatGPT and Claude Desktop are restarted deterministically when Relay must apply a temporary configuration, including tray-hidden Electron processes.

## [0.8.0] - 2026-08-06

### Added

- **ClinePass provider support** — Relay now supports ClinePass through both API-key and WorkOS device-code OAuth authentication, including model catalog discovery, credential storage, token refresh, and the CLI/Admin UI setup flows.
- **ClinePass model routing** — ClinePass models are available across Relay launch surfaces with provider-scoped credentials and one-shot recovery when an OAuth access token expires.

### Fixed

- **ClinePass context display now reflects available metadata.** Models without a provider-reported context window no longer all appear as `131k ctx`; Relay leaves the value unknown until ClinePass supplies a model-specific limit.
- **ClinePass API-key setup now validates against the account endpoint.** Valid keys are no longer rejected because Relay probed the obsolete model-list endpoint before saving them.
- **Provider wizard failures are now visible and actionable.** Failed additions show the exact provider error, confirm that no changes were saved, and preserve a nonzero exit status when the wizard is finished after a failed operation.

### Docs

- **ClinePass setup documentation** now covers the unified CLI/API-key/OAuth flow, credential switching, subscription billing semantics, and troubleshooting.

## [0.7.6] - 2026-07-29

### Fixed

- **Antigravity voice input can no longer terminate an active coding session.** Relay no longer advertises audio or transcription support to Antigravity while no explicit transcription provider has been configured. If Antigravity still sends a recording, Relay rejects it locally with a clear “voice transcription isn’t supported yet” response, keeps the session usable for the next typed message, avoids sending the recording to any configured model (and therefore avoids surprise provider charges), and redacts audio payloads from trace previews.
- **Claude Code and Claude Desktop subagents now inherit the Relay model that launched them.** Partner models such as Qwen, Grok, and Kimi no longer fall back to Claude Sonnet when they delegate work, preventing `400 Unknown model: claude-sonnet-...` failures from providers that do not expose Anthropic models.
- **Explicit subagent model choices now respect the models available in the current Relay session.** When a partner model requests a favorite model for a subagent, Relay routes that child to the requested favorite; otherwise, the child inherits its parent's exact provider and model. The routing is isolated per Claude session and supports concurrent and nested subagents without leaking selections between conversations.
- **Claude Code 2.1.220's restricted subagent model validation is handled transparently.** Relay bridges Claude's locally accepted model aliases to session-scoped Relay routes, removes its internal routing marker before upstream requests, and leaves native Anthropic passthrough and unrelated tools unchanged.

## [0.7.5] - 2026-07-28

### Fixed

- **Codex App sessions can resume after switching from a Relay model to a native OpenAI model.** Relay-generated Responses API function-call items now always use the required `fc_` item-ID prefix while preserving the provider's original tool `call_id`. Previously, a resumed session could send a saved `call_...` value as an item ID and fail with `invalid_id_prefix`.
- **Windows Antigravity IDE launches now reach and respond to Relay's Ctrl+C shutdown prompt.** The detached IDE launcher resolves as soon as the GUI process spawns instead of blocking until it exits, allowing Relay to install its shutdown listener. On Windows, Relay also captures Ctrl+C directly from raw terminal input and restores the terminal state before asking whether to close the isolated Relay IDE. Verified against a live Windows installation.
- **Windows Antigravity CLI preserves multi-word arguments.** The `agy.exe` launcher now uses `cross-spawn` without `shell: true`, preventing `cmd.exe` from re-tokenizing model labels and prompts containing spaces.
- **Big Pickle and GLM tool loops retain required reasoning context in Antigravity.** These OpenAI-compatible reasoning models now use the same bounded reasoning replay already used for DeepSeek when Antigravity omits thought parts from the next tool-result request.
- **Antigravity trace logging works consistently on Windows and every launch surface.** `agy`, Antigravity, and Antigravity IDE traces now use stable files under `~/.relay-ai/logs/`; traces include the resolved route, privacy-safe request structure, and sanitized upstream error details without recording prompts, tool arguments, request headers, or credentials.

### Maintenance

- Release CI now rejects a tag, package version, lockfile, or changelog mismatch before installing dependencies or publishing. GitHub Release notes are extracted from the section matching the pushed tag rather than whichever changelog section appears first.
- Live provider probes are excluded from the deterministic default test suite and remain available through `npm run test:live`, preventing local credentials, revoked tokens, or provider outages from breaking maintenance releases.

## [0.7.4] - 2026-07-28

### Fixed

- **Windows: `Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)` crash on exit.** Every relay-ai command on Windows printed an ugly libuv assertion failure during process teardown. The entry point called `process.exit()` immediately, force-tearing-down libuv handles (stdin listeners, native keyring module) that were still mid-cleanup. Replaced with a graceful shutdown: set `process.exitCode` and let the event loop drain naturally, with an unref'd safety timer as a fallback.
- **Windows: multi-word CLI arguments silently truncated when launching Claude Code.** `launchClaude` spawns `claude.cmd` with `{ shell: true }` (required for `.cmd` files), but Node's `spawn` does not escape arguments in shell mode. cmd.exe re-tokenizes on whitespace, so `relay-ai claude -p "What is 7 times 8?"` reached Claude Code as just `What`. Replaced `child_process.spawn` with `cross-spawn`, which handles `.cmd` resolution and argument escaping internally without `shell: true`. Verified on a live Windows install: multi-word prompts now arrive intact as a single argument.


## [0.7.3] - 2026-07-26

### Added

- **API Gateway Server Auto-Start ([#40](https://github.com/jacob-bd/relay-ai/issues/40))**: Support `RELAY_AI_SERVER_AUTOSTART=true` (or `server.autostart: true` in `~/.relay-ai/config.json`) to automatically launch the in-process API Gateway server (port 17645) on container/system boot without requiring manual user interaction in the Web UI. Added a toggle control in the Web UI Server tab.
- **Provider Model Catalog Filters & Favorites Action Button**: Added a minimum context window size filter (`≥ 128k`, `≥ 200k`, `≥ 500k`, `≥ 1M`) and a `Free models only` checkbox to the Provider Model Catalog browser (`#provider/{id}`). Added an interactive `+` action button for each model row in full UI mode to quickly add models to Global Favorites (max 20/20) or Antigravity Favorites (max 6/6) with real-time room capacity checks and duplicate protection (hidden in API Gateway Server mode).
- Diagnostic log line (`sdk: dropped user turn with unrecognized block types: [...]`, visible under `--trace` in `~/.relay-ai/logs/proxy-debug.log`) for the case where a translated user turn would otherwise silently vanish instead of reaching the provider.

### Fixed

- **Container boot reboot loops from stale `/data/ui.lock` ([#40](https://github.com/jacob-bd/relay-ai/issues/40))**: `checkExistingServer` now uses a 3-tier health check combining same-PID matching, process existence checking, and an HTTP health probe against `/api/config`. Stale lockfiles from container restarts or hard crashes are cleared automatically instead of causing infinite Docker PID 1 restart loops.
- **Qwen (`@ai-sdk/alibaba`) no longer derails mid-session with a hallucinated "empty message"/translation tangent.** Every occurrence traced back to the same trigger: a request ending on a tool result (i.e. every step of a normal agentic tool loop) — a documented qwen/DashScope function-calling quirk where the model hallucinates an empty user turn instead of summarizing the tool output. Relay now appends a minimal neutral continuation turn when a qwen request ends on a tool message, scoped narrowly to that provider and invisible to Claude Code.
- **Status-line context meter no longer flickers empty→full on every turn for SDK-routed (non-Anthropic) models.** Relay was seeding `message_start` with `input_tokens: 0` and only reporting the real count once the stream finished; it now seeds a same-request estimate upfront so the meter shows a stable number from the first token.
- Hardened `serializeToolResultContent` against a missing tool-result `content` field, which previously could ship a JS `undefined` (not a string) into the upstream SDK call instead of an empty string.

## [0.7.2] - 2026-07-25

### Fixed

- **Mixed Anthropic + Relay mode (`relay-ai claude --http-proxy`) now puts Relay favorites in Claude Code's normal `/model` picker.** Claude Code only reads its gateway models cache when `ANTHROPIC_BASE_URL` is not the real `api.anthropic.com` host. Relay now points the child at a local sentinel host (`api.anthropic.com.relay.invalid`), still MITM-intercepted and forwarded to real Anthropic, seeds `~/.claude/cache/gateway-models.json` with the session routes, and merges those entries into live `GET /v1/models` responses. Host + `x-anthropic-billing-header` (`cch=00000;`) are restored on the way upstream so Anthropic still sees byte-identical traffic. Subscription/OAuth login is unchanged.

### Docs

- README, AI-agents guide, troubleshooting, and internal architecture notes updated for the sentinel-host / gateway-cache path (removed the old “type `/model relay:...` manually” guidance).

## [0.7.1] - 2026-07-24

### Added

- **Cloudflare Workers AI** added as a native provider (`relay-ai providers add`) — hosts open-weight models (Llama, Gemma, GLM, Kimi, and others). Setup asks for a Cloudflare Account ID in addition to the API token (new `accountIdPrompt` template field), substituting it into the base URL (`.../accounts/{ACCOUNT_ID}/ai/v1`). Standard models get a free daily allowance (10,000 Neurons/day) tracked separately from list price so real pricing can still be shown; see `docs/PROVIDERS.md` for setup and known rate-limit/context-window gotchas.
- **Minimum context window enforcement** — models below a target's usable context floor are now hidden from that target's picker/favorites instead of failing at launch with a cryptic error (e.g. Claude Code's `400 Bad Request`, or Antigravity's `config.MaxTokenLimit cannot exceed the planner model's context window limit`). Floors: 128K for Claude Code, Codex, Codex/Claude desktop apps, and Gemini CLI (their system prompt + tool definitions already consume ~25K+ before the first message); 136K for Antigravity, which enforces its own stricter internal check (`context window - max output tokens >= 128,000`). The `relay-ai server`/`ui` API gateway target has no floor — callers own their own prompt size. Models with unreported context windows are never hidden (bad/missing registry metadata isn't the same as a small model). Saved Antigravity favorites below the floor are now dropped from the `/model` switch catalog rather than crashing agy when switched to.
- **Context window shown in model pickers** — model selection now shows a compact `128k ctx` tag next to price/free status (e.g. `Free (10k/day) · 24k ctx`, `$1.25/$10 1M · 400k ctx`) across CLI pickers, so context size is visible before launch.

### Fixed

- **Antigravity now starts on mid-sized context windows (136K–193K)** that previously failed. Antigravity's cascade executor requires at least 128K of input headroom; Relay was previously letting a model's full output-token allowance eat into that headroom (up to 65K), pushing the real usable floor to ~193K. Output tokens are now capped to leave the required 128K of input room, and every checkpoint config in the served catalog (including hidden cascade/plan anchor models) is clamped to fit the smallest model in the launch, so agy's precondition holds regardless of which entry it reads.
- **Antigravity gateway no longer executes a plain JSON answer as a tool call.** A model replying with `{"name": "Alice", "age": 30}` was previously misdetected as a tool call named "Alice"; the gateway now only treats buffered JSON-shaped text as a tool call when the name matches a tool actually offered in that request.
- **Antigravity gateway no longer drops buffered text on a mid-stream provider error.** Buffered JSON-shaped text is now flushed as a normal response before a stream error (rate limit, disconnect) is reported, instead of being silently discarded.
- A stale `isFree` flag can no longer override real, non-zero pricing once it's resolved — a model only displays as free from a verified zero-cost price, a documented free-tier provider (e.g. NVIDIA), or an explicit provider-granted free-access rule (e.g. Cloudflare's 10,000 free Neurons/day on standard models, which is tracked separately from list price so it survives later pricing lookups).
- Antigravity route catalog IDs are now sanitized to a safe slug (dots and other special characters replaced with `_`) to avoid malformed model identifiers sent to Antigravity's picker.

### Changed

- **Linux support for `relay-ai claude-app`** ([#39](https://github.com/jacob-bd/relay-ai/issues/39)) — the Claude Desktop 3P launcher now works on Linux in addition to macOS and Windows. The 3P inference config is written to `$XDG_CONFIG_HOME/Claude-3p` (Electron's `userData` + `-3p`), and app discovery, launch, running-detection, and graceful/force quit are implemented with process-name-exact matching (`pgrep -x claude-desktop`) so they can never collide with the `relay-ai claude-app` process itself. The Electron main process (the one without a `--type=` flag) is signalled for a clean whole-app shutdown.
- **Linux launch support for `relay-ai antigravity` and `relay-ai antigravity-ide`** — binary discovery, launch, running-detection, and quit now work on Linux. Antigravity ships as a single VS Code-fork Electron binary (`/usr/share/antigravity/antigravity`) shared by both commands; they are kept isolated by distinct relay-managed `--user-data-dir` profile directories, and all process matching / kills are scoped to those profile dirs so the user's own Antigravity is never touched. (The local gateway and model injection already worked on Linux.)

### Changed

- Cross-platform quit paths in the Claude Desktop and Antigravity launchers are now explicit per-platform branches instead of a macOS/`else` split, removing a latent footgun where the Windows PowerShell quit path could run on Linux.

### Fixed

- **Antigravity app/IDE launch no longer corrupts the terminal on Ctrl+C.** The GUI launchers now spawn the app detached (its own process group) with `stdio: 'ignore'`, matching the Claude Desktop launcher. Previously the app inherited relay's process group, so a Ctrl+C meant to stop the gateway also killed Antigravity mid-render, and its `stdio: 'inherit'` shutdown logs interleaved with relay's "Close Antigravity?" prompt — leaving the TTY in a raw state (stray `^[[D` arrow-key echoes). Most visible on Linux, where Antigravity is far more verbose. The `agy` CLI launcher keeps `stdio: 'inherit'` as it needs the terminal.

### Added

- **Embedded `@jacobbd/relay-ai/core` package for in-process consumers** ([#38](https://github.com/jacob-bd/relay-ai/issues/38)) — a new side-effect-free subpath export lets a Node.js app use Relay AI as a library, without launching the CLI, UI, or server:
  - `listRelayModels()` returns a credential-free catalog of every enabled provider's cached models, with favorites, context windows, camelCase pricing, and reasoning capabilities (`none` / `fixed` / `adjustable`, with levels and defaults) derived from the existing `getReasoningCapabilities()` machinery.
  - `createRelayModel(routeId)` resolves the provider credential — transparently refreshing expiring OpenAI/xAI OAuth tokens through the existing refresh path — and returns a ready Vercel AI SDK `LanguageModel`. State is re-read on every call, so re-authentication or provider changes take effect without restarting the consumer.
  - Models are addressed by unconditionally-scoped **route ids** (`` `${providerId}::${modelId}` ``), safe to persist long-term even when multiple providers expose the same bare model id.
  - Errors are thrown as `RelayCoreError` with machine-readable codes (`INVALID_ROUTE_ID`, `ROUTE_NOT_FOUND`, `PROVIDER_DISABLED`, `CREDENTIAL_UNAVAILABLE`, `OAUTH_REFRESH_FAILED`, `UNSUPPORTED_MODEL`, `UNSUPPORTED_REGISTRY_VERSION`, `PROVIDER_LOAD_FAILED`) and never contain credential material.
  - Ownership boundary: Relay keeps sole ownership of provider registration, credentials, the OS keyring, and OAuth login/refresh; the consumer never receives or stores credential material.

### Changed

- **`loadRegistry()` gains a `{ persist }` option** — in-memory legacy migrations still always run, but persisting them to `providers.json` can now be skipped by read-only callers (the embedded Core API uses this). Default behavior is unchanged.

### Docs

- **New guide: [`docs/CORE.md`](docs/CORE.md)** — a full reference for embedding `@jacobbd/relay-ai/core` in any Node app: prerequisites, quick start, the complete API and `RelayModelDescriptor` field reference, route-id grammar, the full `RelayCoreErrorCode` table with retryable defaults, runtime guarantees, and troubleshooting. Linked from the README's command table and Embedded usage section.


## [0.6.3] - 2026-07-23

Thank you [@onexoluxion](https://github.com/onexoluxion) for contributing PRs [#29](https://github.com/jacob-bd/relay-ai/pull/29), [#30](https://github.com/jacob-bd/relay-ai/pull/30), [#31](https://github.com/jacob-bd/relay-ai/pull/31), [#32](https://github.com/jacob-bd/relay-ai/pull/32), [#33](https://github.com/jacob-bd/relay-ai/pull/33), [#35](https://github.com/jacob-bd/relay-ai/pull/35), [#36](https://github.com/jacob-bd/relay-ai/pull/36), and [#37](https://github.com/jacob-bd/relay-ai/pull/37). Your Windows testing and detailed bug reports made this maintenance release possible.

### Changed

- **Claude Desktop launches now expose the selected model plus saved favorites** — `relay-ai claude-app` puts the selected model first, appends available favorites in saved order, removes duplicates, and caps the catalog at 20 models total. Stale or unauthorized favorites are skipped with a warning, anonymous providers remain supported, and mixed regular/Cloud Code catalogs preserve routing order and OAuth provider identity. Claude Desktop still controls which discovered model it initially activates.
- **Claude Desktop Favorites launches use the same catalog path everywhere** — interactive Favorites selection and Admin UI Favorites launches now choose an available favorite as the starting model while exposing the remaining compatible favorites through the same ordered catalog.

### Fixed

- **Headless `relay-ai claude` launches fail clearly instead of crashing** ([#29](https://github.com/jacob-bd/relay-ai/pull/29)) — when no provider/model is resolved and an interactive wizard would be required, non-TTY environments now receive an actionable error explaining how to pass `--provider` and `--model`.
- **Windows builds use a cross-platform UI asset copy step** ([#30](https://github.com/jacob-bd/relay-ai/pull/30)) — `npm run build` no longer depends on POSIX-only `mkdir -p` and `cp` commands. Docker builds also copy the required `scripts/` directory before running the build.
- **Claude Desktop is detected in the Windows `AnthropicClaude` install directory** ([#31](https://github.com/jacob-bd/relay-ai/pull/31)) — Squirrel installations under `%LOCALAPPDATA%\AnthropicClaude` can now be launched normally.
- **Concurrent transparent-proxy launches no longer delete a session that is still being created** ([#33](https://github.com/jacob-bd/relay-ai/pull/33)) — cleanup gives incomplete session directories a grace period and no longer deletes them after transient read errors.
- **Claude Desktop and Codex/ChatGPT app help works without a TTY** ([#35](https://github.com/jacob-bd/relay-ai/pull/35)) — `relay-ai claude-app --help` and `relay-ai codex-app --help` print help instead of falling through to the interactive-terminal guard.
- **Fresh Claude launches no longer inherit parent-session identity** ([#36](https://github.com/jacob-bd/relay-ai/pull/36)) — Relay strips Claude Code's parent/child session markers before spawning a new session, preventing it from being misidentified as nested and preserving normal top-level behavior such as transcript saving.
- **Claude Desktop cleanup no longer clobbers another live Relay session** ([#37](https://github.com/jacob-bd/relay-ai/pull/37)) — cleanup and `--restore` now respect session ownership. Racing launches preserve the original `_meta.json` backup, lock writes are atomic, and config files remain in place while the active metadata still references them.
- **Claude Desktop self-heals from a corrupt session lock instead of getting stuck** — a `.relay-ai.lock` that fails to parse (torn write, disk-full, manual edit) used to be treated as a permanently live session: every future `relay-ai claude-app` launch refused to start, auto-recovery never kicked in, and `--restore` refused to fix it. The lock is written atomically (temp file + rename), so a corrupt lock at the real path can never belong to a running session — it's now treated like a stale lock and cleared automatically.
- **Claude Desktop no longer duplicates every 1M-context Relay model** — `relay-ai claude-app` now exposes one context-accurate picker entry per model: sub-1M models remain normal entries, while models with at least one million tokens appear once with a `1M` label and retain their exact context limit.

### Maintenance

- Windows-specific test assertions now normalize paths and platform behavior so the same suite passes on Windows and POSIX systems ([#32](https://github.com/jacob-bd/relay-ai/pull/32)).

## [0.6.2] - 2026-07-22

### Fixed

- **Server: colliding OpenAI model ids across providers are disambiguated** — when multiple exposed providers offer the same OpenAI-format model id (e.g. `grok-4.5` from xai/groq/openrouter, `kimi-k2.7-code` from moonshot-global/zen/go), `GET /openai/v1/models` emitted duplicate ids and the catalog could only ever route to the last-registered provider, silently shadowing the rest. Unique ids stay bare; colliding ones are scoped as `provider/model`. Also fixes the same collision-blindness in the Admin UI status table / CLI printout (both grouped models per provider before computing collisions, hiding cross-provider clashes), and adds a live search box to the Admin UI's exposed-models table.
- **Server: scoped model ids are rewritten before direct upstream forwarding** — the direct-passthrough branch (Zen/Go and any provider with its own `completionsUrl`, e.g. Moonshot) forwarded the client-supplied model field unchanged, so a collision-scoped alias (from the fix above) was sent verbatim to providers that only know the bare id, breaking every affected model on that path. Fixed to rewrite to the real upstream id first.
- **Server: OpenAI-format `finish_reason` now matches the real wire enum** — `/openai/v1/chat/completions` passed the Vercel AI SDK's internal `finishReason` straight through (hyphenated values like `tool-calls`/`content-filter`, plus non-OpenAI values `error`/`other`/`unknown`). A strict client validating this field (Cursor) could reject the response outright.
- **Server: reasoning-heavy turns no longer produce an empty OpenAI-format response** — the OpenAI-format path had no handling for the SDK's reasoning stream part/result field, unlike the Anthropic-format path. A model that spends its whole turn reasoning with little/no visible text (e.g. against Cursor's very long system prompt) produced zero forwarded content. Reasoning is now forwarded via `reasoning_content`.
- **Server: consolidated tool calls are no longer dropped on the OpenAI-format streaming path** — some providers (e.g. Alibaba/qwen) deliver a tool call as a single part instead of streamed input deltas. Without a matching case, zero `tool_calls` chunks were emitted for that turn — reasoning went out, then the stream ended with nothing usable, surfacing as Cursor's "Empty provider response" on every tool-calling turn against an affected model.
- **Server: OpenAI-format stream errors are surfaced instead of silently dropped** — the streaming handler had no case for the SDK's `error` stream part; an upstream failure mid-stream produced a bare, unexplained end-of-stream instead of any indication something went wrong. Errors are now logged and surfaced as visible content.
- **Server: assistant history messages with array-shaped content no longer lose their text** — some clients (Cursor) send assistant turns with `content` as an array of parts, not a plain string. The OpenAI-format request translator only read string content, silently discarding array-shaped text and leaving a message with empty content and no tool calls — which strict upstreams (Alibaba/qwen) reject outright as invalid. This was the root cause behind persistent "Empty provider response" / "Bad Request" failures in Cursor on any multi-turn conversation.

## [0.6.1] - 2026-07-20

### Fixed

- **UI: OpenCode Zen / Go can be added with an API key** — the Providers tab no longer falls through to a bogus “needs a base URL / import from OpenCode” error. Zen/Go use the same shared cloud-add path as the CLI (save key → seed Zen + Go → refresh catalogs).
- **UI: provider and model header counts update after add / delete / OAuth / refresh** — `initModels()` always re-renders the Providers stats strip so counts stay in sync.
- **UI: `RELAY_AI_SERVER_PASSWORD` prefills the Server password field** — Docker/Compose env password appears in the form (masked, with Reveal), and Start uses it without retyping.
- **UI: Server provider checklist refreshes after add / delete** — no full page reload needed to see new providers under Specific providers.

### Changed

- **Providers are Relay-native; OpenCode CLI is optional import only** — OAuth no longer offers “Via OpenCode” / auth broker; unsupported OAuth providers point at `providers add` or optional `providers import`. First-run “Set up your own AI provider” no longer silently imports from OpenCode. Bedrock/Azure/Vertex messaging no longer treats OpenCode as the required setup path.

### Documentation

- README and `docs/PROVIDERS.md` clarify Zen/Go as normal API providers and OpenCode CLI import as optional.
- `docs/DOCKER.md` notes that `RELAY_AI_SERVER_PASSWORD` prefills the Server form (masked + Reveal).

## [0.6.0] - 2026-07-20

### Added

- **Docker Server + Admin UI** — official `Dockerfile` + `docker-compose.yml` run an always-on admin UI (`relay-ai ui --server`) and in-process API gateway. Default ports **8787** (UI) and **17645** (gateway). App launch stays on the host; the container UI hides Apps & Launch and Antigravity.
- **File-backed credentials for headless / Docker** — when the OS keyring is unavailable, API keys and device-code OAuth tokens persist to `RELAY_AI_HOME/secrets.json` (mode `0600`) on the Compose volume.
- **Zen/Go auto-seed** — with `OPENCODE_API_KEY` set and an empty providers volume, Relay seeds OpenCode Zen + Go and refreshes empty model caches at UI/server bootstrap.
- **Advertised LAN host + published ports** — network URL cards prefer `RELAY_AI_ADVERTISE_HOST(S)`, then the browser Host header, and use `RELAY_AI_GATEWAY_HOST_PORT` so remapped host ports appear correctly (not container-only `172.x` / internal `17645`).
- **`RELAY_AI_SERVER_PASSWORD`** — env password for network quick-start / Compose (alongside `--password` and saved password).
- **`relay-ai server --trace`** and **Ctrl+C confirm** before stopping the foreground server (aligned with UI behavior).
- **Clipboard fallback on plain HTTP** — Copy buttons work when the admin UI is opened via LAN `http://…` (Clipboard API blocked outside secure contexts).

### Fixed

- **Server tab inputs no longer steal focus every 5s** — status polling skips full panel re-render while a field inside the Server panel is focused.
- **Bogus `relay-ai server --setup` messaging** — banners and docs point to Configure & start / env password instead of a non-existent flag.

### Documentation

- New **[docs/DOCKER.md](docs/DOCKER.md)** playbook for humans and AI assistants (questions to ask, exact Compose steps, ports, secrets, LAN advertise, troubleshooting).
- README and API server docs updated for container deployment.

## [0.5.0] - 2026-07-19

### Added

- **Official Qwen Cloud provider support** — the provider catalog now includes separate **Qwen Cloud (Token Plan)** and **Qwen Cloud (Pay-As-You-Go)** entries with their official international endpoints, API-key authentication, independent credentials, live model discovery, and support across Relay targets including `relay-ai server`. Token Plan is intended for interactive coding and agent-tool workloads.
- **Official Qwen branding in `relay-ai ui`** — both Qwen Cloud entries use Qwen's standalone purple vector mark throughout the provider UI.

### Changed

- **Alibaba and Qwen billing regions are now unambiguous** — the existing `alibaba` provider remains compatible and is labeled **Alibaba DashScope (China)**, while Qwen Cloud Token Plan and PAYG remain separate because their keys and endpoints are not interchangeable. The built-in China label is migrated only when the saved provider still matches the original built-in configuration, preserving custom endpoints and credentials.
- **Token Plan no longer shows misleading PAYG prices** — Alibaba usage pricing is applied only to Qwen Cloud PAYG. Token Plan remains subscription/credit-based, while coding-agent pickers continue filtering image-only and non-tool-capable models.

### Documentation

- Updated the provider guide with the three Alibaba/Qwen choices, credential compatibility, endpoint differences, and guidance on which provider users should select.

## [0.4.9] - 2026-07-19

### Added

- **Clearer device-code sign-in in `relay-ai ui`** — GitHub Copilot, ChatGPT, and xAI sign-in now shows the one-time code in a dedicated panel with a Copy button, an explicit **Open sign-in page** button, paste instructions, and live completion status. The browser is opened only after the user clicks the button.

### Fixed

- **GitHub Copilot Free and paid plans now receive the correct model catalog** ([#25](https://github.com/jacob-bd/relay-ai/issues/25)) — sign-in records a non-secret Copilot plan summary, model refresh removes router, embedding, disabled, and non-chat entries, and Free accounts are restricted to the verified Free-compatible allowlist. If plan detection fails, relay-ai uses the same conservative Free policy instead of exposing models that may consume paid requests; stale cached catalogs are guarded at launch as well.
- **Provider logos are now consistent in the web UI** — provider model catalogs reuse the same brand-logo renderer as provider cards, including OAuth aliases such as xAI SuperGrok, instead of falling back to a different letter icon.
- **OAuth menus now show only supported subscription sign-ins** — the browser and interactive provider picker expose GitHub Copilot, ChatGPT, and xAI device-code flows without surfacing unsupported OAuth entries.

### Documentation

- Added `docs/SUBSCRIPTION-OAUTH.md` with web UI and terminal sign-in steps, Copilot Free and paid model behavior, safe fallback behavior when plan detection is unavailable, plan-change refresh guidance, and troubleshooting.
- Updated the README, provider guide, and Codex guide with the supported subscription providers, current OAuth command IDs, and the improved device-code flow.

## [0.4.8] - 2026-07-18

### Fixed

- **Server: long model IDs no longer overflow the running-status model table in `relay-ai ui`** — each Anthropic / OpenAI ID cell now has its own Copy button (truncating with ellipsis and a hover tooltip for the full value), matching the existing URL-card copy affordance. The Server section column width was also widened so the four-column table is no longer cramped.
- **Server: "Free models only" now works without selecting any provider** — when Specific providers mode is selected but no provider is checked, the form previously blocked Start. It now allows Start when Free models only is enabled, in which case the gateway exposes all free/free-access models from every available provider. Dynamic hint text explains both branches (providers selected → only their free models; none selected → all free models across providers).

### Documentation

- Added a **Cursor** subsection to `docs/API_SERVER.md` covering how to point Cursor's "Override OpenAI Base URL" at the gateway using a Cloudflare quick tunnel. Cursor forbids private-network URLs (`127.0.0.1`, `localhost`, LAN IPs) for BYOK, so the guide walks through installing `cloudflared`, opening a `https://*.trycloudflare.com` tunnel to port 17645, configuring the Base URL with the required `/openai/v1` suffix, and troubleshooting the common Cursor-side failures (Agent-mode body shape, HTTP/1.1 toggle, model-name collisions with built-ins). Documents the known Cursor limitation that Override is global — built-in Cursor models and Relay custom models can't be used at the same time without toggling the OpenAI API Key / Override off and on.

## [0.4.7] - 2026-07-16

### Added

- **Use Relay models alongside your normal Claude models in Claude Code** — the new transparent proxy mode keeps Claude Code signed in to Anthropic while adding a selected Relay model and compatible favorites to the same session. Enable it from the CLI wizard, pass `--http-proxy`, or select **Keep my Anthropic login and add Relay models** on the Claude Code card in `relay-ai ui`. Relay models are available through the `/model relay:<provider>:<model>` commands printed at launch because Claude Code cannot add them to its built-in model picker. Based on the transparent proxy contribution by Brandon Wallace ([@bman654](https://github.com/bman654)) in [#22](https://github.com/jacob-bd/relay-ai/pull/22), integrated and hardened in [#23](https://github.com/jacob-bd/relay-ai/pull/23).

### Security

- **Transparent proxy sessions are isolated and locked down** — every launch uses a password-protected loopback proxy and a unique temporary certificate authority that is removed when the session ends. Native Anthropic requests preserve their original authentication and body, while registry credentials are available only to the selected Relay model and compatible favorites. Non-local inherited proxy settings and unsupported proxy protocols are rejected instead of being silently chained.

### Documentation

- Added setup, switching, security, compatibility, and troubleshooting guidance for transparent proxy mode to `README.md` and `docs/AI-AGENTS.md`.
- Added focused contribution guidelines and a pull request template in [#24](https://github.com/jacob-bd/relay-ai/pull/24), including expectations for large, security-sensitive, and generated-file changes.

### Known limitations

- Transparent proxy mode is for **Claude Code**, not Claude Desktop, and currently preserves only a direct Anthropic login. Google Vertex AI configuration is not preserved, corporate proxy chaining is not supported, and the launch/proxy/cleanup flow has not yet been verified on Windows.

## [0.4.6] - 2026-07-16

### Added

- **Browse provider models in the web UI** — clicking a provider card on the Providers & Keys page in `relay-ai ui` now opens a dedicated model browser for that provider, with case-insensitive search across model IDs and names, pagination (25 models per page), and input/output pricing per million tokens when the provider publishes it. The sidebar brand also now links to the relay-ai GitHub repository.

## [0.4.5] - 2026-07-15

### Fixed

- **MCP tools and the built-in browser now work in Codex / ChatGPT desktop app with non-native models** (#21) — Codex wraps MCP server tools (and the built-in browser, which is itself exposed as an MCP tool) in a proprietary `{type:"namespace"}` envelope. relay-ai already flattened these into callable function tools for the model, but sent the model's tool call back to Codex as a flat name instead of splitting it back into the `{namespace, name}` shape Codex's own dispatcher requires, so every call was rejected with `unsupported call: ...`. Also added translation for `tool_search` (deferred/lazy-loaded tools), `additional_tools` turn-local tool definitions, and `type:"custom"` tools (e.g. `apply_patch`). Credit to [bharat2808/codex-ollama-proxy](https://github.com/bharat2808/codex-ollama-proxy) — a community proxy for Codex + Ollama that solved this same class of problem first and whose approach to flattening/splitting namespace tools informed this fix.
- **`Fatal error: remote compaction v2 expected exactly one compaction output item` no longer crashes Codex / ChatGPT app sessions** — Codex's "remote compaction v2" requires the response to contain exactly one output item of type `compaction`; relay-ai was replying with a normal reasoning+message turn, which Codex rejected outright. relay-ai now asks the model for a plain-text summary and returns it wrapped as the single `compaction` item Codex expects, decoding it back into readable context on later turns.
- **Compaction no longer fires prematurely in the ChatGPT desktop app** — a single large tool result (e.g. a browser snapshot) could push a session past relay-ai's auto-compact threshold within a couple of turns. Raised `model_auto_compact_token_limit` from 55% to 90% of the model's context window.

### Added

- **Untruncated Codex request/response trace dump** — `relay-ai codex`/`codex-app --trace` now writes full, unclipped `/v1/responses` request and response bodies (tools array, every input item) to `~/.relay-ai/logs/codex-body-dump.jsonl`, for diagnosing Codex tool-shape and compaction issues without reproducing twice.

### Documentation

- Updated the MCP known-limitation notes in `README.md`/`docs/CODEX.md` to reflect the fix above, corrected stale auto-compaction figures, and documented a new known limitation: `image_gen` (image generation) calls an OpenAI-only image backend relay-ai doesn't implement, and most registry models can't generate images regardless — no workaround planned.

## [0.4.4] - 2026-07-13

### Added

- **Automatic update notifications in the CLI and web UI** — interactive CLI commands now perform a silent, cached check for newer npm releases and show the exact update command when one is available. The web UI displays the same information below its version badge with a copyable update command. Network failures never block startup or normal commands.
- **Embedded gateway lifecycle messages in `relay-ai ui`** — starting or stopping the Server Gateway from the browser now prints a concise terminal message showing whether it started in local or network mode and how many models are exposed.

## [0.4.3] - 2026-07-11

### Fixed

- **Registry server errors now preserve the real upstream status and detail** — SDK-backed Anthropic and OpenAI routes no longer collapse provider errors into an opaque `502 Bad Gateway`, making authentication, rate-limit, and invalid-request failures actionable.
- **The web UI version now stays synchronized with the CLI** — the sidebar version is derived from `package.json` at server startup instead of using a hardcoded value.
- **README demo previews render reliably** — broken embedded video previews now use YouTube-hosted thumbnails.

### Documentation

- **Restored the complete project documentation set** — setup and reference guides for Claude Desktop, Codex, Gemini, providers, the API server, model compatibility, troubleshooting, and AI agents are tracked in the repository again.
- **Package archives are excluded from source and npm packages** — generated `.tgz` files can no longer pollute the repository root or recursively include themselves in a release archive.

## [0.4.1] - 2026-07-11

### Fixed

- **GPT-5.6 Luna (OpenAI OAuth) now works** — `gpt-5.6-luna` was selectable but failed at inference (`404 Model not found` / "No output generated") because it requires OpenAI's Codex **Responses-Lite over WebSocket** transport (`wss://chatgpt.com/backend-api/codex/responses`), while relay-ai only spoke the standard HTTP Responses path. relay-ai now opens an outbound WebSocket per request for models the backend flags this way, forwarding the ChatGPT subscription headers (`ChatGPT-Account-Id`, `originator`, `version`, `x-openai-internal-codex-responses-lite`) and the `OpenAI-Beta: responses_websockets` opt-in, and streams the event frames back as SSE. One socket per request, so concurrent Claude Code requests (e.g. background title generation) can't be crossed. Thanks to @tonyb760 for the detailed report (#18). (`store: false` and the `ChatGPT-Account-Id`/`originator` headers were already shipped in 0.4.0.)

### Added

- **Backend-driven transport selection for ChatGPT Codex models** — relay-ai reads the `use_responses_lite` / `prefer_websockets` capability flags the ChatGPT Codex model endpoint reports and routes each model accordingly, instead of hardcoding model names. Future Responses-Lite models are picked up automatically with no code change. The static seed carries the same flags as a fallback for a discovery-endpoint outage.

## [0.4.0] - 2026-07-10

### Added

- **`relay-ai ui` — Visual launcher web UI** — Run `relay-ai ui` to open a browser-based dashboard for managing providers and launching every supported coding agent from a single interface. Features include:
  - **App launcher cards** — one card per tool (Claude Code CLI, Codex CLI, Gemini CLI, Anti-gravity CLI, Antigravity App, Antigravity IDE, Claude Code Desktop, Codex Desktop). Click to expand, pick a provider and model, and launch.
  - **In-UI model selection** — selecting a provider and model before clicking Launch passes `--provider`/`--model` directly to the terminal command, bypassing the interactive picker entirely. The terminal opens straight to the running session with no second selection step.
  - **Real brand icons** — every app card shows its actual brand icon: Anthropic orange for Claude Code CLI and Desktop, OpenAI Codex dark for Codex CLI and Desktop, Google gradient for Gemini CLI, Anti-gravity dark for the AGY family, and the relay-ai SVG mark for the sidebar logo.
  - **General Favorites sidebar** — view and manage your saved favorite models with a slot indicator bar (Slots used X/20).
  - **Antigravity Favorites sidebar** — dedicated favorites panel for Antigravity sessions.
  - **Provider management panel** — add providers from templates, delete, and trigger model-list refreshes without leaving the UI.
  - **Recent launch folders** — picker remembers your last-used working directories for CLI launchers.

- **Server tab in `relay-ai ui`** — run the same API gateway as `relay-ai server`, configured and launched entirely from the browser instead of a terminal wizard:
  - **Setup form** mirrors the CLI wizard: favorites-only vs. specific providers (searchable multi-select), "Mask gateway model ids" for Claude Desktop / Cowork discovery, and local-only vs. network listen mode with a password field (reuse a saved password or save a new one to the OS keychain).
  - **Running view** shows live, copyable Anthropic and OpenAI endpoint URLs (plus one per network interface in network mode), a reveal/copy API key, and the full exposed model catalog (provider, name, Anthropic ID, OpenAI ID) — with a one-click Stop.
  - Runs in-process inside the `relay-ai ui` server (no child process), so it stops automatically when the UI is closed, and shares the same saved settings as the terminal wizard so both stay in sync.

- **Codex Desktop app (`relay-ai codex-app`) in the UI launcher** — the Codex Desktop app now appears as a launcher card in `relay-ai ui` with correct detection paths for macOS (`/Applications/Codex.app`, `~/Applications/Codex.app`) and Windows (`Programs/Codex`, `Programs/OpenAI Codex`, `openai-codex-electron`), the Codex brand icon, and a dark card background. Previously `relay-ai codex-app` was a full working CLI command but was invisible in the UI.

- **Claude Desktop (`relay-ai claude-app`) in the UI launcher** — Claude Desktop is now a launcher card in `relay-ai ui` alongside the CLI tools, with a launch-folder control suppressed (it's a GUI app). Favorites launch resolves the first matching favorite and passes it through so the terminal skips the picker.

- **`relay-ai server --quick` / `--saved` and one-run override flags** — after configuring the server once, start it without prompts via `relay-ai server --quick` (or `--saved`). Any one-run option also skips the wizard: `--listen local|network`, `--providers all|favorites|id1,id2`, `--free-only` / `--no-free-only`, `--mask-gateway-ids` / `--no-mask-gateway-ids`, and `--password <value>`. Non-interactive shells (scripts, services, CI, pipes) use quick mode automatically; if it resolves to network mode with no `--password` and no saved password, it now exits with a clear error instead of prompting.

- **`--trace` now covers Codex App WebSocket traffic, plus live generation progress** — the Codex App's WebSocket `/v1/responses` handler had no debug logging, so `--trace` was blind to nearly all Codex App traffic; it now logs incoming requests, context/compaction checks, and resolved effort just like the HTTP path. Generation also reports progress roughly every 3 seconds (running reasoning length and a tail preview), so a stuck or looping generation can be observed live instead of only after the fact.

- **`relay-ai antigravity` / `relay-ai antigravity-ide` / `relay-ai agy` — Antigravity launcher support** — one of the biggest additions in this release: launch Google's Antigravity CLI, desktop app, or IDE through relay-ai's provider registry, so you can use any configured provider's models — Claude, GPT, DeepSeek, and more — inside Antigravity instead of only Google's own models. Fully supported on both macOS and Windows, including app/IDE detection, launch, and quit on both platforms, plus a dedicated Antigravity Favorites list for quick model switching.

- **`relay-ai chatgpt`** — alias for `relay-ai codex-app`. OpenAI merged the Codex desktop app into the ChatGPT desktop app on 2026-07-09; the app is now named `ChatGPT.app` on macOS (bundle id and config format unchanged) and opens in Codex mode for existing Codex users. Detection/launch/quit logic and UI labels updated accordingly. The Windows install path was updated by analogy with the confirmed macOS rename and is not yet verified against a real install.

- **Nvidia (build.nvidia.com) provider support** — Nvidia's model catalog is now available as a provider template, wired up end-to-end alongside the other native providers.

- **Kilo Code provider support** — Kilo Code is now available as a provider template, including its free anonymous-access tier (no API key required to use its free models).

### Fixed

- **Codex Desktop / Claude Desktop restart on Windows silently did nothing if the app minimized to the tray instead of exiting** — the restart flow's `waitForQuit` considered the app "closed" as soon as its window handle disappeared, which happens immediately for tray-minimizing apps even though the process (and its old config) is still running. The next launch would then just refocus the stale process, so a newly selected model never took effect. `waitForQuit` now polls actual process existence instead of window visibility, so the existing force-kill fallback actually runs when needed.

- **Security: Codex Desktop's WebSocket transport now requires the same authentication as its HTTP path** — the `/v1/responses` WebSocket upgrade handler had no auth check, unlike the HTTP `POST` handler for the same route, so any local process could open a WebSocket connection to the proxy and get model completions on your configured credentials. It now enforces the identical bearer-token check.

- **Security: custom provider display names are now escaped in the UI** — a custom endpoint's display name was rendered into the Providers list without HTML-escaping, allowing a crafted name to run arbitrary script in the `relay-ai ui` page.

- **Security: `allowInsecureLocal` no longer permits plaintext HTTP to public hosts** — the custom-endpoint URL validator now also requires the resolved address to actually be a loopback or private/LAN address before allowing `http://`, closing a gap where a public IP could be registered with insecure HTTP.

- **Security: unsafe app-launch arguments are now rejected instead of shell-escaped** — the native terminal launcher's argument quoting didn't fully protect the outer shell command on every platform. Arguments outside the safe identifier character set are now rejected outright rather than escaped.

- **Codex App: non-rate-limit errors no longer show a fake "context too large" message** — an invalid API key, a bad request, or an upstream outage was rewritten into a canned "conversation context was too large to summarize" message, hiding the real cause. The actual error message is now shown.

- **OAuth-authenticated Anthropic-format providers no longer break permanently after token expiry, and now work correctly through `relay-ai server`** — the Anthropic-passthrough path used by `relay-ai claude`/`codex`/`gemini`/`server` now retries once with a refreshed token on a 401, and `relay-ai server`'s passthrough now applies the same request handling and forwards the same custom provider headers that `relay-ai claude` already did, instead of dropping them and corrupting streaming responses.

- **`relay-ai gemini`: selecting a non-default model from a backend-routed provider could silently route to the wrong model** — a backend-routing rewrite changed the model's internal id but Gemini CLI was still launched with the old one, so requests transparently fell back to a different model than the one selected.

- **Windows: Codex CLI could be reported as "not found" even when installed** — the binary-verification step didn't account for `.cmd`-wrapped installs the way the actual launch step already did, and newer Node.js versions could reject running the check directly.

- **`relay-ai gemini`: non-streaming tool calls no longer lose their arguments** — a local proxy mapped tool-call results using an incorrect field name, so a non-streaming request that ended in a tool call reached the client with no arguments at all.

- **`relay-ai ui` Server tab: rapid double-clicking Start could corrupt saved settings** — two near-simultaneous start requests could both pass the "already running" check and race through setup, with the losing request's settings silently overwriting the winner's. Start requests are now serialized.

- **Codex Desktop: the "keep session running" option on Ctrl+C is back** — an unrelated commit had accidentally dropped the confirmation prompt, so Ctrl+C always restored your Codex config immediately with no way to decline. The prompt is restored.

- **Gemini CLI: stale OAuth auth settings no longer block relay-ai launches** — if `~/.gemini/settings.json` had `security.auth.selectedType` set to `oauth-personal` from a previous direct Gemini CLI login, Gemini CLI preferred that saved setting over relay-ai's injected proxy API key and could fail before reaching the local proxy. `relay-ai gemini` now launches Gemini with an isolated temporary `GEMINI_CLI_HOME`, forces `gemini-api-key` auth for the child process, and cleans up the temporary overlay when Gemini exits. Fixes [#13](https://github.com/jacob-bd/relay-ai/issues/13).

- **Codex App: WebSocket `/v1/responses` fully implemented** — the proxy now accepts WS upgrades, reads the request from the first text frame, runs the same `translateResponsesRequest` + `streamResponsesResponse` path as the HTTP POST handler, and streams each SSE event back as a WS text frame (raw JSON, no SSE envelope). Fixes the "Stream error / Reconnecting 5/5" loop seen in newer Codex App versions when the proxy rejected upgrades with HTTP 503. Connection closes cleanly when the stream ends.

- **Codex App: context trimming no longer over-trims by 3x** — the proxy's internal character limit now matches the caller's token-to-character estimate, preventing oversized sessions from being reduced to a single message before compaction.

- **Codex App: relay-model sessions compact earlier** — the app now sets `model_auto_compact_token_limit` to 55% of the selected model's context window, giving compaction more headroom across providers with different practical limits.

- **Codex App: compaction payloads are protected before upstream** — compaction-sized requests now get oversized text/tool-output blobs clipped and are trimmed to a conservative budget before they reach Anthropic, Gemini, xAI, OpenRouter, OpenCode, or other relay providers.

- **Codex App: empty translated input no longer creates invalid Anthropic requests** — empty input now becomes a non-empty placeholder message instead of `messages.0` with empty content.

- **UI → terminal model selection is now end-to-end** — selecting a provider and model in `relay-ai ui` and clicking Launch previously showed the full interactive provider/model picker in the terminal anyway. Two bugs combined to cause this: (1) `claude-app` and `codex-app` arg parsers used a bare `for...of` loop that dumped every arg — including `--provider` and `--model` — into `claudeArgs` without calling `tryConsumeRelayLaunchFlag`, so `parsed.launchProvider`/`parsed.launchModel` were always `undefined`; (2) neither command had a boot path that checked those values. Both are now fixed.

- **`claude-app` with Groq: requests with more than 128 tools no longer fail** — Groq's API enforces a hard limit of 128 tools per request. Claude Desktop sends its full tool set on every request — built-in file/bash tools plus every configured MCP tool and injected skill — which easily exceeds 128. The proxy now automatically truncates to 128 when routing via `@ai-sdk/groq`, logging `tools truncated: N → 128 (provider limit)` to the trace log when trimming fires.

- **Non-Anthropic providers: null optional parameters no longer cause tool-call validation errors** — Open models (GPT OSS 120B, GLM, Z.AI, and similar) sometimes emit `null` for optional tool-call parameters instead of omitting the key. Claude Desktop's schema validator treats `null` as a type mismatch and shows *"Tool call validation failed: parameters for tool X did not match schema"*. The proxy now strips top-level `null` values from all tool-call inputs before returning them to the client. Applies to both streaming and non-streaming response paths.

- **`--trace` logs now show provider API errors** — when a provider returned an error (429 rate limit, 400 bad request, 502 upstream failure, etc.), the proxy's catch block sent the error response but never logged it, so `--trace` output appeared clean even on repeated failures. All SDK-level errors in both the Anthropic-format and OpenAI-format proxy handlers are now logged with the provider npm, upstream model ID, and error message.

- **Claude Desktop: direct OpenAI (ChatGPT) OAuth launches keep OAuth routing metadata** — selecting an OpenAI OAuth model directly in `relay-ai claude-app`, instead of through Favorites, no longer drops `authType`, `oauthAccountId`, or model reasoning metadata while building the local gateway catalog. This keeps GPT-5.5 and other ChatGPT OAuth models routed through the ChatGPT Codex backend instead of the public OpenAI API. Reported by @lffzdd ([#15](https://github.com/jacob-bd/relay-ai/issues/15)).

- **New OpenAI models newer than GPT-5.5 (e.g. GPT-5.6 Sol/Terra/Luna) could fail outright when using a direct API key** — a hardcoded list of "which models require OpenAI's Responses API" only named GPT-5.4 and GPT-5.5 specifically, so any newer model silently fell back to the older Chat Completions endpoint, which OpenAI rejects for these models. Every OpenAI model now defaults to the Responses API (a strict superset of Chat Completions), so this no longer needs a code update for each new model release. Reported by @tonyb760 ([#17](https://github.com/jacob-bd/relay-ai/issues/17)).

- **Refreshing an OAuth-based provider's model list could silently hide newly released models with no indication anything was wrong** — if live model discovery failed for a ChatGPT- or SuperGrok-authenticated provider, the refresh silently overwrote your existing (possibly more current) cached model list with an older, built-in fallback list, and reported success regardless. Refreshing now keeps your existing cached list when live discovery fails, and clearly reports the failure and its cause instead of failing silently.

- **xAI OAuth-authenticated providers failed to refresh their model list** — the model-refresh command didn't recognize the `xai-oauth` provider template, so refreshing a Grok OAuth provider's model catalog threw an "unsupported template" error instead of updating it.

- **Anonymous/free-access providers (e.g. Kilo Code) failed with "No credential" in Codex CLI, Codex Desktop, and Claude Desktop** — the shared credential-resolution logic that already correctly handled these providers in `relay-ai claude`/`gemini`/`agy` had drifted out of sync in three other launch paths, which still required a real API key even for providers designed to work without one.

- **Non-streaming requests to OpenAI's ChatGPT/Codex OAuth backend failed with a confusing "Stream must be set to true" error** — that backend requires streaming for every request, but a non-streaming retry (e.g. after a transient upstream error) was still forwarded as-is. relay-ai now always streams internally for that backend and assembles a complete response itself, regardless of what the client requested.

- **xAI's `grok-4.5` wasn't recognized as a reasoning-effort model** — the hardcoded model-name check only matched `grok-4.3`, so newer Grok models silently lost the ability to control reasoning effort.

- **Reasoning effort was silently dropped for xAI models launched through Favorites/model-switching** — the effort-application code looked at the gateway's local alias id instead of the real upstream model id, so the setting never applied whenever a model was chosen via the switch-menu/favorites catalog rather than a direct launch.

- **xAI context window sizing used a stale, hardcoded model-name pattern instead of live data** — newer Grok models (e.g. `grok-4.5`, `grok-4.20`) weren't recognized by the old pattern match, causing incorrect context-window sizing and premature or mistimed compaction.

- **DeepSeek tool calls could leak as raw text instead of firing** — DeepSeek's "DSML" tool-call markup sometimes came through the Codex App path unparsed, showing up as garbled text in the response instead of executing the intended tool call.

- **Upstream streams that died silently could hang a request forever** — if an upstream provider connection stopped sending data without an error or a clean end, the request had no timeout and would hang indefinitely; stream errors also weren't being recorded to `--trace` output.

- **Windows Credential Manager silently failed to save long OAuth tokens** — Windows' underlying credential store has a roughly 1,280-character limit per entry, so longer tokens (e.g. some OpenAI OAuth JWTs) failed to save without any visible error.

- **GitHub Copilot model listing was broken** — the provider hit the wrong API endpoint and was missing a required header, so its model catalog couldn't be fetched even with a valid Copilot subscription.

### Known limitations

- **Very large pre-existing Codex App sessions may still fail relay-model compaction** — sessions that already grew under native GPT-5.5 can exceed a 1 M-token relay model's practical compaction budget when switched to Claude or another relay model. relay-ai now clips oversized text/tool-output blobs and trims as a last resort, but this is best-effort recovery, not a guarantee. The reliable recovery path is to continue or compact once with a native Codex/GPT model when quota is available, or start a fresh relay-model session.

## [0.3.5] - 2026-06-26

### Fixed

- **Windows: Claude Desktop 3P config now writes to the correct path** — relay-ai was writing the `configLibrary` to `%APPDATA%\Claude-3p` (Roaming) but Claude Desktop reads from `%LOCALAPPDATA%\Claude-3p` (Local). The config is now written to the correct location. Reported by Trojan28A ([#11](https://github.com/jacob-bd/relay-ai/issues/11)).

- **Windows: Claude Desktop and Codex App now launch correctly from MSIX installs** — `Start-Process 'shell:AppsFolder\...'` failed silently due to PowerShell backslash double-escaping via `JSON.stringify`. The launcher now uses `cmd /c start` with an argument array, which bypasses PowerShell string parsing entirely and correctly opens MSIX-packaged apps. ([#11](https://github.com/jacob-bd/relay-ai/issues/11)).

- **Windows: OpenCode CLI now discovered correctly when `where.exe` returns multiple results** — `where.exe opencode` returns both a bare script and a `.cmd` wrapper. relay-ai was taking the first result (the bare script), which Node's `spawn()` cannot execute directly. relay-ai now prefers the `.cmd` entry. The same fix applies to the `claude`, `codex`, and `gemini` binary lookups. The OpenCode `serve` subprocess also now uses `cmd.exe /c` on Windows to avoid Node 22's DEP0190 deprecation warning. ([#11](https://github.com/jacob-bd/relay-ai/issues/11)).

## [0.3.4] - 2026-06-23

### Fixed

- **Go models no longer mislabeled as Anthropic format** — OpenCode Go models (e.g. `minimax-m3`, `qwen3.7-plus`, `minimax-m2.7`, `qwen3.7-max`, `qwen3.6-plus`) were incorrectly classified as `modelFormat: 'anthropic'` due to stale `@ai-sdk/anthropic` npm entries written by the OpenCode cache. The Go backend is an OpenAI-compatible gateway only; relay-ai now clamps any `anthropic` format classification to `openai` for all Go models regardless of cache data. Reported by Philip2050 ([#10](https://github.com/jacob-bd/relay-ai/issues/10)).

## [0.3.3] - 2026-06-22

### Fixed

- **Codex App: old sessions no longer show "Custom" as the model name** — relay-ai previously wrote its internal alias model ID (e.g. `go__glm-5.2`) into `config.toml`, which Codex baked into every session record. Reopening that conversation in native Codex showed "Custom" because the alias is unrecognized. relay-ai now writes `gpt-5.5` as the display model so sessions record a name Codex recognizes, enabling clean resume without errors.

## [0.3.2] - 2026-06-22

### Fixed

- **Codex App: rate limit errors now appear in the conversation instead of crashing silently** — when a model hits its usage limit (e.g. OpenCode Go's 5-hour cap), the proxy now injects a readable error message directly into the Codex App conversation: `"5-hour usage limit reached. Resets in Xmin. To continue using this model now, enable usage from your available balance: ..."`. Previously the session just stalled with no explanation in the UI.

- **Codex App: rate limit errors print a clean one-liner in the terminal** — instead of flooding the terminal with full RetryError stack traces (one per retry attempt, per request), the proxy now prints a single `[relay-ai] <model>: <message>` line per failed request.

- **Codex proxy: removed SDK default `console.error` on stream failures** — the Vercel AI SDK's `streamText` calls `console.error(error)` by default whenever the stream encounters an error. This was the root cause of the full stack trace dumps. The proxy now passes `onError: () => {}` to suppress this. The error is still handled through the stream pipeline and surfaced to the user.

- **Codex App: context overflow no longer crashes long sessions** — relay-ai now writes `model_context_window` and `model_auto_compact_token_limit` into `~/.codex/config.toml` at session start. Codex uses these values to trigger auto-compaction before the conversation reaches the model's hard limit, preventing the compaction-fails-at-limit crash that previously broke sessions and made them unrecoverable. Applies to single-provider, favorites, and Vertex AI sessions alike.

- **Codex App: proxy-level message truncation as a safety net** — if a conversation history arrives that already exceeds 85% of the selected model's context window (e.g. a long native GPT-5.5 session loaded into a 1 M-token model), relay-ai silently drops the oldest messages before forwarding to the upstream model. The session continues in a degraded but functional state instead of crashing with an unrecoverable error.

- **Codex App: Ctrl+C now shows a confirmation menu instead of immediately closing** — pressing Ctrl+C now presents an arrow-key selection menu: *"Close Codex Desktop and restore your Codex config?"* (Yes / No). Pressing Ctrl+C a second time during the prompt, or pressing Enter on Yes, closes the app and restores config. Choosing No keeps the session running. SIGTERM and SIGHUP still close immediately without a prompt.

- **Codex App: `--trace` request observability** — `--trace` mode now logs `previous_response_id`, `input_items`, and `body_bytes` for every incoming proxy request, making it possible to verify Codex's conversation-history protocol against a specific provider setup.

## [0.3.1] - 2026-06-22

### Fixed

- **Codex App: background GPT model requests no longer crash your session** — The Codex desktop app has an internal agent subsystem that sends background requests using hardcoded model IDs (`gpt-5.4`, `gpt-5.4-mini`, `gpt-5.5`), even when you've configured a completely different model like GLM or DeepSeek. These requests were hitting the relay-ai proxy and getting 404 errors, which interrupted your chat session and showed up as confusing error states in the UI. The proxy now silently routes those background requests to your configured starting model instead. Your session keeps running. (Fixes [#8](https://github.com/jacob-bd/relay-ai/issues/8))

- **Codex App: `GET /v1/responses` polling no longer returns 404** — Codex polls this endpoint in the background for session state. The proxy only handled `POST /v1/responses` before, so every poll got a 404. Now it returns an empty list, which is all Codex actually needs.

- **`--trace` output was a false negative** — `relay-ai codex-app --trace` would print `(no errors found in debug log)` even when the proxy had been silently dropping dozens of model-not-found failures the whole session. Trace output now surfaces `resolveModel failed` and `resolveModel fallback` lines so you can actually see what's happening.

## [0.3.0] - 2026-06-21

*Happy Father's Day!* 👨‍👦


### Added
- **New Native Providers** — Added native provider templates and registry support for DeepSeek (`deepseek`), Zhipu (`zhipu`), and Moonshot (`moonshot`), facilitating direct integration of Chinese LLM providers.
- **Experimental Gemini Support** — Introduced experimental support for Google Gemini models via a custom SDK adapter and local proxy, enabling `relay-ai gemini`.
- **Kimi/Moonshot Reasoning Level Selection** — Enabled support for Codex's native "Select Reasoning Level" UI for Kimi models by exposing `supported_reasoning_levels` in the proxy catalog and translating reasoning effort parameters.
- **Provider Documentation** — Created a dedicated [PROVIDERS.md](file:///Users/jbendavi/dev_projects/relay-ai/docs/PROVIDERS.md) documentation file explaining the differences between Kimi, Kimi Global, and Moonshot models, and linked it from the main README.

## [0.2.8] - 2026-06-20

### Added
- **xAI OAuth provider (`xai-oauth`)** — SuperGrok OAuth now gets its own registry slot and coexists with an API-key xAI provider; both can be active simultaneously without overwriting each other.
- **OpenAI OAuth provider (`openai-oauth`)** — ChatGPT Plus/Pro OAuth now gets its own registry slot and coexists with an API-key OpenAI provider; both can be active simultaneously without overwriting each other.
- **Browser auto-open during OAuth sign-in** — the device-code URL opens automatically in the default browser on all platforms (macOS, Windows, Linux desktop) so you don't have to copy-paste the link.
- **3-tier model refresh for OpenAI OAuth** — on `providers refresh-models`, relay-ai first queries the ChatGPT Codex-specific endpoint for models guaranteed to work, falls back to the filtered general ChatGPT list, and uses a static seed only when both network tiers are unreachable.
- **Static xAI OAuth seed** — `buildXaiOAuthModels()` provides a fallback Grok model list (Grok 3 and 4 families) when the live `api.x.ai/v1/models` endpoint rejects the SuperGrok JWT.
- **Registry migration** — existing `{id: 'openai', authType: 'oauth'}` and `{id: 'xai', authType: 'oauth'}` entries are automatically renamed to `openai-oauth` and `xai-oauth` respectively on next load, preserving credentials and the original keyring slot.
- **Richer SDK error logging in proxy** — SDK errors now include the full response body alongside the message, making Codex inference failures easier to diagnose.
- **Fuzzy multi-token model search** — model search now supports multi-token AND matching and punctuation normalization. Queries like `"QWEN 3.7"` or `"qwen 2.5 32"` now successfully match models like `qwen3-7b` and `qwen2.5-coder-32b`.
- **Multi-model selection in favorites manager** — allow users to select and add multiple favorite models from a single provider in one step using `p.multiselect` with a dimmed visual cue `(Space to select, Enter to confirm)`.
- **Back-button navigation in launcher model selectors** — added `← Go back` options and handled cancellations to loop back to the provider selection menu (with the chosen provider pre-selected) in `relay-ai claude`, `relay-ai codex`, `relay-ai codex-app`, and the favorites addition wizard.
- **Alphabetical sorting of providers and models** — sorted the launcher and wizard selection lists alphabetically using natural collation for cleaner readability and easier scanning.
- **Server model catalog printout** — `relay-ai server` and `relay-ai server --vertex` now print a structured, grouped, and copy-pasteable catalog of model names along with their exact ID strings to copy-paste for `anthropic` and `openai` formats, respecting gateway masking.
- **Unified OpenAI Endpoint Support** — `relay-ai server` now supports a native OpenAI completions endpoint (`/openai/v1/chat/completions`) for all model types (Anthropic, Google Gemini, Grok, etc.) using a bidirectional translation adapter, allowing OpenAI-compatible clients to connect to any model.
- **API Server Guide & THE AI Counsel setup documentation** — added a comprehensive setup guide (`docs/API_SERVER.md`) explaining server startup outputs, network IPs, and detailed integration steps for connecting THE AI Counsel to the server gateway.


### Fixed
- **OpenAI OAuth model retrieval** — restored live model discovery for ChatGPT accounts by explicitly sending the installed `claude` version (`?client_version=`) and a standard `User-Agent`, which the Codex backend now strictly requires.
- **OpenAI OAuth "Instructions are required" error** — the ChatGPT Codex backend requires the system prompt in `openai.instructions` inside `providerOptions`, not the standard `system` field; this caused every Claude Code tool-use step to fail when using an OpenAI OAuth provider.
- **OpenAI OAuth token expiry** — `oauthCredentialShouldRefresh` now applies the pre-emptive 2-minute JWT expiry buffer to `openai` and `openai-oauth` providers, matching the existing behaviour for xAI and GitHub Copilot. Previously, OpenAI OAuth access tokens (1-hour TTL) were only checked against the hard `expires` wall-clock, not the JWT claim.
- **Broken provider state after `relay-ai providers auth openai-oauth`** — if a user passed the registry ID instead of the canonical `openai` to the auth command, `upsertOAuthProvider` would store `templateId: 'openai-oauth'` and all subsequent model refreshes would throw "unsupported template". Fixed by stripping the `-oauth` suffix when deriving `templateId`; the `else` branch also now updates `templateId` on existing entries, healing any already-broken providers on next auth.
- **xAI live model metadata gaps** — newly-discovered Grok models not yet in the static seed were built without `contextWindow`, `reasoning`, and using the raw ID prefix for `brand` instead of `deriveBrand`. This showed as 0 context window in Claude Code's status bar and incorrect brand metadata.
- **Speculative OpenAI model IDs removed from seed** — `gpt-5-pro`, `gpt-5-mini`, `gpt-5-codex`, `gpt-5.2`, `gpt-5.2-pro`, and `gpt-5.2-codex` were in the static seed but are not confirmed available on the ChatGPT Codex backend. They would surface in the model picker when the network was unreachable (Tier 3 path) and then fail at inference time.
- **Codex direct-tier routing** — `resolveCodexRoute` now keys on `model.npm === '@ai-sdk/openai'` instead of `provider.id === 'openai'`, correctly routing standard OpenAI models to the direct tier regardless of which provider ID variant is in use.
- **Proxy token loopback security** — hardened local proxy endpoints (`startProxyCatalog` and `codex-proxy`) against malicious cross-origin access by generating a unique `proxyToken` per session and enforcing `Origin`/`Referer` checks (`127.0.0.1`/`localhost`) as a defense-in-depth measure. (Thanks to @wnstfy)
- **Server password storage** — replaced plaintext file storage for LAN network passwords with system keyring storage (`@napi-rs/keyring`), hardened dotfolder permissions, and suppressed console output in `relay-ai server` mode. (Thanks to @wnstfy)
- **Dependency vulnerabilities** — replaced the deprecated `smol-toml` package, enforced a `ws` version override to resolve upstream security advisories, and aligned the root package-lock.json version. (Thanks to @wnstfy)
- **PowerShell launch corruption** — fixed command-line argument escaping logic in `relay-ai codex-app` and `claude-app` on Windows to use single-quoted string literals, preventing `\` path corruption. (Thanks to @sewersydah)
- **Codex-App favorites proxy routing and model validation** — resolved model ID mapping collisions by routing favorites through provider-prefixed slugs (e.g. `xai__grok-build-0.1`), resolving `Custom` model loading and Claude Haiku gateway routing errors in the favorites proxy. Skipped unsupported OAuth favorites and added diagnostics logs.

---

## [0.2.7] - 2026-06-19 (Official Launch Release)

### Added
- **Native provider registry** — Add, list, remove, refresh, and import providers with secure OS credential storage and templates for OpenRouter, Groq, Mistral, Together AI, Zen/Go, and SDK-backed custom endpoints.
- **Claude Code launcher** — Launch registry models through `relay-ai claude`, including provider/model boot flags, local OpenCode provider discovery, recent models, search, pagination, and favorites catalogs for mid-session switching.
- **Codex CLI launcher** — Launch the Codex terminal with registry providers via `relay-ai codex`.
- **Codex App launcher** — Launch the Codex desktop app with registry providers via `relay-ai codex-app`. Preserves existing conversation history by keeping Codex's built-in OpenAI provider identity; routes the selected model through a foreground local Responses proxy. Supports `--trace` for proxy debug logging.
- **Unified SDK gateway** — Route non-Anthropic providers through the Vercel AI SDK adapter while preserving Anthropic-compatible tool use, streaming, context windows, and model catalogs.
- **Claude Desktop integration** — Launch Claude Desktop in third-party provider mode with automatic configuration backup and restore.
- **Foreground server gateway** — Run `relay-ai server` for Claude Desktop or LAN usage, with registry-backed routing, password protection, and optional Vertex AI support.
- **Reasoning capability metadata** — Resolve reasoning controls from provider metadata, including OpenRouter `supported_parameters`, so models receive compatible reasoning options.
- **Favorites catalogs** — Save up to 20 models and switch mid-session in Claude Code (`/model`) and Codex.
- **First-run setup** — Configure providers from an inline wizard or import existing OpenCode provider settings.
- **Complete command help** — Every top-level command fully documented, including `codex-app`, `claude-app`, Vertex, restore, config, trace, and agent-reference flags.
- **Agent / headless launch** — Boot flags (`--provider`, `--model`), clean NDJSON/JSONL stdout, and `relay-ai --ai` reference for scripts and alef-agent.
