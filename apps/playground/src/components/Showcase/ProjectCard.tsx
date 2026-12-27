import React, { useState, useEffect } from 'react';
import { ExampleMetadata, ExampleCode, getOrLoadExampleCode } from '../../examples';
import { WebCPPPlayer } from '../WebCPPPlayer';
import { Play, Square, Maximize2, Tag, Code } from 'lucide-react';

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
  const [isHovered, setIsHovered] = useState(false);
  const [code, setCode] = useState<string | undefined>(
    'code' in project ? project.code : undefined
  );

  useEffect(() => {
    if (isActive && !code) {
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
  }, [isActive, code, project]);

  return (
    <div className="group flex flex-col bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300">
      {/* 顶部/预览渲染窗口 */}
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className="relative w-full aspect-video bg-slate-950 overflow-hidden border-b border-slate-800 flex items-center justify-center select-none"
      >
        {isActive ? (
          /* 活跃运行态：纯净画布渲染（隐藏内部控制条与画布顶栏，彻底杜绝按钮重叠） */
          <div
            onClick={onDeactivate}
            title="点击停止播放"
            className="relative w-full h-full cursor-pointer flex items-center justify-center overflow-hidden"
          >
            {code ? (
              <WebCPPPlayer
                code={code}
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

            {/* 播放中鼠标悬浮时的半透明停止提示覆层 */}
            {isHovered && (
              <div className="absolute inset-0 z-30 bg-slate-950/50 backdrop-blur-xs flex flex-col items-center justify-center space-y-1.5 transition-all">
                <div className="w-12 h-12 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg shadow-rose-950/60 scale-100 hover:scale-110 active:scale-95 transition-transform">
                  <Square className="w-5 h-5 fill-white" />
                </div>
                <span className="text-[11px] font-semibold text-rose-200 bg-slate-900/80 px-2 py-0.5 rounded-full border border-rose-500/30">
                  点击停止
                </span>
              </div>
            )}
          </div>
        ) : (
          /* 静止封面态：图片中央只保留一个核心播放按钮，点击即可运行 */
          <div
            onClick={onActivate}
            title="点击播放动画"
            className="relative w-full h-full flex items-center justify-center p-4 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 cursor-pointer group/thumb"
          >
            {/* 几何背景底纹 */}
            <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40" />

            {/* 图片中央唯一的核心播放按钮 */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onActivate();
              }}
              title="播放作品"
              className="relative z-20 w-14 h-14 rounded-full bg-emerald-600/90 hover:bg-emerald-500 text-white flex items-center justify-center shadow-xl shadow-emerald-950/60 group-hover/thumb:scale-110 active:scale-95 transition-all duration-200 border border-emerald-400/30"
            >
              <Play className="w-6 h-6 fill-white ml-0.5" />
            </button>
          </div>
        )}

        {/* 左上角轻量分类标签 */}
        <div className="absolute top-2.5 left-2.5 z-20 pointer-events-none">
          <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900/80 backdrop-blur border border-slate-700/60 text-emerald-400 shadow-sm">
            <Tag className="w-2.5 h-2.5" />
            <span>{project.category}</span>
          </span>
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
          <span className="flex items-center space-x-1 font-mono">
            <Code className="w-3.5 h-3.5 text-slate-400" />
            <span>C++ 源码</span>
          </span>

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
                onClick={onDeactivate}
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
