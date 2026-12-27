import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Zap, Play, Square, RotateCcw, Check, X, Trophy, Rocket, Copy, CheckCheck, Sparkles } from 'lucide-react';
import { useSuanxinCPPEngine, SUANXINCPP_WASM_URL, acquireRunSlot, releaseRunSlot } from '@suanxin/cpp-core';
import { CodeEditor } from './CodeEditor';
import { compareTestOutput } from './suanxinCPPJudge';
import type { SuanxinCPPTestcase } from './suanxinCPPMeta';

/**
 * 随堂挑战块（challenge）：学生就地修复/补全代码，点击【验证】后
 * 逐组执行本地公开样例，文本比对采用判题机级归一化规则；
 * 全部通过 → 撒花徽章 + 心能奖励 + 跳题正式提交入口；未通过 → 期望 vs 实际并排 Diff。
 */

export interface SuanxinCPPChallengeProps {
  initialCode: string;
  title?: string;
  tests?: SuanxinCPPTestcase[];
  reward?: number;
  nextUrl?: string;
  blockKey: string;
  onNavigate?: (url: string) => void;
  onActivity?: (data: { src: 'suanxincpp'; mode: 'challenge'; blockKey: string; status: 'run' | 'pass' | 'fail'; testCount?: number }) => void;
}

interface CaseOutcome {
  index: number;
  input: string;
  expect: string;
  passed: boolean;
  actual: string;
  error?: string;
  exitCode: number;
}

interface PendingRun {
  token: number;
  resolve: (out: { exitCode: number; actual: string; error?: string }) => void;
}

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

const WAIT_TIMEOUT_MS = 30000;

export const SuanxinCPPChallenge: React.FC<SuanxinCPPChallengeProps> = ({
  initialCode,
  title,
  tests = [],
  reward = 10,
  nextUrl,
  blockKey,
  onNavigate,
  onActivity,
}) => {
  const [editorCode, setEditorCode] = useState(initialCode);
  const [outcomes, setOutcomes] = useState<CaseOutcome[]>([]);
  const [verifying, setVerifying] = useState(false);
  const [runningFree, setRunningFree] = useState(false);
  const [copied, setCopied] = useState(false);
  const allPassed = outcomes.length > 0 && outcomes.every((o) => o.passed);
  const codeRef = useRef(editorCode);
  const mountedRef = useRef(true);
  useEffect(() => {
    codeRef.current = editorCode;
  }, [editorCode]);

  // 运行期间累积 stdout；错误文案单独保留（编译失败/运行异常时作为“实际输出”展示）
  const accOutRef = useRef('');
  const lastErrRef = useRef('');
  const pendingRunRef = useRef<PendingRun | null>(null);
  const watchTimerRef = useRef<number | null>(null);
  const tokenRef = useRef(0);
  const passCodeRef = useRef<string | null>(null);

  const engine = useSuanxinCPPEngine({
    initialCode,
    autoRun: false,
    wasmUrl: SUANXINCPP_WASM_URL,
    interactive: false,
    onOutput: (text) => {
      if (pendingRunRef.current) {
        accOutRef.current += text;
      }
    },
    onError: (err) => {
      lastErrRef.current = err;
      finishPending({ exitCode: 1, actual: accOutRef.current || err, error: err });
    },
    onFinished: (exitCode) => {
      finishPending({ exitCode, actual: accOutRef.current });
    },
  });

  const clearWatchdog = () => {
    if (watchTimerRef.current !== null) {
      clearTimeout(watchTimerRef.current);
      watchTimerRef.current = null;
    }
  };

  const finishPending = useCallback((out: { exitCode: number; actual: string; error?: string }) => {
    const p = pendingRunRef.current;
    if (!p) return;
    pendingRunRef.current = null;
    clearWatchdog();
    engine.stop();
    p.resolve(out);
  }, [engine]);

  /** 被其它块抢占时的回调：立即中止本次验证并释放 */
  const handlePreempted = useCallback(() => {
    if (pendingRunRef.current) {
      engine.pause();
      finishPending({
        exitCode: 1,
        actual: accOutRef.current || '(运行已被其它演示抢占暂停)',
        error: '已暂停',
      });
    }
  }, [engine, finishPending]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearWatchdog();
      releaseRunSlot(blockKey);
    };
  }, [blockKey]);

  /** 单次执行：预置输入 → run → 等待终态回调（成功/错误/超时） */
  const execOnce = useCallback(
    (source: string, input: string): Promise<{ exitCode: number; actual: string; error?: string }> =>
      new Promise((resolve) => {
        const token = ++tokenRef.current;
        accOutRef.current = '';
        lastErrRef.current = '';
        pendingRunRef.current = { token, resolve };

        acquireRunSlot(blockKey, handlePreempted);

        try {
          engine.sendInput(input);
          engine.clearOutput();
          engine.run(source);
        } catch (e: any) {
          finishPending({ exitCode: 1, actual: e?.message || '启动失败', error: e?.message });
          return;
        }

        watchTimerRef.current = window.setTimeout(() => {
          if (pendingRunRef.current?.token === token) {
            finishPending({
              exitCode: -1,
              actual: accOutRef.current || '(运行超时 30s，请检查死循环)',
              error: '运行超时 (30s)',
            });
          }
        }, WAIT_TIMEOUT_MS);
      }),
    [blockKey, engine, finishPending, handlePreempted]
  );

  const handleVerify = useCallback(async () => {
    if (verifying || tests.length === 0) return;
    setVerifying(true);
    setOutcomes([]);
    const snapshot = codeRef.current;
    const results: CaseOutcome[] = [];

    for (let i = 0; i < tests.length; i++) {
      if (!mountedRef.current) return;
      const tc = tests[i];
      const res = await execOnce(snapshot, tc.input);
      const passed = res.exitCode === 0 && compareTestOutput(res.actual, tc.expect);
      results.push({
        index: i,
        input: tc.input,
        expect: tc.expect,
        passed,
        actual: res.actual,
        error: res.error,
        exitCode: res.exitCode,
      });
      setOutcomes([...results]);
      if (!passed) {
        // 短路：遇错即停，集中精力让学生排查首个失败点
        break;
      }
    }

    if (!mountedRef.current) return;
    setVerifying(false);
    releaseRunSlot(blockKey);
    const success = results.every((r) => r.passed);
    if (success) {
      passCodeRef.current = snapshot;
    }
    onActivity?.({
      src: 'suanxincpp',
      mode: 'challenge',
      blockKey,
      status: success ? 'pass' : 'fail',
      testCount: tests.length,
    });
  }, [verifying, tests, execOnce, blockKey, onActivity]);

  const handleFreeRun = useCallback(async () => {
    if (verifying) return;
    setRunningFree(true);
    setOutcomes([]);
    passCodeRef.current = null;
    await execOnce(codeRef.current, '');
    if (!mountedRef.current) return;
    setRunningFree(false);
    releaseRunSlot(blockKey);
    onActivity?.({ src: 'suanxincpp', mode: 'challenge', blockKey, status: 'run' });
  }, [verifying, execOnce, blockKey, onActivity]);

  const handleStop = useCallback(() => {
    clearWatchdog();
    engine.stop();
    if (pendingRunRef.current) {
      pendingRunRef.current.resolve({
        exitCode: 1,
        actual: accOutRef.current || '(用户手动终止)',
        error: '手动终止',
      });
      pendingRunRef.current = null;
    }
    setVerifying(false);
    setRunningFree(false);
    releaseRunSlot(blockKey);
  }, [blockKey, engine]);

  const isCodeModified = editorCode !== initialCode;
  const isBusy = verifying || runningFree;

  const handleResetCode = useCallback(() => {
    setEditorCode(initialCode);
    setOutcomes([]);
    passCodeRef.current = null;
  }, [initialCode]);

  const showOutputPanel =
    !verifying && outcomes.length === 0 && !runningFree && engine.output.length > 0;

  const jumpToProblem = useCallback(() => {
    if (!nextUrl) return;
    onActivity?.({ src: 'suanxincpp', mode: 'challenge', blockKey, status: 'run' });
    if (/^https?:\/\//.test(nextUrl)) {
      window.open(nextUrl, '_blank', 'noopener');
      return;
    }
    if (onNavigate) {
      onNavigate(nextUrl);
    } else {
      window.location.href = nextUrl;
    }
  }, [nextUrl, onNavigate, blockKey, onActivity]);

  const handleCopyAndJump = useCallback(async () => {
    await copyText(codeRef.current);
    jumpToProblem();
  }, [jumpToProblem]);

  return (
    <div className="suanxincpp-challenge">
      {/* 标题说明行 */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-slate-900/70 border-b border-slate-800 text-xs text-slate-300 select-none">
        <span className="inline-flex items-center gap-1.5">
          <Trophy size={14} className="text-amber-400" />
          <span className="font-semibold text-amber-300">
            {title ? `随堂挑战 · ${title}` : '随堂挑战'}
          </span>
          <span className="text-slate-500">
            {tests.length > 0
              ? `共 ${tests.length} 组公开样例 · 全部通过即挑战成功`
              : '未配置测试样例'}
          </span>
        </span>
        <span className="hidden sm:inline text-slate-500">
          本地验证不计入官方判题成绩
        </span>
      </div>

      {/* 编辑器 */}
      <div
        className="border-b border-slate-800"
        style={{
          height: '280px',
          minHeight: '260px',
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <CodeEditor
          code={editorCode}
          onChange={(v) => {
            setEditorCode(v);
            if (passCodeRef.current !== null && v !== passCodeRef.current) {
              passCodeRef.current = null; // 代码修改后过期旧的通过徽章
            }
          }}
          readOnly={verifying}
          currentLine={engine.currentLine}
          diagnosticError={engine.diagnosticError}
        />
      </div>

      {/* 操作行 */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-900/50 border-b border-slate-800 overflow-x-auto">
        {isBusy ? (
          <button
            onClick={handleStop}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-rose-200 bg-rose-950/80 hover:bg-rose-900 border border-rose-800 shadow transition active:scale-95 shrink-0"
            title="终止当前程序执行"
          >
            <Square size={13} className="fill-current text-rose-400" />
            <span>停止</span>
          </button>
        ) : (
          <>
            <button
              onClick={handleVerify}
              disabled={tests.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 disabled:opacity-40 shadow transition active:scale-95 shrink-0"
              title="逐组运行公开样例并比对输出"
            >
              <Zap size={14} className="fill-current" />
              <span>⚡ 验证挑战</span>
            </button>
            <button
              onClick={handleFreeRun}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 transition active:scale-95 shrink-0"
              title="先自由试跑，观察当前输出"
            >
              <Play size={13} className="fill-current" />
              <span>试跑</span>
            </button>
          </>
        )}
        <button
          onClick={handleResetCode}
          disabled={!isCodeModified || isBusy}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium border transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
          style={{
            backgroundColor: isCodeModified && !isBusy ? '#1e293b' : 'transparent',
            borderColor: isCodeModified && !isBusy ? '#0284c7' : '#334155',
            color: isCodeModified && !isBusy ? '#38bdf8' : '#64748b',
          }}
          title={isCodeModified ? '恢复为初始任务模板' : '当前代码已是初始模板'}
        >
          <RotateCcw size={13} />
          <span>恢复初始代码</span>
        </button>
        <span className="ml-auto text-[11px] text-slate-500 shrink-0">
          {allPassed
            ? '🎉 全部达成！'
            : outcomes.some((o) => !o.passed)
              ? `第 ${outcomes.find((o) => !o.passed)!.index + 1} 组未通过，修复后重新验证`
              : ''}
        </span>
      </div>

      {/* 全通过徽章 + 心能奖励 + 跳题 */}
      {allPassed && passCodeRef.current === editorCode && (
        <div className="px-4 py-3 bg-gradient-to-r from-emerald-950/80 to-slate-900 border-b border-emerald-500/50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center justify-center border border-emerald-400/40 animate-pulse">
                <Sparkles size={18} />
              </span>
              <div>
                <div className="text-emerald-300 font-bold text-sm flex items-center gap-1.5">
                  🎉 随堂挑战全部达成！太棒啦！
                </div>
                <div className="text-emerald-400/80 text-xs flex items-center gap-1 mt-0.5">
                  <span>恭喜解锁</span>
                  <span className="px-1.5 py-0.2 bg-amber-950/70 border border-amber-500/50 text-amber-300 rounded font-semibold text-[11px]">
                    +{reward} 心能代币
                  </span>
                  <span>，已自动存入成长档案！</span>
                </div>
              </div>
            </div>
            {nextUrl && (
              <span className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleCopyAndJump}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow transition active:scale-95"
                  title="复制当前代码并跳转到题目页正式提交判题"
                >
                  <Rocket size={14} />
                  去题目正式提交 →
                </button>
                <button
                  onClick={() => copyText(codeRef.current).then((ok) => setCopied(ok))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] text-emerald-200 bg-emerald-900/70 hover:bg-emerald-800 border border-emerald-700/60 transition"
                >
                  {copied ? <CheckCheck size={13} /> : <Copy size={13} />}
                  {copied ? '已复制' : '复制代码'}
                </button>
              </span>
            )}
          </div>
        </div>
      )}

      {/* 试跑输出（自由试跑模式） */}
      {showOutputPanel && (
        <pre className="px-3 py-2 text-[12px] leading-relaxed font-mono text-emerald-200 whitespace-pre-wrap break-all max-h-44 overflow-auto bg-[#0d1117]">
          {engine.output}
        </pre>
      )}

      {/* 传统样例逐组结果面板 */}
      {outcomes.length > 0 && (
        <div className="divide-y divide-slate-800">
          {outcomes.map((o) => (
            <div key={o.index} className="px-3 py-2.5">
              <div className="flex items-center gap-2 text-xs mb-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                    o.passed
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {o.passed ? <Check size={12} /> : <X size={12} />}
                  样例 {o.index + 1} {o.passed ? '通过' : '未通过'}
                </span>
                {o.error && (
                  <span className="px-1.5 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800/60 text-[10px]">
                    {o.error}
                  </span>
                )}
                {o.input !== '' && (
                  <span className="text-slate-500 truncate max-w-[45%]" title={o.input}>
                    输入: {o.input.replace(/\n/g, '\\n')}
                  </span>
                )}
              </div>

              {!o.passed && (
                <div className="grid sm:grid-cols-2 gap-2">
                  <div className="rounded bg-slate-900/70 border border-slate-800 overflow-hidden">
                    <div className="px-2 py-1 bg-slate-800/80 text-[10px] text-slate-400">期望输出</div>
                    <pre className="p-2 text-[12px] font-mono text-slate-200 whitespace-pre-wrap break-all max-h-36 overflow-auto">
                      {o.expect || '(空)'}
                    </pre>
                  </div>
                  <div className="rounded bg-slate-900/70 border border-rose-900/50 overflow-hidden">
                    <div className="px-2 py-1 bg-rose-950/60 text-[10px] text-rose-300">实际输出</div>
                    <pre className="p-2 text-[12px] font-mono text-rose-200 whitespace-pre-wrap break-all max-h-36 overflow-auto">
                      {o.actual || '(空)'}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 调试信息辅助：诊断错误展示 */}
      {engine.diagnosticError && outcomes.length === 0 && !verifying && (
        <div className="px-3 py-2 text-[12px] text-rose-300 bg-rose-950/30 border-t border-rose-900/40">
          编译错误 L{engine.diagnosticError.line}: {engine.diagnosticError.message}
        </div>
      )}
    </div>
  );
};

export default SuanxinCPPChallenge;
