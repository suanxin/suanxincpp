// ========================================================
// 社区作品投稿集中配置与 GitHub 表单链接生成器
// ========================================================

export const SUBMISSION_CONFIG = {
  repoUrl: 'https://github.com/suanxin/suanxincpp',
  issueFormUrl: 'https://github.com/suanxin/suanxincpp/issues/new',
  issueTemplateFile: 'submit_project.yml',
  guideUrl: 'https://github.com/suanxin/suanxincpp/blob/main/docs/COMMUNITY_SUBMISSIONS.md',
  communityDirPath: 'packages/examples/src/community',
  /** 最终编码后 URL 的最大长度，避免中文与符号编码膨胀触发 GitHub HTTP 414 */
  maxEncodedUrlLength: 7000,
  categories: [
    '创意交互',
    '算法动画',
    '少儿编程海龟绘图',
    '分形与几何艺术',
    '算法与数学',
    'STL 与常用算法',
    '基础语法',
    '输入输出',
  ] as const,
};

export interface SubmissionFormDraft {
  title?: string;
  slug?: string;
  category?: string;
  description?: string;
  tags?: string;
  defaultInput?: string;
  code?: string;
}

/**
 * 构建预填参数的 GitHub Issue Form 链接。
 * 按最终 URL 编码长度判断是否能直传源码；超出安全上限时自动省略 code 参数（由调用方写入剪贴板）。
 */
export function buildSubmissionIssueUrl(draft: SubmissionFormDraft): {
  url: string;
  codeIncludedInUrl: boolean;
} {
  const params = new URLSearchParams();
  params.set('template', SUBMISSION_CONFIG.issueTemplateFile);
  params.set('labels', 'community-submission');

  const trimmedTitle = draft.title?.trim();
  if (trimmedTitle) {
    params.set('title', `[作品投稿]: ${trimmedTitle}`);
    params.set('project_title', trimmedTitle);
  }
  if (draft.slug?.trim()) {
    params.set('slug', draft.slug.trim());
  }
  if (draft.category?.trim()) {
    params.set('category', draft.category.trim());
  }
  if (draft.description?.trim()) {
    params.set('description', draft.description.trim());
  }
  if (draft.tags?.trim()) {
    params.set('tags', draft.tags.trim());
  }
  if (draft.defaultInput?.trim()) {
    params.set('default_input', draft.defaultInput.trim());
  }

  let codeIncludedInUrl = false;
  const code = draft.code?.trim();
  if (code) {
    params.set('code', code);
    const candidateUrl = `${SUBMISSION_CONFIG.issueFormUrl}?${params.toString()}`;
    if (candidateUrl.length <= SUBMISSION_CONFIG.maxEncodedUrlLength) {
      return { url: candidateUrl, codeIncludedInUrl: true };
    }
    params.delete('code');
  }

  return {
    url: `${SUBMISSION_CONFIG.issueFormUrl}?${params.toString()}`,
    codeIncludedInUrl,
  };
}

/**
 * 生成开发者 PR 所需的 meta.json 模板文本
 */
export function buildCommunityMetaTemplate(draft: SubmissionFormDraft): string {
  const rawSlug = (draft.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const slug = /^[a-z0-9][a-z0-9-]{1,47}$/.test(rawSlug) ? rawSlug : 'my-cpp-project';
  const today = new Date().toISOString().slice(0, 10);
  const tags = draft.tags
    ? draft.tags
        .split(/[,，、\s]+/)
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 5)
    : ['交互', '动画'];

  const obj: Record<string, unknown> = {
    id: slug,
    title: draft.title?.trim() || '我的 C++ 创意作品',
    category: draft.category || '创意交互',
    description: draft.description?.trim() || '简短介绍你的作品效果、操作方式或核心算法思路',
    author: '@your-github-username',
    authorUrl: 'https://github.com/your-github-username',
    license: 'Apache-2.0',
    tags,
    createdAt: today,
  };
  if (draft.defaultInput?.trim()) {
    obj.defaultInput = draft.defaultInput.trim();
  }
  return JSON.stringify(obj, null, 2);
}
