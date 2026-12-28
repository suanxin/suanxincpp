# Community Submissions / 社区作品目录

本目录存放由社区用户和开发者投稿、并通过审核收录的纯 C++ 作品。演练场与 `@suanxin/cpp-examples` 会在构建时自动扫描本目录，**无需修改任何总索引文件**。

## 目录结构（一作品一目录）

```text
packages/examples/src/community/<your-project-slug>/
├── meta.json    # 作品信息与作者署名
└── main.cpp     # 纯 C++ 作品源码（支持标准 C++ 与算心创意组件指令）
```

- `<your-project-slug>`：小写字母、数字与连字符组成，长度 2~48（例如 `pixel-snake`、`starry-clock`）。
- 详细字段规范见同目录 [meta.schema.json](./meta.schema.json) 与 [docs/COMMUNITY_SUBMISSIONS.md](../../../../docs/COMMUNITY_SUBMISSIONS.md)。

## 本地一键自检

```bash
pnpm run validate:submissions
```

脚本会自动检查目录命名、`meta.json` 字段、源码体积，并调用真实 WebAssembly 引擎编译试跑你的作品。
