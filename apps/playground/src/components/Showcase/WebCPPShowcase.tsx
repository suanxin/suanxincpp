import React, { useState, useMemo, useEffect } from 'react';
import { EXAMPLE_LIST, ExampleMetadata, ExampleCode, getOrLoadExampleCode } from '../../examples';
import { ProjectCard } from './ProjectCard';
import { WebCPPPlayer } from '../WebCPPPlayer';
import { CodeEditor } from '../CodeEditor';
import { Sparkles, Search, X, Code, Play, LayoutGrid } from 'lucide-react';

export interface WebCPPShowcaseProps {
  projects?: (ExampleMetadata | ExampleCode)[];
  onForkToIDE?: (code: string) => void;
}

export const WebCPPShowcase: React.FC<WebCPPShowcaseProps> = ({
  projects = EXAMPLE_LIST,
  onForkToIDE,
}) => {
  // 单例运行哨兵：同一时刻仅允许 1 个活跃卡片播放，严格节约内存和 CPU
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // 剧场大屏弹窗状态
  const [theaterProject, setTheaterProject] = useState<(ExampleMetadata | ExampleCode) | null>(null);
  const [theaterTab, setTheaterTab] = useState<'canvas' | 'code'>('canvas');
  const [theaterCode, setTheaterCode] = useState<string | null>(null);

  // 异步按需拉取剧场模式的代码
  useEffect(() => {
    if (theaterProject) {
      setTheaterCode(null);
      let cancelled = false;
      getOrLoadExampleCode(theaterProject).then((c) => {
        if (!cancelled) setTheaterCode(c);
      });
      return () => {
        cancelled = true;
      };
    } else {
      setTheaterCode(null);
    }
  }, [theaterProject]);

  // 分类与搜索过滤
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['全部', ...Array.from(set)];
  }, [projects]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      const matchCat = selectedCategory === '全部' || p.category === selectedCategory;
      const matchSearch =
        !searchQuery ||
        p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [projects, selectedCategory, searchQuery]);

  return (
    <div className="flex flex-col w-full h-full bg-slate-950 text-slate-100 overflow-y-auto p-4 md:p-6 space-y-6">
      {/* 展厅顶栏：介绍与过滤 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-800 shrink-0">
        <div>
          <div className="flex items-center space-x-2">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">
              C++ 算法与创意作品展厅
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            同屏浏览多个精选信奥可视化作品，鼠标悬浮点击即可原地运行预览或全屏欣赏
          </p>
        </div>

        {/* 搜索与分类胶囊 */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* 搜索框 */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索作品名称或考点..."
              className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-emerald-500 transition w-48 sm:w-60"
            />
          </div>

          {/* 分类过滤器 */}
          <div className="flex items-center space-x-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1 rounded-lg transition font-medium text-xs ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 作品卡片网格列表 */}
      {filteredProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-500 space-y-2">
          <LayoutGrid className="w-10 h-10 stroke-1" />
          <p className="text-sm">未找到符合条件的作品</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredProjects.map((proj) => (
            <ProjectCard
              key={proj.id}
              project={proj}
              isActive={activeProjectId === proj.id}
              onActivate={() => setActiveProjectId(proj.id)}
              onDeactivate={() => setActiveProjectId(null)}
              onOpenTheater={() => {
                setActiveProjectId(null); // 打开剧场时释放原卡片
                setTheaterProject(proj);
                setTheaterTab('canvas');
              }}
            />
          ))}
        </div>
      )}

      {/* 剧场大屏沉浸弹窗 (Theater Modal) */}
      {theaterProject && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            {/* 剧场顶栏 */}
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-950/80 shrink-0">
              <div className="flex items-center space-x-3">
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {theaterProject.category}
                </span>
                <h3 className="font-bold text-sm text-slate-100">{theaterProject.title}</h3>
              </div>

              <div className="flex items-center space-x-3">
                {/* 视图切换：画布 / 代码 */}
                <div className="flex items-center bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs">
                  <button
                    onClick={() => setTheaterTab('canvas')}
                    className={`flex items-center space-x-1 px-3 py-1 rounded-md transition ${
                      theaterTab === 'canvas'
                        ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>动画渲染</span>
                  </button>
                  <button
                    onClick={() => setTheaterTab('code')}
                    className={`flex items-center space-x-1 px-3 py-1 rounded-md transition ${
                      theaterTab === 'code'
                        ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>查看源码</span>
                  </button>
                </div>

                {/* 导入到 IDE 编程 */}
                {onForkToIDE && (
                  <button
                    onClick={() => {
                      if (theaterCode) {
                        onForkToIDE(theaterCode);
                        setTheaterProject(null);
                      }
                    }}
                    disabled={!theaterCode}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-cyan-300 rounded-lg text-xs font-semibold border border-slate-700 transition cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>导入至开发 IDE</span>
                  </button>
                )}

                {/* 关闭按键 */}
                <button
                  onClick={() => setTheaterProject(null)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 剧场内容区 */}
            <div className="flex-1 min-h-0 bg-slate-950 overflow-hidden flex flex-col">
              {theaterCode !== null ? (
                theaterTab === 'canvas' ? (
                  <div className="w-full h-full">
                    <WebCPPPlayer
                      code={theaterCode}
                      defaultInput={theaterProject.defaultInput}
                      autoRun={true}
                      controlsVariant="inline"
                      showControls={true}
                      showMiniTerminalToggle={true}
                      hideCanvasHeader={true}
                      className="border-0 rounded-none bg-transparent"
                    />
                  </div>
                ) : (
                  <div className="w-full h-full">
                    <CodeEditor
                      code={theaterCode}
                      onChange={() => {}}
                      readOnly={true}
                    />
                  </div>
                )
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs font-mono">
                  正在载入范例源码...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default WebCPPShowcase;
