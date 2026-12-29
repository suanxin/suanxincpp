# SuanxinCPP (算心 C++)

> **算心 WebC++ 引擎与 C++ 创意引擎：纯前端、零后端的网页 C++ 解释执行、单步调试与创意几何可视化平台。**  
> 基于 Rust + WebAssembly + React + CodeMirror 6 构建，专为信奥普及（CSP-J/S、GESP）、少儿编程启蒙、交互式讲义与在线实验台量身定制。

[English](./README.md) · [完整语言与集成手册 (MANUAL.md)](./MANUAL.md) · [四大交互组件规范](./docs/SUANXINCPP_INTERACTIVE_COMPONENTS.md) · [参与贡献](./CONTRIBUTING.md)

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![CI](https://github.com/suanxin/suanxincpp/actions/workflows/ci.yml/badge.svg)](https://github.com/suanxin/suanxincpp/actions/workflows/ci.yml)

---

## 架构概览 (Architecture)

本项目采用 `pnpm` + Rust Cargo Monorepo 架构，底层微内核（Rust/Wasm）与上层创意渲染（Canvas/React）彻底解耦：`packages/core/crate` 是纯 C++ 解释器，仅保留唯一的通用系统调用通道（`__host_syscall`）与扩展注入接口（`VmExtension`）；创意指令由 `packages/creative/crate` 以 Rust 扩展实现并注入该接口，前端按运行模式加载 `suanxincpp_core_bg.wasm` 或 `suanxincpp_creative_bg.wasm`。

```text
suanxincpp/
├── Cargo.toml                    # Rust Workspace 配置 (Apache-2.0)
├── pnpm-workspace.yaml           # pnpm Monorepo 工作区配置
├── packages/
│   ├── core/                     # @suanxin/cpp-core: 纯 C++ 解释执行与单步轨迹调试微内核
│   │   ├── crate/                # Rust crate: suanxincpp-core (Lexer, Parser, VM, Trace, Wasm)
│   │   └── src/                  # WebAssembly Worker 驱动、React Hook、全局槽位治理
│   ├── creative/                 # @suanxin/cpp-creative: 创意图形渲染套件 (海龟绘图、几何图元、多图层、音频)
│   │   ├── crate/                # Rust crate: suanxincpp-creative (实现 VmExtension)
│   │   └── src/                  # Retina 离屏分层 Canvas 2D 渲染器、AudioEngine、播放器
│   ├── helper/                   # @suanxin/cpp-helper: 教学互动四大组件套件 (CodeMirror 6)
│   │   ├── src/SuanxinCPPBlock.tsx       # Markdown 围栏组件 (Demo / Lab / Challenge / Anim)
│   │   ├── src/SuanxinCPPLabStage.tsx    # 双栏实验台 (CodeMirror 6 + 终端控制台 + 单步追踪)
│   │   └── src/SuanxinCPPChallenge.tsx   # 随堂挑战与 OJ 级本地测试样例比对
│   ├── cm-power-mode/            # @suanxin/cm-power-mode: 零 GC CodeMirror 6 视听心流扩展
│   └── examples/                 # @suanxin/cpp-examples: 40+ 精选信奥算法与创意图形范例库
├── apps/
│   ├── site/                     # 零依赖纯静态对外官网首页 (部署于 /)
│   ├── playground/               # 独立可部署的在线实验台工具站 (部署于 /playground/)
│   └── docs/                     # 组件库在线使用手册与交互演练场 (部署于 /docs/)
└── scripts/
    ├── assemble_pages.mjs        # 组装 GitHub Pages 产物到 _site/
    ├── build_wasm.mjs            # Rust 编译为 Wasm、-Oz wasm-opt 瘦身与 .br/.gz 预压缩
    └── build_all.mjs             # 涵盖 Rust/Wasm 与前端全包的统一构建管线
```

---

## 快速开始 (Getting Started)

### 环境要求
- **Node.js** `>= 20`、**pnpm** `>= 10`
- **Rust** stable 工具链及 `wasm32-unknown-unknown` 目标（`rustup target add wasm32-unknown-unknown`）
- **wasm-pack**（`cargo install wasm-pack`）

### 1. 安装依赖
```bash
pnpm install
```

### 2. 构建整个工程（含 Rust Wasm 与所有子包/应用）
```bash
pnpm run build
```

流水线将自动依序完成：
1. `Step 0`: 运行 `scripts/build_wasm.mjs` 编译 `suanxincpp-core` 与 `suanxincpp-creative`，执行 `wasm-opt -Oz` 瘦身并生成 `.br`/`.gz` 预压缩产物
2. `Step 1~5`: 依次构建 `@suanxin/cpp-core`、`@suanxin/cpp-examples`、`@suanxin/cpp-creative`、`@suanxin/cpp-helper`、`@suanxin/cm-power-mode`
3. `Step 6~7`: 构建 `apps/playground` 独立工具站与 `apps/docs` 组件文档站

### 3. 运行测试与类型检查
```bash
pnpm test
```

### 4. 本地启动在线实验台与文档站
```bash
# 启动在线实验台 (Playground)
pnpm run dev:playground

# 启动组件文档站 (Docs)
pnpm run dev:docs
```

---

## 在线部署说明

* **Cloudflare Pages（推荐，原生支持 `SharedArrayBuffer` 交互式 `cin`/`scanf`）**：
  * 构建命令：`pnpm install --frozen-lockfile && pnpm run build`
  * 输出目录：`apps/playground/dist`（或 `apps/docs/dist`）
  * 两个应用已内置 `public/_headers`，自动配置 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: require-corp`。
* **GitHub Pages**：
  * 仓库内已配置 [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)，开启 Pages（Source 选择 GitHub Actions）即可自动将官网首页部署至根路径 `/`、演练场部署至 `/playground/`、Docs 部署至 `/docs/`，并保留 `/llms.txt`。

---

## 核心设计哲学 (Design Philosophy)

1. **确定性高于一切**：C++ 代码的语法解析、变量作用域、函数递归、单步调试堆栈 100% 在 Wasm 内核中确定性执行，不依赖任何服务端容器。
2. **微内核纯化与零侵入扩展**：Rust 核心仅保留 `__host_syscall` 与 `VmExtension`，海龟绘图、画笔、图层、音频均以扩展注入，底层内核免重新编译。
3. **宿主零样式假设**：所有交互组件自带防御性行内布局与自洽样式表，在任意外部前端框架或无 Tailwind 环境中均可开箱即用。

---

## AI Agent 生态支持（Skill、`llms.txt` 与 MCP）

本项目内置面向 AI 编程助手（Claude Code、Cursor、Antigravity、Codex 等）的完整工具链：

* **仓库开发规范**：根目录 [`AGENTS.md`](./AGENTS.md)，说明目录职责、构建校验命令与核心约束。
* **官网精简索引**：[`llms.txt`](https://suanxin.github.io/suanxincpp/llms.txt)，供 AI 快速检索语言能力与包结构。
* **开源 Skill**：[`skills/suanxincpp/`](./skills/suanxincpp)，包含 `SKILL.md` 与 C++/创意/React 接入速查，可直接安装到主流 AI 助手中，辅助生成零报错的算心 C++ 作品。
* **零依赖本地 MCP 服务（`@suanxin/cpp-mcp`）**：直接基于编译好的 Wasm 引擎提供语法检查、运行验证、单步变量轨迹查询与示例/API 检索，让 AI 写完代码即可自检。配置方式见 [`mcp/README.md`](./mcp/README.md)。

---

## 社区作品投稿

欢迎提交你用算心CPP 创作的绘图艺术、交互小游戏或算法动画至展厅 **「社区作品」** 专区：

* **零 Git 门槛**：在演练场点击 **「投稿作品」** 或直接填写 [作品投稿表单](https://github.com/suanxin/suanxincpp/issues/new?template=submit_project.yml)，机器人将自动用算心 WebC++ 引擎编译试跑验收；维护者人工审核通过后自动建 PR 合并上线并署名。
* **开发者 PR**：在 `packages/examples/src/community/<slug>/` 新增 `meta.json` 和 `main.cpp`（自动扫描收录，无需改总索引），本地运行 `pnpm run validate:submissions` 通过后提 PR。详见 [社区作品投稿指南](./docs/COMMUNITY_SUBMISSIONS.md)。

---

## 开源协议 (License)

本项目基于 **[Apache License 2.0](./LICENSE)** 开源发布。品牌与署名声明请参阅 [NOTICE](./NOTICE)。
