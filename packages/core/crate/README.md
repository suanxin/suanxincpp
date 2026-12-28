# suanxincpp-core

Pure Rust, zero-dependency C++ subset interpreter (Lexer, Parser, AST, VM, Statement/AST Step Debugger & Trace Recorder) compiled to WebAssembly for Informatics Olympiad (CSP-J/S) and computer science education.

Part of the [SuanxinCPP](https://github.com/suanxin/suanxincpp) project.

## Features

- Deterministic C++ subset execution (primitives, pointers/references, structs & methods, arrays, STL containers `string`/`vector`/`stack`/`queue`/`priority_queue`/`map`/`set`, `<algorithm>`, `<cmath>`, `cin`/`cout`/`scanf`/`printf`).
- Built-in memory safety diagnostics (bounds checks, null pointer checks) and recursion depth circuit breaker.
- Extensible via the `VmExtension` trait and universal `__host_syscall` bridge without recompiling the core VM.
- Default-enabled `step-trace` feature for statement-level execution recording and interactive stepping (`CoreTraceSession`).

## License

Licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0).
