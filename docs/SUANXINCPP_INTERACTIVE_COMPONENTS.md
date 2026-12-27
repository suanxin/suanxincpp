# 算心CPP (SuanxinCPP) 四大交互式教学组件与围栏规范指南

> **核心定位**：专为信息学奥林匹克（CSP-J/NOIP 入门）与少儿编程启蒙打造的 WebAssembly C++ 交互执行与可视化引擎。在结构化互动讲义系统与 Markdown 教学文档中，算心CPP 提供了四大交互式核心组件/代码围栏，覆盖从**概念引入、算法动画、实验探究到随堂测验**的完整教学闭环。

---

## 1. 全景矩阵与架构定位

在算心CPP的教学内容消费管线中，所有的交互式代码块通过以下双管线统一调度：
1. **管线 A（Markdown / MDX 代码围栏）**：使用形如 ```` ```suanxincpp-demo title="..." ```` 的代码围栏，经由 `parseSuanxinCPPMeta` 解析元数据后挂载对应的交互外壳 `<SuanxinCPPBlock>`。
2. **管线 B（Type 9 结构化讲义系统）**：后端通过 `code_playground` JSON 数据块传输，由 `<CodePlaygroundBlock>` 转换为相同的元数据契约并复用同一运行时。

### 1.1 四大组件横向能力对比

| 组件 / 围栏标识 | 中文教学标签 | 核心定位与场景 | 激活交互逻辑 | 底层核心组件 | 核心输入物 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`suanxincpp-demo`** | **魔法演示** | 算法过程直观演示、海龟动画成果展示，用于新课引入与激发兴趣 | 滚动到视口 **自动展开并播放**（InView Auto-play）；支持收起与只读源码折叠 | `SuanxinCPPPlayerStage` | 完整的 C++ 演示源码 |
| **`suanxincpp-challenge`** | **随堂挑战** | 随堂轻量测验、填空补全、错误排查（Bugfix），用于边学边练即时闭环 | 点击“开始挑战”展开；内嵌轻量编辑器 + 本地 OJ 级测试点比对判题 | `SuanxinCPPChallenge` | 待填空/修改的初始代码 + `tests` 样例集 |
| **`suanxincpp-lab`**<br/>*(完全等价)* | **实验探究** | 全功能自由编程、参数边界探究、单步断点跟踪（Step Trace）与交互式输入 | 默认高亮预览，点击“进入实验/极速试跑”展开全功能 Dev-C++ 工作台 | `SuanxinCPPLabStage` | 完整的 C++ 模板/实验源码 |
| **`suanxincpp-anim`** | **经典动画** | 免写 C++ 样板代码，通过高阶资产 ID 一键直引内置高光算法与几何动画 | 常驻卡片直出播放器；支持默认循环播放（Loop）与离开视口自动休眠 | `SuanxinCPPPlayerStage` | 动画资产 ID（`src="动画ID"`），无需用户写代码 |

---

## 2. 深度拆解四大核心组件

---

### 2.1 `suanxincpp-demo` (魔法演示组件)

#### 2.1.1 核心作用与教学心智
- **教学场景**：适合课程开篇的“情境导入”或算法结论展示。例如：讲解“冒泡排序”前，先让学生观察相邻元素气泡冒升的动画过程；或者在海龟编程课上展示精美的几何分形花朵。
- **自动化无感体验**：利用 `IntersectionObserver` 监听滚动。当学生向下阅读文章，demo 块进入屏幕视口（Threshold $\ge 0.25$）时，系统自动预热 Wasm 虚拟机并**立即起播动画**，无需学生手动点击任何按钮。
- **防干扰机制**：如果学生手动点击“收起”，该块将不会在当前视口内反复弹开，必须离开视口后再次滑入才会重置自动触发器。
- **源码透明度**：默认将代码收纳于顶部的 `<details>` 折叠面板中，学生可随时点击“查看演示代码（只读）”对照学习，既不抢占视觉焦点，又方便对照求证。

#### 2.1.2 围栏参数契约 (Fence Parameters)
```text
```suanxincpp-demo title="标题文本" canvas=宽x高 speed=倍速 reward=心能数
```
- `title`（可选）：演示标题，显示在顶部控制栏。
- `canvas`（可选）：画布初始尺寸（格式为 `宽x高`，如 `canvas=600x380`）。若省略则默认使用 `640x400`。
- `speed`（可选）：回放倍速（保留契约，当前版本以代码内 `delay(ms)` 为主）。
- `reward`（可选）：展示完成或观看后的心能奖励数值。

#### 2.1.3 用法示例

##### ① Markdown 围栏写法（信奥算法动态排序可视化）
````markdown
```suanxincpp-demo title="冒泡排序逐趟冒泡动态演示" canvas=600x380
#include <bits/stdc++.h>
using namespace std;

int main() {
    int a[] = { 12, 35, 9, 24, 48, 16 };
    int n = 6;
    printf("开始冒泡排序演示，数组初始状态：\n");
    for(int i = 0; i < n; i++) printf("%d ", a[i]);
    printf("\n\n");

    for (int i = 0; i < n - 1; i++) {
        printf("--- 第 %d 趟冒泡 ---\n", i + 1);
        for (int j = 0; j < n - 1 - i; j++) {
            if (a[j] > a[j + 1]) {
                swap(a[j], a[j + 1]);
                printf("交换 %d 和 %d -> ", a[j+1], a[j]);
                for (int k = 0; k < n; k++) printf("%d ", a[k]);
                printf("\n");
                delay(300); // 延时形成动画节奏
            }
        }
    }
    printf("\n排序完成！\n");
    return 0;
}
```
````

##### ② Type 9 讲义 JSON 块配置写法
```json
{
  "type": "code_playground",
  "mode": "demo",
  "title": "海龟彩虹花绘制演示",
  "canvasSize": { "width": 600, "height": 380 },
  "code": "#include <turtle.h>\nint main() {\n  turtle t;\n  t.speed(10);\n  for(int i=0; i<36; i++) {\n    t.oo(60, i % 16);\n    t.rt(10);\n    delay(50);\n  }\n  return 0;\n}"
}
```

---

### 2.2 `suanxincpp-challenge` (随堂挑战组件)

#### 2.2.1 核心作用与教学心智
- **教学场景**：边讲边练。在知识点讲解完毕后立即插入，要求学生根据题意补全函数、修复 Bug 或实现核心循环。
- **就地编辑与沉浸感**：学生无需离开讲义去大题库找题，点击“开始挑战”即可在讲义内部展开轻量 C++ 代码编辑器。
- **内置 OJ 级轻量判题机**：
  - 支持配置多组测试用例 `tests`。
  - 学生点击【验证】后，引擎在 Worker 线程中依次执行每组测试输入，捕获程序的标准输出（stdout）。
  - **判定比对对齐真实判题机**：采用与 HOJ 判题机完全一致的文本规整算法（自动统一换行符 `\r\n` $\rightarrow$ `\n`、去除每行末尾多余空格、去除全文末尾换行），彻底避免学生因行尾空白而造成挫败。
- **激励与跃迁机制**：
  - 判定未通过：并排高亮展示【输入数据】、【期望输出】与【你的实际输出】，让学生一目了然定位错误原因。
  - 判定全通过：触发金色通过勋章与撒花动画（`Sparkles`），结算发放心能奖励。
  - **直达跳题链接 (`next`)**：如果配置了 `next="/problems/1024"`，通过后亮起“前往正式题库提交”入口，一键将讲义中的代码带回主站完整题库进行正式打卡。

#### 2.2.2 围栏参数契约 (Fence Parameters)
```text
```suanxincpp-challenge title="挑战标题" reward=奖励数值 next="跳转URL" tests='[{"input":"输入1","expect":"输出1"}]'
```
- `title`（可选）：挑战任务名称。
- `reward`（可选）：通过后获得的心能奖励（如 `reward=10`）。
- `tests`（必选）：JSON 格式测试用例数组。支持标准格式 `{"input": "...", "expect": "..."}`，亦容错兼容简写格式 `{"in": "...", "exp": "..."}`。换行在 JSON 字符串中以 `\n` 表示。
- `next`（可选）：通过挑战后引导学生前往的正式题目地址（如 `next="/problems/1001"`）。

#### 2.2.3 用法示例

##### ① Markdown 围栏写法（修复 A + B 经典测试）
````markdown
```suanxincpp-challenge title="随堂闯关：两数之和" reward=10 next="/problems/1001" tests='[{"input":"3 5\n","expect":"8"},{"input":"100 200\n","expect":"300"},{"input":"-5 12\n","expect":"7"}]'
#include <bits/stdc++.h>
using namespace std;

int main() {
    int a, b;
    // 请在此处补全代码：从标准输入读入 a 和 b，并输出它们的和
    cin >> a >> b;
    
    // 【学生任务】：补全下方输出语句
    cout << a + b << endl;

    return 0;
}
```
````

##### ② Type 9 讲义 JSON 块配置写法
```json
{
  "type": "code_playground",
  "mode": "challenge",
  "title": "判断奇偶数",
  "reward": 5,
  "linkedProblemId": "1002",
  "tests": [
    { "input": "4\n", "expect": "even" },
    { "input": "7\n", "expect": "odd" }
  ],
  "code": "#include <iostream>\nusing namespace std;\nint main() {\n  int n;\n  cin >> n;\n  // TODO: 如果是偶数输出 even，奇数输出 odd\n  return 0;\n}"
}
```

---

### 2.3 `suanxincpp-lab` (实验探究组件 —— 完全等价机制深度剖析)

#### 2.3.1 核心作用与教学心智
- **教学场景**：全功能交互式实验台。适合复杂算法探究、边界条件测试、多输入联调，以及带有图形画布和实时控制台的深度学习环境。
- **全要素工作台**：
  - 内嵌 Monaco 级现代化代码编辑器，支持智能缩进与语法高亮；
  - 交互式控制台（Terminal）：支持双向终端输入（实时 `cin` / `scanf`）与彩色文本高亮；
  - 预设输入输入框（Default Input）：一键预填大段测试数据；
  - **单步调试与语句追踪（Step & Trace）**：具备“单步前进”、“连续追踪（Footprints）”与代码编辑器行高亮同步跟踪功能；
  - 自由画板（Svg / Canvas）：智能判断程序是否包含绘图命令，自由切换终端与多图层矢量画布；
  - 响应式双栏布局：桌面端提供左右并排分栏（Split），窄屏自动收折为上下排列（Vertical）。

#### 2.3.2 深度解密：“完全等价 (Complete Equivalence)”机制

在算心CPP体系中，`suanxincpp-lab` 与常规的各种 C++ 围栏写法具备 **100% 的语义等价性与运行时等价性**。

##### ① 语言标识（Fence Name）的完全等价
在底层的元数据解析器中（`suanxinCPPMeta.ts`）：
```typescript
const FENCE_NAMES = /^((?:suanxincpp|suanxin-cpp|webcpp)(-(demo|lab|challenge|anim))?|cpp-run|c\+\+|cpp|c|cc|cxx)$/i;

export function modeOfSuanxinCPPFence(fenceName: string): SuanxinCPPMode {
  const lowerName = fenceName.toLowerCase();
  if (lowerName === 'suanxincpp-demo' || lowerName === 'suanxin-cpp-demo' || lowerName === 'webcpp-demo') return 'demo';
  if (lowerName === 'suanxincpp-challenge' || lowerName === 'suanxin-cpp-challenge' || lowerName === 'webcpp-challenge') return 'challenge';
  if (lowerName === 'suanxincpp-anim' || lowerName === 'suanxin-cpp-anim' || lowerName === 'webcpp-anim') return 'anim';
  return 'lab'; // 其余所有标准标识均自动归一化为 'lab'！
}
```
这意味着：
$$\text{suanxincpp-lab} \equiv \text{suanxincpp} \equiv \text{webcpp-lab} \equiv \text{webcpp} \equiv \text{cpp} \equiv \text{c++} \equiv \text{cpp-run}$$

> **为什么提供 `suanxincpp-lab` 这一显式命名？**
> 1. **命名对称性**：在四态架构中与 `-demo`、`-challenge`、`-anim` 形成整齐的命名规范，便于讲义撰写者在源码中清晰表明该卡片的教育目的；
> 2. **明确意图**：当写作者使用 `suanxincpp-lab` 时，界面启动按钮文本会呈现为 **“进入实验”**（相比标准 `cpp` 呈现的 **“极速试跑”**，在教学语境下更具探索引导性）。

##### ② 底层执行与能力等价
无论使用 `suanxincpp-lab` 还是默认的 `cpp`，底层挂载的均是全功能的 `SuanxinCPPLabStage`（核心组件为 `SuanxinCPPRunner`，同时保留 `WebCPPRunner` / `SuanxinCPPStudio` / `WebCPPStudio` 别名导出），拥有完全一致的双向 I/O、单步调试、内存监控和 Wasm 虚拟机沙盒能力。

#### 2.3.3 围栏参数契约 (Fence Parameters)
```text
```suanxincpp-lab title="实验标题" input="预置标准输入\n" canvas=宽x高
```
- `title`（可选）：实验室标题名称。
- `input`（可选）：预置标准输入字符串，用于在程序启动时自动灌入 `cin`/`scanf`。支持将换行符写作 `\n`。
- `canvas`（可选）：指定可视化绘图板尺寸（默认 `600x380`）。

#### 2.3.4 用法示例

##### ① Markdown 围栏写法（信奥快速幂算法探究，带预设输入）
````markdown
```suanxincpp-lab title="快速幂算法实验台" input="2 10 10007\n"
#include <bits/stdc++.h>
using namespace std;

// 计算 (a^b) % mod 的快速幂算法
long long quick_pow(long long a, long long b, long long mod) {
    long long res = 1;
    a %= mod;
    while (b > 0) {
        if (b & 1) res = (res * a) % mod;
        a = (a * a) % mod;
        b >>= 1;
    }
    return res;
}

int main() {
    long long a, b, mod;
    if (cin >> a >> b >> mod) {
        cout << a << "^" << b << " % " << mod << " = " << quick_pow(a, b, mod) << endl;
    }
    return 0;
}
```
````

##### ② 完全等价的缺省写法
````markdown
```suanxincpp title="快速幂算法（缺省自动进入 lab 模式）" input="2 10 10007\n"
// 此处代码与 suanxincpp-lab 100% 等价解析与挂载
```
````

##### ③ Type 9 讲义 JSON 块配置写法
```json
{
  "type": "code_playground",
  "mode": "lab",
  "title": "双指针求两数之和实验",
  "defaultInput": "5 9\n1 2 4 5 7\n",
  "code": "#include <bits/stdc++.h>\nusing namespace std;\nint main() {\n  int n, target;\n  cin >> n >> target;\n  vector<int> a(n);\n  for(int i=0; i<n; i++) cin >> a[i];\n  int l = 0, r = n - 1;\n  while(l < r) {\n    int sum = a[l] + a[r];\n    if(sum == target) {\n      cout << a[l] << \" + \" << a[r] << \" = \" << target << endl;\n      return 0;\n    }\n    if(sum < target) l++; else r--;\n  }\n  cout << \"Not found\" << endl;\n  return 0;\n}"
}
```

---

### 2.4 `suanxincpp-anim` (经典动画直引组件)

#### 2.4.1 核心作用与教学心智
- **教学场景**：纯粹的多媒体算法原理展示。常用于少儿编程启蒙课（Turtle）、复杂递归模型展示（汉诺塔/分形树）或大型数据结构动效。
- **免写 C++ 样板代码**：传统的 demo 模式仍需作者在围栏内贴上几十上百行实现代码；而 `anim` 模式专为**讲义制作减负**而生。教师只需在围栏头部声明 `src="动画ID"`，围栏内部无需包含任何代码。
- **直出播放舞台**：不展示代码编辑区，直接以精致的播放器卡片直出呈现。
- **循环播放 (Loop Playback)**：默认开启循回播放机制，算法结束后稍作停顿自动从头演练，直到用户滑出可视区域或手动点击收起。
- **内置精选动画字典与别名解析**（`suanxinCPPAnimAssets.ts`）：
  - 系统内置了丰富的精选算法动画资产，通过语义化别名智能映射到底层代码库；
  - 若引用了未收录的动画，系统会自动以友好提示框展示降级指南，并列出推荐的替代动画列表。

#### 2.4.2 精选内置动画资产 ID 映射表 (Curated Assets Table)

| 规范资产 ID (`src`) | 课题名称 | 涵盖算法 / 核心考点 | 推荐教学阶段 | 映射底层资产 |
| :--- | :--- | :--- | :--- | :--- |
| **`hanoi`** | **汉诺塔递归搬迁** | 递归思想 / 函数调用栈帧演进 | CSP-J | `hanoi` |
| **`bubblesort`** | **冒泡排序实时高亮** | 相邻元素比较、交换与气泡归位 | GESP 3级 | `bubblesort` |
| **`fractal_tree`** | **分形二叉树生长** | 树形递归 / 递归深度与分支角度 | CSP-J | `tree` |
| **`pi_chord`** | **圆周率贝塞尔弦网** | 极坐标系、字符映射与数据结构之美 | CSP-S | `pi_chord` |
| **`turtle_flower`** | **海龟彩虹发散花** | 少儿几何启蒙 / 循环控制与调色板 | GESP 1-2级 | `turtle_flower` |
| **`ellipse_reflect`**| **双焦点光学反射** | 几何物理仿真 / 解析几何与三角函数 | CSP-S | `ellipse_reflection` |
| **`sierpinski`** | **谢尔宾斯基分形三角形** | 递归几何自相似分割 | CSP-J | `sierpinski_triangle` |
| **`taiji`** | **太极阴阳双鱼图** | 少儿几何 / 海龟图层与布尔绘图 | GESP 1级 | `taiji` |

*(注：除上述精选别名外，算心CPP 底层收录的 41+ 套完整内置范例 ID 均可直接透传给 `src` 使用。)*

#### 2.4.3 围栏参数契约 (Fence Parameters)
```text
```suanxincpp-anim src="动画资产ID" title="自定义标题" canvas=宽x高 reward=心能数
```
- `src`（必选）：动画资产的标识符（如 `src="hanoi"`、`src="bubblesort"` 等）。
- `title`（可选）：自定义动画标题。若未指定，系统自动使用资产库中的默认课题名称。
- `canvas`（可选）：播放器画布分辨率（默认 `640x400`）。
- `reward`（可选）：学习奖励标注。

#### 2.4.4 用法示例

##### ① Markdown 围栏写法（免代码一键嵌入汉诺塔）
````markdown
```suanxincpp-anim src="hanoi" title="经典递归探秘：汉诺塔动态图解"
```
````

##### ② Markdown 围栏写法（海龟彩虹花动画，自定义尺寸）
````markdown
```suanxincpp-anim src="turtle_flower" title="少儿海龟循环动画欣赏" canvas=500x350
```
````

##### ③ Type 9 讲义 JSON 块配置写法
```json
{
  "type": "code_playground",
  "mode": "anim",
  "title": "冒泡排序全景图解",
  "animSrc": "bubblesort",
  "canvasSize": { "width": 640, "height": 400 }
}
```

---

## 3. 底层运行时治理与工程特性

四大组件均建立在算心CPP的高性能底层基础设施之上，具备以下关键工程设计：

```mermaid
graph TD
    subgraph UI ["顶层消费场景 (Markdown / 互动讲义 / 课程平台)"]
        D["suanxincpp-demo<br/>(魔法演示)"]
        C["suanxincpp-challenge<br/>(随堂挑战)"]
        L["suanxincpp-lab<br/>(实验探究 - 完全等价)"]
        A["suanxincpp-anim<br/>(经典动画)"]
    end

    subgraph Parser ["元数据解析管线"]
        P["parseSuanxinCPPMeta()<br/>提取 title / tests / canvas / src"]
    end

    subgraph CoreComponents ["前端交互舞台组件"]
        PS["SuanxinCPPPlayerStage<br/>(动画舞台)"]
        CS["SuanxinCPPChallenge<br/>(OJ判定工作台)"]
        LS["SuanxinCPPLabStage<br/>(全功能实验室)"]
    end

    subgraph Governance ["运行时治理层"]
        Slot["全局单运行槽位互斥<br/>acquireRunSlot()"]
        Warm["Wasm 二进制单例预热<br/>warmupSuanxinCPPWasm()"]
        Judge["轻量判题机标准规整<br/>compareTestOutput()"]
    end

    subgraph Engine ["底层核心"]
        Wasm["算心CPP WebAssembly 引擎<br/>(核心包 suanxincpp_core_bg.wasm<br/>/ 创意包 suanxincpp_creative_bg.wasm)"]
    end

    D --> P
    C --> P
    L --> P
    A --> P

    P -->|demo / anim| PS
    P -->|challenge| CS
    P -->|lab| LS

    PS --> Slot
    CS --> Slot
    LS --> Slot

    PS --> Warm
    CS --> Warm
    LS --> Warm
    CS --> Judge

    Warm --> Wasm
```

### 3.1 全局单运行槽位互斥 (`acquireRunSlot`)
在长篇教学讲义中，可能同时存在 5~10 个不同的交互块。若每个块同时在后台渲染复杂的 WebGL/SVG/Canvas 动画或执行 C++ 循环，将迅速耗尽用户的 CPU 与显卡资源。
- 算心CPP 实现了全局独占的运行槽位治理；
- 当学生启动任意一个 Demo、运行实验代码或启动挑战判题时，系统会向全局登记 `acquireRunSlot(blockKey, pauseCallback)`；
- 若此前有其他块正在播放动画，旧块将**自动收到 pause 回调暂停挂起**，确保**整屏同一时刻仅有一个高负载引擎处于激活运行态**。

### 3.2 Wasm 随包发布与按需加载 (`warmupSuanxinCPPWasm`)
- 引擎分为两个 Wasm 产物：核心包 `suanxincpp_core_bg.wasm`（纯 C++ 解释器，不含创意指令）与创意包 `suanxincpp_creative_bg.wasm`（核心 + 海龟/几何/音频/图片创意指令）；
- 普通代码块使用核心包，海龟、几何、音频等创意块使用创意包，按运行场景二选一，普通场景不加载创意逻辑（核心包 Brotli 后约 127 KB）；
- **wasm 与 JS 绑定同包发布**：Worker 以内联方式打包进产物，宿主无需再把 wasm 拷到站点 `/wasm/` 目录，也不会出现"胶水与 wasm 版本错配"；
- `SUANXINCPP_WASM_URL` 导出为空字符串，含义是"使用包内自带 wasm"，此时 `warmupSuanxinCPPWasm()` 无网络请求、立即返回（内联 wasm 无需预热）。

### 3.3 教学数据埋点与学习轨迹感知 (`onActivity` / `orca:activity`)
- 每个块根据 `title` 或代码内容派生稳定的短哈希键名（`deriveBlockKey`），用于跨页面复用运行槽位与埋点标识；
- 各交互组件通过 `onActivity` 回调向宿主上报学生互动事件（如 `{ src: 'suanxincpp', mode, blockKey, status: 'run' | 'pass' | 'fail' }`），由宿主决定如何落库与积分；
- 实验台组件在完成一次交互后会额外触发全局事件 `window.dispatchEvent(new CustomEvent('orca:activity'))`，便于课程平台统一监听学习打卡。

---

## 4. 教师与讲义作者选型决策指南 (Decision Guide)

在编写课件、题解或教材时，遵循以下决策逻辑选取最合适的组件：

```mermaid
flowchart TD
    Start([准备在讲义中插入 C++ 交互内容]) --> Q1{是否需要展示<br/>代码实现细节?}
    
    Q1 -- 不需要<br/>仅看动态现象 --> Q1_1{是否为经典已有算法<br/>(如汉诺塔/冒泡/分形树)?}
    Q1_1 -- 是 --> A["选用 suanxincpp-anim<br/>(极简 src 直引，零代码)"]
    Q1_1 -- 否 (自定义代码) --> D["选用 suanxincpp-demo<br/>(折叠源码，视口自启播放)"]
    
    Q1 -- 需要代码 --> Q2{教学目标是什么?}
    
    Q2 -- 随堂即时测验 / 填空修复 --> C["选用 suanxincpp-challenge<br/>(配置 tests 样例，自动判题带跳题)"]
    Q2 -- 自由探究 / 算法边界探索 / 单步调试 --> L["选用 suanxincpp-lab<br/>(完全等价于 suanxincpp / cpp，全能实验台)"]
    Q2 -- 算法/海龟成果展示引入 --> D
```

---

## 5. 常见问题 (FAQ)

#### Q1：如果我直接写 ```` ```cpp ```` 会怎样？
**答**：完全正常运行。根据 `modeOfSuanxinCPPFence` 规则，标准的 `cpp`、`c++` 以及 `suanxincpp` 都会默认解析为 **`lab` 模式**，提供试跑与代码探索能力。写 `suanxincpp-lab` 是为了在教学文档中与 `-demo`、`-challenge`、`-anim` 保持格式对称并呈现“进入实验”专属按钮。

#### Q2：`challenge` 模式支持海龟创意编程题目自动评分吗？
**答**：支持！算心CPP 规范已扩展支持 `rules` 通用创意题目自动评测规则（见 PRD 规范），可直接在围栏上配置 `rules='[...]'`，利用 Wasm 底层卷绕数（Winding Number）与矢量线段去重算法进行高精度几何拓扑判定。

#### Q3：旧系统中的 `webcpp-*` 前缀还能继续使用吗？
**答**：100% 向下兼容。系统保留了对 `webcpp-demo`、`webcpp-challenge`、`webcpp-lab`、`webcpp-anim` 的完全兼容别名解析，已有存量课程讲义无需任何批量替换即可平滑运行。
