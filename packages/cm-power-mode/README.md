# @suanxin/cm-power-mode

> **极轻量、零依赖、面向 CodeMirror 6 的极客视听心流与连击激励扩展**  
> 专为算心生态（SuanxinCPP / 算心信奥题库 / 马良创意编程）量身定制。

---

## 🌟 核心特性 (Features)

1. **零外部音频资源（Zero Audio Asset）**：
   - 采用纯浏览器原生 Web Audio API 进行数学波形合成（无任何 `.mp3` / `.wav` 下载）。
   - 0 毫秒资源解码延迟，微秒级调度，支持青轴机械轴触底清脆声、五声音阶古筝水滴声、8-bit 游戏合成音。
2. **零垃圾回收卡顿（Zero-GC Performance）**：
   - 基于连续内存 `Float32Array` 实现静态粒子对象池，高频打字不产生任何 V8 堆垃圾。
   - 即使在十年前学校老旧机房（低配赛扬/集成显卡/百元平板）上，也能稳定 60 帧无卡顿。
3. **休眠式渲染循环（Dormant RAF Loop）**：
   - 动画循环仅在有粒子存活时运转；粒子消散后立即休眠，学生停笔思考时 **CPU 占用精准为 0%**。
4. **一套代码，双向主题适配**：
   - **`hacker` 主题**（面向 CSP-J / GESP 信奥）：赛博极客终端微型火花 + 清脆机械轴体按键音 + 极客连击计数 HUD。
   - **`maliang` 主题**（面向马良创意编程）：传统国风水墨/彩墨晕染微粒 + 中国五声音阶水滴琴音（宫商角徵羽） + 神笔灵韵 HUD。
   - **`fireworks` 主题**（经典烟花）：七彩节日粒子爆发 + 8-bit 复古电子音。
   - **`subtle` 主题**（极简低配/静音）：仅保留极简微光，完全关闭声音，老旧考场适用。

---

## 📦 快速集成 (Usage)

### 安装引用
在支持 CodeMirror 6 的项目中直接导入：

```typescript
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { powerMode } from '@suanxin/cm-power-mode';

const state = EditorState.create({
  doc: '#include <iostream>\nusing namespace std;\n\nint main() {\n  return 0;\n}',
  extensions: [
    cpp(),
    // 注入极客心流插件
    powerMode({
      theme: 'hacker',       // 'hacker' | 'maliang' | 'fireworks' | 'subtle'
      sound: true,           // 开启 Web Audio 程序化音效
      soundVolume: 0.1,      // 音量大小 (0.0 ~ 1.0)
      particles: true,       // 开启光标处爆发粒子
      particleCount: 5,      // 单次击键微粒数（Enter 键会自动翻倍）
      combo: true,           // 开启连击数 HUD 悬浮板
      comboThreshold: 5,     // 达到 5 连击起显现
    }),
  ],
});

const view = new EditorView({
  state,
  parent: document.getElementById('editor-container')!,
});
```

---

## 🎨 场景适配指南

### 1. SuanxinCPP-J / GESP 题库页面 (极客信奥)
```typescript
powerMode({
  theme: 'hacker',
  soundType: 'mechanical',
  soundVolume: 0.1,
  comboThreshold: 5,
});
```

### 2. 马良少儿创意编程课 (水墨古风)
```typescript
powerMode({
  theme: 'maliang',
  soundType: 'pentatonic',
  soundVolume: 0.15,
  comboThreshold: 3,
});
```

---

## 🛠️ API 配置项 (`PowerModeOptions`)

| 参数 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `theme` | `'hacker' \| 'maliang' \| 'fireworks' \| 'subtle'` | `'hacker'` | 视觉与音效预设主题 |
| `sound` | `boolean` | `true` | 是否开启 Web Audio 纯数学音效合成 |
| `soundType` | `'mechanical' \| 'pentatonic' \| 'synth8bit' \| 'none'` | 根据主题自适应 | 手动覆盖音效音色 |
| `soundVolume` | `number` | `0.1` | 音效主增益音量 (0.0 ~ 1.0) |
| `particles` | `boolean` | `true` | 是否启用 Canvas 粒子爆炸 |
| `particleCount` | `number` | `5` | 基础每次击键产生的微粒数 |
| `particleColors` | `string[]` | 随主题自适应 | 自定义微粒十六进制色彩数组 |
| `combo` | `boolean` | `true` | 是否开启右上角悬浮连击徽章 |
| `comboThreshold`| `number` | `5` | 触发连击徽章显示的最低敲击数 |
| `comboTimeoutMs`| `number` | `2000` | 停止敲击后连击重置的倒计时 (ms) |
| `maxActiveParticles` | `number` | `180` | 静态对象池容量上限（严格限制内存） |

---

## 📜 许可证 (License)
Apache-2.0 © Suanxin Team
