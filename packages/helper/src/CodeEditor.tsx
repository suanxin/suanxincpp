import React, { useEffect, useRef, useState, useCallback } from 'react';
import { LocateFixed, Palette } from 'lucide-react';

import {
  EditorView,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightActiveLine,
  keymap,
  Decoration,
  DecorationSet,
} from '@codemirror/view';
import {
  EditorState,
  StateEffect,
  StateField,
  Compartment,
  Extension,
} from '@codemirror/state';
import {
  indentOnInput,
  syntaxHighlighting,
  defaultHighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentUnit,
} from '@codemirror/language';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { cpp } from '@codemirror/lang-cpp';
import {
  lintGutter,
  lintKeymap,
  setDiagnostics,
  Diagnostic,
} from '@codemirror/lint';
import { oneDark } from '@codemirror/theme-one-dark';

export interface CodeEditorProps {
  code: string;
  onChange: (val: string) => void;
  currentLine?: number;
  diagnosticError?: {
    line: number;
    col: number;
    message: string;
  } | null;
  targetJumpLine?: {
    line: number;
    col?: number;
    ts: number;
  } | null;
  readOnly?: boolean;
  theme?: 'light' | 'dark';
  onThemeChange?: (theme: 'light' | 'dark') => void;
  showThemeToggle?: boolean;
  /** 编辑器顶栏显示的文件名，默认为 main.cpp */
  fileName?: string;
  /** 编辑器顶栏显示的作品/脚本名称 */
  scriptTitle?: string;
}

// ──────────────────────────────────────────────
// CodeMirror 6 单步执行高亮行扩展
// ──────────────────────────────────────────────
export const setActiveLineEffect = StateEffect.define<number | null>();

const activeLineDecoration = Decoration.line({
  class: 'webcpp-active-line',
});

export const activeLineField = StateField.define<DecorationSet>({
  create() {
    return Decoration.none;
  },
  update(decorations, tr) {
    decorations = decorations.map(tr.changes);
    for (const effect of tr.effects) {
      if (effect.is(setActiveLineEffect)) {
        if (effect.value && effect.value > 0 && effect.value <= tr.state.doc.lines) {
          const line = tr.state.doc.line(effect.value);
          decorations = Decoration.set([activeLineDecoration.range(line.from)]);
        } else {
          decorations = Decoration.none;
        }
      }
    }
    return decorations;
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ──────────────────────────────────────────────
// 编辑器基础主题与等宽字体、固定行高配置
// ──────────────────────────────────────────────

// 明亮主题（默认，与 IDEComponent 保持一致，干净现代）
const lightEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: '#ffffff',
    color: '#1e293b',
  },
  '.cm-content': {
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '13px',
    lineHeight: '1.5',
    caretColor: '#007a62',
    minHeight: '100%',
  },
  '.cm-scroller': {
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '13px',
    lineHeight: '1.5',
    overflow: 'auto',
    overscrollBehavior: 'contain',
    height: '100%',
  },
  '.cm-gutters': {
    backgroundColor: '#f8fafc',
    color: '#94a3b8',
    borderRight: '1px solid #e2e8f0',
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '12px',
    lineHeight: '1.5',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#e2e8f0',
    color: '#007a62',
    fontWeight: 'bold',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(0, 122, 98, 0.04)',
  },
  '.cm-cursor': {
    borderLeftColor: '#007a62',
    borderLeftWidth: '2px',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'rgba(0, 122, 98, 0.15) !important',
  },
  '.webcpp-active-line': {
    backgroundColor: 'rgba(245, 158, 11, 0.2) !important',
    borderLeft: '4px solid #f59e0b !important',
  },
});

// 暗色主题（深黑科技风）
const darkEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    backgroundColor: 'var(--suanxincpp-code-bg, var(--wcpp-code-bg, #141426))',
    color: 'var(--suanxincpp-code-text, var(--wcpp-text, #f0edf5))',
  },
  '.cm-content': {
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '13px',
    lineHeight: '1.5',
    caretColor: 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))',
    minHeight: '100%',
  },
  '.cm-scroller': {
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '13px',
    lineHeight: '1.5',
    overflow: 'auto',
    overscrollBehavior: 'contain',
    height: '100%',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--suanxincpp-header, var(--wcpp-header, #20203a))',
    color: 'var(--suanxincpp-text-muted, var(--wcpp-text-muted, #a39db0))',
    borderRight: '1px solid var(--suanxincpp-border, var(--wcpp-border, #3d3d62))',
    fontFamily: 'Consolas, "JetBrains Mono", monospace',
    fontSize: '12px',
    lineHeight: '1.5',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    color: 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))',
    fontWeight: 'bold',
  },
  '.cm-activeLine': {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  '.cm-cursor': {
    borderLeftColor: 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))',
    borderLeftWidth: '2px',
  },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'rgba(94, 224, 193, 0.25) !important',
  },
  '.webcpp-active-line': {
    backgroundColor: 'rgba(245, 158, 11, 0.2) !important',
    borderLeft: '4px solid #fbbf24 !important',
  },
});

const getThemeExtensions = (isLight: boolean): Extension[] => {
  return isLight
    ? [syntaxHighlighting(defaultHighlightStyle, { fallback: true }), lightEditorTheme]
    : [oneDark, darkEditorTheme];
};

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onChange,
  currentLine,
  diagnosticError,
  targetJumpLine,
  readOnly = false,
  theme: controlledTheme,
  onThemeChange,
  showThemeToggle = true,
  fileName = 'main.cpp',
  scriptTitle,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorViewRef = useRef<EditorView | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // 主题模式管理：默认明亮 (light)
  const [internalTheme, setInternalTheme] = useState<'light' | 'dark'>(() => {
    if (controlledTheme) return controlledTheme;
    try {
      const saved = localStorage.getItem('suanxincpp-theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore
    }
    return 'light'; // 默认明亮
  });

  const activeTheme = controlledTheme || internalTheme;
  const isLight = activeTheme === 'light';

  const readOnlyCompartmentRef = useRef(new Compartment());
  const editableCompartmentRef = useRef(new Compartment());
  const themeCompartmentRef = useRef(new Compartment());

  // 是否自动跟随执行行滚动视口（默认开启，可点击手动切换）
  const [followExecution, setFollowExecution] = useState(true);

  // 初始化 CodeMirror 6 实例
  useEffect(() => {
    if (!containerRef.current) return;

    const startState = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        lintGutter(),
        EditorView.lineWrapping,
        EditorState.tabSize.of(4),
        indentUnit.of('    '),
        cpp(),
        activeLineField,
        themeCompartmentRef.current.of(getThemeExtensions(isLight)),
        readOnlyCompartmentRef.current.of(EditorState.readOnly.of(Boolean(readOnly))),
        editableCompartmentRef.current.of(EditorView.editable.of(!readOnly)),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...lintKeymap,
          indentWithTab,
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const newCode = update.state.doc.toString();
            onChangeRef.current(newCode);
          }
        }),
      ],
    });

    const view = new EditorView({
      state: startState,
      parent: containerRef.current,
    });

    editorViewRef.current = view;

    return () => {
      view.destroy();
      editorViewRef.current = null;
    };
  }, []);

  // 监听主题切换，动态重配置编辑器 Extension
  useEffect(() => {
    if (editorViewRef.current) {
      editorViewRef.current.dispatch({
        effects: themeCompartmentRef.current.reconfigure(getThemeExtensions(isLight)),
      });
    }
  }, [isLight]);

  // 外部 code 更新同步
  useEffect(() => {
    if (!editorViewRef.current || typeof code !== 'string') return;
    const view = editorViewRef.current;
    const currentDoc = view.state.doc.toString();
    if (code !== currentDoc) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: code },
      });
    }
  }, [code]);

  // readOnly 状态动态更新
  useEffect(() => {
    if (!editorViewRef.current) return;
    editorViewRef.current.dispatch({
      effects: [
        readOnlyCompartmentRef.current.reconfigure(EditorState.readOnly.of(Boolean(readOnly))),
        editableCompartmentRef.current.reconfigure(EditorView.editable.of(!readOnly)),
      ],
    });
  }, [readOnly]);

  // 更新单步执行高亮行及自动滚动（仅内部视口微调，绝不调用 scrollIntoView 导致整个页面乱动）
  useEffect(() => {
    if (!editorViewRef.current) return;
    const view = editorViewRef.current;
    const effects: StateEffect<any>[] = [];

    if (currentLine && currentLine > 0 && currentLine <= view.state.doc.lines) {
      effects.push(setActiveLineEffect.of(currentLine));
      if (followExecution) {
        const line = view.state.doc.line(currentLine);
        try {
          const scroller = view.scrollDOM;
          if (scroller) {
            const lineBlock = view.lineBlockAt(line.from);
            const margin = 28;
            const viewTop = scroller.scrollTop;
            const viewBottom = viewTop + scroller.clientHeight;
            if (lineBlock.top < viewTop + margin) {
              scroller.scrollTop = Math.max(0, lineBlock.top - margin);
            } else if (lineBlock.bottom > viewBottom - margin) {
              scroller.scrollTop = lineBlock.bottom - scroller.clientHeight + margin;
            }
          }
        } catch {
          // ignore measurement errors
        }
      }
    } else {
      effects.push(setActiveLineEffect.of(null));
    }

    view.dispatch({ effects });
  }, [currentLine, followExecution]);

  // 更新编译错误波浪线标记及提示
  useEffect(() => {
    if (!editorViewRef.current) return;
    const view = editorViewRef.current;

    if (diagnosticError && diagnosticError.line > 0 && diagnosticError.line <= view.state.doc.lines) {
      const line = view.state.doc.line(diagnosticError.line);
      const col = diagnosticError.col || 1;
      const from = line.from + Math.min(Math.max(col - 1, 0), line.length);
      let to = Math.min(from + 5, line.to);
      if (to <= from) {
        if (line.length > 0 && from < line.to) {
          to = from + 1;
        } else {
          to = from;
        }
      }

      const diagnostics: Diagnostic[] = [
        {
          from,
          to,
          severity: 'error',
          message: diagnosticError.message,
        },
      ];

      view.dispatch(setDiagnostics(view.state, diagnostics));
    } else {
      view.dispatch(setDiagnostics(view.state, []));
    }
  }, [diagnosticError]);

  // 外部主动请求定位跳转到指定代码行（如点击终端编译错误行号）
  useEffect(() => {
    if (!editorViewRef.current || !targetJumpLine || targetJumpLine.line <= 0) return;
    const view = editorViewRef.current;

    if (targetJumpLine.line <= view.state.doc.lines) {
      const line = view.state.doc.line(targetJumpLine.line);
      const col = targetJumpLine.col || 1;
      const pos = line.from + Math.min(Math.max(col - 1, 0), line.length);

      view.dispatch({
        selection: { anchor: pos, head: pos },
      });
      try {
        const scroller = view.scrollDOM;
        if (scroller) {
          const lineBlock = view.lineBlockAt(pos);
          scroller.scrollTop = Math.max(0, lineBlock.top - scroller.clientHeight / 2);
        }
      } catch {}
      if (view.contentDOM) {
        view.contentDOM.focus({ preventScroll: true });
      } else {
        view.focus();
      }
    }
  }, [targetJumpLine]);

  const toggleFollow = () => {
    const nextState = !followExecution;
    setFollowExecution(nextState);
    if (nextState && currentLine && currentLine > 0 && editorViewRef.current) {
      const view = editorViewRef.current;
      if (currentLine <= view.state.doc.lines) {
        const line = view.state.doc.line(currentLine);
        try {
          const scroller = view.scrollDOM;
          if (scroller) {
            const lineBlock = view.lineBlockAt(line.from);
            const margin = 28;
            const viewTop = scroller.scrollTop;
            const viewBottom = viewTop + scroller.clientHeight;
            if (lineBlock.top < viewTop + margin) {
              scroller.scrollTop = Math.max(0, lineBlock.top - margin);
            } else if (lineBlock.bottom > viewBottom - margin) {
              scroller.scrollTop = lineBlock.bottom - scroller.clientHeight + margin;
            }
          }
        } catch {}
      }
    }
  };

  const handleToggleTheme = useCallback(() => {
    const next = isLight ? 'dark' : 'light';
    setInternalTheme(next);
    try {
      localStorage.setItem('suanxincpp-theme', next);
    } catch {
      // ignore
    }
    onThemeChange?.(next);
  }, [isLight, onThemeChange]);

  return (
    <div
      className="flex flex-col h-full border rounded-lg overflow-hidden shadow-sm transition-colors duration-200"
      style={{
        backgroundColor: isLight ? '#ffffff' : 'var(--suanxincpp-code-bg, var(--wcpp-code-bg, #141426))',
        borderColor: isLight ? '#e2e8f0' : 'var(--suanxincpp-border, var(--wcpp-border, #3d3d62))',
      }}
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b text-xs font-mono select-none"
        style={{
          backgroundColor: isLight ? '#f8fafc' : 'var(--suanxincpp-header, var(--wcpp-header, #20203a))',
          borderColor: isLight ? '#e2e8f0' : 'var(--suanxincpp-border, var(--wcpp-border, #3d3d62))',
          color: isLight ? '#475569' : 'var(--suanxincpp-text-muted, var(--wcpp-text-muted, #a39db0))',
        }}
      >
        <div className="flex items-center space-x-2 min-w-0 pr-2">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
            style={{ backgroundColor: isLight ? '#007a62' : 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))' }}
          />
          <span
            className="font-semibold shrink-0"
            style={{ color: isLight ? '#1e293b' : 'var(--suanxincpp-text, var(--wcpp-text, #f0edf5))' }}
            title={scriptTitle ? `${fileName} — ${scriptTitle}` : fileName}
          >
            {fileName}
          </span>
          {scriptTitle ? (
            <span
              className="truncate font-sans text-[11px] opacity-85"
              title={scriptTitle}
            >
              · {scriptTitle}
            </span>
          ) : (
            <span className="truncate font-sans text-[11px] opacity-75">
              (C++ 代码编辑区)
            </span>
          )}
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {/* 调色主题切换按钮 */}
          {showThemeToggle && (
            <button
              type="button"
              onClick={handleToggleTheme}
              title={isLight ? '当前为明亮主题，点击切换为暗色主题' : '当前为暗色主题，点击切换为明亮主题'}
              className="flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] transition border cursor-pointer"
              style={{
                backgroundColor: isLight ? '#ffffff' : 'transparent',
                borderColor: isLight ? '#cbd5e1' : 'rgba(255, 255, 255, 0.15)',
                color: isLight ? '#334155' : 'var(--suanxincpp-text-muted, var(--wcpp-text-muted, #a39db0))',
              }}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>{isLight ? '明亮' : '暗色'}</span>
            </button>
          )}

          {/* 跟随执行行开关 */}
          <button
            type="button"
            onClick={toggleFollow}
            title={
              followExecution
                ? '已开启自动跟随滚动，点击关闭'
                : '已关闭自动滚动（保持视口稳定），点击开启跟随当前执行行'
            }
            className="flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] transition border cursor-pointer"
            style={{
              backgroundColor: followExecution
                ? isLight
                  ? 'rgba(0, 122, 98, 0.1)'
                  : 'var(--suanxincpp-hover, var(--wcpp-hover, rgba(94, 224, 193, 0.15)))'
                : isLight ? '#ffffff' : 'transparent',
              borderColor: followExecution
                ? isLight ? '#007a62' : 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))'
                : isLight ? '#cbd5e1' : 'transparent',
              color: followExecution
                ? isLight ? '#007a62' : 'var(--suanxincpp-primary, var(--wcpp-primary, #5ee0c1))'
                : isLight ? '#64748b' : 'var(--suanxincpp-text-muted, var(--wcpp-text-muted, #a39db0))',
              fontWeight: followExecution ? 600 : 'normal',
            }}
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{followExecution ? '跟随执行: 开' : '跟随执行: 关'}</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} className="flex-1 min-h-0 w-full overflow-hidden" />
    </div>
  );
};

export default CodeEditor;
