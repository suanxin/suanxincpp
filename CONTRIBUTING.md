# Contributing to SuanxinCPP

Thank you for your interest in contributing to **SuanxinCPP (算心 C++)**!

## Prerequisites

- **Node.js** `>= 20`
- **pnpm** `>= 10` (`corepack enable` or `npm i -g pnpm`)
- **Rust** stable toolchain (`rustup target add wasm32-unknown-unknown`)
- **wasm-pack** (`cargo install wasm-pack`)
- *(Optional)* `wasm-opt` (from Binaryen) for `-Oz` Wasm size optimization

## Local Development Setup

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Build Rust Wasm modules and all packages/apps
pnpm run build

# 3. Run the interactive Playground locally
pnpm run dev:playground

# 4. Run the component docs locally
pnpm run dev:docs
```

## Running Tests & Checks

Before opening a pull request, please verify:

```bash
# Rust interpreter & creative extension tests
cargo test --workspace

# TypeScript type checks across all packages and apps
pnpm run type-check

# Full Wasm + package + app build
pnpm run build

# Validate community project submissions with the Wasm engine
pnpm run validate:submissions
```

## Submitting a Community C++ Project

Want to share your C++ artwork, algorithm visualization, or interactive game in the Playground's **Community** showcase?

- **No Git required**: Submit directly via the [Project Submission Form](https://github.com/suanxin/suanxincpp/issues/new?template=submit_project.yml) (our workflow automatically runs the Wasm engine to validate your code).
- **Via Pull Request**: Add `packages/examples/src/community/<slug>/{meta.json, main.cpp}` and run `pnpm run validate:submissions`.

See [docs/COMMUNITY_SUBMISSIONS.md](./docs/COMMUNITY_SUBMISSIONS.md) for the complete specification.

## Project Structure

- `packages/core/crate` — Pure Rust C++ subset interpreter (Lexer, Parser, VM, Trace, Wasm bindings)
- `packages/core` — `@suanxin/cpp-core` WebWorker driver & React Hook
- `packages/creative/crate` — Rust `VmExtension` for Turtle graphics, 2D primitives, layers, audio & image commands
- `packages/creative` — `@suanxin/cpp-creative` Canvas 2D renderer, audio engine & player
- `packages/helper` — `@suanxin/cpp-helper` Educational interactive components (`demo`, `lab`, `challenge`, `anim`)
- `packages/cm-power-mode` — `@suanxin/cm-power-mode` Zero-GC CodeMirror 6 sensory feedback extension
- `packages/examples` — `@suanxin/cpp-examples` 40+ curated C++ algorithm & creative graphics examples
- `apps/playground` — Standalone browser Web IDE
- `apps/docs` — Interactive component documentation site

## Pull Request Guidelines

1. Keep PRs focused on a single bug fix, syntax feature, or UI improvement.
2. When adding C++ language/STL support in `packages/core/crate`, include unit/integration tests under `packages/core/crate/tests/`.
3. Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
4. All contributions are licensed under the **Apache License 2.0**.
