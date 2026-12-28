# 社区作品投稿指南 (Community Project Submissions)

欢迎所有学生、老师与开发者向 **算心CPP (SuanxinCPP)** 展厅的 **「社区作品」** 专区投稿！

无论是海龟几何艺术、交互式音乐/小游戏、还是经典算法动画，只要使用算心CPP 支持的 C++ 语法即可投稿。所有审核通过的作品都会自动上线展厅，并在卡片与剧场大屏展示你的 **作者署名与主页链接**。

---

## 两种投稿方式（任选其一）

### 方式一：网页一键投稿（推荐给学生、老师和普通用户，无需懂 Git）

1. 在 [在线演练场](https://suanxin.github.io/suanxincpp/) 写好并运行测试你的 C++ 作品。
2. 点击顶部工具栏或展厅右上角的 **「投稿作品」** 按钮（或直接打开 [作品投稿表单](https://github.com/suanxin/suanxincpp/issues/new?template=submit_project.yml)）。
3. 填写标题、分类、简介并贴入源码，勾选原创与 **Apache-2.0** 开源声明后提交。
4. **自动引擎体检**：提交后约 1 分钟，GitHub 机器人会自动调用算心 WebC++ 引擎编译并试跑你的作品，在 Issue 下方给出详细报告（模式、绘制指令数、帧交互、音频、输出摘要及错误行号）。
   - 如果有报错，**直接编辑该 Issue** 修正即可自动重检。
5. **维护者审核上线**：仓库维护者人工复核后，会给该 Issue 打上 `approved` 标签；系统将自动生成收录 PR，合并后自动部署上线至展厅「社区作品」专区。

---

### 方式二：开发者 GitHub Pull Request（推荐给熟悉 Git 的开发者）

社区作品采用 **「一作品一目录」** 架构，构建时由 `@suanxin/cpp-examples` 自动扫描收录，**无需修改任何总索引文件**，彻底避免多人投稿时的合并冲突。

#### 1. 创建作品目录

在 `packages/examples/src/community/` 下新建以你的英文短标识命名的目录（仅允许小写字母、数字和连字符，长度 2~48）：

```text
packages/examples/src/community/<your-slug>/
├── meta.json    # 作品信息、署名与协议
└── main.cpp     # 纯 C++ 作品源码（<= 64 KB）
```

#### 2. 填写 `meta.json`

完整字段定义见 [`packages/examples/src/community/meta.schema.json`](../packages/examples/src/community/meta.schema.json)：

```json
{
  "id": "starry-piano",
  "title": "星空电子钢琴",
  "category": "创意交互",
  "description": "使用 canvas、isClick、isKey 与 music.beep 打造的 17 键电子钢琴，支持鼠标滑奏与切换 4 种合成音色。",
  "author": "@your-github-username",
  "authorUrl": "https://github.com/your-github-username",
  "license": "Apache-2.0",
  "tags": ["音乐", "交互", "鼠标"],
  "defaultInput": "",
  "createdAt": "2026-12-28"
}
```

| 字段 | 必填 | 规范说明 |
| --- | :---: | --- |
| `id` | 是 | 必须与目录名完全一致，匹配 `^[a-z0-9][a-z0-9-]{1,47}$`，不得与已有作品重名 |
| `title` | 是 | 展示标题，2~60 字符 |
| `category` | 是 | 可选：`创意交互`、`算法动画`、`少儿编程海龟绘图`、`分形与几何艺术`、`算法与数学`、`STL 与常用算法`、`基础语法`、`输入输出` |
| `description` | 是 | 作品亮点与操作说明，5~240 字符 |
| `author` | 是 | 作者署名，1~50 字符（推荐 `@github_id`） |
| `authorUrl` | 否 | 必须以 `https://` 开头的个人主页链接 |
| `license` | 是 | `Apache-2.0`（推荐）或 `MIT` |
| `tags` | 否 | 最多 5 个简短标签，每个 1~20 字符 |
| `defaultInput` | 否 | 若源码调用 `cin`/`scanf`，建议提供一组默认演示输入以便自动生成预览图 |
| `createdAt` | 否 | 日期格式 `YYYY-MM-DD`（展厅按此字段倒序展示最新作品） |

#### 3. 交互式作品编写建议

- **普通动画 / 绘图作品**：直接在 `int main()` 中使用 `canvas()` / `t.fd()` / `delay(ms)` 等指令即可。
- **实时鼠标 / 键盘交互作品**：在 `int main()` 里完成画布初始化和首屏静态绘制并 `return 0;`，再定义全局 `void update()` 函数处理每帧输入（引擎会以约 40 FPS 自动回调 `update()`，且在仅状态变化时重绘动态层，兼顾丝滑交互与封面预览秒开）。参考 [`packages/examples/src/42_piano.cpp`](../packages/examples/src/42_piano.cpp)。

#### 4. 本地一键自检并提交 PR

```bash
# 运行社区作品结构校验 + 算心 WebC++ 引擎编译试跑
pnpm run validate:submissions

# 可选：启动本地演练场查看实际封面与运行效果
pnpm run dev:playground
```

验证通过后即可发起 Pull Request，CI 会自动复验，维护者审核合并后自动上线。

---

## 仓库维护者审核说明

1. 收到带 `community-submission` 标签的新 Issue 后，先查看机器人自动回复的体检报告。
2. 人工确认源码原创、无违规/广告/恶意死循环后，给该 Issue 加上 **`approved`** 标签。
3. `.github/workflows/community-submission.yml` 会校验操作者具备仓库写权限，然后自动创建 `community/<slug>` 分支并打开收录 PR。
4. 待 PR 的 CI 全绿后点击合并，GitHub Pages 工作流会自动把新作品发布上线。

> **首次启用提示**：请在 GitHub 仓库 `Settings -> Actions -> General -> Workflow permissions` 中勾选 **Allow GitHub Actions to create and approve pull requests**，并创建两个标签：`community-submission` 与 `approved`。
