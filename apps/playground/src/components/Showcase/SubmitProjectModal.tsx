import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  GitPullRequest,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import {
  SUBMISSION_CONFIG,
  buildSubmissionIssueUrl,
  buildCommunityMetaTemplate,
} from '../../utils/submission';

export interface SubmitProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string;
}

export const SubmitProjectModal: React.FC<SubmitProjectModalProps> = ({
  isOpen,
  onClose,
  initialCode = '',
}) => {
  const [channel, setChannel] = useState<'form' | 'pr'>('form');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<string>(SUBMISSION_CONFIG.categories[0]);
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState('');
  const [defaultInput, setDefaultInput] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied_all' | 'copied_meta'>('idle');
  const [launchNotice, setLaunchNotice] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setCopyStatus('idle');
      setLaunchNotice('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const hasInitialCode = initialCode.trim().length > 0;
  const previewLink = buildSubmissionIssueUrl({
    title,
    slug,
    category,
    description,
    tags,
    defaultInput,
    code: initialCode,
  });
  const codeTooLongForUrl = hasInitialCode && !previewLink.codeIncludedInUrl;

  const copyText = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };

  const handleOpenGitHubForm = () => {
    const { url, codeIncludedInUrl } = previewLink;
    // 在同步用户点击手势内打开新标签页，避免 Safari 等浏览器弹窗拦截
    window.open(url, '_blank', 'noopener,noreferrer');

    if (hasInitialCode) {
      copyText(initialCode).then((copied) => {
        if (copied) setCopyStatus('copied_all');
        if (!codeIncludedInUrl) {
          setLaunchNotice(
            copied
              ? '当前源码较长，已自动复制到剪贴板！在打开的 GitHub 表单「C++ 源代码」框中按 Ctrl+V 粘贴即可。'
              : '当前源码较长，请返回编辑器复制代码后粘贴到 GitHub 表单的「C++ 源代码」框中。'
          );
        } else {
          setLaunchNotice('已打开 GitHub 投稿表单并自动预填信息与源码，勾选开源声明后提交即可。');
        }
      });
    } else {
      setLaunchNotice('已打开 GitHub 投稿表单，请填入作品信息与 C++ 源码后提交。');
    }
  };

  const metaPreview = buildCommunityMetaTemplate({
    title,
    slug,
    category,
    description,
    tags,
    defaultInput,
  });

  const handleCopyMeta = async () => {
    const ok = await copyText(metaPreview);
    if (ok) {
      setCopyStatus('copied_meta');
      setTimeout(() => setCopyStatus('idle'), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-950/80 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">投稿作品到「社区作品」展厅</h3>
              <p className="text-[11px] text-slate-400">
                支持零 Git 门槛网页填表与开发者 PR 两种方式 · 自动引擎验收 · 人工审核上线并展示作者署名
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 双通道切换 */}
        <div className="flex items-center gap-2 px-5 pt-4 shrink-0">
          <button
            type="button"
            onClick={() => setChannel('form')}
            className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-semibold border transition ${
              channel === 'form'
                ? 'bg-emerald-600/20 border-emerald-500/60 text-emerald-300'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>普通用户 / 学生 · 网页一键投稿（推荐）</span>
          </button>
          <button
            type="button"
            onClick={() => setChannel('pr')}
            className={`flex-1 flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-semibold border transition ${
              channel === 'pr'
                ? 'bg-cyan-600/20 border-cyan-500/60 text-cyan-300'
                : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <GitPullRequest className="w-3.5 h-3.5" />
            <span>开发者 · GitHub PR 规范投稿</span>
          </button>
        </div>

        {/* 主体内容 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-xs">
          {channel === 'form' ? (
            <>
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-300 leading-relaxed space-y-1">
                <p className="font-semibold text-emerald-300">投稿流程（全程只需 1 分钟）</p>
                <p>1. 填写下方作品信息，点击「前往 GitHub 提交作品」打开官方投稿表单。</p>
                <p>2. 提交后，机器人会自动调用算心 WebC++ 引擎试跑验收并在帖子下回复体检报告。</p>
                <p>3. 维护者人工审核通过后自动合并上线展厅「社区作品」专区，并展示你的 GitHub 署名。</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">作品标题</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="如：星空电子钢琴 / 贪吃蛇"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">作品分类</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 focus:outline-none focus:border-emerald-500"
                  >
                    {SUBMISSION_CONFIG.categories.map((cat) => (
                      <option key={cat} value={cat} className="bg-slate-900">
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">英文短标识（选填）</label>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    placeholder="小写字母/数字/连字符，如 starry-piano"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">标签（选填，逗号分隔）</label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="如：音乐, 交互, 数学"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">作品简介</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="介绍你的作品亮点、键鼠操作方式或算法思路（5~240 字）"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">
                  默认控制台输入（选填，若使用 cin / scanf 请填写）
                </label>
                <input
                  type="text"
                  value={defaultInput}
                  onChange={(e) => setDefaultInput(e.target.value)}
                  placeholder="如：5 10"
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 placeholder-slate-600 font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>

              {hasInitialCode && (
                <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  <span>
                    已检测到当前编辑器源码（{initialCode.trim().length} 字符）
                    {codeTooLongForUrl ? ' · 点击提交时将自动复制到剪贴板' : ' · 将自动带入投稿表单'}
                  </span>
                  {copyStatus === 'copied_all' && (
                    <span className="flex items-center space-x-1 text-[11px] font-semibold">
                      <Check className="w-3.5 h-3.5" />
                      <span>已复制</span>
                    </span>
                  )}
                </div>
              )}

              {launchNotice && (
                <div className="px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-200 leading-relaxed">
                  {launchNotice}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <p className="font-semibold text-cyan-300">1. 一作品一目录（零合并冲突）</p>
                <p className="text-slate-400">
                  Fork 仓库后，在{' '}
                  <code className="px-1.5 py-0.5 rounded bg-slate-800 text-cyan-200">
                    {SUBMISSION_CONFIG.communityDirPath}/&lt;your-slug&gt;/
                  </code>{' '}
                  新建以下两个文件即可，无需修改任何总索引文件：
                </p>
                <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-slate-300 overflow-x-auto">
{`${SUBMISSION_CONFIG.communityDirPath}/my-project/
├── meta.json   # 作品信息、作者署名与 Apache-2.0 协议
└── main.cpp    # 完整可运行的 C++ 源代码（<= 64 KB）`}
                </pre>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-cyan-300">2. meta.json 模板</p>
                  <button
                    type="button"
                    onClick={handleCopyMeta}
                    className="flex items-center space-x-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] transition"
                  >
                    {copyStatus === 'copied_meta' ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-400" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>复制模板</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-emerald-200 overflow-x-auto">
                  {metaPreview}
                </pre>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
                <p className="font-semibold text-cyan-300">3. 本地一键引擎验收并提交 PR</p>
                <pre className="p-2.5 rounded-lg bg-slate-900 border border-slate-800 font-mono text-[11px] text-amber-200 overflow-x-auto">
                  pnpm run validate:submissions
                </pre>
                <p className="text-slate-400">
                  通过后提交 Pull Request，CI 会自动复验，维护者审核合并后自动部署到展厅「社区作品」专区。
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 底栏动作 */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800 bg-slate-950/80 shrink-0">
          <a
            href={SUBMISSION_CONFIG.guideUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center space-x-1.5 text-xs text-slate-400 hover:text-cyan-300 transition"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>阅读完整投稿指南</span>
            <ExternalLink className="w-3 h-3" />
          </a>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
            >
              取消
            </button>
            {channel === 'form' ? (
              <button
                type="button"
                onClick={handleOpenGitHubForm}
                className="flex items-center space-x-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{hasInitialCode ? '复制源码并前往 GitHub 投稿' : '前往 GitHub 填写投稿表单'}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            ) : (
              <a
                href={SUBMISSION_CONFIG.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-1.5 px-4 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold shadow-sm transition"
              >
                <GitPullRequest className="w-3.5 h-3.5" />
                <span>前往 GitHub 仓库</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SubmitProjectModal;
