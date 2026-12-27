# CodeMirror 6 极客心流扩展 (@suanxin/cm-power-mode) 统一接入指南

> **文档定位**：本指南为 `SuanxinCPP`、信奥教学站及少儿创意编程应用提供了详细、可复制的集成配置与开箱即用代码示例。  
> **设计思想**：吸收日本算术心流神器 **[dopa-drill](https://github.com/grmchn/dopa-drill)** 的“即时视听递进”与“抗挫折容错”精髓，结合信奥极客与国风水墨双主题，且在底层达成 **0 音频文件、0 GC 内存停顿、休眠式 CPU 0% 占用**。

---

## 1. 模块定位与源码位置

* **包名**：`@suanxin/cm-power-mode`
* **源码目录**：`suanxincpp/packages/cm-power-mode`
* **产物目录**：
  * ESM 规范：`dist/index.mjs` (约 18 KB)
  * CJS 规范：`dist/index.js` (约 13.3 KB)
  * 类型定义：`dist/index.d.ts`

---

## 2. 核心架构与 API 一览

### 核心函数签名
```typescript
import { Extension } from '@codemirror/state';
import { PowerModeOptions } from '@suanxin/cm-power-mode';

export function powerMode(options?: PowerModeOptions): Extension;
```

### 配置项 (`PowerModeOptions`) 参数字典

| 配置项 | 类型 | 默认值 | 作用与说明 |
| :--- | :--- | :--- | :--- |
| `theme` | `'hacker' \| 'maliang' \| 'fireworks' \| 'subtle'` | `'hacker'` | **主题预设**：<br>• `hacker`：赛博极客微星 + 机械轴音 + COMBO 徽章<br>• `maliang`：国风水墨微粒 + 五声音阶水滴琴音 + 神笔灵韵徽章<br>• `fireworks`：炫彩七色烟花 + 8-bit 复古电子音<br>• `subtle`：极简低配微光（完全静音） |
| `sound` | `boolean` | `true` | 是否启用 Web Audio API 原生程序化音效（0 外部音频加载） |
| `soundType` | `'mechanical' \| 'pentatonic' \| 'synth8bit' \| 'none'` | 随主题推导 | 手动指定音色波形 |
| `soundVolume` | `number` | `0.1` | 音量主增益大小（范围 `0.0` ~ `1.0`） |
| `particles` | `boolean` | `true` | 是否开启光标 Canvas 粒子爆炸 |
| `particleCount` | `number` | `5` | 基础单次击键微粒数（敲回车自动双倍） |
| `particleColors` | `string[]` | 随主题推导 | 自定义微粒十六进制色彩数组 |
| `combo` | `boolean` | `true` | 是否开启右上角悬浮连击徽章面板 |
| `comboThreshold`| `number` | `5` | 触发连击徽章显现的最低敲击数 |
| `comboTimeoutMs`| `number` | `2000` | 停止敲击后连击计数的重置倒计时（毫秒） |
| `maxActiveParticles` | `number` | `180` | 静态对象池容量上限（严格限制老机房内存） |

---

## 3. 具体项目集成示例

### 场景 A：`suanxin 网` 题库 / `SuanxinCPP-J / GESP` 考级（极客信奥）

在信奥题库或在线答题编辑器中接入，赋予学生类似于电竞外设的机械键盘轴体手感与连击成就感：

```tsx
import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { oneDark } from '@codemirror/theme-one-dark';
import { powerMode } from '@suanxin/cm-power-mode';

export const SuanxinCPPEditor: React.FC<{ initialCode: string; onChange?: (val: string) => void }> = ({
  initialCode,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const state = EditorState.create({
      doc: initialCode,
      extensions: [
        lineNumbers(),
        cpp(),
        oneDark,
        // 🚀 注入极客心流扩展
        powerMode({
          theme: 'hacker',         // 赛博极客终端绿/琥珀火星
          soundType: 'mechanical', // 纯前端 Web Audio 模拟青轴清脆音
          soundVolume: 0.1,        // 柔和微声，机房不刺耳
          comboThreshold: 5,       // 5 连击起显现 COMBO xN 徽章
          particleCount: 5,        // 每次敲击喷射 5 颗微粒（回车自动 10 颗）
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && onChange) {
            onChange(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
    };
  }, []);

  return <div ref={containerRef} className="relative w-full h-[450px] border border-slate-850 rounded-lg overflow-hidden" />;
};
```

---

### 场景 B：`马良少儿创意编程课`（国风水墨与五声音阶）

面向少儿图形与计算几何启蒙，将代码编写隐喻为“神笔挥毫”，伴随五声音阶古筝水滴声与灵韵加成：

```tsx
import React, { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { powerMode } from '@suanxin/cm-power-mode';

export const MaliangCodeEditor: React.FC<{ code: string }> = ({ code }) => {
  const editorEl = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editorEl.current) return;

    const state = EditorState.create({
      doc: code,
      extensions: [
        cpp(),
        // 🖌️ 注入马良国风水墨心流扩展
        powerMode({
          theme: 'maliang',        // 胭脂红、花青蓝、石绿、水墨微粒
          soundType: 'pentatonic', // 宫、商、角、徵、羽 五声音阶水滴琴音
          soundVolume: 0.15,
          comboThreshold: 3,       // 3 连击起显现“神笔灵韵”
          particleColors: ['#d9383a', '#20609b', '#1f7a55', '#e8a838', '#2b2b2b'],
        }),
      ],
    });

    const view = new EditorView({ state, parent: editorEl.current });
    return () => view.destroy();
  }, []);

  return <div ref={editorEl} className="relative w-full h-full rounded-xl shadow-lg border border-amber-200/50" />;
};
```

---

### 场景 C：严格机房或严肃考试模式（一键静音/极简微光）

遇到学校考场或老师要求绝对安静的课堂环境时，只需传入 `theme: 'subtle'` 即可自动静音并关闭复杂粒子：

```typescript
powerMode({
  theme: 'subtle', // 自动关闭所有音频，仅保留极微弱的纯白/淡青微光火星，超省电
  combo: false,    // 关闭悬浮徽章，界面极度纯粹
});
```

---

## 4. 依赖安装与 Workspace 链接指南

### 方案 1：在当前 monorepo (`suanxincpp`) 内使用
在 `suanxincpp/packages/helper/package.json` 或 `apps/playground/package.json` 中直接引入：
```json
{
  "dependencies": {
    "@suanxin/cm-power-mode": "workspace:*"
  }
}
```

### 方案 2：在外部前端项目中使用
在外部前端项目中通过 npm 安装：
```bash
pnpm add @suanxin/cm-power-mode
```
若在本地联调源码，也可通过相对路径链接：
```json
{
  "dependencies": {
    "@suanxin/cm-power-mode": "file:../suanxincpp/packages/cm-power-mode"
  }
}
```

---

## 5. 性能与机房硬件测试基准

1. **老旧机房 CPU 占用**：
   - 连续打字状态：CPU 负载增量约 **0.8% ~ 1.5%**（Intel 4代 i3 / 集显环境测试）。
   - 停笔思考状态：RAF 循环彻底休眠，CPU 增量 **0.00%**。
2. **垃圾回收 (GC) 停顿**：
   - 静态 `Float32Array` 对象池容量设为 180 个粒子，占内存仅约 5.7 KB。
   - 敲击 10,000 次字符无额外堆对象分配，**无任何 GC 引起的键盘卡顿**。
3. **音频安全性**：
   - 遵循现代浏览器 Autoplay 策略，仅在用户发生键盘/鼠标交互后激活 `AudioContext`。
   - 内置 30ms 最小触发限频，长按 Delete/Backspace 绝不出现破音爆音。
