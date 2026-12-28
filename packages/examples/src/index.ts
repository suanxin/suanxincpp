/// <reference types="vite/client" />
// ========================================================
// WebCPP 范例库元数据索引与按需加载器 (Examples Index & On-Demand Loader)
// 页面初次加载时仅载入此元数据索引，用户在下拉菜单选择范例时才异步拉取对应的 .cpp 源码
// ========================================================

/**
 * 范例元数据条目契约
 */
export interface ExampleMetadata {
  id: string;
  title: string;
  category: string;
  description: string;
  filename: string;
  defaultInput?: string;
  /** 来源区分：official 为官方精选，community 为社区投稿 */
  source?: 'official' | 'community';
  /** 作者显示名（如 @username） */
  author?: string;
  /** 作者主页链接（如 https://github.com/username） */
  authorUrl?: string;
  /** 开源协议（社区投稿须为 Apache-2.0 或 MIT） */
  license?: string;
  /** 细分标签 */
  tags?: string[];
  /** 提交日期 YYYY-MM-DD */
  createdAt?: string;
}

/**
 * 社区作品目录 meta.json 契约（位于 src/community/<slug>/meta.json）
 */
export interface CommunityMetaFile {
  id: string;
  title: string;
  category: string;
  description: string;
  author: string;
  authorUrl?: string;
  license?: string;
  tags?: string[];
  defaultInput?: string;
  createdAt?: string;
}

/**
 * 兼容旧接口的 ExampleCode (code 可选异步填充，或通过 loadCode 获取)
 */
export interface ExampleCode extends ExampleMetadata {
  code?: string;
  loadCode?: () => Promise<string>;
}

/**
 * 官方精选范例索引列表 (轻量纯元数据，页面加载时仅消耗微量内存)
 */
export const OFFICIAL_EXAMPLE_LIST: ExampleMetadata[] = [
  {
    id: 'piano',
    title: '创意电子钢琴 (鼠标与键盘实时演奏)',
    category: '创意交互',
    description: '纯 C++ 创意组件实现 10 白键 7 黑键电子钢琴：支持鼠标点击与滑奏、键盘和弦弹奏、切换钢琴/古筝/铃铛/电子 4 种合成音色，以及一键自动演奏《小星星》',
    filename: '42_piano.cpp',
  },
  {
    id: 'hanoi',
    title: '1. 汉诺塔递归算法动画',
    category: '算法动画',
    description: '通过递归解决经典汉诺塔问题，结合内置绘图函数与 delay(ms) 实时展示圆盘搬动过程',
    filename: '01_hanoi.cpp',
  },
  {
    id: 'bubblesort',
    title: '2. 冒泡排序条形图可视化',
    category: '算法动画',
    description: '经典的冒泡排序算法，逐次比较、相邻交换、高亮当前正在比较的柱体',
    filename: '02_bubblesort.cpp',
  },
  {
    id: 'tree',
    title: '3. 递归分形二叉树生长',
    category: '算法动画',
    description: '利用函数递归自身调用，实时画出枝桠分叉生长的分形树',
    filename: '03_fractal_tree.cpp',
  },
  {
    id: 'pi_chord',
    title: '4. 圆周率数字之美：弦图可视化',
    category: '算法动画',
    description: '基于科学艺术 Cristian Ilies Vasile 与 Martin Krzywinski 经典数学作品，使用引擎原生三次贝塞尔曲线 bezier() 绘制圆周率前 1000 位在 10 个数字扇区间的交织弦网与径向光梳',
    filename: '04_pi_chord.cpp',
  },
  {
    id: 'io_and_swap',
    title: '5. printf/scanf 格式化与引用传参',
    category: '基础语法',
    description: '演示 printf 补零、保留小数、scanf 读入及 void swap(int &a, int &b) 引用传递',
    filename: '05_io_and_swap.cpp',
    defaultInput: '1024 3.1415926',
  },
  {
    id: 'recursion_limit',
    title: '6. 递归深度限定与熔断拦截',
    category: '信奥保护机制',
    description: '演示当学生代码编写了死递归或递归过深时，解释器自动安全拦截，页面丝滑不卡死',
    filename: '06_recursion_limit.cpp',
  },
  {
    id: 'string_sort_rand',
    title: '7. string、sort 排序与 rand 随机数',
    category: 'STL 与常用算法',
    description: '演示 std::string 常用函数(find/substr/replace/append/下标修改)、std::sort 升降序排序与 rand() 随机数生成',
    filename: '07_string_sort_rand.cpp',
  },
  {
    id: 'benfu',
    title: '8.1 奔赴',
    category: '算法动画',
    description: '通过椭圆双焦点光线反射与回波仿真动画',
    filename: '08_benfu.cpp',
  },
  {
    id: 'ellipse_reflection',
    title: '8.2. 椭圆双焦点光子反射飞行',
    category: '算法动画',
    description: '几何光学物理仿真：呈现光子沿折线轨迹（焦点 -> 椭圆壁反射 -> 对侧焦点）平滑飞行的动画，全场景几何元素保真，双焦点往复穿梭',
    filename: '09_ellipse_reflection.cpp',
  },
  {
    id: 'console_interactive',
    title: '9. 控制台多行交互输入 (Dev-C++ 原生终端模式)',
    category: '输入输出',
    description: '演示在控制台原生终端光标处直接打字输入数据，支持多行输入与一键粘贴批量数据',
    filename: '10_console_interactive.cpp',
  },
  {
    id: 'turtle_flower',
    title: '10. 海龟绘图：彩虹旋转花 (Python Turtle 风格)',
    category: '少儿编程海龟绘图',
    description: '面向小学三年级小朋友，无需繁杂代码，体验 Python Turtle 同款指令集：fd, rt, lt, pensize, pencolor, dot。小海龟在高清矢量画布上拖曳绚烂的彩虹光晕旋转花朵',
    filename: '11_turtle_flower.cpp',
  },
  {
    id: 'turtle_layers',
    title: '11. Photoshop 级多图层与海龟探秘',
    category: '少儿编程海龟绘图',
    description: '演示 Photoshop 级多图层创作：图层1画静止星空与草地背景，图层3画动态海龟轨迹，利用 clear() 局部擦除绘画层而不破坏背景与海龟光标',
    filename: '12_turtle_layers.cpp',
  },
  {
    id: 'taiji',
    title: '12. 传统文化：太极双鱼 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '利用海龟作图与半圆扇形分割绘制经典黑白太极阴阳双鱼旋转动画',
    filename: '13_taiji.cpp',
  },
  {
    id: 'sunflower',
    title: '13. 向日葵算法花瓣 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '利用海龟旋转与多边形算法，绘制层叠生长的向日葵金黄花盘',
    filename: '14_sunflower.cpp',
  },
  {
    id: 'sierpinski_triangle',
    title: '14. 谢尔宾斯基分形三角 (GoC 转写)',
    category: '分形与几何艺术',
    description: '经典混沌游戏与递归分形谢尔宾斯基三角形绘制',
    filename: '15_sierpinski_triangle.cpp',
  },
  {
    id: 'huawei_logo',
    title: '15. 几何艺术：花瓣徽标设计 (GoC 转写)',
    category: '分形与几何艺术',
    description: '利用极坐标变换与贝塞尔曲线绘制八瓣对称旋转的花瓣几何Logo',
    filename: '16_huawei_logo.cpp',
  },
  {
    id: 'kaleidoscope',
    title: '16. 万花筒对称旋转 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '通过海龟多路镜像对称与色彩循环，模拟绚烂的万花筒旋转动画',
    filename: '17_kaleidoscope.cpp',
  },
  {
    id: 'arch_bridge',
    title: '17. 水乡古桥与水波倒影 (GoC 转写)',
    category: '分形与几何艺术',
    description: '结合椭圆拱洞、青砖桥身与正弦水波，绘制江南水乡石拱桥',
    filename: '18_arch_bridge.cpp',
    defaultInput: '3 100 150 100',
  },
  {
    id: 'chessboard',
    title: '18. 国际象棋 144 棋盘 (GoC 转写)',
    category: '算法动画',
    description: '循环嵌套与黑白交替绘制国际象棋比赛标准网格棋盘',
    filename: '19_chessboard.cpp',
    defaultInput: '12 12',
  },
  {
    id: 'gomoku_board',
    title: '19. 五子棋少年棋盘 (GoC 转写)',
    category: '算法动画',
    description: '绘制带星位天元、木纹底色与黑白棋子质感的标准十九路五子棋盘',
    filename: '20_gomoku_board.cpp',
  },
  {
    id: 'n_star',
    title: '20. 正 N 角星几何算法 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '由用户指定角数 N，海龟沿几何外角旋转自动闭合绘制正多角星',
    filename: '21_n_star.cpp',
    defaultInput: '5',
  },
  {
    id: 'countdown_clock',
    title: '21. 石英时钟动态刻度 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '海龟沿表盘极坐标绘制时分秒刻度与钟表指针动态走时',
    filename: '22_countdown_clock.cpp',
  },
  {
    id: 'countdown_timer',
    title: '22. 动态倒计时器 (GoC 转写)',
    category: '算法动画',
    description: '时分秒动态数字翻牌与进度圆环倒计时动画',
    filename: '23_countdown_timer.cpp',
    defaultInput: '5',
  },
  {
    id: 'bearing',
    title: '23. 机械工程：滚珠轴承 (GoC 转写)',
    category: '分形与几何艺术',
    description: '精确绘制内外钢圈、保持架与滚珠轴承剖面机械构件',
    filename: '24_bearing.cpp',
  },
  {
    id: 'seagull_branches',
    title: '24. 树枝分形与群鸥掠影 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '递归绘制分形树枝桠，配合海龟小弯折曲线绘制掠过树梢的海鸥',
    filename: '25_seagull_branches.cpp',
  },
  {
    id: 'lagrange_interpolation',
    title: '25. 数学建模：拉格朗日多项式插值 (GoC 转写)',
    category: '算法与数学',
    description: '给定多组离散控制点，使用拉格朗日基函数实时插值拟合平滑多项式曲线',
    filename: '26_lagrange_interpolation.cpp',
  },
  {
    id: 'calc_pi_polygon',
    title: '26. 祖冲之割圆术求圆周率 (GoC 转写)',
    category: '算法与数学',
    description: '从正六边形到千万边形，通过正多边形内外夹逼迭代逼近圆周率 π',
    filename: '27_calc_pi_polygon.cpp',
  },
  {
    id: 'phone_analyzer',
    title: '27. 手机号码特征统计分析 (GoC 转写)',
    category: 'STL 与常用算法',
    description: '信奥经典字符串统计题：分析号码数字频度、幸运数字与连号特征',
    filename: '28_phone_analyzer.cpp',
    defaultInput: '11 13812345678 8',
  },
  {
    id: 'scholarship_calculator',
    title: '28. 信奥经典：评定奖学金 (GoC 转写)',
    category: 'STL 与常用算法',
    description: '信奥 NOIP 经典真题：结构体多关键字排序（总分、语文成绩、学号）',
    filename: '29_scholarship_calculator.cpp',
    defaultInput: '360 1 220 1',
  },
  {
    id: 'nim_game',
    title: '29. 博弈论：尼姆堆取石子博弈 (GoC 转写)',
    category: 'STL 与常用算法',
    description: '经典博弈论 Nim 和（异或和）策略计算与人机对弈判断',
    filename: '30_nim_game.cpp',
    defaultInput: '3\n1 2\n2 3\n3 4',
  },
  {
    id: 'honor_certificate',
    title: '30. 信奥荣誉奖状绘制 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: '绘制带有金色双层花边、红星奖章与书法字体的竞赛获奖荣誉证书',
    filename: '31_honor_certificate.cpp',
  },
  {
    id: 'pi_circular_dots',
    title: '31. 圆周率千位环形彩点 (GoC 转写)',
    category: '分形与几何艺术',
    description: '将圆周率千位数字按数值映射为彩虹色调，在同心环轨道上排列绽放',
    filename: '32_pi_circular_dots.cpp',
  },
  {
    id: 'pi_arc_connections',
    title: '32. 圆周率圆弧跃迁图 (GoC 转写)',
    category: '分形与几何艺术',
    description: '圆周率数字序列在 10 扇区间以优美的正切圆弧跳跃穿梭',
    filename: '33_pi_arc_connections.cpp',
  },
  {
    id: 'pi_v2_chords',
    title: '33. 圆周率贝塞尔弦图 (精细版) (GoC 转写)',
    category: '分形与几何艺术',
    description: 'Martin Krzywinski 经典高精重制：圆周率扇区内外圈细分与密集贝塞尔交织网',
    filename: '34_pi_v2_chords.cpp',
  },
  {
    id: 'pi_chord_diagram',
    title: '34. 圆周率彩色扇区弦图 (GoC 转写)',
    category: '分形与几何艺术',
    description: 'GoC 风格原生扇区色块与贝塞尔弦网版本',
    filename: '35_pi_chord_diagram.cpp',
  },
  {
    id: 'recursive_tree_goc',
    title: '35. 递归分形树 (GoC 转写)',
    category: '少儿编程海龟绘图',
    description: 'GoC 经典分叉递归树算法，展示左右支干递归缩放与旋转',
    filename: '36_recursive_tree.cpp',
  },
  {
    id: 'recursive_square',
    title: '36. 递归正方形网格分形 (GoC 转写)',
    category: '分形与几何艺术',
    description: '递归自身在四个象限绘制缩放正方形，构造经典自相似几何分形',
    filename: '37_recursive_square.cpp',
  },
  {
    id: 'recursive_rect',
    title: '37. 递归矩形镶嵌 (GoC 转写)',
    category: '分形与几何艺术',
    description: '黄金分割比例下的递归矩形嵌套与色彩平铺',
    filename: '38_recursive_rect.cpp',
  },
  {
    id: 'recursive_triangle',
    title: '38. 递归三角形网格 (GoC 转写)',
    category: '分形与几何艺术',
    description: '递归三等分三角形三边并连接中点，生成自相似三角网格',
    filename: '39_recursive_triangle.cpp',
  },
  {
    id: 'recursive_hanoi_text',
    title: '39. 汉诺塔递归步数推导 (GoC 转写)',
    category: '基础语法',
    description: '纯控制台版本：分治递归汉诺塔标准转移过程与递归总步数推导',
    filename: '40_recursive_hanoi.cpp',
    defaultInput: '3',
  },
  {
    id: 'keyboard_test',
    title: '40. 交互控制：键盘事件监听 (GoC 转写)',
    category: '输入输出',
    description: '演示使用 getkey() 监听键盘方向键与按键事件，驱动海龟走动',
    filename: '41_keyboard_test.cpp',
  },
];

/**
 * Vite 动态懒加载模块映射表（非 eager，仅在调用时拉取单个文件）
 */
const cppLoaders = import.meta.glob<string>('./*.cpp', {
  query: '?raw',
  import: 'default',
});

/**
 * 社区投稿作品自动扫描（一人一目录：src/community/<slug>/{meta.json, main.cpp}）
 * 新增社区作品无需编辑本文件，彻底避免多人提 PR 产生合并冲突。
 */
const communityMetaModules = import.meta.glob<CommunityMetaFile>('./community/*/meta.json', {
  eager: true,
  import: 'default',
});

const communityCppLoaders = import.meta.glob<string>('./community/*/main.cpp', {
  query: '?raw',
  import: 'default',
});

export const COMMUNITY_EXAMPLE_LIST: ExampleMetadata[] = Object.entries(communityMetaModules)
  .map(([metaPath, meta]) => {
    const match = metaPath.match(/^\.\/community\/([^/]+)\/meta\.json$/);
    const slug = match ? match[1] : meta.id;
    const filename = `community/${slug}/main.cpp`;
    return {
      id: meta.id || slug,
      title: meta.title,
      category: meta.category || '创意交互',
      description: meta.description,
      filename,
      defaultInput: meta.defaultInput,
      source: 'community' as const,
      author: meta.author,
      authorUrl: meta.authorUrl,
      license: meta.license || 'Apache-2.0',
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      createdAt: meta.createdAt,
    };
  })
  .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || a.id.localeCompare(b.id));

export const EXAMPLE_LIST: ExampleMetadata[] = [
  ...OFFICIAL_EXAMPLE_LIST.map((item) => ({
    ...item,
    source: 'official' as const,
  })),
  ...COMMUNITY_EXAMPLE_LIST,
];

/**
 * 内存缓存（已拉取过的代码缓存在内存中，避免重复网络请求）
 */
const codeCache = new Map<string, string>();

/**
 * 按需异步加载指定范例的 C++ 源代码
 * @param filenameOrId 范例 ID（如 'hanoi'）或文件名（如 '01_hanoi.cpp'）
 */
export async function loadExampleCode(filenameOrId: string): Promise<string> {
  const item = EXAMPLE_LIST.find((ex) => ex.id === filenameOrId || ex.filename === filenameOrId);
  if (!item) {
    throw new Error(`未找到指定的范例: ${filenameOrId}`);
  }

  if (codeCache.has(item.filename)) {
    return codeCache.get(item.filename)!;
  }

  const key = `./${item.filename}`;
  const loader = cppLoaders[key] || communityCppLoaders[key];
  if (!loader) {
    throw new Error(`范例加载器中未找到对应文件: ${key}`);
  }

  const code = await loader();
  codeCache.set(item.filename, code);
  return code;
}

/**
 * 兼容旧版 EXAMPLES 数组（按需加载 loadCode）
 */
export const EXAMPLES: ExampleCode[] = EXAMPLE_LIST.map((item) => ({
  ...item,
  loadCode: () => loadExampleCode(item.filename),
}));

/**
 * 获取或按需加载指定范例的源码
 */
export async function getOrLoadExampleCode(item: ExampleMetadata | ExampleCode): Promise<string> {
  if ('code' in item && item.code) {
    return item.code;
  }
  if ('loadCode' in item && typeof item.loadCode === 'function') {
    return item.loadCode();
  }
  return loadExampleCode(item.id);
}
