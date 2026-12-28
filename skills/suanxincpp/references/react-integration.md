# SuanxinCPP React & Markdown Integration Reference

## 1. Package Selection

| Need | Package | Key Exports |
| :--- | :--- | :--- |
| Headless C++ execution & step debugging | `@suanxin/cpp-core` | `useSuanxinCPPEngine`, `warmupSuanxinCPPWasm`, `acquireRunSlot`, `releaseRunSlot` |
| Creative Canvas + Audio + Player | `@suanxin/cpp-creative` | `useCreativeCPPEngine`, `StageRenderer`, `SuanxinCPPPlayer`, `CreativeAudioEngine`, `sharedAudioEngine` |
| Drop-in teaching blocks / IDE / local OJ | `@suanxin/cpp-helper` | `SuanxinCPPBlock`, `SuanxinCPPLabStage`, `SuanxinCPPChallenge`, `SuanxinCPPRunner`, `CodeEditor`, `Terminal`, `@suanxin/cpp-helper/style.css` |
| Built-in C++ examples | `@suanxin/cpp-examples` | `EXAMPLE_LIST`, `OFFICIAL_EXAMPLE_LIST`, `COMMUNITY_EXAMPLE_LIST`, `loadExampleCode`, `getOrLoadExampleCode` |
| CodeMirror 6 particles & sound | `@suanxin/cm-power-mode` | `powerMode` |

Wasm binaries are inlined into `@suanxin/cpp-core` and `@suanxin/cpp-creative` builds — no static `.wasm` file copying to `public/` is required.

## 2. Minimal React Integration

### Headless Core Hook
```tsx
import { useSuanxinCPPEngine } from '@suanxin/cpp-core';

export function MiniRunner() {
  const engine = useSuanxinCPPEngine({
    initialCode: '#include <iostream>\nusing namespace std;\nint main(){ int a, b; cin >> a >> b; cout << a + b << endl; }',
    mode: 'csp',
    interactive: true,
  });

  return (
    <div>
      <button onClick={() => engine.run()}>Run</button>
      <button onClick={() => engine.step()}>Step</button>
      <button onClick={() => engine.stop()}>Stop</button>
      {engine.isWaitingForInput && (
        <button onClick={() => engine.sendInput('12 30')}>Send "12 30"</button>
      )}
      <pre>{engine.output || engine.formattedError}</pre>
    </div>
  );
}
```

### Creative Player
```tsx
import { SuanxinCPPPlayer } from '@suanxin/cpp-creative';

export function DemoCard({ code }: { code: string }) {
  return <SuanxinCPPPlayer code={code} width={600} height={380} controlsVariant="inline" />;
}
```

### Teaching Block (`@suanxin/cpp-helper`)
```tsx
import '@suanxin/cpp-helper/style.css';
import { SuanxinCPPBlock } from '@suanxin/cpp-helper';

export function LessonCodeBlock({ meta, code }: { meta?: string; code: string }) {
  return (
    <SuanxinCPPBlock
      language="suanxincpp-lab"
      meta={meta || 'title="Experiment"'}
      code={code}
    />
  );
}
```

## 3. Markdown Fence Syntax (`parseSuanxinCPPMeta`)

- ```` ```suanxincpp-demo title="Bubble Sort" canvas=600x380 ```` — auto-plays when scrolled into view, collapsible read-only source.
- ```` ```suanxincpp-lab title="Recursion Lab" ```` — full CodeMirror 6 editor + console + single-step debugger.
- ```` ```suanxincpp-challenge title="A + B" tests='[{"input":"3 5\n","expect":"8"}]' ```` — inline editor + local OJ test runner.
- ```` ```suanxincpp-anim src="hanoi" title="Tower of Hanoi" ```` — plays a built-in example by ID with no boilerplate C++ code.

## 4. COOP/COEP Headers (Optional Enhancement)

Without COOP/COEP (`SharedArrayBuffer` unavailable), SuanxinCPP automatically falls back to `CoreTraceSession` / `TraceSession` for live single-step debugging and interactive `cin`/`scanf`/`getline` wait. Adding:
```text
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```
enables native `SharedArrayBuffer` synchronous blocking for high-throughput interactive runs.
