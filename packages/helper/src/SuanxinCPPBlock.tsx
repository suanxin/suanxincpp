import React, { useEffect, useMemo, useCallback, useState, memo, Suspense } from 'react';
import { useInView } from 'react-intersection-observer';
import {
  Copy, Check, Play, X, RotateCcw, Zap, FlaskConical, Trophy, Film, Clapperboard, Info,
} from 'lucide-react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { parseSuanxinCPPMeta, deriveBlockKey } from './suanxinCPPMeta';
import type { SuanxinCPPFenceMeta } from './suanxinCPPMeta';
import { warmupSuanxinCPPWasm } from '@suanxin/cpp-core';
import './style.css';

/** 按钮行内安全样式，免疫全局 button { background-color: var(--button-bg) } 红色污染 */
const btnStyle = (
  bg: string,
  color: string,
  border = 'transparent'
): React.CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: '4px',
  padding: '4px 9px',
  fontSize: '11px',
  fontWeight: 600,
  borderRadius: '6px',
  backgroundColor: bg,
  color: color,
  border: `1px solid ${border}`,
  cursor: 'pointer',
  lineHeight: 1.4,
  userSelect: 'none',
  transition: 'all 0.15s ease',
  boxSizing: 'border-box',
});

import SuanxinCPPLabStage from './SuanxinCPPLabStage';
import type { LabCloudFallback } from './SuanxinCPPLabStage';
import SuanxinCPPPlayerStage from './SuanxinCPPPlayerStage';
import type { SuanxinCPPPlayerStageProps } from './SuanxinCPPPlayerStage';
import SuanxinCPPChallenge from './SuanxinCPPChallenge';

const LabStage = SuanxinCPPLabStage;
const PlayerStage = SuanxinCPPPlayerStage;
const Challenge = SuanxinCPPChallenge;

export interface SuanxinCPPBlockProps {
  code: string;
  language?: string;
  codeStyle?: Record<string, any>;
  /** ReactMarkdown fence info 尾串（原始文本） */
  meta?: string;
  /** 块标识（Type 9 讲义传入 il-block-N；缺省由 title/代码哈希派生） */
  blockKey?: string;
  renderCanvas?: (drawCommands: any[], width: number, height: number) => React.ReactNode;
  renderPlayer?: (props: any) => React.ReactNode;
  /** 可选：替换默认播放舞台（例如接入 @suanxin/cpp-creative 的 SuanxinCPPPlayerStage 以支持海龟/画布/音频） */
  renderPlayerStage?: (
    props: Omit<SuanxinCPPPlayerStageProps, 'renderPlayer' | 'renderCanvas'>
  ) => React.ReactNode;
  /** 可选：自定义 anim 模式的源码异步加载器（如 @suanxin/cpp-examples 的 loadExampleCode），兼容子路径部署 */
  loadAnimCode?: (src: string) => Promise<string>;
  onNavigate?: (url: string) => void;
  onActivity?: (data: any) => void;
  cloudFallback?: LabCloudFallback;
}

const MODE_LABEL: Record<SuanxinCPPFenceMeta['mode'], { label: string; color: string }> = {
  demo: { label: '魔法演示', color: 'text-purple-400' },
  lab: { label: '实验探究', color: 'text-emerald-400' },
  challenge: { label: '随堂挑战', color: 'text-amber-400' },
  anim: { label: '经典动画', color: 'text-sky-400' },
};

const FenceIcon: Record<SuanxinCPPFenceMeta['mode'], React.ReactNode> = {
  demo: <Film size={13} />,
  lab: <FlaskConical size={13} />,
  challenge: <Trophy size={13} />,
  anim: <Clapperboard size={13} />,
};

/** 静态案例异步抓取函数（方案 B 外置资产） */
async function fetchStaticExample(src: string): Promise<string> {
  const clean = src.replace(/\.cpp$/i, '').trim();
  const res = await fetch(`/assets/suanxincpp/examples/${encodeURIComponent(clean)}.cpp`);
  if (res.ok) {
    return await res.text();
  }
  const res2 = await fetch(`/assets/suanxincpp/examples/${encodeURIComponent(clean)}`);
  if (res2.ok) {
    return await res2.text();
  }
  throw new Error(`无法从 /assets/suanxincpp/examples/ 加载案例 "${src}"`);
}

/** 静态只读代码预览（未激活态） */
const CodePreview: React.FC<{
  code: string;
  codeStyle?: Record<string, any>;
  maxHeight?: number;
}> = memo(({ code, codeStyle, maxHeight }) => (
  <SyntaxHighlighter
    style={codeStyle}
    language="cpp"
    PreTag="div"
    showLineNumbers={true}
    customStyle={{
      fontSize: '14px',
      overflowX: 'auto',
      padding: '12px',
      margin: 0,
      background: 'none',
      maxHeight: maxHeight ? `${maxHeight}px` : undefined,
    }}
  >
    {code}
  </SyntaxHighlighter>
));
CodePreview.displayName = 'CodePreview';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

/** 激活态外壳：模式徽标 + 奖励提示 + 重置/收起 */
const ShellHeader: React.FC<{
  mode: SuanxinCPPFenceMeta['mode'];
  title?: string;
  reward?: string | number;
  onReset?: () => void;
  onCollapse: () => void;
}> = ({ mode, title, reward, onReset, onCollapse }) => (
  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-900 border-b border-slate-700 text-xs text-slate-300 select-none">
    <div className="flex items-center gap-2 min-w-0">
      <span className={`inline-flex items-center gap-1 font-semibold truncate ${MODE_LABEL[mode].color}`}>
        {FenceIcon[mode]}
        {title ? `${MODE_LABEL[mode].label} · ${title}` : MODE_LABEL[mode].label}
      </span>
      {reward ? (
        <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60 text-[11px] font-medium">
          +{reward} 心能奖励
        </span>
      ) : (
        <span className="hidden lg:inline shrink-0 px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60 text-[11px]">
          教学体验环境 · 不计入官方判题成绩
        </span>
      )}
    </div>
    <div className="flex items-center gap-2 shrink-0">
      {onReset && (
        <button
          onClick={onReset}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '4px 8px',
            fontSize: '11px',
            borderRadius: '6px',
            backgroundColor: '#1e293b',
            color: '#cbd5e1',
            border: '1px solid #475569',
            cursor: 'pointer',
            lineHeight: '1.2',
            boxShadow: 'none',
          }}
          className="hover:!bg-slate-700 hover:!text-white hover:!border-slate-500 transition"
          title="恢复为初始代码"
        >
          <RotateCcw size={12} />
          <span>恢复初始代码</span>
        </button>
      )}
      <button
        onClick={onCollapse}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          padding: '4px 8px',
          fontSize: '11px',
          borderRadius: '6px',
          backgroundColor: '#1e293b',
          color: '#cbd5e1',
          border: '1px solid #475569',
          cursor: 'pointer',
          lineHeight: '1.2',
          boxShadow: 'none',
        }}
        className="hover:!bg-slate-700 hover:!text-white hover:!border-slate-500 transition font-medium"
        title="收起并退出运行模式"
      >
        <X size={12} />
        <span>收起</span>
      </button>
    </div>
  </div>
);

export const SuanxinCPPBlock: React.FC<SuanxinCPPBlockProps> = memo(
  ({
    code,
    language = 'cpp',
    codeStyle,
    meta = '',
    blockKey,
    renderCanvas,
    renderPlayer,
    renderPlayerStage,
    loadAnimCode: customLoadAnimCode,
    onNavigate,
    onActivity,
    cloudFallback,
  }) => {
    const [copied, setCopied] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [animDismissed, setAnimDismissed] = useState(false);
    const [sessionKey, setSessionKey] = useState(0);

    const parsed = useMemo(() => parseSuanxinCPPMeta(language, meta), [language, meta]);
    const mode = parsed.mode;
    const isDemo = mode === 'demo';
    const isAnim = mode === 'anim';
    const key = blockKey || deriveBlockKey(code, parsed.title);
    const isExplicitLab = /^suanxin/i.test(language);

    const activate = useCallback(() => {
      warmupSuanxinCPPWasm();
      setExpanded(true);
    }, []);

    const collapse = useCallback(() => {
      setExpanded(false);
    }, []);

    const onCopy = useCallback(async () => {
      setCopied(await copyText(code));
      setTimeout(() => setCopied(false), 1500);
    }, [code]);

    const handleReset = useCallback(() => {
      setSessionKey((s) => s + 1);
    }, []);

    // demo 块：滚动进入视口自动激活播放
    const { ref: viewRef, inView } = useInView({ threshold: 0.25 });
    const autoArmedRef = React.useRef(true);
    useEffect(() => {
      if (!isDemo) return;
      if (!inView) {
        autoArmedRef.current = true;
        return;
      }
      if (expanded || !autoArmedRef.current) return;
      autoArmedRef.current = false;
      activate();
    }, [isDemo, inView, expanded, activate]);

    const codeStyleProp = codeStyle || {};

    const inlineAnimCode = isAnim && code.trim() ? code : '';
    const hasAnimSource = Boolean(parsed.animSrc || inlineAnimCode);

    const loadAnimCode = useCallback(() => {
      if (!parsed.animSrc) {
        return Promise.reject(new Error('未指定动画资源标识'));
      }
      if (customLoadAnimCode) {
        return customLoadAnimCode(parsed.animSrc);
      }
      return fetchStaticExample(parsed.animSrc);
    }, [parsed.animSrc, customLoadAnimCode]);

    // ── anim 块：无代码内容，始终直出播放器 ──
    if (isAnim) {
      if (animDismissed) {
        return (
          <div className="flex items-center justify-between gap-2 my-3 px-3 py-2 rounded-lg border border-slate-700 bg-[#0f172a] text-xs text-slate-300 select-none">
            <span className={`inline-flex items-center gap-1 font-semibold truncate ${MODE_LABEL.anim.color}`}>
              <Clapperboard size={13} />
              {parsed.title ? `经典动画 · ${parsed.title}` : '经典动画'}
            </span>
            <button
              onClick={() => setAnimDismissed(false)}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-sky-200 bg-sky-950/70 hover:bg-sky-900/80 border border-sky-800 transition active:scale-95"
            >
              <Play size={12} className="fill-current" />
              重新打开
            </button>
          </div>
        );
      }
      return (
        <div className="suanxincpp-inline-container my-3 rounded-lg overflow-hidden border border-slate-700 bg-[#0f172a] shadow-lg">
          <ShellHeader
            mode="anim"
            title={parsed.title}
            reward={parsed.reward}
            onCollapse={() => setAnimDismissed(true)}
          />
          {hasAnimSource ? (
            <Suspense
              fallback={
                <div className="w-full py-14 flex items-center justify-center text-slate-400 text-xs bg-slate-950">
                  正在加载动画播放器...
                </div>
              }
            >
              {(() => {
                const stageProps = {
                  mode: 'anim' as const,
                  code: inlineAnimCode,
                  loadCode: inlineAnimCode ? undefined : loadAnimCode,
                  animSrc: parsed.animSrc,
                  title: parsed.title,
                  canvasWidth: parsed.canvasWidth,
                  canvasHeight: parsed.canvasHeight,
                  blockKey: key,
                  onActivity,
                };
                return renderPlayerStage ? (
                  renderPlayerStage(stageProps)
                ) : (
                  <PlayerStage
                    {...stageProps}
                    renderPlayer={renderPlayer}
                    renderCanvas={renderCanvas}
                  />
                );
              })()}
            </Suspense>
          ) : (
            <div className="px-3 py-4 text-xs text-amber-300 bg-amber-950/20 flex items-start gap-2">
              <Info size={14} className="shrink-0 mt-0.5" />
              <span>动画直引块需要书写 src="动画ID"，例如 ```suanxincpp-anim src="hanoi"</span>
            </div>
          )}
        </div>
      );
    }

    // ── demo / lab / challenge 激活态 ──
    if (expanded) {
      return (
        <div className="suanxincpp-inline-container my-3 rounded-lg overflow-hidden border border-slate-700 bg-[#0f172a] shadow-lg">
          <ShellHeader
            mode={mode}
            title={parsed.title}
            reward={parsed.reward}
            onReset={isDemo ? handleReset : undefined}
            onCollapse={collapse}
          />
          <Suspense
            fallback={
              <div className="w-full flex flex-col items-center justify-center gap-2 text-slate-400 py-14 bg-slate-950">
                <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-xs">加载 WebAssembly C++ 引擎中...</span>
              </div>
            }
          >
            {isDemo && (
              <details className="border-b border-slate-800 bg-[#0d1117]">
                <summary className="px-3 py-1.5 text-[11px] text-slate-400 cursor-pointer hover:text-slate-200 select-none">
                  查看演示代码（只读）
                </summary>
                <div className="max-h-64 overflow-auto">
                  <CodePreview code={code} codeStyle={codeStyleProp} />
                </div>
              </details>
            )}
            {mode === 'demo' ? (
              (() => {
                const stageProps = {
                  mode: 'demo' as const,
                  code,
                  title: parsed.title,
                  canvasWidth: parsed.canvasWidth,
                  canvasHeight: parsed.canvasHeight,
                  blockKey: key,
                  onActivity,
                };
                return renderPlayerStage ? (
                  renderPlayerStage(stageProps)
                ) : (
                  <PlayerStage
                    {...stageProps}
                    renderPlayer={renderPlayer}
                    renderCanvas={renderCanvas}
                  />
                );
              })()
            ) : mode === 'challenge' ? (
              <Challenge
                initialCode={code}
                title={parsed.title}
                tests={parsed.tests}
                reward={parsed.reward}
                nextUrl={parsed.nextUrl}
                blockKey={key}
                onNavigate={onNavigate}
                onActivity={onActivity}
              />
            ) : (
              <LabStage
                key={sessionKey}
                initialCode={code}
                defaultInput={parsed.input}
                canvasWidth={parsed.canvasWidth}
                canvasHeight={parsed.canvasHeight}
                blockKey={key}
                renderCanvas={renderCanvas}
                onActivity={onActivity}
                cloudFallback={cloudFallback}
              />
            )}
          </Suspense>
        </div>
      );
    }

    // ── 静态查看态：高亮代码 + 复制/启动按钮 ──
    const action =
      mode === 'demo'
        ? { icon: <Play size={12} className="fill-current" />, text: '观看演示', cls: 'bg-purple-600 hover:bg-purple-500', title: '观看动态演示动画' }
        : mode === 'challenge'
          ? { icon: <Trophy size={12} />, text: '开始挑战', cls: 'bg-amber-600 hover:bg-amber-500', title: '开始完成随堂微挑战' }
          : isExplicitLab
            ? { icon: <FlaskConical size={12} />, text: '进入实验', cls: 'bg-emerald-600 hover:bg-emerald-500', title: '在 suanxinCPP 中进入实验（零等待）' }
            : { icon: <Zap size={12} className="fill-current" />, text: '极速试跑', cls: 'bg-emerald-600/90 hover:bg-emerald-500', title: '在 suanxinCPP 中本地试跑（零等待）' };

    const hasHeader = !!(parsed.title || parsed.reward || isDemo || isExplicitLab || mode === 'challenge');

    return (
      <div
        ref={viewRef}
        data-testid="code-block"
        className="code-block relative group my-3 rounded-lg overflow-hidden border border-slate-800 bg-[#0d1117]"
      >
        {hasHeader && (
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-xs select-none">
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1 font-medium ${MODE_LABEL[mode].color}`}>
                {FenceIcon[mode]}
                {parsed.title || MODE_LABEL[mode].label}
              </span>
              {parsed.reward && (
                <span className="px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-700/60 text-[10px] font-medium">
                  +{parsed.reward} 心能
                </span>
              )}
            </div>
          </div>
        )}
        <div className={`absolute right-2 ${hasHeader ? 'top-1' : 'top-2'} z-10 flex items-center gap-1.5`}>
          <button
            style={btnStyle(
              mode === 'demo' ? '#9333ea' : mode === 'challenge' ? '#d97706' : '#059669',
              '#ffffff'
            )}
            className="transition-all duration-150 active:scale-95 shadow-md"
            onClick={activate}
            title={action.title}
            aria-label={action.text}
          >
            {action.icon}
            <span>{action.text}</span>
          </button>
          <button
            className="code-copy-btn-inline"
            style={{
              backgroundColor: 'var(--card-bg)',
              borderColor: 'var(--border-color)',
              color: 'var(--app-text)',
            }}
            onClick={onCopy}
            title={copied ? '已复制' : '复制代码'}
            aria-label={copied ? '已复制' : '复制代码'}
          >
            {copied ? <Check size={14} style={{ color: '#10b981' }} /> : <Copy size={14} />}
          </button>
        </div>
        <CodePreview code={code} codeStyle={codeStyleProp} />
      </div>
    );
  }
);

export default SuanxinCPPBlock;
