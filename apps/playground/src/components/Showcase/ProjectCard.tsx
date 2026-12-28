import React, { useState, useEffect, useRef } from 'react';
import { ExampleMetadata, ExampleCode, getOrLoadExampleCode } from '@suanxin/cpp-examples';
import { WebCPPPlayer } from '../WebCPPPlayer';
import { sharedAudioEngine } from '@suanxin/cpp-creative';
import { Play, Square, Maximize2, Tag, Code, Terminal, User, ExternalLink } from 'lucide-react';
import {
  ShowcasePreview,
  getCachedShowcasePreview,
  requestShowcasePreview,
} from './previewEngine';

export interface ProjectCardProps {
  project: ExampleMetadata | ExampleCode;
  isActive: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
  onOpenTheater: () => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  isActive,
  onActivate,
  onDeactivate,
  onOpenTheater,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const [code, setCode] = useState<string | undefined>(
    'code' in project ? project.code : undefined
  );
  const [preview, setPreview] = useState<ShowcasePreview | undefined>(() =>
    getCachedShowcasePreview(project.id)
  );

  // 视口可见检测：进入可视区域附近再按需生成真实预览图，兼顾首屏速度与内存
  useEffect(() => {
    if (preview || inView) return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [preview, inView]);

  // 进入视口或点击播放时按需拉取源码
  useEffect(() => {
    if ((isActive || inView) && !code) {
      let cancelled = false;
      getOrLoadExampleCode(project).then((loaded) => {
        if (!cancelled) {
          setCode(loaded);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [isActive, inView, code, project]);

  // 源码就绪后自动在后台 Worker 快速生成真实画布/终端缩略图并缓存
  useEffect(() => {
    if (!inView || !code || preview) return;
    let cancelled = false;
    requestShowcasePreview(project.id, code, project.defaultInput).then((res) => {
      if (!cancelled) {
        setPreview(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inView, code, preview, project.id, project.defaultInput]);

  return (
    <div
      ref={cardRef}
      className="group flex flex-col bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300"
    >
      {/* 顶部/预览渲染窗口 */}
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative w-full aspect-video bg-slate-950 overflow-hidden border-b border-slate-800 flex items-center justify-center select-none"
      >
        {isActive ? (
          /* 活跃运行态：纯净画布渲染，点击直达画布（支持交互作品直接点击），悬浮时右下角显示轻量停止按钮 */
          <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
            {code ? (
              <WebCPPPlayer
                code={code}
                defaultInput={project.defaultInput}
                autoRun={true}
                showControls={false}
                hideCanvasHeader={true}
                showMiniTerminalToggle={false}
                zoomMode="fit"
              />
            ) : (
              <div className="flex items-center justify-center text-slate-400 text-xs font-mono">
                正在载入代码...
              </div>
            )}

            {/* 播放中悬浮在右上角出现轻量停止按钮，不遮挡画布琴键与交互区域 */}
            {isHovered && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  sharedAudioEngine.stopAll();
                  onDeactivate();
                }}
                title="停止运行"
                className="absolute top-2.5 right-2.5 z-30 flex items-center space-x-1 px-2.5 py-1 rounded-full bg-rose-600/95 hover:bg-rose-500 text-white text-[11px] font-semibold shadow-lg shadow-rose-950/60 border border-rose-400/40 backdrop-blur transition"
              >
                <Square className="w-3 h-3 fill-white" />
                <span>停止</span>
              </button>
            )}
          </div>
        ) : (
          /* 静止封面态：展示真实渲染的作品预览图（画布快照或控制台输出卡片） */
          <div
            onClick={onActivate}
            title="点击播放动画"
            className="relative w-full h-full flex items-center justify-center bg-slate-950 cursor-pointer group/thumb overflow-hidden"
          >
            {preview?.kind === 'canvas' && preview.dataUrl ? (
              <img
                src={preview.dataUrl}
                alt={project.title}
                className="w-full h-full object-contain bg-slate-950 transition-transform duration-300 group-hover/thumb:scale-[1.03]"
                draggable={false}
              />
            ) : preview?.kind === 'console' ? (
              <div className="w-full h-full bg-slate-950 p-3 pt-8 flex flex-col justify-start overflow-hidden">
                <div className="flex items-center space-x-1.5 text-[10px] text-emerald-400/80 font-mono mb-1.5">
                  <Terminal className="w-3 h-3" />
                  <span>控制台实时输出预览</span>
                </div>
                <pre className="text-[10px] leading-relaxed font-mono text-slate-300/90 whitespace-pre-wrap break-all overflow-hidden">
                  {(preview.lines || []).join('\n')}
                </pre>
              </div>
            ) : (
              /* 生成预览中的轻量脉冲占位 */
              <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
                <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40 animate-pulse" />
              </div>
            )}

            {/* 悬浮或无图时显现的播放按钮（有真实预览图时默认轻量半透明，悬停凸显） */}
            <div
              className={`absolute inset-0 z-10 flex items-center justify-center transition-all duration-200 ${
                preview
                  ? 'bg-slate-950/0 group-hover/thumb:bg-slate-950/35'
                  : 'bg-transparent'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onActivate();
                }}
                title="播放作品"
                className={`w-12 h-12 rounded-full bg-emerald-600/90 hover:bg-emerald-500 text-white flex items-center justify-center shadow-xl shadow-emerald-950/60 border border-emerald-400/40 transition-all duration-200 ${
                  preview
                    ? 'opacity-75 scale-90 group-hover/thumb:opacity-100 group-hover/thumb:scale-105'
                    : 'opacity-100 scale-100 group-hover/thumb:scale-110'
                }`}
              >
                <Play className="w-5 h-5 fill-white ml-0.5" />
              </button>
            </div>
          </div>
        )}

        {/* 左上角轻量分类标签与社区角标 */}
        <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none flex items-center space-x-1.5">
          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900/85 backdrop-blur border border-slate-700/60 text-emerald-400 shadow-sm">
            <Tag className="w-2.5 h-2.5" />
            <span>{project.category}</span>
          </span>
          {project.source === 'community' && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 backdrop-blur border border-cyan-400/40 text-cyan-200 shadow-sm">
              社区作品
            </span>
          )}
        </div>
      </div>

      {/* 底部信息与元数据 */}
      <div className="flex-1 flex flex-col justify-between p-4 space-y-3">
        <div>
          <h3 className="font-bold text-sm text-slate-100 group-hover:text-emerald-300 transition-colors line-clamp-1">
            {project.title}
          </h3>
          <p className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
            {project.description}
          </p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500">
          {project.author ? (
            project.authorUrl ? (
              <a
                href={project.authorUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title={`作者主页：${project.author}`}
                className="flex items-center space-x-1 text-cyan-300/90 hover:text-cyan-200 transition truncate max-w-[140px]"
              >
                <User className="w-3 h-3 shrink-0" />
                <span className="truncate">{project.author}</span>
                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
              </a>
            ) : (
              <span className="flex items-center space-x-1 text-slate-300 truncate max-w-[140px]">
                <User className="w-3 h-3 shrink-0 text-cyan-400" />
                <span className="truncate">{project.author}</span>
              </span>
            )
          ) : (
            <span className="flex items-center space-x-1 font-mono">
              <Code className="w-3.5 h-3.5 text-slate-400" />
              <span>C++ 源码</span>
            </span>
          )}

          <div className="flex items-center space-x-1.5">
            {!isActive ? (
              <button
                onClick={onActivate}
                className="text-emerald-400 hover:text-emerald-300 font-semibold px-2 py-0.5 rounded hover:bg-emerald-500/10 transition"
              >
                播放 ▶
              </button>
            ) : (
              <button
                onClick={() => {
                  sharedAudioEngine.stopAll();
                  onDeactivate();
                }}
                className="text-rose-400 hover:text-rose-300 font-semibold px-2 py-0.5 rounded hover:bg-rose-500/10 transition"
              >
                停止 ■
              </button>
            )}
            <button
              onClick={onOpenTheater}
              title="打开全屏剧场大屏"
              className="text-cyan-400 hover:text-cyan-300 font-semibold px-2 py-0.5 rounded hover:bg-cyan-500/10 transition flex items-center space-x-0.5"
            >
              <Maximize2 className="w-3 h-3" />
              <span>全屏</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
export default ProjectCard;
