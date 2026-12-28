import React, { useState, useMemo, useEffect } from 'react';
import { EXAMPLE_LIST, ExampleMetadata, ExampleCode, getOrLoadExampleCode } from '@suanxin/cpp-examples';
import { ProjectCard } from './ProjectCard';
import { SubmitProjectModal } from './SubmitProjectModal';
import { WebCPPPlayer } from '../WebCPPPlayer';
import { CodeEditor } from '../CodeEditor';
import { SUBMISSION_CONFIG } from '../../utils/submission';
import {
  Sparkles,
  Search,
  X,
  Code,
  Play,
  LayoutGrid,
  Upload,
  Users,
  Award,
  User,
  ExternalLink,
  BookOpen,
} from 'lucide-react';

export interface WebCPPShowcaseProps {
  projects?: (ExampleMetadata | ExampleCode)[];
  onForkToIDE?: (code: string, project?: ExampleMetadata | ExampleCode) => void;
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

  // 投稿弹窗状态
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // 分区过滤：官方精选 vs 社区作品
  const [sectionTab, setSectionTab] = useState<'official' | 'community'>('official');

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

  const officialProjects = useMemo(
    () => projects.filter((p) => p.source !== 'community'),
    [projects]
  );

  const communityProjects = useMemo(
    () => projects.filter((p) => p.source === 'community'),
    [projects]
  );

  const scopedProjects = sectionTab === 'community' ? communityProjects : officialProjects;

  const categories = useMemo(() => {
    const set = new Set<string>();
    scopedProjects.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return ['全部', ...Array.from(set)];
  }, [scopedProjects]);

  useEffect(() => {
    setSelectedCategory('全部');
  }, [sectionTab]);

  const filteredProjects = useMemo(() => {
    return scopedProjects.filter((p) => {
      const matchCat = selectedCategory === '全部' || p.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.author && p.author.toLowerCase().includes(q)) ||
        (p.tags && p.tags.some((tag) => tag.toLowerCase().includes(q)));
      return matchCat && matchSearch;
    });
  }, [scopedProjects, selectedCategory, searchQuery]);

  return (
    <div className="flex flex-col w-full h-full bg-slate-950 text-slate-100 overflow-y-auto p-4 md:p-6 space-y-6">
      {/* 展厅顶栏：分区切换、介绍与投稿入口 */}
      <div className="flex flex-col gap-4 pb-4 border-b border-slate-800 shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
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
              同屏浏览官方精选与开源社区投稿作品，点击即可原地试玩、全屏欣赏或导入 IDE 二次创作
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* 官方精选 / 社区作品 分区切换 */}
            <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setSectionTab('official')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
                  sectionTab === 'official'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>官方精选</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/25">
                  {officialProjects.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('community')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
                  sectionTab === 'community'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>社区作品</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/25">
                  {communityProjects.length}
                </span>
              </button>
            </div>

            {/* 投稿作品主按钮 */}
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm shadow-emerald-950/50 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>投稿我的作品</span>
            </button>
          </div>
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
              placeholder={sectionTab === 'community' ? '搜索社区作品、作者或标签...' : '搜索作品名称或考点...'}
              className="pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-hidden focus:border-emerald-500 transition w-48 sm:w-64"
            />
          </div>

          {/* 分类过滤器 */}
          {categories.length > 1 && (
            <div className="flex flex-wrap items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs">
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
          )}
        </div>
      </div>

      {/* 作品卡片网格列表 */}
      {sectionTab === 'community' && communityProjects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
          <div className="max-w-lg w-full p-6 sm:p-8 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">成为第一位「社区作品」创作者</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                无论你是用海龟绘图做几何艺术、用鼠标和音乐接口做互动小游戏，还是用 C++ 可视化经典算法，都欢迎投稿到社区展厅。
                不会 Git 也可以直接网页填表投稿，通过自动引擎验收与维护者审核后即可展示并署名。
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>立即投稿作品</span>
              </button>
              <a
                href={SUBMISSION_CONFIG.guideUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold border border-slate-700 transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>查看投稿规范</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      ) : filteredProjects.length === 0 ? (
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
                {theaterProject.author && (
                  theaterProject.authorUrl ? (
                    <a
                      href={theaterProject.authorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hidden sm:inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition"
                    >
                      <User className="w-3 h-3" />
                      <span>{theaterProject.author}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  ) : (
                    <span className="hidden sm:inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] bg-slate-800 text-slate-300 border border-slate-700">
                      <User className="w-3 h-3" />
                      <span>{theaterProject.author}</span>
                    </span>
                  )
                )}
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
                        onForkToIDE(theaterCode, theaterProject);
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
                      fileName={theaterProject.filename.split('/').pop() || 'main.cpp'}
                      scriptTitle={theaterProject.title}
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
      {/* 投稿作品弹窗 */}
      <SubmitProjectModal
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
      />
    </div>
  );
};
export default WebCPPShowcase;
