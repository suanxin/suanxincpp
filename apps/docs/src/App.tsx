import React, { useState } from 'react';
import { SuanxinCPPBlock } from '@suanxin/cpp-helper';
import { SuanxinCPPPlayerStage } from '@suanxin/cpp-creative';
import { BookOpen, Layers, Cpu, Compass, Copy, Check } from 'lucide-react';

const SAMPLE_DEMO_CODE = `#include <creative.h>

int main() {
    canvas(600, 380);
    bg("#0f172a");
    stroke("purple");
    width(3);
    for (int i = 0; i < 36; ++i) {
        fd(100);
        rt(170);
    }
    return 0;
}`;

const SAMPLE_CSP_CODE = `#include <iostream>
using namespace std;

int main() {
    int a, b;
    if (cin >> a >> b) {
        cout << "Sum: " << (a + b) << endl;
    } else {
        cout << "模拟法快速试跑成功！" << endl;
    }
    return 0;
}`;

// 系统调用页展示的示例：核心包的通用通道 + 创意扩展注入后的指令
const SUANXINCPP_SYSCALL_SAMPLE = `#include <iostream>
using namespace std;

// 核心包：只有标准 C++ 与统一系统调用通道
int main() {
    int a = 3, b = 4;
    cout << a * b << endl;          // 纯算法场景，不加载任何创意逻辑
    return 0;
}

// 创意包：扩展注入后才会存在这些指令
// #include <turtle.h>
// int main() {
//     canvas(600, 380);
//     t.color("gold").width(2).fd(100).rt(90);
//     return 0;
// }`;

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'intro' | 'components' | 'syscall' | 'api'>('intro');
  const [copied, setCopied] = useState(false);

  const copyHeader = () => {
    navigator.clipboard.writeText(SUANXINCPP_SYSCALL_SAMPLE);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#090d16', color: '#f1f5f9', fontFamily: 'system-ui, sans-serif' }}>
      {/* 顶部导航 */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 24px', borderBottom: '1px solid #1e293b', backgroundColor: '#0f172a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
            SX
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '16px', fontWeight: 'bold' }}>suanxinCPP 官方开发文档与组件工坊</h1>
            <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>WebAssembly C++ 微内核与信奥教学组件库</p>
          </div>
        </div>

        <nav style={{ display: 'flex', gap: '8px' }}>
          {(['intro', 'components', 'syscall', 'api'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                border: 'none',
                cursor: 'pointer',
                backgroundColor: activeTab === t ? '#10b981' : 'transparent',
                color: activeTab === t ? '#ffffff' : '#94a3b8',
                transition: 'all 0.15s ease',
              }}
            >
              {t === 'intro' ? '架构总览' : t === 'components' ? '组件演练' : t === 'syscall' ? '宿主Syscall与Prelude' : 'API契约'}
            </button>
          ))}
        </nav>
      </header>

      {/* 内容主体 */}
      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 16px' }}>
        {activeTab === 'intro' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ padding: '24px', borderRadius: '12px', backgroundColor: '#0f172a', border: '1px solid #1e293b' }}>
              <h2 style={{ fontSize: '20px', fontWeight: 'bold', marginTop: 0 }}>微内核与 Monorepo 四包解耦体系</h2>
              <p style={{ color: '#94a3b8', fontSize: '14px', lineHeight: '1.6' }}>
                suanxinCPP 经过工业级重构，拆分为四个独立的专用包与两个独立应用，实现各司其职、完全按需引入。
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginTop: '16px' }}>
                <div style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#38bdf8', fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Cpu size={16} /> @suanxin/cpp-core
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1' }}>纯前端 Wasm C++ 解释执行微内核、Web Worker 沙箱、Atomics 线程锁与单运行槽位治理。</p>
                </div>
                <div style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#c084fc', fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Compass size={16} /> @suanxin/cpp-creative
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1' }}>统一高分屏离屏分层 Canvas 2D 画布（StageRenderer）与纯前端合成音频引擎（music. / mu.）。</p>
                </div>
                <div style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#34d399', fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Layers size={16} /> @suanxin/cpp-helper
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1' }}>Monaco Editor 代码编辑器、Terminal 交互终端、SuanxinCPPBlock 讲义互动外壳、样式免疫防护。</p>
                </div>
                <div style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#1e293b', border: '1px solid #334155' }}>
                  <div style={{ color: '#fbbf24', fontWeight: 'bold', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <BookOpen size={16} /> @suanxin/cpp-examples
                  </div>
                  <p style={{ margin: 0, fontSize: '12px', color: '#cbd5e1' }}>40 个信奥与海龟绘图经典精选范例源码与元数据清单。</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'components' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            <div style={{ padding: '20px', borderRadius: '12px', backgroundColor: '#0f172a', border: '1px solid #1e293b' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginTop: 0 }}>1. 讲义代码块 (SuanxinCPPBlock) 纯算法试跑模式</h3>
              <p style={{ fontSize: '12px', color: '#94a3b8' }}>支持未激活态 Prism 语法高亮预览，点击【极速试跑】原地激活展开 Monaco 与控制台：</p>
              <SuanxinCPPBlock code={SAMPLE_CSP_CODE} language="cpp" blockKey="doc-block-csp" />
            </div>

            <div style={{ padding: '20px', borderRadius: '12px', backgroundColor: '#0f172a', border: '1px solid #1e293b' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 'bold', marginTop: 0 }}>2. 创意海龟演示块 (suanxincpp-demo)</h3>
              <SuanxinCPPBlock
                code={SAMPLE_DEMO_CODE}
                language="suanxincpp-demo"
                meta='title="36边旋转彩花"'
                blockKey="doc-block-demo"
                renderPlayer={(props) => <SuanxinCPPPlayerStage {...props} />}
              />
            </div>
          </div>
        )}

        {activeTab === 'syscall' && (
          <div style={{ padding: '24px', borderRadius: '12px', backgroundColor: '#0f172a', border: '1px solid #1e293b' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h2 style={{ fontSize: '18px', fontWeight: 'bold', margin: 0 }}>通用宿主调用通道 (Host Syscall) 与 Rust 扩展注入 (VmExtension)</h2>
                <p style={{ fontSize: '12px', color: '#94a3b8', margin: '4px 0 0 0' }}>核心包只认标准 C++ 与统一的 __host_syscall 通道；海龟、几何、音频、图片等创意指令由创意包以 Rust 扩展在引擎构造期注入，不再向用户代码拼接任何前导代码</p>
              </div>
              <button
                onClick={copyHeader}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  backgroundColor: '#1e293b',
                  color: '#e2e8f0',
                  border: '1px solid #475569',
                  borderRadius: '6px',
                  fontSize: '12px',
                  cursor: 'pointer',
                }}
              >
                {copied ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                <span>{copied ? '已复制' : '复制示例代码'}</span>
              </button>
            </div>
            <div style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.8, marginBottom: '12px' }}>
              <div>· <b style={{ color: '#cbd5e1' }}>核心包</b>：纯 C++ 解释器，只提供 __host_syscall 统一系统调用入口；<code style={{ color: '#38bdf8' }}>turtle.h</code> 之类的创意语法由扩展在编译期声明。</div>
              <div>· <b style={{ color: '#cbd5e1' }}>创意包</b>：实现扩展接口后，引擎才会认识 canvas / fd / rt / music / image 等指令。</div>
              <div>· <b style={{ color: '#cbd5e1' }}>前导层</b>：<code style={{ color: '#38bdf8' }}>injectPrelude()</code> 原样返回用户源码，不再拼接任何明文 C++ 头文件。</div>
            </div>
            <pre style={{ padding: '16px', borderRadius: '8px', backgroundColor: '#020617', border: '1px solid #1e293b', overflowX: 'auto', fontSize: '12px', color: '#38bdf8' }}>
              {SUANXINCPP_SYSCALL_SAMPLE}
            </pre>
          </div>
        )}

        {activeTab === 'api' && (
          <div style={{ padding: '24px', borderRadius: '12px', backgroundColor: '#0f172a', border: '1px solid #1e293b' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 'bold', marginTop: 0 }}>组件使用与属性契约 (Props Contract)</h2>
            <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #334155', color: '#94a3b8' }}>
                  <th style={{ padding: '8px' }}>组件</th>
                  <th style={{ padding: '8px' }}>关键 Props</th>
                  <th style={{ padding: '8px' }}>用途与说明</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #1e293b' }}>
                  <td style={{ padding: '8px', color: '#34d399', fontWeight: 'bold' }}>&lt;SuanxinCPPBlock /&gt;</td>
                  <td style={{ padding: '8px', fontFamily: 'monospace' }}>code, language, meta, blockKey</td>
                  <td style={{ padding: '8px', color: '#cbd5e1' }}>统一外壳分发器，自适应 demo / lab / challenge / anim 四大模式，内建 Prism 与 Monaco 按需挂载。</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #1e293b' }}>
                  <td style={{ padding: '8px', color: '#34d399', fontWeight: 'bold' }}>&lt;SuanxinCPPLabStage /&gt;</td>
                  <td style={{ padding: '8px', fontFamily: 'monospace' }}>initialCode, canvasWidth, canvasHeight, autoRun</td>
                  <td style={{ padding: '8px', color: '#cbd5e1' }}>双栏拖拽实验探究舞台，集成 Monaco、Dev-C++ 交互终端、慢速逐行执行高亮跟随。</td>
                </tr>
                <tr style={{ borderBottom: '1px solid #1e293b' }}>
                  <td style={{ padding: '8px', color: '#34d399', fontWeight: 'bold' }}>&lt;StageRenderer /&gt;</td>
                  <td style={{ padding: '8px', fontFamily: 'monospace' }}>commands, width, height, hideHeader</td>
                  <td style={{ padding: '8px', color: '#cbd5e1' }}>统一高分屏离屏分层 Canvas 2D 舞台，内置海龟光标、触控与键鼠监听、内置音乐合成器。</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
