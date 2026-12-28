# @suanxin/cpp-mcp

Zero-dependency Model Context Protocol (MCP) server for **SuanxinCPP (算心 WebC++ 引擎)**, powered directly by the compiled Rust/WebAssembly VM (`suanxincpp-core` + `suanxincpp-creative`).

## Tools Provided

| Tool | Purpose |
| :--- | :--- |
| `check_syntax` | Compile & statically lint C++ code without executing it; returns exact line/column diagnostics and inferred mode |
| `run_cpp` | Run C++ (`csp`, `creative`, or `auto`) with optional `stdin` and safety limits; returns stdout, draw command summary, and exit status |
| `trace_cpp` | Execute step-by-step via `TraceSession`; returns per-step line numbers, variable snapshots, stdout deltas, and `needs_input` pause line |
| `search_reference_and_examples` | Search built-in C++/Creative/React API references and fetch any of the 40+ official & community `.cpp` examples |

## Resources Provided

- `suanxincpp://reference/cpp-and-creative-api`
- `suanxincpp://reference/react-integration`
- `suanxincpp://examples/index`

## Usage

### Via npx (after npm release)

```json
{
  "mcpServers": {
    "suanxincpp": {
      "command": "npx",
      "args": ["-y", "@suanxin/cpp-mcp"]
    }
  }
}
```

### From Local Repository Checkout

```bash
node mcp/scripts/build.mjs
```

```json
{
  "mcpServers": {
    "suanxincpp": {
      "command": "node",
      "args": ["/absolute/path/to/suanxincpp/mcp/dist/cli.mjs"]
    }
  }
}
```

## License

Apache-2.0
