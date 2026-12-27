# 算心CPP (SuanxinCPP) 完整使用与开发手册 (Language & Integration Manual)

> **面向读者**：信奥赛学员与教师、前端与课程平台开发者、以及负责代码生成与答疑的 **AI Assistant (ChatGPT / Claude / DeepSeek / Gemini)**。  
> **核心定位**：专为信息学奥林匹克（CSP-J/NOIP 入门）与少儿编程启蒙打造的高性能、无依赖、纯前端 WebAssembly C++ 交互执行与可视化引擎。  
> **当前版本**：`v1.0.0`（全新“算心CPP”品牌、双模式解耦、核心/创意双 Wasm 按需交付、支持 CSP-J / GESP 考纲语法扩展与 Turtle 海龟指令集）

---

## 目录
1. [设计理念与核心特性](#1-设计理念与核心特性)
2. [C++ 语法子集与关键字清单](#2-c-语法子集与关键字清单)
   - [2.1 支持的数据类型](#21-支持的数据类型)
   - [2.2 支持的保留关键字](#22-支持的保留关键字)
   - [2.3 支持的运算符](#23-支持的运算符)
   - [2.4 数组初始化语法](#24-数组初始化语法)
   - [2.5 多维数组与网格矩阵支持](#25-多维数组与网格矩阵支持)
3. [语法支持边界与暂不支持特性说明 (AI 必读)](#3-语法支持边界与暂不支持特性说明-ai-必读)
4. [标准输入输出 (I/O) 系统](#4-标准输入输出-io-系统)
5. [STL 与常用内置函数库](#5-stl-与常用内置函数库)
   - [5.1 std::string 字符串库](#51-stdstring-字符串库)
   - [5.2 <algorithm> 算法库 (sort / swap / min / max 等)](#52-algorithm-算法库-sort--swap--min--max-等)
   - [5.3 <cstdlib> 与 <cmath> 数学与随机数 (rand / srand / sin / cos / tan / atan2 / sqrt / pow / PI 等)](#53-cstdlib-与-cmath-数学与随机数-rand--srand--sin--cos--tan--atan2--sqrt--pow--pi-等)
6. [创意绘图与多媒体音效 API (Retina Canvas / Turtle / Layers / Music)](#6-创意绘图与多媒体音效-api-retina-canvas--turtle--layers--music)
   - [6.1 超高清渲染架构：Retina 超采样 Canvas 2D 与离屏多图层缓存](#61-超高清渲染架构retina-超采样-canvas-2d-与离屏多图层缓存)
   - [6.2 画布与多图层指令 (Canvas & Layers)](#62-画布与多图层指令-canvas--layers)
   - [6.3 样式与画笔设置 (Styles & Stroke/Fill)](#63-样式与画笔设置-styles--strokefill)
   - [6.4 2D 几何图形图元 (Geometry Primitives)](#64-2d-几何图形图元-geometry-primitives)
   - [6.5 Turtle 海龟绘图指令集 (海龟作图法与链式调用)](#65-turtle-海龟绘图指令集-海龟作图法与链式调用)
   - [6.6 交互事件、状态查询与动画调度 (Timing, Queries & Events)](#66-交互事件状态查询与动画调度-timing-queries--events)
   - [6.7 音乐与音效系统 API (music. / mu. 命名空间)](#67-音乐与音效系统-api-music--mu-命名空间)
   - [6.8 图片加载与贴图绘制 (image. / img. 命名空间)](#68-图片加载与贴图绘制-image--img-命名空间)
7. [编译指令与递归安全熔断保护](#7-编译指令与递归安全熔断保护)
8. [运行时错误诊断与排错指南 (FAQ)](#8-运行时错误诊断与排错指南-faq)
9. [开箱即用代码范例与信奥真题模板](#9-开箱即用代码范例与信奥真题模板)
   - [范例 1：斐波那契数列与基础递归](#范例-1斐波那契数列与基础递归)
   - [范例 2：printf / scanf 格式化与引用传递 swap](#范例-2printf--scanf-格式化与引用传递-swap)
   - [范例 3：std::string 综合操作（查找/截取/替换/原地字符修改）](#范例-3stdstring-综合操作查找截取替换原地字符修改)
   - [范例 4：std::sort 数组升序与自定义比较器降序](#范例-4stdsort-数组升序与自定义比较器降序)
   - [范例 5：结构体多关键字自定义排序 (成绩与学号)](#范例-5结构体多关键字自定义排序-成绩与学号)
   - [范例 6：rand() 随机数生成与数组洗牌 (Fisher-Yates)](#范例-6rand-随机数生成与数组洗牌-fisher-yates)
   - [范例 7：经典二分查找算法 (Binary Search)](#范例-7经典二分查找算法-binary-search)
   - [范例 8：回溯算法与 DFS 深度优先搜索 (全排列)](#范例-8回溯算法与-dfs-深度优先搜索-全排列)
   - [范例 9：队列模拟与 BFS 迷宫最短路问题](#范例-9队列模拟与-bfs-迷宫最短路问题)
   - [范例 10：0/1 背包动态规划 (01 Knapsack DP)](#范例-1001-背包动态规划-01-knapsack-dp)
   - [范例 11：汉诺塔递归算法分步动画演示 (Canvas + delay)](#范例-11汉诺塔递归算法分步动画演示-canvas--delay)
   - [范例 12：冒泡排序比较与交换动态可视化](#范例-12冒泡排序比较与交换动态可视化)
   - [范例 13：椭圆双焦点光线反射与回波仿真动画 (物理光学 / 多维数组 / 三角函数)](#范例-13椭圆双焦点光线反射与回波仿真动画-物理光学--多维数组--三角函数)
   - [范例 14：圆周率千位数字之美 —— 极坐标三次贝塞尔弦图可视化 (Pi Chord Diagram)](#范例-14圆周率千位数字之美--极坐标三次贝塞尔弦图可视化-pi-chord-diagram)
   - [范例 15：海龟绘图：彩虹旋转花 (Python Turtle 风格，少儿编程首选)](#范例-15海龟绘图彩虹旋转花-python-turtle-风格少儿编程首选)
   - [范例 16：Photoshop 级多图层与海龟探秘 (图层分离与局部清屏)](#范例-16photoshop-级多图层与海龟探秘-图层分离与局部清屏)
10. [前端集成指南 (React / Vue 3 / 原生 JS / WebWorker)](#10-前端集成指南-react--vue-3--原生-js--webworker)
11. [AI 代码生成与 Prompting 规范 (含 System Prompt 模板)](#11-ai-代码生成与-prompting-规范-含-system-prompt-模板)

---

## 1. 设计理念与核心特性

- **“逻辑解耦，双 Wasm 按需交付”双模式架构**：WebCPP 采用“一个内核、两个产物、按需激活”的架构，核心与创意逻辑分别编译为两个 Wasm 产物，按教学场景二选一加载：
  - **核心包** `suanxincpp_core_bg.wasm`（纯 C++ 解释器，不含任何创意指令），原始约 383 KB、Brotli 约 127 KB；
  - **创意包** `suanxincpp_creative_bg.wasm`（核心 + 海龟/几何/音频/图片创意指令），原始约 425 KB、Brotli 约 141 KB。
  仅做算法题、代码实验室的页面只加载核心包；需要画图、音乐的创意场景加载创意包，避免普通页面下载创意逻辑：
  - **`csp` 模式 (信奥纯算法严格模式)**：学生代码必须严格书写 `#include <bits/stdc++.h>` (或 `<iostream>`) 与 `using namespace std;`；彻底屏蔽所有海龟图形库指令，彻底还给学生 `left`, `right`, `clear`, `speed`, `text` 等常用算法变量名的自由，UI 自适应收起画布切换为 Dev-C++ 终端工作台。
  - **`creative` 模式 (海龟创意编程模式)**：面向少儿几何启蒙与多媒体交互，全面拥抱 **`turtle` 海龟** 概念体系，提供 `turtle t; t.oo(r, [c])`, `t.rr(w, h, [c])`, `t.c(color)`, `t.clsRec(...)` 等指令集，支持 `delay(ms)` 动画调度、鼠标与键盘实时交互。
  - **`auto` 模式 (智能推导模式)**：根据源代码头文件（`<turtle.h>` vs `<bits/stdc++.h>`）及特征关键字自动推导执行模式。
- **“真” C++ 语法**：严格遵循 C++ 标准语法，变量作用域、表达式优先级、指针与引用语义完全对齐 GCC/Clang 规范。
- **零服务端开销与极致安全**：通过 Rust 编写的核心编译器/虚拟机编译为 WebAssembly，在用户浏览器（或 Worker 隔离线程）本地即时执行，无云端服务器计算成本，无后端容器逃逸等安全隐患。
- **内存安全与越界友好诊断**：虚拟内存系统对“空指针解引用 (nullptr dereference)”、“数组下标越界”、“字符串修改越界”提供精准定位到源码行列的人性化中文错误提示。
- **防卡死熔断拦截**：支持通过宏定义或前端配置设定递归调用最大深度（默认 1000 层），当学生误写死递归时自动安全中断，绝不造成网页卡死或主线程崩溃。
- **原生算法动画**：内置 Canvas/SVG 2D 轻量绘图指令与 `delay(ms)` 调度机制，汉诺塔搬动、排序条形图交换、分形树生长等过程清晰可视。

---

## 2. C++ 语法子集与关键字清单

### 2.1 支持的数据类型
| 类型名称 | 内存与字节说明 | 默认初始值 | 示例 |
| :--- | :--- | :--- | :--- |
| `int` | 32 位有符号整数 | `0` | `int a = 10;` |
| `long long` | 64 位有符号整数 | `0LL` | `long long big = 1000000000LL;` |
| `float` | 32 位单精度浮点 | `0.0f` | `float f = 3.14f;` |
| `double` | 64 位双精度浮点 | `0.0` | `double d = 3.1415926535;` |
| `char` | 8 位单字节字符 | `'\0'` | `char ch = 'A';` |
| `bool` | 布尔型 (`true` / `false`) | `false` | `bool flag = true;` |
| `string` | 动态字符串（完全支持常用方法） | `""` | `string s = "Hello";` |
| `pair<T1, T2>` | 二元组通用模板容器 | `{T1(), T2()}` | `pair<int, string> p = make_pair(1, "ok");` |
| `map<K, V>` | 键值对映射关联容器 | 空字典映射 | `map<string, int> mp; mp["a"] = 1;` |
| `unordered_map<K, V>` | 哈希映射关联容器 | 空哈希映射 | `unordered_map<string, int> mp; mp["a"] = 1;` |
| `turtle` / `pen` | 海龟绘图对象类型 (Creative 模式) | 默认海龟状态 | `turtle t; t.oo(30);` |
| `void` | 无返回值类型 | - | `void dfs(int u);` |
| `T*` | 指针类型（指向某类型的地址） | `nullptr` | `int* p = &x;` |
| `T&` | 引用类型（变量别名，常用于函数传参） | - | `void swap(int &a, int &b);` |
| `T a[N]` | 定长一维/多维数组 | 各元素为对应默认值 | `int a[100];` |
| `struct` | 结构体复合自定义类型 | 字段各自初始化 | `struct Point { int x; int y; };` |

### 2.2 支持的保留关键字与编译指令
```cpp
int       long      float     double    char      bool      void      string
struct    pair      turtle    pen       const     sizeof    if        else
do        while     for       break     continue  return    true      false
cin       cout      endl      nullptr   NULL      npos      template  typename
class     #define
```

### 2.3 支持的运算符
- **算术运算**：`+`, `-`, `*`, `/`, `%`（支持整型取模，除以零/模零有安全运行时诊断拦截）
- **自增自减**：前置 `++i`, `--i` 与后置 `i++`, `i--`
- **位运算符**：`&` (按位与), `|` (按位或), `^` (按位异或), `~` (按位取反), `<<` (左移), `>>` (右移)
- **关系与比较**：`==`, `!=`, `<`, `<=`, `>`, `>=`（支持所有数值类型、`char` 以及 `string` 字典序比较）
- **逻辑运算**：`&&` (逻辑与), `||` (逻辑或), `!` (逻辑非)，**支持短路求值 (Short-circuit evaluation)**
- **复合赋值**：`=`, `+=`, `-=`, `*=`, `/=`, `%=`（支持字符串与字符的 `+=` 拼接）
- **三目条件运算符**：`condition ? expr1 : expr2`
- **强制类型转换**：`(int)3.14`, `(double)n`, `(char)(65)`
- **指针与引用操作符**：
  - `&x`：取变量的内存地址（左值指针）
  - `*p`：指针解引用，可读可写 (`*p = 20;`)
  - `p + n`, `n + p`, `p - n`：指针算术偏移
  - `p2 - p1`：同一数组内的首尾指针相减（返回元素间距整数，用于 `sort(a, a + n)`）
- **结构体成员访问**：对象点语法 `p.x` 与指针箭头语法 `ptr->x`
- **数组下标访问**：`a[i]` 与多维数组，以及**字符串字符级下标访问与原地修改** `s[i] = 'A'`

### 2.4 数组初始化语法
```cpp
// 1. 指定大小并使用初始化列表
int arr[6] = {50, 20, 80, 10, 90, 30};

// 2. 根据初始化列表自动推导数组长度
int nums[] = {1, 2, 3, 4, 5};

// 3. 部分初始化（其余元素自动置 0）
int data[10] = {1, 2}; // data[2..9] 均为 0
```

### 2.5 多维数组与网格矩阵支持 (Multidimensional Arrays)
WebCPP 原生完整支持二维及更高维度的定长静态数组，非常适合用于 CSP-J/NOIP 的迷宫网格搜索、动态规划 DP 状态表、图论邻接矩阵以及物理/图形粒子状态表：

```cpp
// 1. 二维数组声明（可作为全局变量或函数局部变量）
int maze[20][20];       // 20x20 地图迷宫
double ps[45][8];       // 45 个粒子的 8 维物理状态表 (弧度、三角分量、坐标、标记等)
int dp[105][1005];      // 0/1 背包状态转移表

// 2. 多级下标读写赋值
maze[0][0] = 1;
maze[x][y] = maze[x - 1][y] + 1;
ps[i][3] = 100.5;

// 3. 内存连续布局与安全越界检查
// 引擎内部将多维数组按行主序 (Row-major order) 严谨映射到虚拟内存块，
// 若出现 ps[50][0]（第一维超限）或 ps[0][10]（第二维越界），
// 解释器均会立即安全阻断并给出人性化报错信息定位到行列。
```

---

## 3. 语法支持边界与暂不支持特性说明 (AI 必读)

为了保持执行器极小体积（核心包 Brotli 后约 127 KB）并在浏览器内提供毫秒级响应，WebCPP 专注于**信奥赛初中普及组/普及日（CSP-J/NOIP 入门）核心考点**。请 AI 与开发者留意以下特性边界，避免编写未支持的高阶语法：

| 特性分类 | 目前支持 ✅ | 暂未支持 / 替代方案 ❌ |
| :--- | :--- | :--- |
| **数组与矩阵** | 定长一维数组 `int a[N]`、多维矩阵 `double ps[M][N]`、列表初始化 `{...}` | `std::vector<T>` 复杂泛型方法（建议使用定长数组或模拟数组） |
| **队列与栈** | 数组下标模拟队列/栈（如 `int q[100], head=0, tail=0;`） | `std::queue<T>`, `std::stack<T>` 模板类 |
| **映射集合** | 数组计数桶/哈希映射（如 `int cnt[1000] = {0};`） | `std::map<K, V>`, `std::set<T>` 红黑树容器 |
| **数学与几何** | `sqrt`, `pow`, `abs`/`fabs`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `floor`, `ceil`, `round`, 常量 `PI` | `std::complex` 复数模板等高阶运算库 |
| **模板与泛型** | 针对不同类型重载函数、多类型自动类型转换 | `template <typename T>` 模板声明 |
| **类与面向对象** | `struct` 结构体复合数据类型、结构体指针、点/箭头访问 | `class` 访问控制 (`private/public`)、虚函数、多重继承 |
| **高级语法** | 全局比较函数 (`bool cmp(int a, int b)`)、指针运算 | Lambda 闭包表达式 (`[](){}`)、`auto` 类型推导、操作符重载 |
| **动态内存** | 局部栈帧自动回收、引用与指针访问 | `new` / `delete`、`malloc` / `free`（建议直接声明数组） |
| **异常处理** | 精准的中文运行时错误提示（空指针/越界/递归熔断） | `try` / `catch` / `throw` 语句块 |

> **提示**：CSP-J 组 95% 以上的标准算法题目均采用“定长数组 + 结构体 + 全局函数”的书写风格，与 WebCPP 支持的特性完全重合。

---

## 4. 标准输入输出 (I/O) 系统

引擎同时原生支持 C++ 流式 I/O 与 C 风格格式化 I/O。

### 4.1 `cin` / `cout` 流式操作
```cpp
// 输出换行
cout << "Answer = " << ans << endl;

// 链式流式读入（从输入缓冲区以空白符为间隔提取）
int x, y;
cin >> x >> y;
```

### 4.2 `printf` 格式化输出
支持标准格式占位符，支持宽度与精度修饰：
- `%d` / `%i`：32 位有符号整数
- `%lld`：64 位长整数
- `%f` / `%lf`：单双精度浮点数
- `%c`：单字符
- `%s`：C 字符串或 `std::string` 对象
- `%%`：输出百分号 `%`
- 常用宽度/精度修饰：
  - `%04d`：补零输出 4 位整数（如 `7` -> `0007`）
  - `%.2f`：浮点数保留 2 位小数四舍五入输出
  - `%.4lf`：高精度浮点保留 4 位小数

```cpp
int id = 7;
double pi = 3.1415926;
printf("ID: [%04d], Pi: [%.2f]\n", id, pi);
// 输出：ID: [0007], Pi: [3.14]
```

### 4.3 `scanf` 格式化输入
通过 `&` 传递变量地址，安全解析输入流：
```cpp
int a;
double score;
scanf("%d %lf", &a, &score);
```

---

## 5. STL 与常用内置函数库

### 5.1 std::string 字符串库

| 语法 / 方法 | 返回类型 | 功能描述与用法示例 |
| :--- | :--- | :--- |
| `s.size()` / `s.length()` | `int` | 返回字符串当前长度。`int len = s.length();` |
| `s.empty()` | `bool` | 判断字符串是否为空。`if (s.empty()) ...` |
| `s.clear()` | `void` | 就地清空字符串内容。`s.clear();` |
| `s.push_back(ch)` | `void` | 在字符串末尾追加单个字符。`s.push_back('!');` |
| `s.append(str_or_char)` | `string` | 在末尾追加字符串或字符。`s.append(" World");` |
| `s.find(sub, [pos])` | `int` | 查找子串/字符起始下标，可选起始搜索位置 `pos`。未找到返回 `-1`。 |
| `string::npos` / `npos` | `int` (`-1`) | 未匹配时的特殊常数标志。`if (s.find("abc") == string::npos) ...` |
| `s.substr(pos, [count])` | `string` | 截取从 `pos` 开始长为 `count` 的子串（可写为 `s.substring(...)`）。 |
| `s.replace(pos, len, rep)`| `string` | 从 `pos` 起删除 `len` 个字符，并插入新内容 `rep`。 |
| `s.c_str()` | `string` | 返回 C 风格字符串或自身，完美适配 `printf("%s", s.c_str());`。 |
| `s[i]` | `char` (左值) | 字符级索引。**既可读取 `char c = s[i]`，也可直接原地修改 `s[i] = 'A'`**。 |
| `to_string(val)` / `d2s(val)` | `string` | 将整数或浮点数转换为字符串。`string s = to_string(100);` |
| `s1 + s2`, `s + any`, `any + s` | `string` | 字符串与字符、数值的通用加号拼接（如 `"Score: " + to_string(x)` 或 `s + 42`）。 |
| `s += str_or_char` | `string` | 复合追加赋值。 |
| `s1 < s2`, `s1 == s2` ... | `bool` | 字典序大小比较（支持 `<`, `<=`, `>`, `>=`, `==`, `!=`）。 |

### 5.2 <algorithm> 算法库 (sort / swap / min / max 等)

#### `sort` 快速排序
支持原生指针范围排序，并支持自定义比较函数回调：
```cpp
// 1. 数组默认升序排序
int a[6] = {50, 20, 80, 10, 90, 30};
sort(a, a + 6); // 排序后: 10, 20, 30, 50, 80, 90

// 2. 自定义比较函数（如降序）
bool cmpDesc(int x, int y) {
    return x > y;
}
sort(a, a + 6, cmpDesc); // 排序后: 90, 80, 50, 30, 20, 10

// 3. 区间部分排序
sort(a + 1, a + 4); // 仅对下标 1..3 排序
```

#### 基础二分、重排与区间算法
- `lower_bound(first, last, val)`：在已排序区间中二分查找第一个**大于等于** `val` 的元素指针。
- `upper_bound(first, last, val)`：在已排序区间中二分查找第一个**严格大于** `val` 的元素指针。
- `unique(first, last)`：去除有序区间中的相邻重复元素，返回去重后末尾的新逻辑指针。
- `reverse(first, last)`：原地翻转区间内的元素顺序（如 `reverse(a, a + n);`）。
- `fill(first, last, val)`：将区间内的每个元素填充为指定值 `val`。
- `next_permutation(first, last)`：原地生成区间的下一个字典序全排列，若存在下一排列返回 `true`，已达最大排列返回 `false`。
- `swap(a, b)`：交换两个变量或数组元素的内容（如 `swap(arr[i], arr[j]);`）。
- `min(a, b)`：返回两者的较小值。
- `max(a, b)`：返回两者的较大值。
- `abs(x)`：返回整数或浮点数的绝对值。

### 5.3 <cstdlib> 与 <cmath> 数学与随机数 (rand / srand / sin / cos / tan / atan2 / sqrt / pow / PI 等)

#### `rand()` 与 `srand(seed)` 随机引擎
- 基于经典标准线性同余发生器 (LCG) 原生运行于 Wasm 内部，速度极快且跨平台一致。
- `rand()`：返回 `0 .. 32767` 范围内的伪随机整数。
- `rand(min, max)`：**扩展重载**，直接返回 `[min, max]` 闭区间内的随机整数（如 `rand(1, 6)` 掷骰子、`rand(10, 20)` 生成区间随机数）。
- `RAND_MAX`：常量值 `32767`。
- `srand(unsigned int seed)`：设置随机数种子。相同种子产生**完全确定、可复现**的随机数序列，便于算法测试与作业自动判分。
- 经典信奥生成 `[0, N-1]` 随机数写法：`int r = rand() % N;`。

#### 数学与三角函数库 (`<cmath>`)
WebCPP 全面原生支持标准数学与三角几何计算（均返回 `double` 精度）：

| 函数 / 常量 | 类型 / 返回值 | 说明与示例 |
| :--- | :--- | :--- |
| `PI` | `double` (`3.141592653589793`) | 内置高精度圆周率常量，无需手动 `#define`。`double rad = deg * PI / 180.0;` |
| `sin(x)` | `double` | 正弦函数（输入参数为弧度）。`double s = sin(PI / 6.0);` (约 0.5) |
| `cos(x)` | `double` | 余弦函数（输入参数为弧度）。`double c = cos(0.0);` (1.0) |
| `tan(x)` | `double` | 正切函数（输入参数为弧度）。 |
| `asin(x)` | `double` | 反正弦函数，返回值在 `[-PI/2, PI/2]` 范围。 |
| `acos(x)` | `double` | 反余弦函数，返回值在 `[0, PI]` 范围。 |
| `atan(x)` | `double` | 反正切函数，返回值在 `[-PI/2, PI/2]` 范围。 |
| `atan2(y, x)` | `double` | 四象限反正切，计算平面向量 `(x, y)` 与 X 轴夹角。信奥极角排序与几何偏角计算首选。 |
| `sqrt(x)` | `double` | 平方根函数。`double c = sqrt(a * a + b * b);` |
| `pow(a, b)` | `double` | 幂运算 $a^b$。`double v = pow(2.0, 10.0);` (1024.0) |
| `fabs(x)` / `abs(x)` | `double` / `int` | 绝对值运算（自动适配整型与浮点数）。`fabs(-3.14)` 返回 `3.14`。 |
| `floor(x)` | `double` | 向下取整。`floor(3.8)` 返回 `3.0`。 |
| `ceil(x)` | `double` | 向上取整。`ceil(3.2)` 返回 `4.0`。 |
| `round(x)` | `double` | 四舍五入取整。`round(3.5)` 返回 `4.0`。 |
| `clock()` | `long long` | 返回当前虚拟机累计执行步数计数，用于时间复杂度与开销估算。 |

### 5.4 <cctype> 字符分类与转换库
| 函数 | 返回类型 | 功能说明与示例 |
| :--- | :--- | :--- |
| `isdigit(c)` | `int` / `bool` | 判断字符是否为数字字符 `'0'..'9'`。 |
| `isalpha(c)` | `int` / `bool` | 判断字符是否为字母 `'a'..'z'` 或 `'A'..'Z'`。 |
| `isalnum(c)` | `int` / `bool` | 判断字符是否为字母或数字。 |
| `islower(c)` | `int` / `bool` | 判断字符是否为小写字母。 |
| `isupper(c)` | `int` / `bool` | 判断字符是否为大写字母。 |
| `isspace(c)` | `int` / `bool` | 判断字符是否为空白符（空格、制表符 `\t`、换行 `\n` 等）。 |
| `tolower(c)` | `char` / `int` | 将大写字母转为小写字母，非大写字母保持原样。 |
| `toupper(c)` | `char` / `int` | 将小写字母转为大写字母，非小写字母保持原样。 |

### 5.5 C 风格字符串与缓冲区格式化 (<cstring> / <cstdio> / <cstdlib>)
| 函数 | 签名与用法 | 说明 |
| :--- | :--- | :--- |
| `strlen` | `int strlen(const char* s);` | 计算以 `\0` 结尾的 C 字符串长度。 |
| `strcmp` | `int strcmp(const char* s1, const char* s2);` | 比较两字符串字典序，相等返回 `0`，小于返回 `<0`，大于返回 `>0`。 |
| `strcpy` | `char* strcpy(char* dest, const char* src);` | 将 `src` 字符串复制到 `dest` 字符数组中。 |
| `strcat` | `char* strcat(char* dest, const char* src);` | 将 `src` 字符串追加拼接到 `dest` 尾部。 |
| `atoi` | `int atoi(const char* s);` | 将数字字符串解析转换为 `int` 整数。 |
| `sprintf` | `int sprintf(char* buf, const char* fmt, ...);` | 格式化输出写入到目标字符缓冲区 `buf` 中。 |
| `sscanf` | `int sscanf(const char* str, const char* fmt, ...);` | 从源字符串 `str` 中按照格式化提取读取变量。 |

### 5.6 实用二元组、内存操作与文件重定向
- **`pair<T1, T2>` 与 `make_pair(a, b)`**：
  ```cpp
  pair<int, string> p = make_pair(101, "Alice");
  printf("id=%d, name=%s\n", p.first, p.second.c_str());
  ```
- **`sizeof(type)` 与 `sizeof(var)`**：
  返回类型或变量所占字节数（如 `sizeof(int)` 为 4，`int a[10]; sizeof(a)` 为 40）。
- **`memset(ptr, val, size)`**：
  按字节快速批量填充内存或数组（例如 `memset(a, 0, sizeof(a));` 或 `memset(a, 0x3f, sizeof(a));`）。
- **`getline(cin, str)`**：
  读取整行文本，包含行内空格，遇到换行终止。
- **`freopen("in.txt", "r", stdin)`**：
  标准信奥竞赛重定向占位兼容（引擎安全识别并规范兼容）。

### 5.7 std::map<K, V> 与 std::unordered_map<K, V> 关联映射容器 (Map Containers)
为全面支持 CSP-J 阶段词频统计、散列桶映射与离散化模拟需求，算心CPP 原生提供 `std::map<K, V>` 与 `std::unordered_map<K, V>` 关联容器：

```cpp
#include <iostream>
#include <map>
#include <unordered_map>
using namespace std;

int main() {
    // 1. 支持 std::map 与 std::unordered_map 声明
    map<string, int> mp;
    unordered_map<string, int> ump;
    
    // 2. 下标插入与更新
    mp["apple"] = 100;
    ump["cat"] = 3;
    mp["apple"] += 50;
    ump["cat"]++;
    
    // 3. 下标查询（若键不存在，自动默认初始化为 0 并插入）
    cout << mp["apple"] << endl;      // 输出 150
    cout << ump["cat"] << endl;       // 输出 4
    cout << ump["dog"] << endl;       // 键不存在，输出 0，并将 "dog" 插入 ump
    
    // 4. 常用成员方法
    cout << "size: " << ump.size() << endl;          // 返回当前键值对个数
    cout << "empty: " << ump.empty() << endl;        // 判断容器是否为空 (0 或 1)
    cout << "count: " << ump.count("cat") << endl;   // 查询键是否存在 (存在返回 1，不存在返回 0)
    
    // 5. 清空容器
    ump.clear();
    cout << "after clear empty: " << ump.empty() << endl; // 输出 1
    
    // 6. 标识符自由（若未跟 '<'，普通变量名依然自由可用）
    int map = 10, unordered_map = 20;
    cout << map + unordered_map << endl; // 输出 30
    return 0;
}
```

### 5.8 函数模板与单相化泛型编程 (Function Templates)
算心CPP 原生支持 `template<typename T>` 与 `template<class T>` 函数模板语法。在调用处根据实参类型动态完成单相化（Monomorphization）并推导特化实例：

```cpp
#include <iostream>
using namespace std;

// 1. 泛型引用传参（如通用 swap 算法）
template<typename T>
void my_swap(T &a, T &b) {
    T temp = a;
    a = b;
    b = temp;
}

// 2. 泛型求值与比较
template<class T>
T my_max(T a, T b) {
    return a > b ? a : b;
}

int main() {
    int x = 10, y = 20;
    my_swap(x, y);                   // 自动推导 T 为 int
    cout << x << " " << y << endl;   // 输出 20 10
    
    double m = my_max<double>(3.14, 2.71); // 显式特化指定模板参数
    cout << "max: " << m << endl;    // 输出 3.14
    return 0;
}
```

---

## 6. 创意绘图与多媒体音效 API (Retina Canvas / Turtle / Layers / Music)

算心CPP 提供现代化的多媒体创意编程能力：由创意包（`packages/creative/crate`）以 Rust 扩展的形式注入核心解释器的扩展接口，将 **小学低段少儿的海龟几何探究**、**中高年级算法动态可视化** 与 **多声部音效旋律创作** 深度融合；核心包本身保持纯 C++ 解释器，不含任何创意指令。底层采用全新纯自研的超清画布与 Web Audio 引擎，提供统一、精炼、富有表达力的 55 条核心指令集。

---

### 6.1 超高清渲染架构：Retina 超采样 Canvas 2D 与离屏多图层缓存

引擎彻底告别传统的双内核分立模式，采用统一的 **Retina 高清超采样 Canvas 2D + 独立离屏多图层缓存** 架构（`StageRenderer.tsx`）：

| 核心特性 | 架构实现与技术优势 |
| :--- | :--- |
| **Retina 动态超采样** | 自动根据设备的物理像素比（`window.devicePixelRatio`，最高 3×）缩放物理像素缓冲区，并通过 CSS 映射为逻辑尺寸。在 4K 屏、苹果高分屏及现代智能手机上，线条边缘如丝般顺滑，**彻底解决模糊虚焦与栅格锯齿**。 |
| **独立离屏图层缓存** | 每个图层（Layer）在内存中拥有独立的 `OffscreenCanvas` 渲染上下文。调用 `clear(id)` 时仅清空指定层的像素位图，背景星空或静态坐标网格**零开销保留**，合成渲染帧率稳固 60 FPS。 |
| **移动端触摸与内存自适应** | 采用 Pointer Events 统一处理鼠标手势与多点触控，配置 `touch-action: none` 防止拖拽时页面意外滚动；针对移动端 GPU 显存智能限制最大物理分辨率，长时间运行不爆内存、不卡顿。 |
| **画布缩放与 Fit 自适应** | 支持 1:1 点对点无损显示与一键全屏居中适应（Fit 模式）。自适应计算内置 48px 安全边距与迟滞吸附区间（0.95~1.05 自动吸附为 100%），彻底杜绝浏览器滚动条死锁抖动。 |

---

### 6.2 画布与多图层指令 (Canvas & Layers)

| 指令签名 | 参数说明 | 功能与行为 | 代码示例 |
| :--- | :--- | :--- | :--- |
| `canvas(w, h)` | `w`: 宽度（像素）<br>`h`: 高度（像素） | 创建或重设绘图画布逻辑尺寸（默认 600×400） | `canvas(800, 600);` |
| `bg(color)` | 颜色字符串或 RGB 数值 | 设置画布底色（支持 16 进制、颜色英文名或三原色数值） | `bg("#0f172a");`<br>`bg("black");`<br>`bg(240, 240, 240);` |
| `coord([mode])`<br>`coord(ox, oy, [y_up])` | `mode`: `CENTER`(0) 或 `SCREEN`(1)<br>`ox, oy`: 原点像素偏移<br>`y_up`: 1 为向上，0 为向下 | 设置逻辑坐标系：<br>• 无参或 `coord(CENTER)`：中心原点 `(0, 0)`，Y 轴向上（数学笛卡尔坐标系）<br>• `coord(SCREEN)`：左上角原点 `(0, 0)`，Y 轴向下（屏幕坐标系）<br>• `coord(ox, oy)`：自定义原点位置 | `coord();` (恢复中心原点)<br>`coord(SCREEN);`<br>`coord(100, 200, 1);` |
| `layer(id, [z])` | `id`: 图层编号（>=1）<br>`z`: 可选层叠深浅度 Z-Index | 切换当前绘图图层（后续所有图元与清屏操作均作用于该图层） | `layer(1);` (背景层)<br>`layer(2, 20);` (动画层) |
| `clear([id])` | `id`: 可选图层编号 | 清空画布内容：<br>• **无参数 `clear()`**：清空所有图层的绘图内容（彻底重绘）<br>• **有参数 `clear(id)`**：仅清空编号为 `id` 的特定图层（保护背景与其他图层完好无损） | `clear();` (清空全部)<br>`clear(2);` (仅清空第 2 图层) |

---

### 6.3 样式与画笔设置 (Styles & Stroke/Fill)

图形样式采用状态机模式，后续绘制的几何图形或海龟轨迹均沿用当前生效的样式：

| 指令签名 | 参数说明 | 功能与行为 | 代码示例 |
| :--- | :--- | :--- | :--- |
| `color(stroke, [fill])` | 描边色，可选填充色 | 一步同时设置边框线条颜色与内部填充颜色 | `color("cyan", "navy");`<br>`color("#ff0055");` |
| `stroke(color)` | 颜色字符串或 RGB 数值 | 设置线条边框描边颜色 | `stroke("gold");`<br>`stroke(255, 128, 0);` |
| `noStroke()` | 无参数 | 关闭线条描边（配合 `fill` 绘制纯色色块或无边框圆点） | `noStroke();` |
| `fill(color)` | 颜色字符串或 RGB 数值 | 设置封闭图形内部填充颜色 | `fill("#3b82f6");`<br>`fill("yellow");` |
| `noFill()` | 无参数 | 关闭内部填充（仅保留空心线条轮廓） | `noFill();` |
| `width(w)` | `w`: 描边宽度（像素） | 设置线条边框粗细 | `width(3);` |

> [!TIP]
> **颜色表达格式**：全面支持十六进制字符串（如 `"#38bdf8"`、`"#ff0055"`）、标准 CSS 颜色英文名（`"red"`, `"green"`, `"blue"`, `"gold"`, `"purple"`, `"pink"`, `"orange"`, `"cyan"`, `"black"`, `"white"` 等）以及整型 RGB 三元组（`stroke(255, 215, 0)`）。

---

### 6.4 2D 几何图形图元 (Geometry Primitives)

几何图元基于当前设定的坐标系和样式立即渲染：

| 指令签名 | 参数说明 | 图形类型与几何语义 | 代码示例 |
| :--- | :--- | :--- | :--- |
| `dot(x, y, [r])` | `x, y`: 坐标<br>`r`: 半径（默认 3） | 绘制实心圆点（快速绘制离散点阵、粒子或坐标点） | `dot(0, 0);`<br>`dot(50, 80, 5);` |
| `line(x1, y1, x2, y2)` | 起点与终点坐标 | 绘制从 `(x1, y1)` 到 `(x2, y2)` 的直角线段 | `line(-100, 0, 100, 0);` |
| `rect(x, y, w, h)` | `x, y`: 左上角坐标<br>`w, h`: 宽度与高度 | 绘制矩形（支持圆角与填充/边框联动） | `rect(-50, -30, 100, 60);` |
| `circle(x, y, r)` | `x, y`: 圆心坐标<br>`r`: 半径 | 绘制以 `(x, y)` 为圆心、半径为 `r` 的正圆 | `circle(0, 0, 80);` |
| `ellipse(x, y, rx, ry)` | `x, y`: 中心坐标<br>`rx, ry`: X/Y 轴半长/短轴 | 绘制椭圆 | `ellipse(0, 0, 100, 50);` |
| `arc(x, y, r, startAngle, endAngle)` | `x, y`: 圆心<br>`r`: 半径<br>`start, end`: 起止角度（度数制） | 绘制特定起止角度区间的圆弧（逆时针展开） | `arc(0, 0, 50, 0, 180);` (半圆弧) |
| `bezier(x1, y1, cx, cy, x2, y2)` | 起点、单个控制点、终点 | 绘制**二次贝塞尔平滑曲线** | `bezier(-100, 0, 0, 100, 100, 0);` |
| `bezier(x1, y1, cx1, cy1, cx2, cy2, x2, y2)` | 起点、两个控制点、终点 | 绘制**三次贝塞尔平滑曲线**（高阶曲线、圆周率弦图、柔性飘带） | `bezier(-100, 0, -50, 80, 50, -80, 100, 0);` |
| `vertex(x, y)` | 顶点坐标 | 多边形顶点添加（与 `bf()` 和 `ef()` 配合绘制任意复杂多边形） | `vertex(0, 50); vertex(50, -50);` |
| `text(content, x, y)` | `content`: 文本内容<br>`x, y`: 基线坐标 | 在指定坐标绘制文本（支持数值、字符与字符串） | `text("Score: 100", -150, 120);` |

---

### 6.5 Turtle 海龟绘图指令集 (海龟作图法与链式调用)

引擎全面保留建构主义海龟几何作图精髓，支持**全局直接调用**与**海龟对象链式调用**（`t.fd(100).rt(90);`）：

| 完整指令 | 精简别名 (小学生首选) | 参数说明 | 几何运动与海龟行为 |
| :--- | :--- | :--- | :--- |
| `forward(d)` | `fd(d)` | `d`: 前进步长 | 沿海龟当前朝向向前行进 `d` 步（落笔状态下留下轨迹） |
| `backward(d)` | `bk(d)` | `d`: 后退步长 | 沿海龟相反朝向后退 `d` 步 |
| `left(deg)` | `lt(deg)` | `deg`: 旋转角度（度） | 逆时针向左旋转 `deg` 度 |
| `right(deg)` | `rt(deg)` | `deg`: 旋转角度（度） | 顺时针向右旋转 `deg` 度 |
| `penUp()` | `pu()` | 无参数 | 抬笔（移动时不画线，用于调整位置） |
| `penDown()` | `pd()` | 无参数 | 落笔（移动时恢复划线） |
| `goto(x, y)` | - | `x, y`: 目标坐标 | 瞬移或直线爬行至指定坐标 `(x, y)` |
| `face(deg)` | `seth(deg)` | `deg`: 绝对角度（0~360） | 设定海龟绝对方位角：`0`=向东(右)，`90`=向北(上)，`180`=向西(左)，`270`=向南(下) |
| `home()` | - | 无参数 | 海龟回归中心原点 `(0, 0)`，朝向重置为 `0` 度（向右） |
| `beginFill()` | `bf()` | 无参数 | **开启多边形轮廓记录**（后续的海龟轨迹或 `vertex` 坐标记入轮廓） |
| `endFill()` | `ef()` | 无参数 | **结束记录并完成闭合填充**（以当前填充色填充多边形） |
| `show()` | - | 无参数 | 显示小海龟指示光标 |
| `hide()` | - | 无参数 | 隐藏小海龟指示光标（作画完毕后呈现纯净艺术画面） |
| `speed(s)` | - | `s`: 速度等级（0~10） | 设置运动动画速度：`1..9` 逐渐平滑加速，`0` 或 `10` 瞬时绘制成图 |

#### 海龟链式调用代码示例：
```cpp
// 使用海龟对象 t. 完成链式旋转作画
layer(1);
color("gold", "#1e1b4b");
width(2);

t.pu().goto(0, -50).pd(); // 抬笔瞬移并落笔
t.bf();
for (int i = 0; i < 5; ++i) {
    t.fd(120).rt(144);    // 绘制五角星
}
t.ef();
t.hide();                 // 隐藏海龟
```

---

### 6.6 交互事件、状态查询与动画调度 (Timing, Queries & Events)

为了符合清晰的编程语义，所有查询函数均具备直观的 `get`（获取数值）或 `is`（判断布尔状态）前缀：

| 函数签名 | 返回类型 | 功能说明与返回值语义 | 示例用法 |
| :--- | :--- | :--- | :--- |
| `delay(ms)` | `void` | 毫秒级延时等待，挂起虚拟机并触发前端平滑刷新动画帧 | `delay(20);` |
| `wait(sec)` | `void` | 秒级延时等待（支持浮点小数秒），小学生易懂好记 | `wait(0.5);` (暂停半秒)<br>`wait(2);` (暂停2秒) |
| `frame(fps)` | `void` | 设定动画主循环帧率上限（1~60 FPS） | `frame(30);` |
| `getX()` | `double` | 获取海龟当前所在的逻辑 X 坐标 | `double cur_x = getX();` |
| `getY()` | `double` | 获取海龟当前所在的逻辑 Y 坐标 | `double cur_y = getY();` |
| `getFace()` | `double` | 获取海龟当前朝向角度（0.0 ~ 360.0°） | `double angle = getFace();` |
| `getTime()` | `long long`| 获取程序从启动执行至今的运行毫秒数 | `long long t = getTime();` |
| `getMX()` / `getMouseX()` | `int` | 获取鼠标当前在画布中的逻辑 X 坐标 | `int mx = getMX();` |
| `getMY()` / `getMouseY()` | `int` | 获取鼠标当前在画布中的逻辑 Y 坐标 | `int my = getMY();` |
| `isPress()` / `isMouseDown()` | `bool` | 判断当前鼠标左键或触屏手指是否正处于按下状态（1=按下，0=松开） | `if (isPress()) { dot(getMX(), getMY(), 5); }` |
| `isClick()` | `bool` | 判断当前帧是否产生了一次瞬间的鼠标点击事件 | `if (isClick()) { ... }` |
| `isKey(name)` | `bool` | 判断指定名称的键盘按键当前是否被按下（如 `"ArrowUp"`, `"w"`, `"Space"`） | `if (isKey("ArrowUp")) { fd(5); }` |
| `getKey()` | `string` | 获取最后一次按下的键盘按键名称字符串（无按键时返回空字符串 `""`） | `string k = getKey();` |

---

### 6.7 音乐与音效系统 API (music. / mu. 命名空间)

算心CPP 创新性地引入了纯前端合成的 Web Audio 音乐与音效子系统，无需外挂任何庞大的音频 MP3 资源，通过 `music.`（标准）或 `mu.`（短别名）命名空间直接调用：

| 指令签名 | 参数说明 | 音乐控制与声音功能 | 示例代码 |
| :--- | :--- | :--- | :--- |
| `music.tempo(bpm)`<br>`mu.tempo(bpm)` | `bpm`: 每分钟节拍数（如 60~240） | 设置音乐演奏节拍速度（默认 120 BPM） | `music.tempo(140);`<br>`mu.tempo(90);` |
| `music.tone(name)`<br>`mu.tone(name)` | `name`: 音色名称字符串 | 设置乐器音色：<br>• `"piano"`：三角钢琴（柔和敲击泛音衰减）<br>• `"guzheng"`：古筝（清脆国风滑音）<br>• `"bell"`：编钟八音盒（清澈长鸣回荡）<br>• `"chip"`：8-bit 经典像素游戏机（方波复古）<br>• `"sine"`：纯净正弦波 | `music.tone("piano");`<br>`mu.tone("guzheng");`<br>`mu.tone("chip");` |
| `music.vol(level)`<br>`mu.vol(level)` | `level`: 音量数值（0~100） | 设置全局音乐与音效音量百分比（默认 80） | `music.vol(50);`<br>`mu.vol(100);` |
| `music.stop()`<br>`mu.stop()` | 无参数 | 立即中断并停止当前所有发声与音效 | `music.stop();` |
| `music.sfx(name)`<br>`mu.sfx(name)` | `name`: 音效名称字符串 | 立即触发播放预设趣味游戏音效：<br>• `"pop"`：气泡破裂声<br>• `"coin"`：马里奥金币叮当声<br>• `"hit"`：打击碰撞受击声<br>• `"win"`：通关胜利音效<br>• `"fail"`：失败低沉音效 | `music.sfx("coin");`<br>`mu.sfx("win");`<br>`mu.sfx("pop");` |
| `music.beep(pitch, [duration])`<br>`mu.beep(pitch, [duration])` | `pitch`: 音高字符串或赫兹数值<br>`duration`: 持续时间（毫秒，默认 200ms） | 基础蜂鸣器发声（音高支持如 `"C4"`、`"A4"` 或数值如 `440`） | `music.beep("A4", 500);`<br>`mu.beep(880, 200);` |
| `music.note(pitch, [beats])`<br>`mu.note(pitch, [beats])` | `pitch`: 音符音高<br>`beats`: 节拍长度（拍数，默认 1.0） | 演奏特定音符指定节拍，并自动等待对应音长（受 `tempo` 控制） | `music.note("C4", 1);`<br>`mu.note("E4", 0.5);` |
| `music.rest([beats])`<br>`mu.rest([beats])` | `beats`: 休止拍数（默认 1.0） | 休止符（静音等待指定拍数） | `music.rest(0.5);` |
| `music.chord(p1, p2, [p3], [beats])`<br>`mu.chord(...)` | `p1, p2, p3`: 音高名称<br>`beats`: 节拍长度 | 多音齐奏和弦（如大三和弦 C-E-G 同步发声） | `music.chord("C4", "E4", "G4", 2);` |
| `music.play(melody)`<br>`mu.play(melody)` | `melody`: 旋律简谱字符串 | 连续解析并演奏简谱旋律字符串（格式：`音高:拍数`，以空格分隔） | `music.play("C4:1 D4:1 E4:1 C4:1");` |
| `music.load(path, id)`<br>`mu.load(path, id)` | `path`: 本地文件名/相对路径/URL<br>`id`: 自定义素材名 | 加载音频文件并起名（等加载完才继续往下执行）。支持 MP3、AAC、OGG、WAV、PCM、MIDI；**不支持 WMA**（请先转成 MP3/OGG/WAV） | `music.load("bgm.mp3", "bgm");` |
| `music.play(id, [loop])`<br>`mu.play(id, [loop])` | `id`: 已加载的素材名<br>`loop`: 1=循环（默认 0） | 播放已加载的音频；若 `id` 不是已加载素材，则按旋律字符串处理 | `music.play("bgm", 1);` |
| `music.pause([id])`<br>`mu.pause([id])` | `id`: 可省略 | 暂停指定音频（省略则全部） | `music.pause("bgm");` |
| `music.stop([id])`<br>`mu.stop([id])` | `id`: 可省略 | 停止指定音频（省略则停止全部） | `music.stop("bgm");` |

#### 音乐与交互综合示例：
```cpp
// 弹球打砖块即时音效与背景旋律示例
music.tone("chip");
music.tempo(130);

// 产生碰撞时播放音效
if (isPress()) {
    music.sfx("pop");
}

// 演奏经典两只老虎动机
music.play("C4:1 D4:1 E4:1 C4:1");
```

---

### 6.8 图片加载与贴图绘制 (image. / img. 命名空间)

| 指令签名 | 参数说明 | 功能 | 示例 |
| :--- | :--- | :--- | :--- |
| `image.load(path, id)`<br>`img.load(path, id)` | `path`: 文件名/相对路径/URL<br>`id`: 自定义素材名 | 加载图片并起名（等加载完才继续）。支持 JPG、PNG、WebP、GIF、SVG | `img.load("cat.png", "cat");` |
| `image.draw(id, x, y, [w], [h], [angle])`<br>`img.draw(...)` | `x, y`: 位置（笔直坐标系下为图片中心，屏幕坐标系下为左上角）<br>`w, h`: 缩放后宽高，可省略<br>`angle`: 旋转角度 | 把图片画到当前图层 | `img.draw("cat", 0, 0, 100, 100, 30);` |
| `image.getW(id)` / `img.getW(id)` | `id` | 返回图片原始宽度 | `int w = img.getW("cat");` |
| `image.getH(id)` / `img.getH(id)` | `id` | 返回图片原始高度 | `int h = img.getH("cat");` |

**素材来源**：网页端点工具栏「素材」按钮打开素材库，上传本地文件后，直接用文件名加载（如 `"bgm.mp3"`）；点素材卡片的复制按钮可得到加载代码。也可直接写 `https://` 地址（对方服务器需允许跨域）。

---

## 7. 编译指令与递归安全熔断保护

为了防止初学算法的学生不小心写出死循环或缺失递归基（Base Case）造成浏览器无响应，WebCPP 提供了双重递归深度防护机制：

### 7.1 代码宏定义指令
```cpp
// 在源码任意顶层声明中加入此宏即可自定义最大允许的递归层数
#define MAX_RECURSION_DEPTH 200

void infinite(int n) {
    infinite(n + 1); // 没有终止条件
}

int main() {
    infinite(1);
    return 0;
}
```

### 7.2 熔断行为
当调用栈层数达到指定阈值时，引擎立即阻断继续执行，并输出精准报错信息，保护页面依然流畅可交互：
```
main.cpp:4:5: error: 运行时错误：递归调用深度超限（已达到上限 200 层）！请检查递归终止条件 (Base Case) 是否缺失。
  4 |     infinite(n + 1);
          ^~~~~~~~
```

---

## 8. 运行时错误诊断与排错指南 (FAQ)

WebCPP 内置了全自动安全拦截机制，当代码出现逻辑错误时会输出具体原因及行列号：

| 错误信息关键字 | 触发原因 | 排查建议 |
| :--- | :--- | :--- |
| `空指针解引用 (nullptr dereference)` | 试图访问或修改指向 `0` 的指针 | 检查指针变量是否正确使用 `&var` 初始化 |
| `数组/内存越界访问` | 访问下标 `< 0` 或 `>= 数组定义长度` | 检查循环边界是否写成了 `i <= n`（正确通常为 `i < n`） |
| `字符串下标越界` | `s[i]` 的 `i >= s.length()` | 访问字符前检查 `i < s.size()` |
| `运行时错误：除数为 0` | 整数或浮点运算的分母为零 | 检查除数表达式，增加 `if (b != 0)` 边界保护 |
| `运行时错误：模数为 0` | `% 0` 取模除数为零 | 检查取模分母 |
| `递归调用深度超限` | 递归函数缺少终止条件（死递归）或深度过大 | 检查递归 Base Case，或适当增大 `#define MAX_RECURSION_DEPTH` |
| `未定义的函数 'xxx'` | 拼写错误或调用了未支持的高阶库函数 | 核对函数名拼写，或参考本手册改写为支持的基础算法 |

---

## 9. 开箱即用代码范例与信奥真题模板

### 范例 1：斐波那契数列与基础递归
```cpp
// 斐波那契数列计算
int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

int main() {
    int n = 10;
    printf("Fibonacci sequence from 1 to %d:\n", n);
    for (int i = 1; i <= n; ++i) {
        printf("fib(%d) = %d\n", i, fib(i));
    }
    return 0;
}
```

### 范例 2：printf / scanf 格式化与引用传递 swap
```cpp
// 引用传参实现数值交换
void swap(int &a, int &b) {
    int temp = a;
    a = b;
    b = temp;
}

int main() {
    int x = 12, y = 99;
    printf("Before swap: x=%d, y=%d\n", x, y);
    swap(x, y);
    printf("After swap:  x=%d, y=%d\n", x, y);

    double pi = 3.1415926;
    printf("Formatted float (2 decimals): [%.2f]\n", pi);
    printf("Formatted id (4 digits zero-padded): [%04d]\n", x);
    return 0;
}
```

### 范例 3：std::string 综合操作（查找/截取/替换/原地字符修改）
```cpp
int main() {
    string s = "Hello, WebCPP World!";
    printf("原字符串: %s, 长度=%d\n", s, s.length());

    // 下标原地修改
    s[0] = 'h';
    printf("修改首字母后: %s\n", s);

    // 查找子串与 npos 判断
    int pos = s.find("WebCPP");
    if (pos != string::npos) {
        printf("'WebCPP' 找到于索引: %d\n", pos);
        string sub = s.substr(pos, 6);
        printf("截取子串: %s\n", sub);
    }

    // 字符串替换
    s.replace(pos, 6, "Open-Source");
    printf("替换后结果: %s\n", s);

    // 字符串追加与单字符 push_back
    s.append(" Have a nice day");
    s.push_back('!');
    printf("最终追加结果: %s\n", s);

    return 0;
}
```

### 范例 4：std::sort 数组升序与自定义比较器降序
```cpp
bool cmpDesc(int a, int b) {
    return a > b; // 降序规则
}

int main() {
    int arr[7] = {38, 27, 43, 3, 9, 82, 10};

    // 默认升序
    sort(arr, arr + 7);
    printf("升序排列: ");
    for (int i = 0; i < 7; ++i) {
        printf("%d ", arr[i]);
    }
    printf("\n");

    // 自定义比较函数降序
    sort(arr, arr + 7, cmpDesc);
    printf("降序排列: ");
    for (int i = 0; i < 7; ++i) {
        printf("%d ", arr[i]);
    }
    printf("\n");

    return 0;
}
```

### 范例 5：结构体多关键字自定义排序 (成绩与学号)
```cpp
struct Student {
    int id;
    int score;
};

// 成绩从高到低排序，成绩相同时学号小的优先
bool cmpStudent(Student a, Student b) {
    if (a.score != b.score) {
        return a.score > b.score;
    }
    return a.id < b.id;
}

int main() {
    Student stus[4];
    stus[0].id = 101; stus[0].score = 92;
    stus[1].id = 102; stus[1].score = 88;
    stus[2].id = 103; stus[2].score = 92; // 与 101 同分
    stus[3].id = 104; stus[3].score = 98;

    sort(stus, stus + 4, cmpStudent);

    printf("学生排榜:\n");
    for (int i = 0; i < 4; ++i) {
        printf("第 %d 名 -> 学号: %d, 成绩: %d\n", i + 1, stus[i].id, stus[i].score);
    }
    return 0;
}
```

### 范例 6：rand() 随机数生成与数组洗牌 (Fisher-Yates)
```cpp
int main() {
    srand(2026); // 保证每次运行结果确定可复现

    int a[8];
    printf("生成 8 个随机数并展示:\n");
    for (int i = 0; i < 8; ++i) {
        a[i] = rand() % 100;
        printf("%d ", a[i]);
    }
    printf("\n");

    // Fisher-Yates 洗牌算法
    for (int i = 7; i > 0; --i) {
        int target = rand() % (i + 1);
        swap(a[i], a[target]);
    }

    printf("打乱后数组:\n");
    for (int i = 0; i < 8; ++i) {
        printf("%d ", a[i]);
    }
    printf("\n");

    return 0;
}
```

### 范例 7：经典二分查找算法 (Binary Search)
```cpp
// 在升序有序数组中查找目标值 target，返回对应下标，未找到返回 -1
int binarySearch(int a[], int n, int target) {
    int left = 0, right = n - 1;
    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (a[mid] == target) {
            return mid;
        } else if (a[mid] < target) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }
    return -1;
}

int main() {
    int a[8] = {3, 7, 12, 19, 25, 33, 48, 56};
    int target = 25;
    int idx = binarySearch(a, 8, target);
    printf("查找目标 %d: 结果下标为 %d\n", target, idx);

    target = 100;
    idx = binarySearch(a, 8, target);
    printf("查找目标 %d: 结果下标为 %d\n", target, idx);
    return 0;
}
```

### 范例 8：回溯算法与 DFS 深度优先搜索 (全排列)
```cpp
int n = 3;
int path[10];
bool used[10];

void dfs(int u) {
    if (u == n) {
        // 输出当前排列
        for (int i = 0; i < n; ++i) {
            printf("%d ", path[i]);
        }
        printf("\n");
        return;
    }

    for (int i = 1; i <= n; ++i) {
        if (!used[i]) {
            path[u] = i;
            used[i] = true;
            dfs(u + 1);     // 递归深入
            used[i] = false; // 回溯现场还原
        }
    }
}

int main() {
    printf("1 到 %d 的全排列:\n", n);
    for (int i = 1; i <= n; ++i) used[i] = false;
    dfs(0);
    return 0;
}
```

### 范例 9：队列模拟与 BFS 迷宫最短路问题
```cpp
// 0 代表空地，1 代表障碍物
int maze[5][5] = {
    {0, 1, 0, 0, 0},
    {0, 1, 0, 1, 0},
    {0, 0, 0, 0, 0},
    {0, 1, 1, 1, 0},
    {0, 0, 0, 1, 0}
};

int dist[5][5];
int qx[30], qy[30];
int head = 0, tail = 0;

int dx[4] = {-1, 1, 0, 0};
int dy[4] = {0, 0, -1, 1};

int main() {
    for (int i = 0; i < 5; ++i)
        for (int j = 0; j < 5; ++j)
            dist[i][j] = -1;

    // 起点 (0, 0) 入队
    qx[tail] = 0;
    qy[tail] = 0;
    tail++;
    dist[0][0] = 0;

    while (head < tail) {
        int cx = qx[head];
        int cy = qy[head];
        head++;

        if (cx == 4 && cy == 4) break;

        for (int i = 0; i < 4; ++i) {
            int nx = cx + dx[i];
            int ny = cy + dy[i];

            if (nx >= 0 && nx < 5 && ny >= 0 && ny < 5) {
                if (maze[nx][ny] == 0 && dist[nx][ny] == -1) {
                    dist[nx][ny] = dist[cx][cy] + 1;
                    qx[tail] = nx;
                    qy[tail] = ny;
                    tail++;
                }
            }
        }
    }

    printf("从 (0,0) 到 (4,4) 的最短步数为: %d\n", dist[4][4]);
    return 0;
}
```

### 范例 10：0/1 背包动态规划 (01 Knapsack DP)
```cpp
int main() {
    int n = 4, capacity = 8;
    int weight[4] = {2, 3, 4, 5};
    int value[4] = {3, 4, 5, 6};

    int dp[20];
    for (int j = 0; j <= capacity; ++j) dp[j] = 0;

    // 滚动数组一维 DP
    for (int i = 0; i < n; ++i) {
        for (int j = capacity; j >= weight[i]; --j) {
            int pick = dp[j - weight[i]] + value[i];
            if (pick > dp[j]) {
                dp[j] = pick;
            }
        }
    }

    printf("背包容量为 %d 时的最大总价值: %d\n", capacity, dp[capacity]);
    return 0;
}
```

### 范例 11：汉诺塔递归算法分步动画演示 (Canvas + delay)
```cpp
#define MAX_RECURSION_DEPTH 1000

int towerA[10], towerB[10], towerC[10];
int topA = 0, topB = 0, topC = 0;
int diskCount = 3;
int step = 0;

void drawScene() {
    background(15, 23, 42); // 深色背景
    
    fill(255, 255, 255);
    text("汉诺塔递归可视化 (CSP-J 经典题型)", 30, 35);

    // 绘制底座与立柱
    stroke(100, 116, 139);
    strokeWeight(4);
    line(60, 300, 540, 300);
    line(160, 120, 160, 300);
    line(300, 120, 300, 300);
    line(440, 120, 440, 300);

    // 绘制圆盘
    for (int i = 0; i < topA; ++i) {
        int w = towerA[i] * 36 + 20;
        fill(251, 191, 36);
        rect(160 - w / 2, 280 - i * 24, w, 20);
    }
    for (int i = 0; i < topB; ++i) {
        int w = towerB[i] * 36 + 20;
        fill(56, 189, 248);
        rect(300 - w / 2, 280 - i * 24, w, 20);
    }
    for (int i = 0; i < topC; ++i) {
        int w = towerC[i] * 36 + 20;
        fill(244, 63, 94);
        rect(440 - w / 2, 280 - i * 24, w, 20);
    }
}

void moveDisk(char from, char to) {
    int disk = 0;
    if (from == 'A') disk = towerA[--topA];
    else if (from == 'B') disk = towerB[--topB];
    else if (from == 'C') disk = towerC[--topC];

    if (to == 'A') towerA[topA++] = disk;
    else if (to == 'B') towerB[topB++] = disk;
    else if (to == 'C') towerC[topC++] = disk;

    step = step + 1;
    printf("第 %d 步: 将 %d 号盘由 %c 柱移至 %c 柱\n", step, disk, from, to);
    drawScene();
    delay(400); // 延时 400ms 产生动画视觉
}

void hanoi(int n, char from, char aux, char to) {
    if (n == 1) {
        moveDisk(from, to);
        return;
    }
    hanoi(n - 1, from, to, aux);
    moveDisk(from, to);
    hanoi(n - 1, aux, from, to);
}

int main() {
    createCanvas(600, 360);
    topA = diskCount;
    for (int i = 0; i < diskCount; ++i) {
        towerA[i] = diskCount - i;
    }
    drawScene();
    delay(500);

    hanoi(diskCount, 'A', 'B', 'C');
    printf("=== 汉诺塔全部搬迁完毕！===\n");
    return 0;
}
```

### 范例 12：冒泡排序比较与交换动态可视化
```cpp
int n = 8;
int a[8] = {45, 12, 85, 32, 89, 39, 69, 26};

void drawBars(int c1, int c2) {
    background(15, 23, 42);
    fill(255, 255, 255);
    text("冒泡排序每步比较与交换实时高亮", 20, 30);

    for (int i = 0; i < n; ++i) {
        int x = 50 + i * 65;
        int h = a[i] * 2 + 20;
        int y = 320 - h;

        if (i == c1 || i == c2) {
            fill(239, 68, 68); // 正在比较的柱子红色高亮
        } else {
            fill(59, 130, 246); // 其余柱子蓝色
        }
        rect(x, y, 45, h);
        fill(255, 255, 255);
        text(a[i], x + 12, 345);
    }
}

int main() {
    createCanvas(600, 370);
    drawBars(-1, -1);
    delay(400);

    for (int i = 0; i < n - 1; ++i) {
        for (int j = 0; j < n - 1 - i; ++j) {
            drawBars(j, j + 1);
            delay(150);

            if (a[j] > a[j + 1]) {
                swap(a[j], a[j + 1]);
                drawBars(j, j + 1);
                delay(150);
            }
        }
    }

    drawBars(-1, -1);
    printf("冒泡排序完成！\n");
    return 0;
}
```

### 范例 13：椭圆双焦点光线反射与回波仿真动画 (物理光学 / 多维数组 / 三角函数)
```cpp
// 几何光学物理仿真：演示从椭圆一焦点发出的光线经椭圆壁反射后，100% 精确汇聚于另一焦点
// 综合展示: 二维状态数组 double ps[45][8]、sin/cos/sqrt/PI 三角函数、ellipse/noStroke 绘图与 delay 动画

const int n = 45;
double ps[45][8]; // 粒子状态表: [0]弧度, [1]sin, [2]cos, [3]x, [4]y, [5]已反射标记, [6]保留, [7]已到达标记
int finisheds = 0;
int sd = 1;

double a = 280.0; // 椭圆半长轴
double b = 210.0; // 椭圆半短轴
double c;         // 椭圆半焦距 c = sqrt(a^2 - b^2)

int cx = 380;     // 画布中心 X
int cy = 280;     // 画布中心 Y

int cl = 4;       // 当前发射源颜色 (4:天蓝, 1:玫瑰红)
int cr = 1;       // 当前汇聚目标颜色

void compute(int i) {
    // 将 360 度圆周均匀划分为 n 等份，计算初速度发射矢量
    double theta = i * 2.0 * PI / n;
    ps[i][0] = theta;
    ps[i][1] = sin(theta);
    ps[i][2] = cos(theta);
    ps[i][3] = 0.0 - c;    // 初始位于左焦点 (-c, 0)
    ps[i][4] = 0.0;
    ps[i][5] = 0.0;        // 尚未撞击椭圆壁
    ps[i][6] = 0.0;
    ps[i][7] = 0.0;        // 尚未到达目标
}

void compute2(int i) {
    // 几何光学核心：椭圆镜面反射线必然精准指向对侧焦点 (c, 0)
    double x1 = ps[i][3];
    double y1 = ps[i][4];
    double dist = sqrt((x1 - c) * (x1 - c) + y1 * y1);
    if (dist < 1.0) dist = 1.0;

    ps[i][1] = (0.0 - y1) / dist; // 指向对侧焦点的 Y 轴单位分量
    ps[i][2] = (c - x1) / dist;   // 指向对侧焦点的 X 轴单位分量
    ps[i][5] = 1.0;               // 标记已完成反射
}

void drawScene() {
    background(15, 23, 42); // 深色科技感背景
    
    // 标题与物理原理说明
    fill(255, 255, 255);
    text("椭圆双焦点光线反射与回波动画 (CSP-J / 几何物理仿真)", 25, 30);
    fill(148, 163, 184);
    text("定理: 从椭圆一焦点发出的所有光线经内壁反射，必全部精准汇聚于对侧焦点", 25, 55);

    // 绘制坐标基准辅助线
    stroke(30, 41, 59);
    strokeWeight(1);
    line(cx - (int)a - 40, cy, cx + (int)a + 40, cy);
    line(cx, cy - (int)b - 30, cx, cy + (int)b + 30);

    // 绘制椭圆内壁反射轨道
    noFill();
    stroke(71, 85, 105);
    strokeWeight(3);
    ellipse(cx, cy, (int)a, (int)b);

    // 绘制左右双焦点标靶环
    noFill();
    stroke(244, 63, 94); // 红焦点环
    strokeWeight(2);
    circle(cx + (int)c, cy, 7);
    stroke(56, 189, 248); // 蓝焦点环
    circle(cx - (int)c, cy, 7);
}

void run(int i) {
    double spd = (sd / 113.0 + 1.0) * 3.5;
    double dx = spd * ps[i][2];
    double dy = spd * ps[i][1];

    // 擦除上一帧粒子位置
    fill(15, 23, 42);
    noStroke();
    circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 3);

    // 更新位移
    ps[i][3] = ps[i][3] + dx;
    ps[i][4] = ps[i][4] + dy;

    // 绘制当前新位置粒子
    if (cl == 4) {
        fill(56, 189, 248); // 天蓝
    } else {
        fill(244, 63, 94);  // 玫瑰红
    }
    noStroke();
    circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 3);
}

int check(int i) {
    if (ps[i][5] != 0.0) return 0; // 已反射过的粒子跳过检测
    
    double xx = (ps[i][3] * ps[i][3]) / (a * a) + (ps[i][4] * ps[i][4]) / (b * b);
    if (xx >= 0.96 || abs(xx - 1.0) < 0.04) {
        return 1;
    }
    return 0;
}

int check2(int i) {
    // 已反射且未到达终点，判定是否靠近目标焦点 (c, 0)
    if (ps[i][5] != 0.0 && ps[i][7] == 0.0) {
        if (abs(ps[i][4]) <= 7.0 && abs(ps[i][3] - c) <= 7.0) {
            // 擦除到达终点的粒子
            fill(15, 23, 42);
            noStroke();
            circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 3);

            ps[i][7] = 1.0;
            if (finisheds < n) {
                finisheds = finisheds + 1;
            }
            return 1;
        }
    }
    return 0;
}

int main() {
    createCanvas(760, 560);
    c = sqrt(a * a - b * b); // 焦距计算 c ≈ 185.2

    drawScene();
    printf("=== 椭圆双焦点光线反射仿真启动 ===\n");
    printf("椭圆参数: a = %.1f, b = %.1f, 焦距 c = %.1f\n", a, b, c);
    printf("光线发射总数: %d 条\n", n);
    delay(600);

    // 发射 45 条射线并执行粒子往复动画
    for (int loop = 0; loop < 2; ++loop) {
        drawScene();

        for (int i = 0; i < n; ++i) {
            compute(i);
        }
        finisheds = 0;
        sd = 1;

        while (finisheds < n) {
            sd = sd + 1;
            for (int i = 0; i < n; ++i) {
                if (check2(i) == 1) continue;
                run(i);
                if (check(i) == 1) compute2(i);
            }
            delay(10); // 帧率刷新间隔
        }

        printf("光线已汇聚至目标焦点！\n");
        delay(800);
        c = 0.0 - c; // 对调双极焦点反向回波
        int tmp = cl; cl = cr; cr = tmp;
    }

    printf("仿真演示完成！\n");
    return 0;
}
```

### 范例 14：圆周率千位数字之美 —— 极坐标三次贝塞尔弦图可视化 (Pi Chord Diagram)
- **信奥与教学考点**：字符串字符流遍历、计数桶频率统计、极坐标转换（`cos`/`sin`/`PI`）、三次贝塞尔曲线硬件加速指令 `bezier()`、平滑动画延时调度。
- **背景灵感**：源自科学艺术家 Cristian Ilies Vasile 与 Martin Krzywinski 的经典数学数据艺术作品。圆周分为 10 个数字扇区 (0~9)，在连续出现的相邻数字间织就贝塞尔弦网。

```cpp
// ========================================================
// 圆周率数字之美：弦图可视化 (Pi Chord Diagram)
// 灵感源自 Cristian Ilies Vasile & Martin Krzywinski 经典科学艺术作品
// 使用 WebCPP 原生硬件加速的三次贝塞尔曲线指令 bezier()
// 展示圆周率前 1000 位数字在 10 个扇区之间的转换轨迹与贝塞尔弦网
// ========================================================

// 10 种代表色 (0:绯红, 1:橙红, 2:暖橙, 3:金黄, 4:淡黄, 5:橄榄绿, 6:青绿, 7:蓝绿, 8:板岩蓝, 9:深海蓝)
int digitR[10] = {226, 235, 243, 233, 240, 144,  75,  53,  74,  42};
int digitG[10] = { 62, 107, 156, 184, 220, 185, 175, 155, 125, 120};
int digitB[10] = { 87,  52,  60,  75, 115, 115, 145, 160, 160, 175};

// 绘制单条平滑三次贝塞尔弦线 (使用引擎原生硬件加速的 bezier 指令)
void drawChord(double x1, double y1, double rad1,
               double x2, double y2, double rad2,
               double cx, double cy, double rc,
               int r, int g, int b) {
    stroke(r, g, b);
    double c1x = cx + rc * cos(rad1);
    double c1y = cy - rc * sin(rad1);
    double c2x = cx + rc * cos(rad2);
    double c2y = cy - rc * sin(rad2);

    bezier((int)x1, (int)y1, (int)c1x, (int)c1y, (int)c2x, (int)c2y, (int)x2, (int)y2);
}

int main() {
    int canvasSize = 760;
    createCanvas(canvasSize, canvasSize);
    background(0, 0, 0); // 纯黑背景

    // 圆周率前 1000 位连续数字串 (以 3 开头，共 1000 位纯数字)
    string pi = "3141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647093844609550582231725359408128481117450284102701938521105559644622948954930381964428810975665933446128475648233786783165271201909145648566923460348610454326648213393607260249141273724587006606315588174881520920962829254091715364367892590360011330530548820466521384146951941511609433057270365759591953092186117381932611793105118548074462379962749567351885752724891227938183011949129833673362440656643086021394946395224737190702179860943702770539217176293176752384674818467669405132000568127145263560827785771342757789609173637178721468440901224953430146549585371050792279689258923542019956112129021960864034418159813629774771309960518707211349999998372978049951059731732816096318595024459455346908302642522308253344685035261931188171010003137838752886587533208381420617177669147303598253490428755468731159562863882353787593751957781857780532171226806613001927876611195909216420198";
    int n = pi.length();
    if (n > 1000) n = 1000;

    printf("=== 圆周率前 %d 位数字之美：弦图可视化 ===\n", n);
    printf("π = 3.1415926535897932384626433832795...\n\n");

    // 1. 统计各数字频次
    int counts[10];
    for (int d = 0; d < 10; ++d) counts[d] = 0;
    for (int i = 0; i < n; ++i) {
        int d = pi[i] - '0';
        counts[d] = counts[d] + 1;
    }

    printf("各数字出现频次统计 (体现均匀随机分布特性)：\\n");
    for (int d = 0; d < 10; ++d) {
        printf("  数字 [%d]: %3d 次\\n", d, counts[d]);
    }

    // 几何基础参数
    double cx = 380.0;
    double cy = 380.0;
    double R = 300.0;          // 外环圆弧半径
    double R_inner = 245.0;    // 径向梳齿向内过渡半径
    double gapDeg = 3.5;       // 扇区间黑色空隙
    double sectorDeg = 36.0;   // 每个数字占 36 度
    double PI = 3.141592653589793;

    // 2. 预计算每个数字在圆周上的端点坐标 (分配充足容量防止越界)
    double ox[1024]; // 外半径坐标
    double oy[1024];
    double ix[1024]; // 内半径坐标 (贝塞尔弦起点)
    double iy[1024];
    double prad[1024];
    int pdigit[1024];

    int curCount[10];
    for (int d = 0; d < 10; ++d) curCount[d] = 0;

    for (int i = 0; i < n; ++i) {
        int d = pi[i] - '0';
        int idx = curCount[d];
        curCount[d] = curCount[d] + 1;

        // 该数字在所属扇区内的角度 (逆时针排布：0在右，2在顶，7在底)
        double startDeg = d * sectorDeg + gapDeg / 2.0;
        double endDeg = (d + 1) * sectorDeg - gapDeg / 2.0;
        double frac = (idx + 0.5) / counts[d];
        double deg = startDeg + frac * (endDeg - startDeg);
        double rad = deg * PI / 180.0;

        ox[i] = cx + R * cos(rad);
        oy[i] = cy - R * sin(rad);
        ix[i] = cx + R_inner * cos(rad);
        iy[i] = cy - R_inner * sin(rad);
        prad[i] = rad;
        pdigit[i] = d;
    }

    // 3. 绘制径向梳齿线 (从外圆弧 R 到内过渡圆 R_inner)
    strokeWeight(1);
    noFill();
    for (int i = 0; i < n; ++i) {
        int d = pdigit[i];
        stroke(digitR[d], digitG[d], digitB[d]);
        line((int)ox[i], (int)oy[i], (int)ix[i], (int)iy[i]);
    }
    delay(100); // 梳齿光环呈现轻微停顿

    // 4. 绘制相继数字之间的贝塞尔曲线弦网 (平滑交织动画)
    double rc = 0.08 * R_inner;
    for (int i = 0; i < n - 1; ++i) {
        int d = pdigit[i];
        drawChord(ix[i], iy[i], prad[i],
                  ix[i + 1], iy[i + 1], prad[i + 1],
                  cx, cy, rc,
                  digitR[d], digitG[d], digitB[d]);

        // 每隔 25 条弦线微延时，呈现彩虹丝线在圆心空间流畅交错穿梭的动画
        if ((i + 1) % 25 == 0) {
            delay(25);
        }
    }
    delay(50);

    // 5. 绘制外圈 10 个数字扇区圆弧 (粗线 7px)
    strokeWeight(7);
    for (int d = 0; d < 10; ++d) {
        stroke(digitR[d], digitG[d], digitB[d]);
        double startDeg = d * sectorDeg + gapDeg / 2.0;
        double endDeg = (d + 1) * sectorDeg - gapDeg / 2.0;

        int arcSteps = 20;
        double pArcX = cx + R * cos(startDeg * PI / 180.0);
        double pArcY = cy - R * sin(startDeg * PI / 180.0);

        for (int s = 1; s <= arcSteps; ++s) {
            double deg = startDeg + (endDeg - startDeg) * ((double)s / arcSteps);
            double rad = deg * PI / 180.0;
            double curArcX = cx + R * cos(rad);
            double curArcY = cy - R * sin(rad);
            line((int)pArcX, (int)pArcY, (int)curArcX, (int)curArcY);
            pArcX = curArcX;
            pArcY = curArcY;
        }
    }

    // 6. 绘制外圈白色数字标签 0 ~ 9
    fill(255, 255, 255);
    double labelR = R + 34.0;
    for (int d = 0; d < 10; ++d) {
        double midDeg = d * sectorDeg + sectorDeg / 2.0;
        double rad = midDeg * PI / 180.0;
        int lx = (int)(cx + labelR * cos(rad)) - 4;
        int ly = (int)(cy - labelR * sin(rad)) + 6;
        text(d, lx, ly);
    }

    printf("\n🎉 圆周率前 1000 位弦图全部绘制完成！\n");
    printf("共绘制 %d 个数字扇区、%d 组梳齿与 %d 条贝塞尔弦线。\n", 10, n, n - 1);
    printf("注：第 762 位的费曼点 (连续六个 9: 999999) 汇聚在 9 号扇区形成特征闭环簇。\\n");
    return 0;
}
```

### 范例 15：海龟绘图：彩虹旋转花 (Python Turtle 风格，少儿编程首选)
- **知识点**：小学三年级几何启蒙、Logo/Python Turtle 语法（`fd`, `rt`, `pensize`, `pencolor`, `dot`）、循环步长递增与角度发散。
- **教学场景**：三年级少儿初学编程，无需任何复杂算法或数据结构，通过简洁的几条画笔指令即可绘制出极具视觉冲击力的绚烂旋转几何花朵。

```cpp
// ========================================================
// 海龟绘图：彩虹旋转花 (Python Turtle 风格)
// 面向小学 3 年级少儿编程：零门槛上手，指令简洁直接！
// 核心指令：fd(步长), rt(角度), pencolor(颜色), pensize(粗细), dot(印章)
// ========================================================

int main() {
    createCanvas(600, 480);
    background(15, 23, 42); // 优雅深色星空夜空背景

    printf("=== 🐢 小海龟彩虹旋转花开始绘制 ===\n");
    printf("体验指令: fd(前进), rt(右转), pencolor(调色), delay(动画延时)\n");

    // 初始设置：画笔粗细与海龟显示
    pensize(2);
    showturtle();

    // 7 种绚丽彩虹霓虹色
    string rainbow[7] = {
        "#f43f5e", // 玫瑰红
        "#fb923c", // 活力橙
        "#facc15", // 明亮黄
        "#4ade80", // 翠绿
        "#38bdf8", // 天蓝
        "#818cf8", // 靛蓝
        "#c084fc"  // 梦幻紫
    };

    // 循环绘制 90 步彩虹螺旋
    for (int i = 1; i <= 90; i++) {
        pencolor(rainbow[i % 7]); // 循环切换画笔颜色
        pensize(i / 25 + 1);      // 随着旋转逐渐变粗
        fd(i * 2.6);              // 每步越走越远
        rt(61);                   // 旋转 61 度，形成奇妙的发散旋转花朵

        // 适度延时产生平滑爬行与旋转动画
        if (i % 2 == 0) {
            delay(25);
        }
    }

    // 在旋转花终点盖上圆点印章
    pencolor("#ffffff");
    dot(8);

    printf("🎉 彩虹花绘制完成！海龟已到达花瓣边缘。\n");
    return 0;
}
```

### 范例 16：Photoshop 级多图层与海龟探秘 (图层分离与局部清屏)
- **知识点**：多图层管理（`addLayer`, `layer`, `setLayerZIndex`）、局部独立清屏（`clear()`）、静态背景与动态绘制层分离。
- **教学场景**：通过底层静态星空明月与顶层海龟动态作画的分层配合，演示专业图形设计中的“分层渲染”，局部擦除重绘时背景绝不闪烁。

```cpp
// ========================================================
// Photoshop 级多图层与海龟探秘
// 演示特性：
// 1. 默认图层 1 (绘画层) 与图层 2 (海龟层)
// 2. addLayer(id, zIndex): 创建自定义图层
// 3. layer(id): 自由切换绘制目标图层
// 4. clear(): 仅清空当前活跃图层，背景与海龟完好无损！
// ========================================================

void drawBackground() {
    // 切换到底层图层 1 绘制静止背景
    layer(1);
    background(10, 15, 30); // 暗夜宇宙

    // 绘制群星闪烁
    fill(255, 255, 255);
    noStroke();
    circle(80, 70, 2);
    circle(150, 110, 3);
    circle(240, 50, 2);
    circle(420, 80, 3);
    circle(520, 120, 2);
    circle(320, 90, 4);

    // 绘制一轮皎洁明月
    fill(253, 224, 71); // 月光金黄
    circle(500, 70, 35);
    fill(10, 15, 30);   // 遮罩出弯月
    circle(488, 62, 30);

    // 地平线草地
    fill(22, 101, 52);
    rect(0, 400, 600, 80);

    fill(255, 255, 255);
    text("Layer 1: 静态背景层 (星空与明月)", 20, 30);
    text("Layer 3: 动态海龟绘画层 (独立 clear() 擦除不伤背景)", 20, 55);
}

int main() {
    createCanvas(600, 480);
    showturtle();

    printf("=== 多图层绘图与局部清屏演示 ===\n");
    drawBackground();
    delay(400);

    // 新增图层 3 (z-index 设为 15，介于背景层1和海龟层2之间)
    addLayer(3, 15);
    layer(3); // 切换当前画笔至图层 3

    // 第一阶段：海龟在图层 3 绘制金黄太阳花
    printf("1. 海龟在图层 3 绘制几何多边形...\n");
    pensize(2);
    pencolor("#fbbf24"); // 金黄色

    for (int i = 0; i < 36; i++) {
        fd(60);
        rt(170);
        delay(20);
    }

    delay(800);
    printf("2. 演示 clear()：只清空图层 3，背景星月与海龟光标保持完好！\n");
    clear(); // 仅清除图层 3！背景与海龟不动
    delay(500);

    // 第二阶段：海龟在图层 3 绘制翡翠多角星
    printf("3. 海龟在图层 3 重新绘制绿色几何多角星...\n");
    pencolor("#34d399"); // 翠绿色
    pensize(3);

    for (int k = 0; k < 6; k++) {
        fd(100);
        rt(144);
        delay(60);
    }

    printf("🎉 多图层演示完毕！Photoshop 级分层渲染生效。\n");
    return 0;
}
```

---

## 10. 前端集成指南 (React / Vue 3 / 原生 JS / WebWorker)

算心CPP (SuanxinCPP) 提供了多种维度的集成接入方式，适用于不同技术栈的前端项目。

### 10.1 方案 A：直接嵌入 React 组件 `<SuanxinCPPRunner />`（推荐）
通过官方 npm 包 `@suanxin/cpp-helper` 在任何 React 18/19 页面或课程讲义中一键嵌入：

```tsx
import React from 'react';
import { SuanxinCPPRunner } from '@suanxin/cpp-helper';
import '@suanxin/cpp-helper/style.css';

export function LessonPage() {
  const code = `
    #include <bits/stdc++.h>
    using namespace std;
    int main() {
      cout << "欢迎来到算心CPP算法小课堂！" << endl;
      return 0;
    }
  `;

  return (
    <div className="p-4">
      <SuanxinCPPRunner
        initialCode={code}
        layout="split" // 'full' | 'split' | 'compact' | 'canvas-only' | 'terminal-only'
        maxRecursionDepth={500}
        mode="auto"    // 'auto' | 'csp' | 'creative'
        showToolbar={true}
        canvasWidth={600}
        canvasHeight={380}
        onOutput={(text) => console.log('运行输出:', text)}
        onError={(err) => console.error('错误:', err)}
        onFinished={(exitCode) => console.log('程序退出:', exitCode)}
      />
    </div>
  );
}
```

#### 组件 Props 属性说明
| 属性名 | 类型 | 默认值 | 描述 |
| :--- | :--- | :--- | :--- |
| `initialCode` | `string` | 汉诺塔演示 | 初始填入编辑器的 C++ 源码 |
| `defaultInput` | `string` | `""` | 预设的标准输入字符串（供 `cin`/`scanf` 读取） |
| `layout` | `string` | `'full'` | 布局模式：`full`（全功能）、`split`（左右双栏）、`compact`（紧凑）、`canvas-only`、`terminal-only` |
| `maxRecursionDepth` | `number` | `1000` | 默认最大允许递归深度 |
| `readOnly` | `boolean` | `false` | 是否只读代码编辑器（展示题解时使用） |
| `autoRun` | `boolean` | `false` | 加载完成后是否自动运行代码 |
| `mode` | `'auto' \| 'csp' \| 'creative'` | `'auto'` | 执行模式：信奥严格模式 / 创意模式 / 按头文件自动推导 |
| `showToolbar` | `boolean` | `true` | 是否显示工具栏（运行、单步、模式切换等） |
| `wasmUrl` | `string` | 空 | 一般留空：使用包内自带 wasm；仅在宿主需外挂自定义 wasm 时才传 |
| `canvasWidth` / `canvasHeight` | `number` | `600 / 380` | 画布初始分辨率（CSS 容器自适应缩放） |
| `onOutput` | `(text: string) => void` | - | 标准输出回调函数 |
| `onError` | `(err: string) => void` | - | 编译/运行时报错回调 |
| `onFinished` | `(code: number) => void` | - | 运行终止状态码回调 |

### 10.2 方案 B：在 Vue 3 / 原生 JS 中通过 Worker 协议嵌入
React 之外的宿主（Vue 3、Svelte、原生 JS）可直接使用引擎的 Worker 消息协议。Worker 源码见 `packages/core/src/worker/engine.worker.ts`：

**页面 → Worker**：`INIT`（`{ wasmUrl?, mode?, interactive? }`）、`COMPILE`（`{ source, mode?, maxDepth? }`）、`RUN`、`PAUSE`、`RESUME`、`STOP`、`STEP`、`STEP_LINE`、`INPUT`（`{ text }`）、`SET_MODE`、`SET_MAX_DEPTH`、`SET_INTERACTIVE`、`MOUSE_MOVE` / `MOUSE_DOWN` / `MOUSE_UP` / `KEY_DOWN` / `KEY_UP`

**Worker → 页面**：`READY`、`COMPILED`（`{ success, error, formattedError, effectiveMode }`）、`OUTPUT`（`{ text }`）、`DRAW_BATCH`（`{ commands }`）、`STEP_UPDATE`（`{ line, callStack, status }`）、`REQUEST_INPUT`、`DELAY`（`{ ms }`）、`FINISHED`（`{ exitCode }`）、`ERROR`（`{ error, formattedError }`）

```vue
<template>
  <div class="code-runner">
    <button @click="runCode">运行代码</button>
    <pre>{{ terminalOutput }}</pre>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';

const terminalOutput = ref('');
let worker: Worker | null = null;

onMounted(() => {
  worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'READY') {
      worker?.postMessage({ type: 'COMPILE', source: CODE, mode: 'auto', maxDepth: 1000 });
    } else if (msg.type === 'COMPILED' && msg.success) {
      worker?.postMessage({ type: 'RUN' });
    } else if (msg.type === 'OUTPUT') {
      terminalOutput.value += msg.text;
    } else if (msg.type === 'ERROR') {
      terminalOutput.value += '\n[错误] ' + msg.error;
    }
  };
  worker.postMessage({ type: 'INIT', interactive: false });
});

const CODE = 'int main() { printf("Hello from Vue 3\\n"); return 0; }';

function runCode() {
  terminalOutput.value = '';
  worker?.postMessage({ type: 'COMPILE', source: CODE, mode: 'auto', maxDepth: 1000 });
}

onUnmounted(() => worker?.terminate());
</script>
```

### 10.3 方案 C：Node.js / CI 自动化批处理 (Batch Runner)
在 Node.js 中直接加载 Wasm 胶水与产物做批量回归（注意：npm 发行版的 `@suanxin/cpp-core` 是面向浏览器的 Worker 打包产物，Node 环境请直接用仓库里的 wasm 胶水，路径按实际产物目录填写）：
```javascript
import fs from 'fs';
import initWasm, { WasmEngine } from './packages/core/src/wasm/pkg/suanxincpp_core.js';

await initWasm({
  module_or_path: fs.readFileSync('./packages/core/src/wasm/pkg/suanxincpp_core_bg.wasm'),
});
const engine = new WasmEngine(1000);

const res = engine.compile(`
  int main() {
    int a, b;
    scanf("%d %d", &a, &b);
    printf("%d\\n", a + b);
    return 0;
  }
`);

if (res.success) {
  engine.feed_input("10 20\n");
  engine.run_slice(10000);
  console.log("执行结果:", engine.get_stdout().trim()); // 30
}
```

### 10.4 方案 D：代码静态诊断与微步调试 API (Static Diagnostics & Micro-stepping)
针对题库系统、在线 OJ、作业自测系统与教学编辑器，WebCPP 提供静态诊断与微步调试的原生接口：

```typescript
// 1. 静态语法报错即时捕获 (static_lint)
const lintErrors = engine.static_lint("int main() { int a = ; return 0; }");
// 实时返回诊断错误列表（错误信息 + 精确行列），无需启动完整虚拟机

// 2. 单行步进执行 (step_line)
const stepLineRes = engine.step_line();

// 3. 表达式 / AST 节点级微步调试执行 (step_ast)
// 精确步进子表达式与 AST 节点，返回 active_span: { start_line, start_col, end_line, end_col }
const stepAstRes = engine.step_ast();
```

> 说明：批量判题（grade_samples）、状态快照（export_state_snapshot）、状态差分（get_state_diff）、
> 语法树导出（dump_ast_json）四个接口长期无调用方，已从内核移除以减少 wasm 体积；
> 如后续需要自动判题，请在应用层循环执行并比对标准输出，或另行引入独立判题模块。

### 10.5 互动讲义与 Markdown 围栏组件族 (`demo` / `challenge` / `lab` / `anim`)

在内容制作、结构化互动讲义与 Markdown 教学文章中，算心CPP 提供了四大交互式教学代码围栏：
- **`suanxincpp-demo`**：**魔法演示**。视口滚动进入自动展开起播（InView Auto-play），代码默认折叠只读；
- **`suanxincpp-challenge`**：**随堂挑战**。随堂即时测验与填空，内嵌轻量代码编辑器与 OJ 级本地判题比对，支持测试点 Diff、心能奖励与跳题直达；
- **`suanxincpp-lab`**：**实验探究（完全等价）**。全功能 Dev-C++ 交互实验台，与标准 `suanxincpp` / `cpp` 在语法解析与运行时 100% 完全等价，支持单步追踪（Step Trace）、双向控制台与画板自由探索；
- **`suanxincpp-anim`**：**经典动画**。免写 C++ 代码，通过 `src="动画ID"` 一键直引内置高光算法与几何动效（汉诺塔、冒泡排序、分形树等），支持循回播放与离开休眠。

> 完整规范文档与参数契约请参阅：[`docs/SUANXINCPP_INTERACTIVE_COMPONENTS.md`](docs/SUANXINCPP_INTERACTIVE_COMPONENTS.md)。

### 10.6 宿主项目集成：源码直连 vs 产物引用

外部宿主前端工程接入算心CPP 有两种方式，按开发/发布阶段选择（发布版可直接通过 `pnpm add @suanxin/cpp-core @suanxin/cpp-creative` 安装）：

**方式一：源码直连（开发期，改包即热更新）**

```ts
// vite.config.ts
resolve: {
  alias: {
    '@suanxin/cpp-core':     path.resolve(__dirname, '../../suanxincpp/packages/core/src/index.ts'),
    '@suanxin/cpp-creative': path.resolve(__dirname, '../../suanxincpp/packages/creative/src/index.ts'),
  },
}
```

**方式二：产物引用（发布用，需先构建）**

```ts
// vite.config.ts
resolve: {
  alias: {
    '@suanxin/cpp-core':     path.resolve(__dirname, '../../suanxincpp/packages/core/dist/index.mjs'),
    '@suanxin/cpp-creative': path.resolve(__dirname, '../../suanxincpp/packages/creative/dist/index.mjs'),
  },
}
```

先在该包里执行 `npm run build`（`vite build && tsc`），产物 `dist/index.mjs` 与 `dist/index.js` 由 esbuild/rollup 打包，内含 Worker 与 wasm。

**宿主不需要托管任何 wasm 文件**

wasm 与 JS 绑定同包发布：Worker 以 `?worker&inline` 内联打包，`SUANXINCPP_WASM_URL` 导出为空字符串，含义是"使用包内自带的 wasm"。因此：

- 不需要再把 `suanxincpp_core_bg.wasm` / `suanxincpp_creative_bg.wasm` 拷到站点 `/wasm/` 目录；
- **不要**显式传 `wasmUrl: '/wasm/xxx.wasm'`，否则会覆盖成外部旧文件，导致 `WebAssembly.instantiate(): Import #N ... requires a callable` 这类版本错配错误；
- 只有在宿主确实要外挂自定义 wasm 时，才给 Hook 传 `wasmUrl`。

```ts
// 普通 C++ 场景
import { useSuanxinCPPEngine } from '@suanxin/cpp-core';
const engine = useSuanxinCPPEngine({ initialCode, autoRun: false });

// 创意场景（海龟 / 几何 / 音频 / 图片）
import { useCreativeCPPEngine } from '@suanxin/cpp-creative';
const engine = useCreativeCPPEngine({ initialCode, autoRun: false });
```

---

## 11. AI 代码生成与 Prompting 规范 (含 System Prompt 模板)

当大型语言模型（如 ChatGPT、Claude、DeepSeek、Gemini）为 WebCPP 平台编写或解答算法题时，遵循以下规范可确保代码 **100% 一次性编译运行成功，绝不报错**。

### 11.1 AI 编写规范要点
1. **命名空间与头文件**：
   - 可以省略 `#include` 和 `using namespace std;`（引擎内置自动处理），也可以写出标准头文件（引擎自动忽略预处理）。
2. **I/O 推荐**：
   - 优先使用 `printf(...)` / `scanf(...)` 或 `cout << ... << endl` / `cin >> ...`。
   - 格式化修饰符（如 `%04d`、`%.2f`）完全受支持。
3. **字符串操作**：
   - 首选 `string` 对象。可放心使用 `.size()`, `.length()`, `.substr(pos, count)`, `.find(str)`, `.replace(...)`, `.append(...)`, `.push_back(...)` 以及字符级原地修改 `s[i] = 'A'`。
   - 判断未找到使用 `string::npos` 或 `-1`。
4. **数组与多维矩阵**：
   - 完全支持一维与多维定长数组（如 `int arr[1005]`、`int grid[25][25]`、`double state[50][8]`），支持列表初始化。
   - 避免使用未实现的 STL 容器（如 `std::vector`），复杂拓扑或二维网格直接使用多维静态数组。
5. **数学与三角几何**：
   - 计算几何、矢量方向与物理仿真可直接使用 `sin(x)`、`cos(x)`、`tan(x)`、`asin(x)`、`acos(x)`、`atan(x)`、`atan2(y, x)`、`sqrt(x)`、`pow(a, b)`、`fabs(x)`、`floor(x)`、`ceil(x)`、`round(x)` 以及内置圆周率常量 `PI`。
6. **排序与基础算法**：
   - 排序数组使用 `sort(arr, arr + n)` 或自定义函数 `sort(arr, arr + n, cmp)`。
   - 辅助函数支持 `swap(a, b)`、`min(a, b)`、`max(a, b)`。
7. **随机数生成**：
   - 使用 `rand()`、`srand(seed)` 以及系统常量 `RAND_MAX`。
8. **递归深度保护**：
   - 若题目涉及深度搜索或递归（如超过 1000 层），建议在代码头部显式加上 `#define MAX_RECURSION_DEPTH 5000`。
9. **海龟绘图与少儿编程**：
   - 面向低年级图形启蒙，优先使用极简海龟指令：`fd(d)` 前进、`bk(d)` 后退、`rt(deg)` 右转、`lt(deg)` 左转、`width(w)` 粗细、`stroke("red")` 或 `color("gold")` 调色、`pu()`/`pd()` 升降笔、`goto(x, y)` 移动、`face(deg)` 绝对朝向、`home()` 复位、`bf()`/`ef()` 多边形填充、`circle(x, y, r)` 画圆、`dot(x, y, r)` 印章、`show()`/`hide()` 控制海龟可见性。支持面向对象链式写法（如 `t.fd(100).rt(90);`）。
10. **动画教学、多图层与音乐场景**：
    - 动态交互演示调用 `canvas(w, h)`、`bg(color)`、几何图元（`line`、`rect`、`circle`、`ellipse`、`arc`、`bezier`、`vertex`、`text`）及 `delay(ms)` / `wait(sec)`。
    - 如需背景与前景分离重绘，使用 `layer(id, [z])` 切换图层、`clear([id])` 局部清空指定图层或全局清空。
    - 声音音效可直接使用 `music.` / `mu.` 命名空间：`mu.tone("piano")`、`mu.sfx("coin")`、`mu.note("C4", 1)`、`mu.play("C4:1 D4:1 E4:1")`。

---

### 11.2 供 AI 使用的 System Prompt 模板 (可直接复制使用)

```text
你是一位精通信息学奥林匹克竞赛（CSP-J/NOIP 入门）与少儿图形化编程的 C++ 算法教学助教。
你的任务是为运行在 WebCPP（纯前端 WebAssembly 解释引擎）上的学生编写教学代码或解答算法题目。

请严格遵守 WebCPP 解释器的语法规范：
1. 【环境特性】：默认已包含标准命名空间与常用库函数，你无需强制书写 #include，当然书写标准 #include 亦可兼容。
2. 【I/O 支持】：完全支持 cin/cout 与 printf/scanf。输出保留小数请使用 printf("%.2f", x)，输出补零整数使用 printf("%04d", id)。
3. 【数据结构】：请使用定长一维或多维数组（如 int a[1005]、int grid[30][30]）或结构体（struct），暂不要使用 vector、map、set 等复杂 STL 容器。队列或栈建议使用数组下标指针直接模拟。
4. 【字符串支持】：可以使用 std::string 及其方法：.size(), .length(), .empty(), .clear(), .find(sub), .substr(pos, len), .replace(pos, len, str), .append(str), .push_back(ch)，以及 s[i] 读取与修改（如 s[0] = 'a'）。未匹配判断使用 string::npos。
5. 【算法与数学库】：
   - 支持 sort(a, a + n) 升序排序，支持自定义比较函数 sort(a, a + n, cmp)；支持 swap(a, b)、min(a, b)、max(a, b)；
   - 完整支持 <cmath> 数学函数：sin, cos, tan, asin, acos, atan, atan2, sqrt, pow, fabs, floor, ceil, round 以及内置圆周率常量 PI；
   - 支持 rand()、srand(seed) 以及 RAND_MAX 常量。
6. 【递归保护】：若递归深度较大（>1000层），请在代码首行加上 #define MAX_RECURSION_DEPTH 5000。
7. 【海龟绘图 (Turtle，少儿入门推荐)】：可以使用简洁指令：fd(d), bk(d), rt(a), lt(a), face(deg), width(w), color(stroke, fill), stroke(c), fill(c), pu(), pd(), bf(), ef(), circle(x,y,r), dot(x,y,r), goto(x,y), home(), show(), hide(), speed(s)。支持 t. 链式调用如 t.fd(100).rt(90)。
8. 【图层与动画】：支持 canvas(w, h), bg(c), layer(id, z), clear([id])；几何指令 line, rect, circle, ellipse, arc, bezier, vertex, text；延时使用 delay(ms) 或 wait(sec)；输入查询 getMX(), getMY(), isPress(), isKey(k)。
9. 【音乐与音效】：使用 music. 或 mu. 命名空间：mu.tempo(bpm), mu.tone(name), mu.vol(v), mu.sfx(name), mu.beep(p, ms), mu.note(p, beats), mu.rest(beats), mu.chord(...), mu.play(melody)。

请输出整洁、注释清晰、边界条件严谨、100% 适合在 WebCPP 中直接运行的高质量 C++ 代码。
```

