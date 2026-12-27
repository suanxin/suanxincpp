# @suanxin/cpp-core

Pure-frontend WebAssembly C++ execution and step-debugging micro-kernel for [SuanxinCPP](https://github.com/suanxin/suanxincpp).

## Installation

```bash
pnpm add @suanxin/cpp-core
```

## Features

- Zero backend dependencies: compiles and runs a deterministic C++ subset inside a browser Web Worker via Rust/WebAssembly.
- Self-contained bundle: Wasm binary and Worker glue ship inline with the package.
- Supports `cin`/`cout`/`scanf`/`printf`, pointers/references, structs, STL containers, statement/AST stepping, and trace recording.

## License

Apache-2.0 © Suanxin Team
