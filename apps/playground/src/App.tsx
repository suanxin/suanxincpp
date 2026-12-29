import React, { useState } from 'react';
import { EXAMPLE_LIST, ExampleMetadata, ExampleCode } from '@suanxin/cpp-examples';
import { sharedAudioEngine } from '@suanxin/cpp-creative';
import { WebCPPRunner } from './components/WebCPPRunner';
import { WebCPPShowcase } from './components/Showcase/WebCPPShowcase';
import { WebCPPMobile } from './components/Mobile/WebCPPMobile';
import { CheatSheetModal } from './components/CheatSheetModal';
import { HelpCircle, Monitor, LayoutGrid, Smartphone, ArrowLeft } from 'lucide-react';

type ScenarioMode = 'ide' | 'showcase' | 'mobile';

function parseInitialParams(): { tab: ScenarioMode; project: ExampleMetadata | ExampleCode } {
  if (typeof window === 'undefined') {
    return { tab: 'ide', project: EXAMPLE_LIST[0] };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTab = params.get('tab');
  const tab: ScenarioMode =
    rawTab === 'showcase' || rawTab === 'mobile' || rawTab === 'ide' ? rawTab : 'ide';
  const rawExample = params.get('example');
  const matched = rawExample ? EXAMPLE_LIST.find((ex) => ex.id === rawExample) : undefined;
  return { tab, project: matched || EXAMPLE_LIST[0] };
}

export const App: React.FC = () => {
  const [initialParams] = useState(() => parseInitialParams());
  const [isEmbedded] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  });
  // 核心场景模式：'ide' (电脑端开发) | 'showcase' (作品展示展厅) | 'mobile' (移动端分享互动)
  const [scenario, setScenario] = useState<ScenarioMode>(() => initialParams.tab);
  const [layout, setLayout] = useState<'full' | 'compact' | 'split'>('full');
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [selectedProject, setSelectedProject] = useState<ExampleMetadata | ExampleCode>(
    () => initialParams.project
  );
  const [currentCode, setCurrentCode] = useState<string | undefined>(undefined);

  const syncScenarioUrl = (nextTab: ScenarioMode) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', nextTab);
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const handleSwitchScenario = (next: ScenarioMode) => {
    if (next !== scenario) {
      sharedAudioEngine.stopAll();
      setScenario(next);
      syncScenarioUrl(next);
    }
  };

  // 从展厅导入代码与作品信息至开发 IDE
  const handleForkToIDE = (forkedCode: string, project?: ExampleMetadata | ExampleCode) => {
    sharedAudioEngine.stopAll();
    if (project) {
      setSelectedProject(project);
    }
    setCurrentCode(forkedCode);
    setScenario('ide');
    syncScenarioUrl('ide');
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* 顶部主导航栏 */}
      <header className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 shrink-0 select-none">
        <div className="flex items-center space-x-3">
          {!isEmbedded && (
            <a
              href="../"
              target="_top"
              title="返回算心 C++ 官网首页"
              className="flex items-center space-x-1 px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-emerald-300 hover:bg-slate-800 border border-transparent hover:border-slate-700 transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">官网首页</span>
            </a>
          )}
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold font-mono shadow-md shadow-emerald-700/20 shrink-0">
            C++
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-sm tracking-wide text-white">算心CPP (SuanxinCPP)</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-medium border border-emerald-500/30">
                网页 C++即时创意引擎
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden lg:block">
              信奥赛 (CSP-J/NOIP) 算法可视化教学平台与多场景运行底座
            </p>
          </div>
        </div>

        {/* 核心场景选择器 (三大应用场景) */}
        <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
          <button
            onClick={() => handleSwitchScenario('ide')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'ide'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">1. 电脑端开发</span>
            <span className="sm:hidden">开发 IDE</span>
          </button>

          <button
            onClick={() => handleSwitchScenario('showcase')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'showcase'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">2. 作品展示展厅</span>
            <span className="sm:hidden">作品展厅</span>
          </button>

          <button
            onClick={() => handleSwitchScenario('mobile')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'mobile'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">3. 移动端分享</span>
            <span className="sm:hidden">手机端</span>
          </button>
        </div>

        {/* 辅助操作与速查 */}
        <div className="flex items-center space-x-2">
          {scenario === 'ide' && (
            <div className="hidden md:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs text-slate-400">
              <button
                onClick={() => setLayout('full')}
                className={`px-2.5 py-1 rounded-md transition ${
                  layout === 'full' ? 'bg-slate-800 text-emerald-300 font-medium' : 'hover:text-slate-200'
                }`}
              >
                全屏 IDE
              </button>
              <button
                onClick={() => setLayout('compact')}
                className={`px-2.5 py-1 rounded-md transition ${
                  layout === 'compact' ? 'bg-slate-800 text-cyan-300 font-medium' : 'hover:text-slate-200'
                }`}
              >
                嵌入布局
              </button>
            </div>
          )}

          <button
            onClick={() => setShowCheatSheet(true)}
            className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition border border-slate-700"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">语法速查</span>
          </button>
        </div>
      </header>

      {/* 主界面核心区：根据场景加载相应容器 */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {/* 场景 1：主要开发编码 (电脑端完整 IDE，不自动预填输入以便在控制台体验真实交互) */}
        {scenario === 'ide' && (
          <div className="w-full h-full p-2.5">
            <WebCPPRunner
              initialCode={currentCode}
              selectedExampleId={selectedProject.id}
              onCodeChange={setCurrentCode}
              onExampleChange={setSelectedProject}
              layout={layout}
            />
          </div>
        )}

        {/* 场景 2：作品展示 (同屏多作品卡片与轻量播放器) */}
        {scenario === 'showcase' && (
          <div className="w-full h-full">
            <WebCPPShowcase onForkToIDE={handleForkToIDE} />
          </div>
        )}

        {/* 场景 3：移动端分享 (全屏画布/代码/终端 Tab 切换) */}
        {scenario === 'mobile' && (
          <div className="w-full h-full flex items-center justify-center bg-slate-950/50 p-0 sm:p-4">
            {/* 在大屏浏览器上以手机标准比例模拟容器呈现，手机上则自适应 100% 满屏 */}
            <div className="w-full h-full sm:max-w-md sm:h-[88vh] sm:rounded-3xl sm:border sm:border-slate-800 sm:shadow-2xl overflow-hidden bg-slate-950 flex flex-col">
              <WebCPPMobile
                initialCode={currentCode}
                defaultInput={selectedProject.defaultInput}
                exampleProject={selectedProject}
                onCodeChange={setCurrentCode}
                onExampleChange={(proj, loadedCode) => {
                  setSelectedProject(proj);
                  setCurrentCode(loadedCode);
                }}
              />
            </div>
          </div>
        )}
      </main>

      {/* 语法速查弹窗 */}
      <CheatSheetModal
        isOpen={showCheatSheet}
        onClose={() => setShowCheatSheet(false)}
      />
    </div>
  );
};
export default App;
