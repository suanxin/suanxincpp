import React, { useMemo, useState } from 'react';
import { SuanxinCPPBlock } from '@suanxin/cpp-helper';
import {
  StageRenderer,
  SuanxinCPPPlayerStage as CreativePlayerStage,
} from '@suanxin/cpp-creative';
import {
  OFFICIAL_EXAMPLE_LIST,
  COMMUNITY_EXAMPLE_LIST,
  loadExampleCode,
} from '@suanxin/cpp-examples';
import {
  BookOpen,
  Layers,
  Cpu,
  Compass,
  Sparkles,
  Bot,
  Globe,
  Terminal,
  Copy,
  Check,
  Home,
  Play,
  Film,
  FlaskConical,
  Trophy,
  Clapperboard,
  ExternalLink,
} from 'lucide-react';

type DocTab = 'intro' | 'components' | 'syscall' | 'api';

const TAB_ITEMS: Array<{ id: DocTab; label: string }> = [
  { id: 'intro', label: '架构总览' },
  { id: 'components', label: '组件演练' },
  { id: 'syscall', label: '宿主 Syscall 与扩展' },
  { id: 'api', label: 'API 契约' },
];

const ANIM_PRESETS = [
  { id: 'hanoi', label: '汉诺塔递归', title: '汉诺塔递归算法动画' },
  { id: 'bubblesort', label: '冒泡排序', title: '冒泡排序条形图可视化' },
  { id: 'tree', label: '分形二叉树', title: '递归分形二叉树生长' },
  { id: 'turtle_flower', label: '海龟彩虹花', title: '海龟绘图：彩虹旋转花' },
] as const;

const SAMPLE_DEMO_CODE = `#include <creative.h>

int main() {
    createCanvas(600, 380);
    background("#0f172a");
    pensize(2);
    showturtle();
    for (int i = 0; i < 36; ++i) {
        pencolor(i % 2 == 0 ? "#c084fc" : "#38bdf8");
        fd(120);
        rt(170);
        delay(25);
    }
    return 0;
}`;

const SAMPLE_LAB_CODE = `#include <iostream>
using namespace std;

int main() {
    int a = 0, b = 0;
    if (cin >> a >> b) {
        cout << "a + b = " << (a + b) << endl;
        cout << "a * b = " << (a * b) << endl;
    } else {
        cout << "未提供输入，使用默认示例计算 18 + 24 = " << (18 + 24) << endl;
    }
    return 0;
}`;

const SAMPLE_CHALLENGE_CODE = `#include <iostream>
using namespace std;

int main() {
    int a, b;
    cin >> a >> b;
    // TODO: 当前故意写成了减法，请修改为输出 a + b 后点击【验证】
    cout << (a - b) << endl;
    return 0;
}`;

const SAMPLE_CHALLENGE_META =
  'title="随堂闯关：计算两数之和" reward=10 tests=\'[{"input":"3 5\\n","expect":"8"},{"input":"100 200\\n","expect":"300"},{"input":"-5 12\\n","expect":"7"}]\'';

const SUANXINCPP_SYSCALL_SAMPLE = `#include <iostream>
using namespace std;

// 核心包 (@suanxin/cpp-core)：仅保留标准 C++ 与统一 __host_syscall 通道
int main() {
    int a = 3, b = 4;
    cout << a * b << endl; // 纯算法/信奥场景，零创意负载
    return 0;
}

// 创意包 (@suanxin/cpp-creative)：通过 Rust VmExtension 注入绘图与合成音频指令
// #include <creative.h>
// int main() {
//     createCanvas(600, 380);
//     background("#0f172a");
//     pencolor("#34d399");
//     pensize(3);
//     fd(100);
//     rt(90);
//     return 0;
// }`;

/**
 * 计算相对于站点根路径的跳转地址，同时兼容根域名部署（/docs/ -> /）
 * 与 GitHub Pages 子路径部署（/suanxincpp/docs/ -> /suanxincpp/）。
 */
function resolveSiteUrl(target: '' | 'playground/'): string {
  if (typeof window !== 'undefined') {
    const pathname = window.location.pathname;
    const docsMatch = pathname.match(/^(.*\/)docs(?:\/.*)?$/);
    if (docsMatch) {
      return `${docsMatch[1]}${target}`;
    }
  }
  return `../${target}`;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<DocTab>('intro');
  const [copied, setCopied] = useState(false);
  const [animPresetId, setAnimPresetId] = useState<(typeof ANIM_PRESETS)[number]['id']>('hanoi');

  const homeHref = useMemo(() => resolveSiteUrl(''), []);
  const playgroundHref = useMemo(() => resolveSiteUrl('playground/'), []);
  const currentAnimPreset = useMemo(
    () => ANIM_PRESETS.find((item) => item.id === animPresetId) ?? ANIM_PRESETS[0],
    [animPresetId]
  );

  const officialCount = OFFICIAL_EXAMPLE_LIST.length;
  const communityCount = COMMUNITY_EXAMPLE_LIST.length;

  const copyHeader = () => {
    navigator.clipboard.writeText(SUANXINCPP_SYSCALL_SAMPLE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#090d16',
        color: '#f1f5f9',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      {/* 顶部站点导航与文档分区切换 */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          borderBottom: '1px solid #1e293b',
          backgroundColor: 'rgba(15, 23, 42, 0.92)',
          backdropFilter: 'blur(12px)',
        }}
      >
        <div
          style={{
            maxWidth: '1200px',
            margin: '0 auto',
            padding: '12px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <a
            href={homeHref}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              textDecoration: 'none',
              color: 'inherit',
            }}
          >
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '9px',
                background: 'linear-gradient(135deg, #10b981 0%, #0ea5e9 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '13px',
                color: '#ffffff',
                flexShrink: 0,
              }}
            >
              SX
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '15px', fontWeight: 700, lineHeight: 1.3 }}>
                算心 C++ (SuanxinCPP) 开发文档与组件工坊
              </h1>
              <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>
                算心 WebC++ 引擎 · 网页 C++ 即时创意引擎与交互教学组件库
              </p>
            </div>
          </a>

          {/* 站点跨应用导航（兼容根路径与 GitHub Pages 子路径部署） */}
          <nav
            aria-label="站点导航"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <a
              href={homeHref}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 11px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#cbd5e1',
                backgroundColor: '#1e293b',
                border: '1px solid #334155',
                textDecoration: 'none',
              }}
            >
              <Home size={13} aria-hidden="true" />
              <span>返回官网</span>
            </a>
            <a
              href={playgroundHref}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 11px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#ecfdf5',
                backgroundColor: '#059669',
                border: '1px solid #10b981',
                textDecoration: 'none',
              }}
            >
              <Play size={13} aria-hidden="true" />
              <span>在线演练场</span>
            </a>
            <span
              aria-current="page"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 11px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#38bdf8',
                backgroundColor: 'rgba(14, 165, 233, 0.12)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
              }}
            >
              <BookOpen size={13} aria-hidden="true" />
              <span>开发文档</span>
            </span>
            <a
              href="https://github.com/suanxin/suanxincpp"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '6px 10px',
                borderRadius: '7px',
                fontSize: '12px',
                fontWeight: 600,
                color: '#94a3b8',
                border: '1px solid #1e293b',
                textDecoration: 'none',
              }}
            >
              <span>GitHub</span>
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          </nav>
        </div>

        {/* 文档分区标签栏（单行可横滚，带底部指示线以符合无障碍规范） */}
        <div
          style={{
            borderTop: '1px solid rgba(30, 41, 59, 0.9)',
            backgroundColor: '#0b1120',
          }}
        >
          <div
            role="tablist"
            aria-label="文档分区"
            style={{
              maxWidth: '1200px',
              margin: '0 auto',
              padding: '0 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              overflowX: 'auto',
              whiteSpace: 'nowrap',
            }}
          >
            {TAB_ITEMS.map((item) => {
              const selected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  id={`docs-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(item.id)}
                  style={{
                    flex: 'none',
                    padding: '10px 14px',
                    fontSize: '13px',
                    fontWeight: 600,
                    border: 'none',
                    borderBottom: selected ? '2px solid #10b981' : '2px solid transparent',
                    cursor: 'pointer',
                    backgroundColor: 'transparent',
                    color: selected ? '#f8fafc' : '#94a3b8',
                    transition: 'color 0.15s ease, border-color 0.15s ease',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* 内容主体 */}
      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 20px 56px' }}>
        {activeTab === 'intro' && (
          <div
            role="tabpanel"
            aria-labelledby="docs-tab-intro"
            style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
          >
            <section
              style={{
                padding: '24px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
              }}
            >
              <h2 style={{ fontSize: '20px', fontWeight: 700, marginTop: 0, marginBottom: '8px' }}>
                微内核与全栈 Monorepo 架构总览
              </h2>
              <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: 1.7, marginTop: 0 }}>
                算心 C++（SuanxinCPP）是一套纯前端、零后端的<strong style={{ color: '#e2e8f0' }}>算心 WebC++ 引擎</strong>与
                <strong style={{ color: '#e2e8f0' }}>网页 C++ 即时创意引擎</strong>。仓库按职责拆分为
                <strong style={{ color: '#34d399' }}> 5 个核心包</strong>、<strong style={{ color: '#38bdf8' }}>3 个独立应用</strong>与
                <strong style={{ color: '#c084fc' }}> 2 套 AI 生态组件（MCP Server &amp; Agent Skill）</strong>，编辑器层全面采用轻量可扩展的
                <strong style={{ color: '#f8fafc' }}> CodeMirror 6</strong>。
              </p>

              <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#cbd5e1', margin: '20px 0 12px' }}>
                一、Workspace 核心包（packages/ · 5 个）
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '14px',
                }}
              >
                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#38bdf8', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Cpu size={15} aria-hidden="true" /> @suanxin/cpp-core
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    纯前端算心 WebC++ 执行与真单步调试微内核（<code style={{ color: '#7dd3fc' }}>packages/core</code>）：提供 <code style={{ color: '#7dd3fc' }}>VmExtension</code> 扩展协议、<code style={{ color: '#7dd3fc' }}>CoreTraceSession</code>（无需 COOP/COEP 即可单步与交互式 <code style={{ color: '#7dd3fc' }}>cin</code>/<code style={{ color: '#7dd3fc' }}>scanf</code>）、Web Worker 沙箱、空闲预热与全局单运行槽位治理。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#c084fc', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={15} aria-hidden="true" /> @suanxin/cpp-creative
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    创意图形与合成音频扩展（<code style={{ color: '#d8b4fe' }}>packages/creative</code>）：集成海龟绘图、2D 多图层高分屏画布 <code style={{ color: '#d8b4fe' }}>StageRenderer</code>、程序化音频引擎（<code style={{ color: '#d8b4fe' }}>music.</code> / <code style={{ color: '#d8b4fe' }}>sharedAudioEngine</code>）、互动输入以及 <code style={{ color: '#d8b4fe' }}>SuanxinCPPPlayer</code> / <code style={{ color: '#d8b4fe' }}>SuanxinCPPPlayerStage</code>。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers size={15} aria-hidden="true" /> @suanxin/cpp-helper
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    交互式教学组件库（<code style={{ color: '#6ee7b7' }}>packages/helper</code>）：内建 <strong>CodeMirror 6</strong> 代码编辑器、交互终端 <code style={{ color: '#6ee7b7' }}>Terminal</code>、<code style={{ color: '#6ee7b7' }}>SuanxinCPPBlock</code> 四大教学模式（<code style={{ color: '#6ee7b7' }}>demo</code> / <code style={{ color: '#6ee7b7' }}>lab</code> / <code style={{ color: '#6ee7b7' }}>challenge</code> / <code style={{ color: '#6ee7b7' }}>anim</code>）、本地 OJ 判题机与样式免疫防护。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#fbbf24', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={15} aria-hidden="true" /> @suanxin/cpp-examples
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    范例唯一数据源（<code style={{ color: '#fde68a' }}>packages/examples</code>）：内置 {officialCount} 个官方精选信奥与创意范例{communityCount > 0 ? `及 ${communityCount} 个社区作品` : ''}，支持 <code style={{ color: '#fde68a' }}>community/&lt;slug&gt;/</code> 自动扫描与按需异步加载器 <code style={{ color: '#fde68a' }}>loadExampleCode</code>。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#fb7185', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={15} aria-hidden="true" /> @suanxin/cm-power-mode
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    独立 CodeMirror 6 增强扩展（<code style={{ color: '#fda4af' }}>packages/cm-power-mode</code>）：零 GC 对象池粒子打击特效、连击 HUD 与 Web Audio 实时键击音效，可单独接入任意 CodeMirror 6 编辑器。
                  </p>
                </div>
              </div>

              <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#cbd5e1', margin: '22px 0 12px' }}>
                二、独立应用与 AI 生态（apps/ · mcp/ · skills/）
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '14px',
                }}
              >
                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#131c31', border: '1px solid #26354f' }}>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Globe size={15} aria-hidden="true" /> apps/site · 官网首页（/）
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    项目开源主站与核心能力展示页，与演练场、文档站由 <code style={{ color: '#6ee7b7' }}>scripts/assemble_pages.mjs</code> 统一组装发布到 GitHub Pages。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#131c31', border: '1px solid #26354f' }}>
                  <div style={{ color: '#38bdf8', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Terminal size={15} aria-hidden="true" /> apps/playground · Web IDE（/playground/）
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    完整在线 C++ IDE、桌面/移动端适配、实时作品广场（Showcase）与社区投稿入口；同步产出站点根目录 <code style={{ color: '#7dd3fc' }}>/llms.txt</code>。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#131c31', border: '1px solid #26354f' }}>
                  <div style={{ color: '#fbbf24', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={15} aria-hidden="true" /> apps/docs · 文档工坊（/docs/）
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    即当前页面，用于展示仓库架构、验证四大交互教学模式组件与查阅公开 Props 契约。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#131c31', border: '1px solid #26354f' }}>
                  <div style={{ color: '#c084fc', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Bot size={15} aria-hidden="true" /> mcp/ · @suanxin/cpp-mcp
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    零第三方运行依赖的独立 MCP Server（位于 pnpm workspace 外保持锁文件纯净），支持 <code style={{ color: '#d8b4fe' }}>npx @suanxin/cpp-mcp</code> 秒启，为 AI Agent 提供本地 C++ 执行、验证与 API 检索工具。
                  </p>
                </div>

                <div style={{ padding: '16px', borderRadius: '10px', backgroundColor: '#131c31', border: '1px solid #26354f' }}>
                  <div style={{ color: '#f472b6', fontWeight: 700, fontSize: '13px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Sparkles size={15} aria-hidden="true" /> skills/suanxincpp/ · 开源 Agent Skill
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1', lineHeight: 1.6 }}>
                    包含 <code style={{ color: '#f9a8d4' }}>SKILL.md</code> 与 <code style={{ color: '#f9a8d4' }}>references/</code>，直接向主流 AI 编程助手提供算心 C++ 语法速查、创意绘图 API 与 <code style={{ color: '#f9a8d4' }}>@suanxin/*</code> React 接入规范。
                  </p>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === 'components' && (
          <div
            role="tabpanel"
            aria-labelledby="docs-tab-components"
            style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}
          >
            {/* 四大教学模式快速定位 */}
            <div
              style={{
                padding: '16px 20px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  四大教学互动模式实景演练
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#94a3b8' }}>
                  统一由 <code style={{ color: '#34d399' }}>&lt;SuanxinCPPBlock /&gt;</code> 驱动，内置 Prism 静态高亮、CodeMirror 6 按需编辑、本地 OJ 判题与全局单运行槽位互斥。
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <a href="#mode-demo" style={{ padding: '5px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, color: '#d8b4fe', backgroundColor: 'rgba(168,85,247,0.14)', border: '1px solid rgba(168,85,247,0.35)', textDecoration: 'none' }}>
                  1. demo 魔法演示
                </a>
                <a href="#mode-lab" style={{ padding: '5px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, color: '#6ee7b7', backgroundColor: 'rgba(16,185,129,0.14)', border: '1px solid rgba(16,185,129,0.35)', textDecoration: 'none' }}>
                  2. lab 实验探究
                </a>
                <a href="#mode-challenge" style={{ padding: '5px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, color: '#fcd34d', backgroundColor: 'rgba(245,158,11,0.14)', border: '1px solid rgba(245,158,11,0.35)', textDecoration: 'none' }}>
                  3. challenge 随堂挑战
                </a>
                <a href="#mode-anim" style={{ padding: '5px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 600, color: '#7dd3fc', backgroundColor: 'rgba(14,165,233,0.14)', border: '1px solid rgba(14,165,233,0.35)', textDecoration: 'none' }}>
                  4. anim 经典动画
                </a>
              </div>
            </div>

            {/* 1. demo 魔法演示 */}
            <section
              id="mode-demo"
              style={{
                padding: '20px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#d8b4fe' }}>
                  <Film size={16} aria-hidden="true" /> 1. 魔法演示模式（suanxincpp-demo）
                </h3>
                <code style={{ fontSize: '11px', color: '#94a3b8', backgroundColor: '#020617', padding: '3px 8px', borderRadius: '6px', border: '1px solid #1e293b' }}>
                  ```suanxincpp-demo title="36 边旋转彩花" canvas=600x380
                </code>
              </div>
              <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: 0, lineHeight: 1.6 }}>
                滚动进入视口自动激活播放，顶部折叠只读源码，适合新课导入与可视化效果演示；通过 <code style={{ color: '#d8b4fe' }}>renderPlayerStage</code> 接入 <code style={{ color: '#d8b4fe' }}>@suanxin/cpp-creative</code> 创意舞台以支持海龟绘图与画布渲染。
              </p>
              <SuanxinCPPBlock
                code={SAMPLE_DEMO_CODE}
                language="suanxincpp-demo"
                meta='title="36 边旋转彩花" canvas=600x380'
                blockKey="doc-block-demo"
                renderPlayerStage={(props) => <CreativePlayerStage {...props} />}
              />
            </section>

            {/* 2. lab 实验探究 */}
            <section
              id="mode-lab"
              style={{
                padding: '20px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#6ee7b7' }}>
                  <FlaskConical size={16} aria-hidden="true" /> 2. 实验探究模式（suanxincpp-lab / cpp 等价）
                </h3>
                <code style={{ fontSize: '11px', color: '#94a3b8', backgroundColor: '#020617', padding: '3px 8px', borderRadius: '6px', border: '1px solid #1e293b' }}>
                  ```suanxincpp-lab title="两数之和与单步探究" input="18 24"
                </code>
              </div>
              <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: 0, lineHeight: 1.6 }}>
                未激活时以轻量 Prism 高亮预览，点击【进入实验】原地挂载 <strong>CodeMirror 6</strong> 编辑器、交互终端、预设输入、真单步调试与变量追踪面板；常规 <code style={{ color: '#6ee7b7' }}>cpp</code> / <code style={{ color: '#6ee7b7' }}>c++</code> 围栏与 <code style={{ color: '#6ee7b7' }}>suanxincpp-lab</code> 完全等价。
              </p>
              <SuanxinCPPBlock
                code={SAMPLE_LAB_CODE}
                language="suanxincpp-lab"
                meta='title="两数之和与单步探究" input="18 24"'
                blockKey="doc-block-lab"
                renderCanvas={(commands, width, height) => (
                  <StageRenderer commands={commands} width={width} height={height} />
                )}
              />
            </section>

            {/* 3. challenge 随堂挑战 */}
            <section
              id="mode-challenge"
              style={{
                padding: '20px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#fcd34d' }}>
                  <Trophy size={16} aria-hidden="true" /> 3. 随堂挑战模式（suanxincpp-challenge）
                </h3>
                <code style={{ fontSize: '11px', color: '#94a3b8', backgroundColor: '#020617', padding: '3px 8px', borderRadius: '6px', border: '1px solid #1e293b' }}>
                  ```suanxincpp-challenge reward=10 tests='[...]'
                </code>
              </div>
              <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: 0, lineHeight: 1.6 }}>
                点击【开始挑战】展开 CodeMirror 6 编辑器与内置本地 OJ 判题机。你可以先直接点【验证】查看未通过时的期望/实际输出 Diff，再把 <code style={{ color: '#fcd34d' }}>a - b</code> 改为 <code style={{ color: '#6ee7b7' }}>a + b</code> 重新验证通过！
              </p>
              <SuanxinCPPBlock
                code={SAMPLE_CHALLENGE_CODE}
                language="suanxincpp-challenge"
                meta={SAMPLE_CHALLENGE_META}
                blockKey="doc-block-challenge"
              />
            </section>

            {/* 4. anim 经典动画 */}
            <section
              id="mode-anim"
              style={{
                padding: '20px',
                borderRadius: '12px',
                backgroundColor: '#0f172a',
                border: '1px solid #1e293b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#7dd3fc' }}>
                  <Clapperboard size={16} aria-hidden="true" /> 4. 经典动画模式（suanxincpp-anim）
                </h3>
                <code style={{ fontSize: '11px', color: '#94a3b8', backgroundColor: '#020617', padding: '3px 8px', borderRadius: '6px', border: '1px solid #1e293b' }}>
                  {`\`\`\`suanxincpp-anim src="${currentAnimPreset.id}" title="${currentAnimPreset.title}"`}
                </code>
              </div>
              <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: 0, lineHeight: 1.6 }}>
                无需在文档正文贴大段 C++ 代码，仅通过 <code style={{ color: '#7dd3fc' }}>src="动画ID"</code> 即可直出循环播放舞台；配合 <code style={{ color: '#7dd3fc' }}>loadAnimCode=&#123;loadExampleCode&#125;</code> 按需从 <code style={{ color: '#7dd3fc' }}>@suanxin/cpp-examples</code> 加载源码，在 GitHub Pages 等子路径下同样零路径依赖。
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>切换内置动画 ID：</span>
                {ANIM_PRESETS.map((preset) => {
                  const active = preset.id === animPresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setAnimPresetId(preset.id)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        backgroundColor: active ? '#0284c7' : '#1e293b',
                        color: active ? '#ffffff' : '#cbd5e1',
                        border: active ? '1px solid #38bdf8' : '1px solid #334155',
                      }}
                    >
                      {preset.label} ({preset.id})
                    </button>
                  );
                })}
              </div>

              <SuanxinCPPBlock
                key={`doc-block-anim-${currentAnimPreset.id}`}
                code=""
                language="suanxincpp-anim"
                meta={`src="${currentAnimPreset.id}" title="${currentAnimPreset.title}" canvas=600x380`}
                blockKey={`doc-block-anim-${currentAnimPreset.id}`}
                loadAnimCode={loadExampleCode}
                renderPlayerStage={(props) => <CreativePlayerStage {...props} />}
              />
            </section>
          </div>
        )}

        {activeTab === 'syscall' && (
          <div
            role="tabpanel"
            aria-labelledby="docs-tab-syscall"
            style={{
              padding: '24px',
              borderRadius: '12px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                  通用宿主调用通道（Host Syscall）与 Rust 扩展注入（VmExtension）
                </h2>
                <p style={{ fontSize: '12px', color: '#94a3b8', margin: '6px 0 0 0', lineHeight: 1.6 }}>
                  核心内核只认标准 C++ 与统一的 <code style={{ color: '#38bdf8' }}>__host_syscall</code> 通道；海龟、几何、音频、图片等创意能力由创意包在引擎构造期以 Rust <code style={{ color: '#38bdf8' }}>VmExtension</code> 注入，不再向用户代码拼接任何明文前导头。
                </p>
              </div>
              <button
                type="button"
                onClick={copyHeader}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  backgroundColor: '#1e293b',
                  color: '#e2e8f0',
                  border: '1px solid #475569',
                  borderRadius: '6px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {copied ? <Check size={14} color="#10b981" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copied ? '已复制' : '复制示例代码'}</span>
              </button>
            </div>

            <div style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.85, marginBottom: '14px' }}>
              <div>· <strong style={{ color: '#cbd5e1' }}>微内核隔离</strong>：<code style={{ color: '#38bdf8' }}>packages/core/crate</code> 仅包含标准 C++ 词法/语法/VM 与 <code style={{ color: '#38bdf8' }}>CoreTraceSession</code>，严禁硬编码海龟、画布或音频指令。</div>
              <div>· <strong style={{ color: '#cbd5e1' }}>创意扩展</strong>：<code style={{ color: '#c084fc' }}>packages/creative/crate</code> 实现 <code style={{ color: '#c084fc' }}>VmExtension</code> 与 <code style={{ color: '#c084fc' }}>TraceSession</code>，注册 <code style={{ color: '#c084fc' }}>createCanvas</code> / <code style={{ color: '#c084fc' }}>fd</code> / <code style={{ color: '#c084fc' }}>rt</code> / <code style={{ color: '#c084fc' }}>music.*</code> / <code style={{ color: '#c084fc' }}>image.*</code>。</div>
              <div>· <strong style={{ color: '#cbd5e1' }}>无 COOP/COEP 降级</strong>：当浏览器未配置隔离响应头导致 <code style={{ color: '#34d399' }}>SharedArrayBuffer</code> 不可用时，仍通过会话机制支持真单步调试与实时 <code style={{ color: '#34d399' }}>cin</code>/<code style={{ color: '#34d399' }}>scanf</code>/<code style={{ color: '#34d399' }}>getline</code> 暂停恢复。</div>
              <div>· <strong style={{ color: '#cbd5e1' }}>前导层</strong>：<code style={{ color: '#38bdf8' }}>injectPrelude()</code> 原样透传用户源码，不污染行号映射。</div>
            </div>

            <pre
              style={{
                padding: '16px',
                borderRadius: '8px',
                backgroundColor: '#020617',
                border: '1px solid #1e293b',
                overflowX: 'auto',
                fontSize: '12px',
                lineHeight: 1.65,
                color: '#7dd3fc',
                margin: 0,
              }}
            >
              {SUANXINCPP_SYSCALL_SAMPLE}
            </pre>
          </div>
        )}

        {activeTab === 'api' && (
          <div
            role="tabpanel"
            aria-labelledby="docs-tab-api"
            style={{
              padding: '24px',
              borderRadius: '12px',
              backgroundColor: '#0f172a',
              border: '1px solid #1e293b',
            }}
          >
            <h2 id="api-table-heading" style={{ fontSize: '18px', fontWeight: 700, marginTop: 0, marginBottom: '12px' }}>
              组件使用与属性契约（Props Contract）
            </h2>

            <div
              tabIndex={0}
              role="region"
              aria-labelledby="api-table-heading"
              style={{ overflowX: 'auto', width: '100%' }}
            >
              <table
                style={{
                  width: '100%',
                  minWidth: '680px',
                  fontSize: '12px',
                  borderCollapse: 'collapse',
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr style={{ borderBottom: '1px solid #334155', color: '#94a3b8' }}>
                    <th scope="col" style={{ padding: '10px 8px' }}>组件 / 入口</th>
                    <th scope="col" style={{ padding: '10px 8px' }}>所属包</th>
                    <th scope="col" style={{ padding: '10px 8px' }}>关键 Props / 参数</th>
                    <th scope="col" style={{ padding: '10px 8px' }}>用途与说明</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <th scope="row" style={{ padding: '10px 8px', color: '#34d399', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      &lt;SuanxinCPPBlock /&gt;
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-helper
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      code, language, meta, blockKey, renderPlayerStage, loadAnimCode, renderCanvas
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      统一讲义代码块外壳，自动分发 demo / lab / challenge / anim 四种教学模式，内建 Prism 静态高亮与 CodeMirror 6 按需挂载。
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <th scope="row" style={{ padding: '10px 8px', color: '#34d399', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      &lt;SuanxinCPPLabStage /&gt;
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-helper
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      initialCode, defaultInput, canvasWidth, canvasHeight, autoRun, renderCanvas
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      响应式实验探究工作台，集成 CodeMirror 6、交互终端、预设输入、真单步调试与语句高亮追踪。
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <th scope="row" style={{ padding: '10px 8px', color: '#fbbf24', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      &lt;SuanxinCPPChallenge /&gt;
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-helper
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      initialCode, title, tests, reward, nextUrl, onNavigate
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      随堂微挑战组件，内建 CodeMirror 6 与本地 OJ 级多测试点规整比对判题，支持失败 Diff 与通关跳转。
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <th scope="row" style={{ padding: '10px 8px', color: '#c084fc', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      &lt;SuanxinCPPPlayerStage /&gt;
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-creative
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      mode, code, loadCode, animSrc, canvasWidth, canvasHeight, blockKey
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      创意引擎播放舞台，支持 demo 视口自动起播与 anim 循环播放，配合 SuanxinCPPBlock 的 renderPlayerStage 插槽无缝衔接海龟/画布/音频。
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #1e293b' }}>
                    <th scope="row" style={{ padding: '10px 8px', color: '#c084fc', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      &lt;StageRenderer /&gt;
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-creative
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      commands, width, height, hideHeader, zoomMode
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      高分屏离屏分层 Canvas 2D 画布，内置海龟光标、缩放工具栏、键鼠/触控事件监听与合成音频联动。
                    </td>
                  </tr>
                  <tr>
                    <th scope="row" style={{ padding: '10px 8px', color: '#38bdf8', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      loadExampleCode() / powerMode()
                    </th>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      @suanxin/cpp-examples &amp; cm-power-mode
                    </td>
                    <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: '#e2e8f0' }}>
                      loadExampleCode(idOrFilename) / powerMode(options?)
                    </td>
                    <td style={{ padding: '10px 8px', color: '#cbd5e1', lineHeight: 1.6 }}>
                      分别提供官方与社区范例的按需异步加载能力（可直接传入 SuanxinCPPBlock.loadAnimCode）以及 CodeMirror 6 粒子音效扩展。
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
