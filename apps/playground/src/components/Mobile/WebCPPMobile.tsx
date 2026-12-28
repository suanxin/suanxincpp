import React, { useState, useEffect, useRef } from 'react';
import { useWebCPPEngine } from '../../hooks/useWebCPPEngine';
import { StageRenderer, sharedAudioEngine } from '@suanxin/cpp-creative';
import { CodeEditor } from '../CodeEditor';
import { Terminal } from '../Terminal';
import { PlayerControls } from '../PlayerControls';
import { EXAMPLE_LIST, ExampleMetadata, ExampleCode, getOrLoadExampleCode } from '@suanxin/cpp-examples';
import {
  Play,
  RotateCcw,
  Code,
  Tv,
  Terminal as TermIcon,
  AlertCircle,
  Sparkles,
  Trash2,
  X,
  Minus,
} from 'lucide-react';

export interface WebCPPMobileProps {
  initialCode?: string;
  defaultInput?: string;
  exampleProject?: ExampleMetadata | ExampleCode;
  onCodeChange?: (code: string) => void;
  onExampleChange?: (example: ExampleMetadata | ExampleCode, loadedCode: string) => void;
  onShare?: () => void;
}

export const WebCPPMobile: React.FC<WebCPPMobileProps> = ({
  initialCode,
  defaultInput = '',
  exampleProject = EXAMPLE_LIST[0],
  onCodeChange,
  onExampleChange,
}) => {
  // 当前展示作品（支持在移动端顶栏直接下拉切换）
  const [activeProject, setActiveProject] = useState<ExampleMetadata | ExampleCode>(exampleProject);
  const lastSyncedCodeRef = useRef<string | undefined>(undefined);
  const hasBootstrappedRef = useRef<boolean>(false);
  const loadSeqRef = useRef<number>(0);

  // 控制台弹窗状态：与电脑端保持一致，默认最小化 (false)
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);

  // 核心解耦引擎驱动：智能感应 onRequestInput 时自动弹出控制台
  const engine = useWebCPPEngine({
    initialCode: initialCode || '',
    defaultInput: activeProject.defaultInput ?? defaultInput,
    autoRun: false,
    onRequestInput: () => {
      // 智能感应：程序等待键盘输入 (cin/scanf) 时，自动唤起控制台弹窗
      setIsTerminalOpen(true);
    },
  });

  // 外部传入 exampleProject 变化时同步标题与状态
  useEffect(() => {
    setActiveProject(exampleProject);
  }, [exampleProject]);

  // 挂载/卸载生命周期：兼容 React 18 StrictMode 重挂载并清理残余音频与异步竞态
  useEffect(() => {
    return () => {
      loadSeqRef.current += 1;
      hasBootstrappedRef.current = false;
      sharedAudioEngine.stopAll();
    };
  }, []);

  // 初次进入移动端或外部代码变更时同步并自动运行（跳过移动端自身编辑回传的代码）
  useEffect(() => {
    if (initialCode !== undefined) {
      if (!hasBootstrappedRef.current || initialCode !== lastSyncedCodeRef.current) {
        hasBootstrappedRef.current = true;
        loadSeqRef.current += 1;
        lastSyncedCodeRef.current = initialCode;
        engine.setCode(initialCode);
        engine.run(initialCode, activeProject.defaultInput ?? defaultInput);
      }
      return;
    }

    if (hasBootstrappedRef.current) return;
    hasBootstrappedRef.current = true;
    const seq = ++loadSeqRef.current;
    getOrLoadExampleCode(activeProject).then((loadedCode) => {
      if (seq !== loadSeqRef.current) return;
      lastSyncedCodeRef.current = loadedCode;
      engine.setCode(loadedCode);
      onCodeChange?.(loadedCode);
      engine.run(loadedCode, activeProject.defaultInput ?? defaultInput);
    });
  }, [initialCode]);

  // 在移动端顶栏下拉切换任意作品
  const handleSelectProject = async (projectId: string) => {
    const target = EXAMPLE_LIST.find((item) => item.id === projectId);
    if (!target) return;
    const seq = ++loadSeqRef.current;
    hasBootstrappedRef.current = true;
    sharedAudioEngine.unlock();
    sharedAudioEngine.stopAll();
    engine.reset();
    setActiveProject(target);
    const loadedCode = await getOrLoadExampleCode(target);
    if (seq !== loadSeqRef.current) return;
    lastSyncedCodeRef.current = loadedCode;
    engine.setCode(loadedCode);
    onExampleChange?.(target, loadedCode);
    setActiveTab('canvas');
    engine.run(loadedCode, target.defaultInput || '');
  };

  // 移动端编辑器修改代码并同步回外层
  const handleMobileCodeChange = (nextCode: string) => {
    lastSyncedCodeRef.current = nextCode;
    engine.setCode(nextCode);
    onCodeChange?.(nextCode);
  };

  // 顶部全屏 Tab 切换: 'canvas' (画布全屏) | 'editor' (代码编辑器全屏)
  const [activeTab, setActiveTab] = useState<'canvas' | 'editor'>('canvas');

  // 当用户在代码编辑器调整参数后点击运行，自动切换到画布全屏欣赏渲染成果
  const handleRunWithAutoSwitch = () => {
    sharedAudioEngine.unlock();
    sharedAudioEngine.stopAll();
    engine.run();
    setActiveTab('canvas');
  };

  return (
    <div className="relative flex flex-col w-full h-full bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* ── 移动端顶栏 (48px)：作品下拉切换、全屏 Tab 与控制台胶囊 ── */}
      <header className="flex items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800 shrink-0 gap-2">
        <div className="flex items-center space-x-2 min-w-0 flex-1">
          <div className="w-6 h-6 rounded-lg bg-emerald-600 flex items-center justify-center font-bold text-[11px] font-mono text-white shrink-0">
            C++
          </div>
          <select
            value={activeProject.id}
            onChange={(e) => handleSelectProject(e.target.value)}
            title="切换移动端演示作品"
            aria-label="切换移动端演示作品"
            className="min-w-0 flex-1 max-w-full bg-slate-950/80 border border-slate-700/80 hover:border-emerald-500/60 rounded-lg px-2 py-1 text-xs font-bold text-white outline-none cursor-pointer truncate"
          >
            {EXAMPLE_LIST.map((item) => (
              <option key={item.id} value={item.id} className="bg-slate-900 text-slate-100">
                {item.source === 'community' ? `[社区] ${item.title}` : item.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center space-x-2 shrink-0">
          {/* 顶部双态全屏切换 Tab */}
          <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              onClick={() => setActiveTab('canvas')}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                activeTab === 'canvas'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>画布</span>
            </button>

            <button
              onClick={() => setActiveTab('editor')}
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                activeTab === 'editor'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Code className="w-3.5 h-3.5" />
              <span>代码</span>
            </button>
          </div>

          {/* 控制台胶囊状态触发按钮 (默认最小化，点击可手动展开) */}
          <button
            onClick={() => setIsTerminalOpen(!isTerminalOpen)}
            title={isTerminalOpen ? '收起控制台' : '展开 Dev-C++ 控制台'}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold transition border ${
              engine.isWaitingForInput
                ? 'bg-emerald-500/25 text-emerald-300 border-emerald-500/50 animate-pulse shadow-sm shadow-emerald-500/20'
                : isTerminalOpen
                ? 'bg-slate-700 text-white border-slate-600'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:text-white hover:bg-slate-800'
            }`}
          >
            <TermIcon className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">控制台</span>
            {engine.isWaitingForInput ? (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping inline-block" />
            ) : engine.output.length > 0 ? (
              <span className="w-1.5 h-1.5 rounded-full bg-slate-500 inline-block" />
            ) : null}
          </button>
        </div>
      </header>

      {/* ── 主视口内容区 (根据 Tab 全屏切换) ── */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden">
        {/* 1. 画布全屏 */}
        {activeTab === 'canvas' && (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-slate-950">
            <div className="flex-1 w-full h-full min-h-0">
              <StageRenderer
                commands={engine.drawCommands}
                onClear={engine.clearCanvas}
                hideHeader={true}
                onMouseMove={engine.feedMouseMove}
                onMouseDown={engine.feedMouseDown}
                onMouseUp={engine.feedMouseUp}
                onKeyDown={engine.feedKeyDown}
                onKeyUp={engine.feedKeyUp}
              />
            </div>

            {/* 浮动在画布下方的半透明播放控制胶囊 */}
            <PlayerControls
              isRunning={engine.isRunning}
              isPaused={engine.isPaused}
              onRun={() => {
                sharedAudioEngine.unlock();
                sharedAudioEngine.stopAll();
                engine.run();
              }}
              onPause={engine.pause}
              onResume={engine.resume}
              onStop={() => {
                sharedAudioEngine.stopAll();
                engine.stop();
              }}
              onReset={() => {
                sharedAudioEngine.stopAll();
                engine.reset();
              }}
              onStep={() => engine.step()}
              variant="overlay"
            />
          </div>
        )}

        {/* 2. 代码编辑器全屏 (使用 Monaco Editor，支持随心调整参数参与互动) */}
        {activeTab === 'editor' && (
          <div className="relative w-full h-full flex flex-col">
            <div className="flex-1 min-h-0">
              <CodeEditor
                code={engine.code}
                onChange={handleMobileCodeChange}
                currentLine={engine.currentLine}
                diagnosticError={engine.diagnosticError}
                readOnly={false}
                fileName={activeProject.filename.split('/').pop() || 'main.cpp'}
                scriptTitle={activeProject.title}
              />
            </div>

            {/* 编辑器底部常驻操作条 */}
            <div className="flex items-center justify-between px-3 py-2 bg-slate-900/95 border-t border-slate-800 shrink-0">
              <div className="flex items-center space-x-1.5 text-xs text-slate-400">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">微调代码参数后点击运行</span>
                <span className="sm:hidden">改参后点击</span>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={engine.reset}
                  title="复位清空状态"
                  className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>复位</span>
                </button>

                <button
                  onClick={handleRunWithAutoSwitch}
                  title="执行代码并切回画布全屏看效果"
                  className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-900/40 active:scale-95 transition"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>运行并看效果 ▶</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 全局报错气泡条 (若存在语法/执行错误) */}
        {engine.diagnosticError && (
          <div
            onClick={() => setActiveTab('editor')}
            className="absolute top-2 left-2 right-2 z-30 flex items-center justify-between p-2.5 rounded-xl bg-rose-950/90 border border-rose-600/60 text-rose-200 text-xs shadow-xl backdrop-blur cursor-pointer animate-shake"
          >
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="line-clamp-1">
                行 {engine.diagnosticError.line}: {engine.diagnosticError.message}
              </span>
            </div>
            <span className="text-[11px] underline text-rose-300 shrink-0 ml-2">
              去修改
            </span>
          </div>
        )}

        {/* ── 智能感应 Dev-C++ 控制台移动端弹窗 (默认最小化，支持输入自动唤起) ── */}
        {isTerminalOpen && (
          <>
            {/* 半透明遮罩 (点击可快速最小化收起) */}
            <div
              onClick={() => setIsTerminalOpen(false)}
              className="absolute inset-0 z-40 bg-black/50 backdrop-blur-xs transition-opacity"
            />

            {/* 底部抽屉式智能终端弹窗 */}
            <div className="absolute bottom-0 inset-x-0 z-50 h-[58%] max-h-[80%] flex flex-col bg-slate-900 border-t border-slate-700 rounded-t-2xl shadow-2xl overflow-hidden animate-slideUp">
              {/* 顶部轻巧手柄与标题栏 */}
              <div className="flex flex-col bg-slate-950/90 border-b border-slate-800 shrink-0 select-none">
                {/* 居中把手 */}
                <div className="w-10 h-1 bg-slate-700/80 rounded-full mx-auto mt-2" />

                <div className="flex items-center justify-between px-4 py-2">
                  <div className="flex items-center space-x-2">
                    <TermIcon className="w-4 h-4 text-emerald-400" />
                    <span className="font-bold text-xs text-white">Dev-C++ 控制台</span>
                    {engine.isWaitingForInput ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                        等待输入 (cin/scanf)...
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400 bg-slate-800/60 px-1.5 py-0.5 rounded border border-slate-700/40">
                        就绪
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-1">
                    <button
                      onClick={engine.clearOutput}
                      title="清空控制台输出"
                      className="p-1.5 text-slate-400 hover:text-rose-300 hover:bg-slate-800 rounded transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setIsTerminalOpen(false)}
                      title="最小化收起控制台"
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setIsTerminalOpen(false)}
                      title="关闭控制台"
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* 控制台内容区 */}
              <div className="flex-1 min-h-0 bg-slate-950 overflow-hidden">
                <Terminal
                  output={engine.output}
                  isWaitingForInput={engine.isWaitingForInput}
                  onSendInput={engine.sendInput}
                  onClear={engine.clearOutput}
                  hideHeader={true}
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
};
export default WebCPPMobile;
