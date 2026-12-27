import { CodeEditor as SuanxinCodeEditor } from '@suanxin/cpp-helper';

/**
 * 在线实验台的代码编辑器
 *
 * 统一复用 `@suanxin/cpp-helper` 的 CodeMirror 6 实现：
 * 与讲义组件、主站编辑器保持同一套高亮、单步执行行跟随、编译错误波浪线与主题切换能力，
 * 不再引入 Monaco（历史遗留依赖已移除）。
 */
export type { CodeEditorProps } from '@suanxin/cpp-helper';

export { SuanxinCodeEditor as CodeEditor };
