<p align="center">
  <img src="./assets/image.png" alt="Zotero Paper Partner icon" width="120">
</p>

# Zotero Paper Partner

一个 Zotero 插件，能悄悄回答你在笔记里写下的 `Q:` 问题——在后台静默完成，不打断你的阅读。

![Zotero](https://img.shields.io/badge/Zotero-10-E05A47?logo=zotero&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6-F7DF1E?logo=javascript&logoColor=000)
![OpenAI Compatible](https://img.shields.io/badge/API-OpenAI兼容-412991?logo=openai&logoColor=white)
![Open Prompt](https://img.shields.io/badge/Open%20Prompt-public-2C7A7B)
![Vibe Coding](https://img.shields.io/badge/Vibe%20Coding-Agent可复现-111111)

[下载插件](https://github.com/QinSihan/zotero-paper-partner/releases/latest) · [反馈问题](https://github.com/QinSihan/zotero-paper-partner/issues) · [English](./README.md)

[![Demo](./assets/demo.gif)](./assets/demo.mp4)

---

## The idea

本插件为了一个很具体的场景而生：你在读论文，突然有某句话/某个概念没太看懂，但又懒得切换注意力去一个别的窗口问 ai 再等它回答，打断你好不容易进入的阅读状态。

现在你不再需要开新的聊天窗口，不再需要复制粘贴上下文，也不需要离开阅读状态。你只需要在当前正在写的 Zotero note 里写一行 `Q:`，然后继续往下读。过一会儿，LLM 给的答案会回填在问题下面。

```
> The model uses a representation-agnostic objective.
Q: representation-agnostic 在这里是什么意思？

A[done]: 意思是该方法不依赖某种特定的内部表示，而是能在多种编码方式下通用。
```

专注很难，阅读很累，不要让去问ai这件事情继续增加阅读负担了。

## 特点

**即问即得** 不需要读完重新整理 ai 的回答做成 Q&A 笔记，引用、问题、回答都在一个普通的 Zotero note 里。可以完全融入你原来的笔记逻辑。

**润物无声** 插件会静默处理你的问题，不会干扰你的注意力。

**轻松复现** 实现非常轻量，仓库里不止有所有源码，还有 [`target.md`](./target.md)。里面是整个实现的设计思路和一些需要用到 Zotero 9 的特性，任何人都可以把这个 Markdown 交给市面上的任何 coding Agent 来实现 Agent 复现。

---

## 安装

在[最新 Release](https://github.com/QinSihan/zotero-paper-partner/releases/latest) 里下载 `paper-partner.xpi`，然后在 Zotero 里：`工具 → 插件 → 从文件安装插件`。

## 配置

`Zotero 偏好设置 → Paper Partner` — 填入 API key、接口地址和模型名称。默认使用 DeepSeek 的 OpenAI 兼容 API。

## 环境要求

Zotero 7–10（在 Zotero 9 和 10.0.6 上测试通过）。支持任何 OpenAI 兼容的 API 接口。

---

## 开发说明

插件是一个轻量的 JavaScript 附加组件：`bootstrap.js` 包含笔记处理与 API 调用逻辑，`prefs.xhtml` 是设置界面，`manifest.json` 定义插件信息。打包无需 Node.js 或构建步骤。

修改后，在仓库根目录运行以下命令打包（需要 `zip`）：

```sh
zip -j paper-partner.xpi manifest.json bootstrap.js prefs.xhtml icon.png icon@2x.png
```

按照上面的安装步骤，将生成的 `paper-partner.xpi` 安装到 Zotero。

### 自动化笔记测试

使用 Node.js 24.x（24.15 或更新的 24.x 版本），在仓库根目录运行以下命令。

```sh
npm --prefix test ci
npm --prefix test test
```

测试用 jsdom 加载 `bootstrap.js`，并模拟 Zotero 笔记对象和模型调用。两个可执行的 TODO 用例记录了已知的答案覆盖问题。这两个用例失败时，测试命令的退出状态不受影响。

### Zotero 集成检查

在 Zotero 测试配置中安装 XPI，在仓库根目录运行 `node test/zotero-mock-api.cjs`。在 Paper Partner 设置中把端点设为 `http://127.0.0.1:8765/v1/chat/completions`，API key 填 `test-key`。终端会显示收到的请求。终端按 Enter 返回固定答案，输入 `error` 后按 Enter 返回 HTTP 503。

1. 在临时笔记的最后一段输入 `Q:` 问题，等过配置的触发延时，确认终端没有收到请求。在 Zotero 按 Enter，确认收到一条等待放行的请求。放行后确认问题正下方只有一条 `A[done]`。
2. 在新笔记中暂停另一个请求，在运行标记下方添加带格式的文字，保持编辑器打开并放行响应。检查当前编辑器和重开后的笔记，确认文字、格式和答案都保留，且经过触发延时后没有重复请求。
3. 分别在新笔记中暂停响应并修改上文或删除原问题。关掉笔记再重开以确认改动已保存，然后放行响应。修改上文时应出现 `A[stale]`，删除问题后旧答案不应写回。
4. 对新问题从终端返回 HTTP 503。确认出现 `A[error]`，并在重开后核对问题和周围正文仍在。

[反馈问题](https://github.com/QinSihan/zotero-paper-partner/issues)时，请附上 Zotero 版本、插件版本和复现步骤。

这个项目使用了大量 AI 辅助开发，坦白说大约 99% 都是 vibe coding。原始 prompt / spec 公开放在 [`target.md`](./target.md) 中，方便你理解、复现或继续扩展这个想法。
