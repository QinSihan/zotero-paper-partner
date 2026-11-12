<p align="center">
  <img src="./assets/image.png" alt="Zotero Paper Partner icon" width="120">
</p>

# Zotero Paper Partner

A Zotero plugin that answers `Q:` questions you write inside notes — silently, in the background, without breaking your reading flow.

![Zotero](https://img.shields.io/badge/Zotero-10-E05A47?logo=zotero&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?logo=javascript&logoColor=000)
![OpenAI Compatible](https://img.shields.io/badge/API-OpenAI--compatible-412991?logo=openai&logoColor=white)
![Open Prompt](https://img.shields.io/badge/Open%20Prompt-public-2C7A7B)
![Vibe Coding](https://img.shields.io/badge/Vibe%20Coding-Agent%20Reproducible-111111)
[![Zotero Plugins Atlas grade](https://zoteroplugins.org/badge/zotero-paper-partner.svg)](https://zoteroplugins.org/p/zotero-paper-partner "Third-party rating details and test coverage")

[Download](https://github.com/QinSihan/zotero-paper-partner/releases/latest) · [Report an issue](https://github.com/QinSihan/zotero-paper-partner/issues) · [中文说明](./README.zh-CN.md)

[![Demo](./assets/demo.gif)](./assets/demo.mp4)

---

## The idea

This plugin is for a very specific moment: you're reading a paper, something doesn't click, and you don't want to stop everything just to ask AI about it.

So instead of opening a chat window, pasting context, and breaking your flow, you just type a `Q:` in the Zotero note you're already writing. Then you keep going. A little later, the answer shows up right under the question.

```
The model uses a representation-agnostic objective.
Q: What does representation-agnostic mean here?

A[done]: It means the method does not depend on a specific internal representation,
but works across different ways of encoding the same underlying information.
```

That's really the whole idea: keep the question, the context, and the answer in one place, and don't make reading feel heavier than it already is.

## Why it feels different

**Stay in the note.** Most AI reading tools ask you to step out of your notes and into some other interface. This one doesn't. The question lives in your note, the answer comes back to that same note, and what you end up with is still just a normal reading note you can keep.

**Don't break the flow.** You write `Q:`, press Enter, and move on. The plugin waits a moment, works in the background, and fills in the answer when it's ready. If you change the note while it's working, it marks the result as stale instead of pretending the old answer is still valid.

**Any coding Agent can reproduce.** If you want to rebuild or extend it, this repo includes [`target.md`](./target.md), which is basically the original spec that shaped the whole plugin. You can hand that file to a coding agent and get a solid reproduction path without having to reverse-engineer the idea from scratch.

---

## Install

Download `paper-partner.xpi` from the [latest release](https://github.com/QinSihan/zotero-paper-partner/releases/latest), then in Zotero: `Tools → Plugins → Install Add-on From File`.

## Configure

`Zotero Preferences → Paper Partner` — set your API key, endpoint, and model. Defaults to DeepSeek's OpenAI-compatible API.

## Requirements

Zotero 7–10 (tested on Zotero 9 and 10.0.6). Any OpenAI-compatible API endpoint works.

---

## Development

The plugin is a small JavaScript add-on: `bootstrap.js` contains the note processing and API logic, `prefs.xhtml` contains the settings UI, and `manifest.json` defines the add-on metadata. Packaging requires neither Node.js nor a build step.

To package a modified version, run this command from the repository root (requires `zip`):

```sh
zip -j paper-partner.xpi manifest.json bootstrap.js prefs.xhtml icon.png icon@2x.png
```

Install the resulting `paper-partner.xpi` in Zotero using the steps above.

### Automated note tests

Run from the repository root with Node.js 24.15 or later in the 24.x series.

```sh
npm --prefix test ci
npm --prefix test test
```

These tests load `bootstrap.js` with jsdom and stub the Zotero item and model call. The executable TODO tests document two known answer overwrite bugs. TODO failures do not change the exit status.

### Zotero integration checks

Install the XPI in a test profile and run `node test/zotero-mock-api.cjs` from the repository root. Set the Paper Partner endpoint to `http://127.0.0.1:8765/v1/chat/completions` and the API key to `test-key`. The terminal shows each request as it arrives. Press Enter there to send a fixed answer or type `error` and press Enter to return HTTP 503.

1. Leave a `Q:` in the last paragraph of a scratch note. Wait for the configured trigger delay and confirm that the mock sees zero requests. Press Enter in Zotero and confirm that one request is held. Release it and verify exactly one `A[done]` directly below the question.
2. In a fresh note, hold another request and add formatted text below the running marker. Release the reply while the editor is still open. Verify that the edit and answer both survive in the active editor and after reopening the note, and that the mock sees no repeat request after the trigger delay.
3. In fresh notes, change the preceding context or delete the original question while a response is held. Close and reopen each note to confirm the edit was saved, then release the response. Expect `A[stale]` for the context edit and no old answer for the deleted question.
4. For a fresh question, send HTTP 503 from the terminal. Verify that `A[error]` appears and that the question and surrounding text persist after reopening.

When [reporting an issue](https://github.com/QinSihan/zotero-paper-partner/issues), include your Zotero version, plugin version, and steps to reproduce.

This project was built with extensive AI assistance—honestly, roughly 99% vibe coding. The original prompt/spec is public in [`target.md`](./target.md) for anyone who wants to understand, rebuild, or extend the idea.
