import React, { useState } from 'react';
import { WebCPPRunner } from './components/WebCPPRunner';
import { WebCPPShowcase } from './components/Showcase/WebCPPShowcase';
import { WebCPPMobile } from './components/Mobile/WebCPPMobile';
import { BookOpen, HelpCircle, X, Monitor, LayoutGrid, Smartphone, Compass, Layers, Code, Cpu, ShieldCheck } from 'lucide-react';

export const App: React.FC = () => {
  // 核心场景模式：'ide' (电脑端开发) | 'showcase' (作品展示展厅) | 'mobile' (移动端分享互动)
  const [scenario, setScenario] = useState<'ide' | 'showcase' | 'mobile'>('ide');
  const [layout, setLayout] = useState<'full' | 'compact' | 'split'>('full');
  const [showCheatSheet, setShowCheatSheet] = useState(false);
  const [cheatSheetTab, setCheatSheetTab] = useState<'turtle' | 'drawing' | 'basics' | 'stl' | 'debug'>('turtle');
  const [currentCode, setCurrentCode] = useState<string | undefined>(undefined);

  // 从展厅导入代码至开发 IDE
  const handleForkToIDE = (forkedCode: string) => {
    setCurrentCode(forkedCode);
    setScenario('ide');
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* 顶部主导航栏 */}
      <header className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 shrink-0 select-none">
        <div className="flex items-center space-x-3">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold font-mono shadow-md shadow-emerald-700/20">
            C++
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-sm tracking-wide text-white">算心CPP (SuanxinCPP)</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-medium border border-emerald-500/30">
                Wasm 即时教学引擎
              </span>
            </div>
            <p className="text-[11px] text-slate-400 hidden lg:block">
              信奥赛 (CSP-J/NOIP) 算法可视化教学平台与多场景运行底座
            </p>
          </div>
        </div>

        {/* 核心场景选择器 (三大应用场景) */}
        <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
          <button
            onClick={() => setScenario('ide')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'ide'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">1. 电脑端开发</span>
            <span className="sm:hidden">开发 IDE</span>
          </button>

          <button
            onClick={() => setScenario('showcase')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'showcase'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">2. 作品展示展厅</span>
            <span className="sm:hidden">作品展厅</span>
          </button>

          <button
            onClick={() => setScenario('mobile')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-semibold ${
              scenario === 'mobile'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">3. 移动端分享</span>
            <span className="sm:hidden">手机端</span>
          </button>
        </div>

        {/* 辅助操作与速查 */}
        <div className="flex items-center space-x-2">
          {scenario === 'ide' && (
            <div className="hidden md:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs text-slate-400">
              <button
                onClick={() => setLayout('full')}
                className={`px-2.5 py-1 rounded-md transition ${
                  layout === 'full' ? 'bg-slate-800 text-emerald-300 font-medium' : 'hover:text-slate-200'
                }`}
              >
                全屏 IDE
              </button>
              <button
                onClick={() => setLayout('compact')}
                className={`px-2.5 py-1 rounded-md transition ${
                  layout === 'compact' ? 'bg-slate-800 text-cyan-300 font-medium' : 'hover:text-slate-200'
                }`}
              >
                嵌入布局
              </button>
            </div>
          )}

          <button
            onClick={() => setShowCheatSheet(true)}
            className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs transition border border-slate-700"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">语法速查</span>
          </button>
        </div>
      </header>

      {/* 主界面核心区：根据场景加载相应容器 */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {/* 场景 1：主要开发编码 (电脑端完整 IDE) */}
        {scenario === 'ide' && (
          <div className="w-full h-full p-2.5">
            <WebCPPRunner initialCode={currentCode} layout={layout} />
          </div>
        )}

        {/* 场景 2：作品展示 (同屏多作品卡片与轻量播放器) */}
        {scenario === 'showcase' && (
          <div className="w-full h-full">
            <WebCPPShowcase onForkToIDE={handleForkToIDE} />
          </div>
        )}

        {/* 场景 3：移动端分享 (全屏画布/代码/终端 Tab 切换) */}
        {scenario === 'mobile' && (
          <div className="w-full h-full flex items-center justify-center bg-slate-950/50 p-0 sm:p-4">
            {/* 在大屏浏览器上以手机标准比例模拟容器呈现，手机上则自适应 100% 满屏 */}
            <div className="w-full h-full sm:max-w-md sm:h-[88vh] sm:rounded-3xl sm:border sm:border-slate-800 sm:shadow-2xl overflow-hidden bg-slate-950 flex flex-col">
              <WebCPPMobile initialCode={currentCode} />
            </div>
          </div>
        )}
      </main>

      {/* 语法速查弹窗 */}
      {showCheatSheet && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* 弹窗顶部栏 */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/90">
              <div className="flex items-center space-x-2.5">
                <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                    <span>信奥与少儿编程 C++ 语法速查手册</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono font-medium border border-cyan-500/30">
                      Wasm v2.0
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 hidden sm:block">
                    支持标准 C++ 子集、Python Turtle 标准海龟几何、Photoshop 级多图层与算法动画
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowCheatSheet(false)}
                className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
                title="关闭速查卡"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 标签栏分类导航 */}
            <div className="flex items-center space-x-1 px-4 py-2 bg-slate-950/80 border-b border-slate-800/80 overflow-x-auto text-xs shrink-0 select-none">
              <button
                onClick={() => setCheatSheetTab('turtle')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 ${
                  cheatSheetTab === 'turtle'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                }`}
              >
                <Compass className="w-3.5 h-3.5 text-amber-300" />
                <span>🐢 海龟绘图 (Turtle)</span>
              </button>
              <button
                onClick={() => setCheatSheetTab('drawing')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 ${
                  cheatSheetTab === 'drawing'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-cyan-300" />
                <span>🎨 图层与几何画板</span>
              </button>
              <button
                onClick={() => setCheatSheetTab('basics')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 ${
                  cheatSheetTab === 'basics'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                }`}
              >
                <Code className="w-3.5 h-3.5 text-emerald-300" />
                <span>💻 基础语法与 I/O</span>
              </button>
              <button
                onClick={() => setCheatSheetTab('stl')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 ${
                  cheatSheetTab === 'stl'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-300" />
                <span>🧮 算法与 STL</span>
              </button>
              <button
                onClick={() => setCheatSheetTab('debug')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 ${
                  cheatSheetTab === 'debug'
                    ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-850'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 text-rose-300" />
                <span>🛡️ 调试与防护</span>
              </button>
            </div>

            {/* 标签内容展示区 */}
            <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-300">
              {/* Tab 1: 海龟绘图 */}
              {cheatSheetTab === 'turtle' && (
                <div className="space-y-3.5 animate-in fade-in duration-100">
                  <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-emerald-300">
                    <span className="font-bold">🌟 Python Turtle 标准海龟作图法：</span>
                    严格对齐官方 Python turtle 库规范。支持全局函数式调用与 <span className="font-mono text-cyan-300 font-bold">t. / turtle.</span> 对象链式调用。默认笛卡尔中心坐标系，水平向右为 +X，垂直向上为 +Y，初始朝向正东 (0°)。
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                      <h4 className="font-semibold text-amber-400 mb-2 flex items-center justify-between">
                        <span>1. 运动控制与导航 (Motion)</span>
                        <span className="text-[10px] text-slate-500">支持官方缩写与别名</span>
                      </h4>
                      <ul className="space-y-1.5 font-mono text-slate-300">
                        <li>• <span className="text-cyan-300 font-bold">fd(100);</span> / <span className="text-slate-400">forward(d);</span> : 前进 d 像素</li>
                        <li>• <span className="text-cyan-300 font-bold">bk(50);</span> / <span className="text-slate-400">backward(d);</span> : 倒退 d 像素</li>
                        <li>• <span className="text-cyan-300 font-bold">lt(90);</span> / <span className="text-slate-400">left(deg);</span> : 逆时针向左转 deg 度</li>
                        <li>• <span className="text-cyan-300 font-bold">rt(60);</span> / <span className="text-slate-400">right(deg);</span> : 顺时针向右转 deg 度</li>
                        <li>• <span className="text-cyan-300 font-bold">seth(90);</span> / <span className="text-slate-400">setheading(a);</span> : 绝对朝向 (0东, 90北, 180西, 270南)</li>
                        <li>• <span className="text-cyan-300 font-bold">goto(x, y);</span> / <span className="text-slate-400">setpos(x, y);</span> : 移动至绝对坐标 (x,y)</li>
                        <li>• <span className="text-cyan-300 font-bold">setx(x);</span> / <span className="text-cyan-300 font-bold">sety(y);</span> : 单独修改横 / 纵坐标</li>
                        <li>• <span className="text-cyan-300 font-bold">home();</span> : 复位至中心原点 (0, 0)，朝向归零</li>
                        <li>• <span className="text-cyan-300 font-bold">circle(r, [ext], [steps]);</span> : 切线差分弧进算法</li>
                        <li>• <span className="text-cyan-300 font-bold">speed(s);</span> : 动画速度 (1..9 渐快，0 或 10 瞬时成图)</li>
                      </ul>
                    </div>

                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                      <h4 className="font-semibold text-emerald-400 mb-2">2. 画笔、多边形填充与调色 (Pen & Fill)</h4>
                      <ul className="space-y-1.5 font-mono text-slate-300">
                        <li>• <span className="text-cyan-300 font-bold">pu();</span> / <span className="text-slate-400">penup();</span> : 抬笔（移动不留痕迹）</li>
                        <li>• <span className="text-cyan-300 font-bold">pd();</span> / <span className="text-slate-400">pendown();</span> : 落笔（开始绘制轨迹）</li>
                        <li>• <span className="text-cyan-300 font-bold">pensize(3);</span> / <span className="text-slate-400">width(w);</span> : 画笔描边粗细 (px)</li>
                        <li>• <span className="text-cyan-300 font-bold">pencolor("#38bdf8");</span> : 描边颜色 (支持名称/十六进制/RGB)</li>
                        <li>• <span className="text-cyan-300 font-bold">fillcolor("gold");</span> : 多边形内部填充颜色</li>
                        <li>• <span className="text-cyan-300 font-bold">color(pen, [fill]);</span> : 同时设置描边与填充色</li>
                        <li>• <span className="text-cyan-300 font-bold">begin_fill();</span> / <span className="text-cyan-300 font-bold">end_fill();</span> : 闭合多边形着色填充</li>
                        <li>• <span className="text-cyan-300 font-bold">dot(8, ["red"]);</span> : 在当前位置盖实心圆点印章</li>
                        <li>• <span className="text-cyan-300 font-bold">showturtle();</span> / <span className="text-slate-400">st();</span> / <span className="text-slate-400">ht();</span> : 显/隐海龟图标</li>
                        <li>• <span className="text-cyan-300 font-bold">write("Hello");</span> : 在海龟当前位置输出文字</li>
                      </ul>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                      <h4 className="font-semibold text-indigo-400 mb-2">3. 物理状态与感知函数 (State Queries)</h4>
                      <ul className="space-y-1.5 font-mono text-slate-300">
                        <li>• <span className="text-cyan-300 font-bold">xcor();</span> / <span className="text-cyan-300 font-bold">ycor();</span> : 当前笛卡尔 X / Y 坐标</li>
                        <li>• <span className="text-cyan-300 font-bold">heading();</span> : 获取海龟当前朝向角度 (0..360°)</li>
                        <li>• <span className="text-cyan-300 font-bold">distance(x, y);</span> : 计算海龟距目标点的直线距离</li>
                        <li>• <span className="text-cyan-300 font-bold">towards(x, y);</span> : 计算海龟指向目标点的绝对方位角</li>
                        <li>• <span className="text-cyan-300 font-bold">isdown();</span> : 查询是否落笔 (1=落笔, 0=抬笔)</li>
                        <li>• <span className="text-cyan-300 font-bold">isvisible();</span> : 查询海龟是否可见 (1=显示, 0=隐藏)</li>
                        <li>• <span className="text-cyan-300 font-bold">filling();</span> : 查询当前是否正处于填充记录中</li>
                      </ul>
                    </div>

                    <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                      <h4 className="font-semibold text-cyan-400 mb-2">4. Python 对象链式调用与填充范例</h4>
                      <div className="grid grid-cols-1 gap-2 text-xs font-mono">
                        <div className="p-2 rounded bg-slate-900 border border-slate-800">
                          <span className="text-slate-400">// Python: import turtle as t 对象链式调用</span><br />
                          <span className="text-cyan-300">t.pencolor</span>(<span className="text-amber-300">"cyan"</span>);<br />
                          <span className="text-cyan-300">t.fd</span>(100).<span className="text-cyan-300">lt</span>(90).<span className="text-cyan-300">circle</span>(50);<br />
                          <span className="text-amber-300">double</span> cur_x = <span className="text-cyan-300">t.xcor</span>();
                        </div>
                        <div className="p-2 rounded bg-slate-900 border border-slate-800">
                          <span className="text-slate-400">// 绘制并填充金黄五角星</span><br />
                          <span className="text-cyan-300">fillcolor</span>(<span className="text-amber-300">"gold"</span>); <span className="text-cyan-300">begin_fill</span>();<br />
                          <span className="text-amber-300">for</span> (int i = 0; i &lt; 5; i++) &#123; fd(100); rt(144); &#125;<br />
                          <span className="text-cyan-300">end_fill</span>();
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: 图层与几何画板 */}
              {cheatSheetTab === 'drawing' && (
                <div className="space-y-3.5 animate-in fade-in duration-100">
                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-emerald-400 mb-2 flex items-center justify-between">
                      <span>1. 坐标系统与 coordMode 原点映射</span>
                      <span className="text-[10px] text-cyan-400">笛卡尔中心原点 vs 屏幕左上角</span>
                    </h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-cyan-300 font-bold">coordMode();</span> : 恢复默认笛卡尔中心坐标系 (w/2, h/2)，Y 轴向上</li>
                      <li>• <span className="text-cyan-300 font-bold">coordMode(SCREEN);</span> / <span className="text-slate-400">coordMode(1);</span> : 计算机屏幕坐标系 (0, 0)，Y 轴向下</li>
                      <li>• <span className="text-cyan-300 font-bold">coordMode(CARTESIAN);</span> / <span className="text-slate-400">coordMode(0);</span> : 显式指定中心笛卡尔坐标系</li>
                      <li>• <span className="text-cyan-300 font-bold">coordMode(ox, oy, [y_up]);</span> : 自定义原点偏移与 Y 轴正方向 (1上, 0下)</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-cyan-400 mb-2 flex items-center justify-between">
                      <span>2. Photoshop 级多图层管理系统</span>
                      <span className="text-[10px] text-emerald-400">默认图层1(绘图), 图层2(海龟)</span>
                    </h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-amber-300">addLayer(id, [zIndex]);</span> : 动态新建图层，可设层深</li>
                      <li>• <span className="text-amber-300">layer(id);</span> / <span className="text-slate-400">setLayer(id);</span> : 切换后续绘图至图层 id</li>
                      <li>• <span className="text-emerald-400 font-bold">clear();</span> : <strong>仅清空当前活跃图层！</strong>（保护背景图层不被破坏，动画绝不闪烁）</li>
                      <li>• <span className="text-amber-300">clearLayer(id);</span> : 清空指定编号图层</li>
                      <li>• <span className="text-amber-300">clearAll();</span> : 全图层彻底清屏重置</li>
                      <li>• <span className="text-amber-300">setLayerZIndex(id, z);</span> : 动态调整图层层叠遮挡顺序</li>
                      <li>• <span className="text-amber-300">setTurtleLayer(id);</span> : 设置海龟光标所在图层（实现图层前后穿梭）</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-emerald-400 mb-2">3. 传统 2D 几何绘图图元 (p5.js 风格)</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-amber-300">createCanvas(w, h);</span> / <span className="text-slate-400">screensize(w, h);</span> : 设定画布尺寸（默认 600×380）</li>
                      <li>• <span className="text-amber-300">background(r, g, b);</span> / <span className="text-slate-400">bgcolor(c);</span> : 铺满背景色 (0..255 或颜色名)</li>
                      <li>• <span className="text-amber-300">fill(r, g, b); noFill();</span> : 图形填充色 / 禁用填充</li>
                      <li>• <span className="text-amber-300">stroke(r, g, b); strokeWeight(w); noStroke();</span> : 轮廓线颜色与粗细</li>
                      <li>• <span className="text-amber-300">line(x1, y1, x2, y2);</span> : 绘制线段</li>
                      <li>• <span className="text-amber-300">rect(x, y, w, h); circle(x, y, r); ellipse(x, y, rx, ry);</span> : 矩形、圆与椭圆</li>
                      <li>• <span className="text-amber-300">bezier(x1,y1, cx1,cy1, cx2,cy2, x2,y2);</span> : 高性能硬件加速三次贝塞尔曲线</li>
                      <li>• <span className="text-amber-300">text("Score: 100", x, y);</span> : 绘制文字</li>
                      <li>• <span className="text-cyan-300 font-bold">delay(ms);</span> / <span className="text-cyan-300 font-bold">wait(seconds);</span> : 毫秒/秒级平滑动画延时</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Tab 3: C++ 基础与 I/O */}
              {cheatSheetTab === 'basics' && (
                <div className="space-y-3.5 animate-in fade-in duration-100">
                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-emerald-400 mb-2">1. 标准输入输出 (I/O)</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-cyan-300">cin &gt;&gt; a &gt;&gt; b;</span> : 自动分词读入任意类型</li>
                      <li>• <span className="text-cyan-300">cout &lt;&lt; ans &lt;&lt; " " &lt;&lt; endl;</span> : 标准流打印与换行</li>
                      <li>• <span className="text-cyan-300">scanf("%d %lf %s", &amp;n, &amp;x, str);</span> : C 风格格式化读取（变量前加 &amp;）</li>
                      <li>• <span className="text-cyan-300">printf("%04d, %.2f\\n", n, x);</span> : 补零、保留小数及换行输出</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-cyan-400 mb-2">2. 支持的数据类型与数组</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-amber-300">int, long long, double, float, char, bool</span> : 标准基础数值类型</li>
                      <li>• <span className="text-amber-300">string s = "WebCPP";</span> : 动态字符串，支持中文与常用成员函数</li>
                      <li>• <span className="text-amber-300">int a[100] = &#123;1, 2, 3&#125;;</span> : 一维定长数组及初始化列表</li>
                      <li>• <span className="text-amber-300">int grid[25][25];</span> : 多维网格矩阵</li>
                      <li>• <span className="text-amber-300">int* p = &amp;x; *p = 99;</span> : 指针寻址与解引用读写</li>
                      <li>• <span className="text-amber-300">void swap(int &amp;a, int &amp;b)</span> : 引用传参（变量别名原地修改）</li>
                      <li>• <span className="text-amber-300">struct Point &#123; int x, y; &#125;;</span> : 复合结构体自定义类型</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-amber-400 mb-2">3. 语法糖与常用扩展函数</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-cyan-300 font-bold">to_string(val);</span> / <span className="text-slate-400">d2s(val);</span> : 任意数值转字符串 (std::to_string)</li>
                      <li>• <span className="text-cyan-300 font-bold">s.c_str();</span> : 获取 C 风格只读字符串接口指针</li>
                      <li>• <span className="text-cyan-300 font-bold">string + int / double</span> : 字符串万能自动类型转换拼接</li>
                      <li>• <span className="text-cyan-300 font-bold">rand(min, max);</span> : 便捷生成区间 [min, max] 内的随机整数</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Tab 4: 算法与 STL */}
              {cheatSheetTab === 'stl' && (
                <div className="space-y-3.5 animate-in fade-in duration-100">
                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-indigo-400 mb-2">1. 快速排序与常用工具 (&lt;algorithm&gt;)</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-cyan-300">sort(a, a + n);</span> : 数组默认快速升序排序</li>
                      <li>• <span className="text-cyan-300">sort(a, a + n, cmp);</span> : 自定义比较器降序或结构体排序</li>
                      <li>• <span className="text-cyan-300">swap(a, b);</span> : 原地交换两变量值</li>
                      <li>• <span className="text-cyan-300">min(a, b); max(a, b);</span> : 获取较小/较大值</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-cyan-400 mb-2">2. 动态字符串方法 (std::string)</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-amber-300">s.size(); s.length();</span> : 字符串字符数</li>
                      <li>• <span className="text-amber-300">s.empty(); s.clear();</span> : 判空与清空</li>
                      <li>• <span className="text-amber-300">s.substr(pos, count);</span> : 截取子串</li>
                      <li>• <span className="text-amber-300">s.find("abc");</span> : 查找子串（未匹配返回 string::npos）</li>
                      <li>• <span className="text-amber-300">s.replace(pos, len, "new");</span> : 替换指定范围字符</li>
                      <li>• <span className="text-amber-300">s.push_back('A'); s.append("tail");</span> : 尾部追加字符/串</li>
                      <li>• <span className="text-emerald-400 font-bold">s[i] = 'A';</span> : <strong>字符级直接原地修改</strong></li>
                      <li>• <span className="text-emerald-400 font-bold">s.c_str();</span> : C 风格字符串指针</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-emerald-400 mb-2">3. 数学与随机数 (&lt;cmath&gt; / &lt;cstdlib&gt;)</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-cyan-300">sin, cos, tan, atan2(y, x)</span> : 三角函数（输入为弧度）</li>
                      <li>• <span className="text-cyan-300">PI</span> : 内置圆周率高精度常量 3.1415926535...</li>
                      <li>• <span className="text-cyan-300">sqrt(x); pow(a, b); abs(x);</span> : 开根号、幂次与绝对值</li>
                      <li>• <span className="text-cyan-300">floor, ceil, round</span> : 取整与四舍五入</li>
                      <li>• <span className="text-cyan-300 font-bold">rand(); rand(min, max); srand(seed);</span> : 原生 LCG 随机引擎与双参数区间随机数</li>
                    </ul>
                  </div>
                </div>
              )}

              {/* Tab 5: 调试与防护 */}
              {cheatSheetTab === 'debug' && (
                <div className="space-y-3.5 animate-in fade-in duration-100">
                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-rose-400 mb-2">1. 递归深度限定与防卡死熔断</h4>
                    <ul className="space-y-1.5 font-mono text-slate-300">
                      <li>• <span className="text-emerald-300">#define MAX_RECURSION_DEPTH 1000</span> : 代码级设定最大递归层数</li>
                      <li>• 若学生递归缺失终止条件（死递归），达到阈值立即自动熔断，给出精准行列号报错，网页与主线程永不卡死！</li>
                    </ul>
                  </div>

                  <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                    <h4 className="font-semibold text-cyan-400 mb-2">2. 工具栏快捷操控技巧</h4>
                    <ul className="space-y-1.5 text-slate-300">
                      <li>• <span className="text-amber-300 font-mono font-bold">[ 单步 ]</span> : 单步逐行跟踪，右下角「可视化调用栈」实时呈现函数嵌套与局部变量。</li>
                      <li>• <span className="text-amber-300 font-mono font-bold">[ 代码 ⇄ 画板 ]</span> : 一键互换左右分栏位置，满足左右手不同观察习惯。</li>
                      <li>• <span className="text-amber-300 font-mono font-bold">[ 100% ]</span> : 一键切回 1:1 物理像素点对点原画高清，绝无插值模糊。</li>
                      <li>• <span className="text-amber-300 font-mono font-bold">[ 适应 ]</span> : 一键等比缩放贴合屏幕，防震荡无滚动条。</li>
                      <li>• <span className="text-amber-300 font-mono font-bold">[ SVG / Canvas ]</span> : 自由切换矢量高清模式与密集像素粒子模式。</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* 弹窗底部操作条 */}
            <div className="flex items-center justify-between px-5 py-2.5 border-t border-slate-800 bg-slate-950 text-xs text-slate-500">
              <span>快捷提示：更多完整例程与高级特性请参阅 MANUAL.md</span>
              <button
                onClick={() => setShowCheatSheet(false)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default App;
