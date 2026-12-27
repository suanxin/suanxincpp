/**
 * suanxinCPP 围栏族元数据解析器
 *
 * 解析 ReactMarkdown 代码围栏的 info 字符串（语言名 + 尾串键值对），
 * 供 Markdown 围栏管线（管线 A）与 Type 9 JSON 块管线（管线 B）共用同一契约。
 *
 * 范例输入: suanxincpp-demo title="汉诺塔" speed=0.8 canvas=600x380
 */

export type SuanxinCPPMode = 'demo' | 'lab' | 'challenge' | 'anim';

export interface SuanxinCPPTestcase {
  input: string;
  expect: string;
}

export interface SuanxinCPPFenceMeta {
  mode: SuanxinCPPMode;
  title?: string;
  /** 播放倍速（引擎当前版本未实现时钟缩放，仅保留契约） */
  speed?: number;
  canvasWidth?: number;
  canvasHeight?: number;
  /** 预置标准输入（lab/演示用） */
  input?: string;
  /** 随堂验证测试点集 */
  tests?: SuanxinCPPTestcase[];
  /** 挑战全通过后的跳题地址（如 /problems/1024） */
  nextUrl?: string;
  /** anim 模式的内置动画 ID */
  animSrc?: string;
  /** 心能奖励数值（历史内容字段） */
  reward?: number;
  /** 通用创意题目自动判定规则 (Universal Creative Rules) */
  rules?: any[];
  rawParams: Record<string, string>;
}

const FENCE_NAMES = /^((?:suanxincpp|suanxin-cpp)(-(demo|lab|challenge|anim))?|cpp-run|c\+\+|cpp|c|cc|cxx)$/i;

/** 围栏标识是否属于 suanxinCPP 围栏族 */
export function isSuanxinCPPFence(lang: string): boolean {
  return FENCE_NAMES.test(lang);
}

export function modeOfSuanxinCPPFence(fenceName: string): SuanxinCPPMode {
  const lowerName = fenceName.toLowerCase();
  if (lowerName === 'suanxincpp-demo' || lowerName === 'suanxin-cpp-demo') return 'demo';
  if (lowerName === 'suanxincpp-challenge' || lowerName === 'suanxin-cpp-challenge') return 'challenge';
  if (lowerName === 'suanxincpp-anim' || lowerName === 'suanxin-cpp-anim') return 'anim';
  return 'lab';
}

/**
 * 解析围栏语言名 + info 尾串
 * @param fenceName 围栏语言标识（如 suanxincpp-demo / cpp）
 * @param metaString info 尾串（ReactMarkdown node.meta / node.data.meta）
 */
export function parseSuanxinCPPMeta(fenceName: string, metaString?: string): SuanxinCPPFenceMeta {
  const meta: SuanxinCPPFenceMeta = {
    mode: modeOfSuanxinCPPFence(fenceName),
    rawParams: {},
  };

  if (!metaString) return meta;

  // 键值对提取：支持 key="value" / key='value' / key=value，值允许空格与中文
  const regex = /([\w-]+)=(?:(?:"([^"]*)"|'([^']*)')|(\S+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(metaString)) !== null) {
    const key = match[1];
    const val = match[2] !== undefined ? match[2] : match[3] !== undefined ? match[3] : match[4];
    meta.rawParams[key] = val;

    if (key === 'title') meta.title = val;
    else if (key === 'speed') meta.speed = parseFloat(val);
    else if (key === 'input') meta.input = val.replace(/\\n/g, '\n');
    else if (key === 'src') meta.animSrc = val;
    else if (key === 'next') meta.nextUrl = val;
    else if (key === 'reward') meta.reward = parseInt(val, 10);
    else if (key === 'canvas') {
      const m = /^(\d+)[xX](\d+)$/.exec(val.trim());
      if (m) {
        meta.canvasWidth = Number(m[1]);
        meta.canvasHeight = Number(m[2]);
      }
    } else if (key === 'tests') {
      try {
        const raw = JSON.parse(val) as SuanxinCPPTestcase[];
        // 键名归一化：兼容文档中 in/exp 与 input/expect 两种写法
        meta.tests = raw.map((t) => ({
          input: t.input ?? (t as { in?: string }).in ?? '',
          expect: t.expect ?? (t as { exp?: string }).exp ?? '',
        }));
      } catch {
        // 容错：非法 tests 忽略，回退为无样例状态
      }
    } else if (key === 'rules') {
      try {
        meta.rules = JSON.parse(val);
      } catch {
        // 容错：非法 rules 忽略
      }
    }
  }

  return meta;
}

/** 由 title / 代码内容派生稳定块标识（用于埋点与运行槽位） */
export function deriveBlockKey(code: string, title?: string): string {
  if (title) {
    return `sx:${title}`;
  }
  // djb2 短哈希，保证同一代码块在重复渲染间保持稳定
  let hash = 5381;
  const sample = code.slice(0, 4096);
  for (let i = 0; i < sample.length; i++) {
    hash = ((hash << 5) + hash + sample.charCodeAt(i)) >>> 0;
  }
  return `sx:${hash.toString(36)}`;
}
