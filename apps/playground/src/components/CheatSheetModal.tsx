import React, { useState } from 'react';
import {
  BookOpen,
  X,
  Code,
  Cpu,
  Compass,
  Layers,
  Music,
  ShieldCheck,
} from 'lucide-react';

export interface CheatSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CheatTab = 'basics' | 'stl' | 'turtle' | 'drawing' | 'interactive' | 'debug';

const GOC_PALETTE: Array<{ idx: number; name: string; hex: string }> = [
  { idx: 0, name: '黑', hex: '#000000' },
  { idx: 1, name: '红', hex: '#dc2626' },
  { idx: 2, name: '绿', hex: '#16a34a' },
  { idx: 3, name: '蓝', hex: '#2563eb' },
  { idx: 4, name: '金黄', hex: '#eab308' },
  { idx: 5, name: '橙', hex: '#f97316' },
  { idx: 6, name: '紫', hex: '#9333ea' },
  { idx: 7, name: '粉', hex: '#ec4899' },
  { idx: 8, name: '青', hex: '#06b6d4' },
  { idx: 9, name: '浅红', hex: '#f87171' },
  { idx: 10, name: '嫩绿', hex: '#4ade80' },
  { idx: 11, name: '天蓝', hex: '#60a5fa' },
  { idx: 12, name: '浅黄', hex: '#fde047' },
  { idx: 13, name: '灰', hex: '#9ca3af' },
  { idx: 14, name: '浅灰', hex: '#d1d5db' },
  { idx: 15, name: '白', hex: '#ffffff' },
];

export const CheatSheetModal: React.FC<CheatSheetModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<CheatTab>('basics');

  if (!isOpen) return null;

  const tabs: Array<{ id: CheatTab; label: string; icon: React.ReactNode }> = [
    { id: 'basics', label: '基础语法与 I/O', icon: <Code className="w-3.5 h-3.5 text-emerald-300" /> },
    { id: 'stl', label: 'STL 容器与算法', icon: <Cpu className="w-3.5 h-3.5 text-indigo-300" /> },
    { id: 'turtle', label: '海龟绘图', icon: <Compass className="w-3.5 h-3.5 text-amber-300" /> },
    { id: 'drawing', label: '画布与多图层', icon: <Layers className="w-3.5 h-3.5 text-cyan-300" /> },
    { id: 'interactive', label: '交互、音频与图片', icon: <Music className="w-3.5 h-3.5 text-pink-300" /> },
    { id: 'debug', label: '调试与安全防护', icon: <ShieldCheck className="w-3.5 h-3.5 text-rose-300" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 弹窗顶栏 */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800 bg-slate-900/95 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <span>算心 WebC++ 语法与创意指令速查手册</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-400 font-mono font-medium border border-cyan-500/30">
                  WebC++ v2.0
                </span>
              </h3>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                涵盖核心 C++ 标准库、STL 容器与算法、海龟绘图、多图层几何画板、合成音频与实时交互
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition"
            title="关闭速查手册"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 6 分类导航栏 */}
        <div className="flex items-center space-x-1 px-4 py-2 bg-slate-950/85 border-b border-slate-800/80 overflow-x-auto text-xs shrink-0 select-none">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition font-medium shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-900/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/80'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* 正文区 */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs leading-relaxed text-slate-300">
          {/* 1. 基础语法与 I/O */}
          {activeTab === 'basics' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-emerald-400 mb-2">1. 标准输入输出与流格式控制</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">cin &gt;&gt; a &gt;&gt; b;</span> : 按空白分词读入任意类型</li>
                    <li>• <span className="text-cyan-300">getline(cin, line);</span> : 读取整行字符串（含空格）</li>
                    <li>• <span className="text-cyan-300">cout &lt;&lt; fixed &lt;&lt; setprecision(2) &lt;&lt; x &lt;&lt; endl;</span> : 固定小数位</li>
                    <li>• <span className="text-cyan-300">setw(6) / setfill(&apos;0&apos;) / setbase(16)</span> : 宽度补位与进制输出</li>
                    <li>• <span className="text-cyan-300">scanf(&quot;%d %lf %s&quot;, &amp;n, &amp;x, s);</span> : C 风格格式化读取</li>
                    <li>• <span className="text-cyan-300">printf(&quot;%04d %.2f\n&quot;, n, x);</span> : C 风格格式化输出</li>
                    <li>• <span className="text-cyan-300">sprintf(buf, ...) / sscanf(buf, ...)</span> : 字符串格式化与解析</li>
                    <li>• <span className="text-slate-400">ios::sync_with_stdio(false); freopen(...);</span> : 竞赛常用语句兼容</li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-cyan-400 mb-2">2. 数据类型、指针、引用与结构体</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-amber-300">int, unsigned int, long long, double, float, char, bool</span></li>
                    <li>• <span className="text-amber-300">string s = &quot;Suanxin&quot;;</span> : 动态字符串，支持 <span className="text-cyan-300">s[i]</span> 原地修改</li>
                    <li>• <span className="text-amber-300">int a[100] = &#123;1, 2&#125;; int g[20][20];</span> : 一维与多维数组</li>
                    <li>• <span className="text-amber-300">int* p = &amp;x; *p = 99;</span> : 指针寻址与解引用</li>
                    <li>• <span className="text-amber-300">void swap(int &amp;a, int &amp;b)</span> : 引用传参原地修改</li>
                    <li>• <span className="text-amber-300">struct Node &#123; int x; int dist() &#123; ... &#125; &#125;;</span> : 结构体与成员函数</li>
                    <li>• <span className="text-amber-300">template&lt;typename T&gt; T add(T a, T b)</span> : 函数模板与显式实例化</li>
                    <li>• <span className="text-amber-300">const / typedef / enum / #define</span> : 常量、别名与宏定义</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                <h4 className="font-semibold text-amber-400 mb-2">3. 字符判断、C 字符串与数值转换 (&lt;cctype&gt; / &lt;cstring&gt;)</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono">
                  <ul className="space-y-1">
                    <li>• <span className="text-cyan-300">isdigit(c) / isalpha(c) / isalnum(c)</span> : 数字/字母判断</li>
                    <li>• <span className="text-cyan-300">islower(c) / isupper(c) / isspace(c)</span> : 大小写与空白判断</li>
                    <li>• <span className="text-cyan-300">tolower(c) / toupper(c)</span> : 字符大小写转换</li>
                  </ul>
                  <ul className="space-y-1">
                    <li>• <span className="text-cyan-300">strlen / strcmp / strcpy / strcat</span> : C 字符串处理</li>
                    <li>• <span className="text-cyan-300">atoi(s) / to_string(v) / s.c_str()</span> : 串与数值互转</li>
                    <li>• <span className="text-cyan-300">memset(a, 0, sizeof(a));</span> : 数组批量清零/置 -1</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 2. STL 容器与算法 */}
          {activeTab === 'stl' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-indigo-400 mb-2">1. STL 核心容器 (&lt;bits/stdc++.h&gt;)</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">vector&lt;T&gt; v(n, val);</span> : <span className="text-slate-400">push_back, pop_back, size, empty, clear, resize, front, back, begin, end</span></li>
                    <li>• <span className="text-cyan-300">stack&lt;T&gt; st;</span> : <span className="text-slate-400">push, pop, top, size, empty</span></li>
                    <li>• <span className="text-cyan-300">queue&lt;T&gt; q;</span> : <span className="text-slate-400">push, pop, front, back, size, empty</span></li>
                    <li>• <span className="text-cyan-300">priority_queue&lt;int&gt; pq;</span> : 大根堆（支持 <span className="text-amber-300">greater&lt;int&gt;</span> 小根堆与结构体比较）</li>
                    <li>• <span className="text-cyan-300">map&lt;K, V&gt; / unordered_map&lt;K, V&gt;</span> : <span className="text-slate-400">mp[k], count, erase, size, empty, clear</span></li>
                    <li>• <span className="text-cyan-300">pair&lt;int, int&gt; p = make_pair(1, 2);</span> : <span className="text-slate-400">p.first, p.second</span></li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-cyan-400 mb-2">2. 常用算法库 (&lt;algorithm&gt; / &lt;numeric&gt;)</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">sort(a, a + n, [cmp]);</span> / <span className="text-cyan-300">sort(v.begin(), v.end());</span> : 快速排序</li>
                    <li>• <span className="text-cyan-300">reverse(a, a + n);</span> : 区间原地翻转</li>
                    <li>• <span className="text-cyan-300">fill(a, a + n, val);</span> / <span className="text-cyan-300">iota(a, a + n, 1);</span> : 填充与递增赋值</li>
                    <li>• <span className="text-cyan-300">lower_bound(a, a + n, x);</span> / <span className="text-cyan-300">upper_bound(...);</span> : 有序二分查找</li>
                    <li>• <span className="text-cyan-300">unique(a, a + n);</span> : 相邻去重返回新尾指针/迭代器</li>
                    <li>• <span className="text-cyan-300">next_permutation(a, a + n);</span> : 生成下一个字典序排列</li>
                    <li>• <span className="text-cyan-300">swap(a, b); min(a, b); max(a, b);</span> : 交换与极值</li>
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-emerald-400 mb-2">3. std::string 成员方法</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-amber-300">s.size() / s.length() / s.empty() / s.clear()</span></li>
                    <li>• <span className="text-amber-300">s.substr(pos, len) / s.find(&quot;ab&quot;)</span> : 截取与查找（未找到返回 <span className="text-cyan-300">string::npos</span>）</li>
                    <li>• <span className="text-amber-300">s.replace(pos, len, &quot;new&quot;) / s.append(&quot;tail&quot;)</span></li>
                    <li>• <span className="text-amber-300">s.push_back(&apos;x&apos;) / s.pop_back() / s[i] = &apos;A&apos;</span></li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-amber-400 mb-2">4. 数学与随机数 (&lt;cmath&gt; / &lt;cstdlib&gt;)</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">sqrt(x) / pow(a, b) / abs(x) / fabs(x)</span></li>
                    <li>• <span className="text-cyan-300">sin / cos / tan / asin / acos / atan / atan2(y, x)</span>（弧度制）</li>
                    <li>• <span className="text-cyan-300">floor / ceil / round</span> 与高精度常量 <span className="text-amber-300">PI</span></li>
                    <li>• <span className="text-cyan-300">srand(seed); rand(); rand(min, max);</span> : 随机整数生成</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 3. 海龟绘图 */}
          {activeTab === 'turtle' && (
            <div className="space-y-3.5">
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3 text-emerald-300">
                <span className="font-bold">海龟作图体系：</span>
                支持全局直接调用与 <span className="font-mono text-cyan-300 font-bold">t.</span> 对象链式调用（如 <span className="font-mono text-cyan-300">t.fd(80).rt(90)</span>）。默认中心笛卡尔坐标系，向右为 +X、向上为 +Y，初始朝向正东 0°。
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-amber-400 mb-2">1. 移动与转向</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300 font-bold">fd(d)</span> / <span className="text-slate-400">forward(d)</span> : 前进 d 像素</li>
                    <li>• <span className="text-cyan-300 font-bold">bk(d)</span> / <span className="text-slate-400">backward(d)</span> : 后退 d 像素</li>
                    <li>• <span className="text-cyan-300 font-bold">lt(deg)</span> / <span className="text-slate-400">left(deg)</span> : 逆时针左转</li>
                    <li>• <span className="text-cyan-300 font-bold">rt(deg)</span> / <span className="text-slate-400">right(deg)</span> : 顺时针右转</li>
                    <li>• <span className="text-cyan-300 font-bold">face(a)</span> / <span className="text-slate-400">seth(a) / setheading(a)</span> : 设绝对朝向 (0东 90北)</li>
                    <li>• <span className="text-cyan-300 font-bold">goto(x, y)</span> : 移动到 (x, y)（落笔则连线）</li>
                    <li>• <span className="text-cyan-300 font-bold">moveTo(x, y)</span> / <span className="text-cyan-300 font-bold">lineTo(x, y)</span> : 瞬移不留痕 / 直接画线到目标</li>
                    <li>• <span className="text-cyan-300 font-bold">home()</span> : 回到坐标原点并重置朝向为 0°</li>
                    <li>• <span className="text-cyan-300 font-bold">circle(r, [extent])</span> : 沿当前切线画圆/圆弧</li>
                    <li>• <span className="text-cyan-300 font-bold">speed(0..10)</span> : 动画速度（0 或 10 瞬时绘制）</li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-emerald-400 mb-2">2. 画笔、填充、居中图元与查询</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300 font-bold">pu()</span> / <span className="text-slate-400">up() / penup()</span> : 抬笔；<span className="text-cyan-300 font-bold">pd()</span> / <span className="text-slate-400">down() / pendown()</span> : 落笔</li>
                    <li>• <span className="text-cyan-300 font-bold">width(w)</span> / <span className="text-slate-400">pensize(w) / size(w)</span> : 线宽</li>
                    <li>• <span className="text-cyan-300 font-bold">color(c)</span> / <span className="text-slate-400">pencolor(c) / c(0..15) / rgb(r,g,b) / alp(a)</span> : 颜色与透明度</li>
                    <li>• <span className="text-cyan-300 font-bold">bf()</span> / <span className="text-slate-400">beginFill()</span> 与 <span className="text-cyan-300 font-bold">ef()</span> / <span className="text-slate-400">endFill()</span> : 多边形着色填充</li>
                    <li>• <span className="text-cyan-300 font-bold">o / oo / r / rr / e / ee / a / aa</span> : 以海龟为中心的空心/实心圆、矩、椭圆、扇形</li>
                    <li>• <span className="text-cyan-300 font-bold">dot([x, y,] r)</span> : 实心圆点；<span className="text-cyan-300 font-bold">show() / hide()</span> : 显隐海龟</li>
                    <li>• <span className="text-cyan-300 font-bold">getX() / xcor()</span>、<span className="text-cyan-300 font-bold">getY() / ycor()</span>、<span className="text-cyan-300 font-bold">getFace()</span> : 查询坐标与朝向</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 font-mono text-[11px]">
                <span className="text-slate-400">// 示例：用海龟链式调用与多边形填充画一颗金色五角星</span>
                <pre className="mt-1.5 text-emerald-200 overflow-x-auto">
{`#include <creative.h>
int main() {
    canvas(600, 380); bg("#0f172a");
    fill("gold"); stroke("orange"); width(2);
    t.pu().goto(-60, 20).pd().bf();
    for (int i = 0; i < 5; i++) { t.fd(120).rt(144); }
    t.ef().hide();
    return 0;
}`}
                </pre>
              </div>
            </div>
          )}

          {/* 4. 画布与多图层 */}
          {activeTab === 'drawing' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-cyan-400 mb-2">1. 画布、坐标系与多图层</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-amber-300">canvas(w, h)</span> / <span className="text-slate-400">createCanvas(w, h)</span> : 设定画布尺寸</li>
                    <li>• <span className="text-amber-300">bg(r, g, b)</span> / <span className="text-slate-400">background(&quot;#0f172a&quot;)</span> : 填充背景</li>
                    <li>• <span className="text-amber-300">coord(CENTER)</span> / <span className="text-amber-300">coord(SCREEN)</span> / <span className="text-amber-300">coord(ox, oy, yUp)</span></li>
                    <li>• <span className="text-amber-300">layer(id, [zIndex])</span> / <span className="text-slate-400">addLayer / setLayer</span> : 切换图层</li>
                    <li>• <span className="text-emerald-400 font-bold">clear(id)</span> / <span className="text-slate-400">clearLayer(id)</span> : 局部清屏，保留背景层不闪烁</li>
                    <li>• <span className="text-amber-300">clear() / clearAll()</span> : 清空全部图层；<span className="text-amber-300">setTurtleLayer(id)</span></li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-emerald-400 mb-2">2. 2D 几何图元与动画节拍</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-amber-300">fill(r,g,b[,a]) / noFill()</span> · <span className="text-amber-300">stroke(r,g,b[,a]) / noStroke()</span></li>
                    <li>• <span className="text-amber-300">rect(x, y, w, h, [radius])</span> : 矩形 / 圆角矩形</li>
                    <li>• <span className="text-amber-300">circle(x, y, r) / ellipse(x, y, rx, ry) / arc(x,y,r,start,sweep)</span></li>
                    <li>• <span className="text-amber-300">line(x1,y1,x2,y2) / point(x,y) / vertex(x,y)</span></li>
                    <li>• <span className="text-amber-300">bezier(x1,y1,cx1,cy1,cx2,cy2,x2,y2)</span> : 三次/二次贝塞尔曲线</li>
                    <li>• <span className="text-amber-300">text(&quot;Hi&quot;, x, y, [size])</span> : 绘制文字</li>
                    <li>• <span className="text-cyan-300 font-bold">delay(ms) / wait(sec) / frame()</span> : 毫秒/秒/帧级动画延时</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                <h4 className="font-semibold text-amber-400 mb-2">3. 内置 16 色快速色号表（供 c(n) / oo / ee / rr 使用，16 号为 rgb() 自定义色）</h4>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {GOC_PALETTE.map((item) => (
                    <div
                      key={item.idx}
                      className="flex items-center space-x-1.5 px-2 py-1 rounded bg-slate-900 border border-slate-800 font-mono text-[11px]"
                    >
                      <span
                        className="w-3 h-3 rounded-sm border border-slate-600 shrink-0"
                        style={{ backgroundColor: item.hex }}
                      />
                      <span className="text-slate-200">{item.idx}:{item.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 5. 交互、音频与图片 */}
          {activeTab === 'interactive' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-pink-400 mb-2">1. 纯前端合成音乐引擎 (music. / mu.)</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">music.tone(&quot;piano&quot;);</span> : 音色可选 <span className="text-amber-300">piano / guzheng / bell / chip / sine</span></li>
                    <li>• <span className="text-cyan-300">music.vol(85); music.tempo(120);</span> : 音量 (0~100) 与 BPM</li>
                    <li>• <span className="text-cyan-300">music.beep(&quot;C4&quot;, 350);</span> : <strong>非阻塞发声</strong>（适合钢琴/游戏实时音效）</li>
                    <li>• <span className="text-cyan-300">music.note(&quot;5+&quot;, 1); music.rest(0.5);</span> : 阻塞按拍演奏/休止</li>
                    <li>• <span className="text-cyan-300">music.chord(&quot;C4 E4 G4&quot;, 1);</span> : 同步和弦演奏</li>
                    <li>• <span className="text-cyan-300">music.play(&quot;1 1 5 5 6 6 5 -&quot;);</span> : 简谱串连播（支持 /2、/4、+、-）</li>
                    <li>• <span className="text-cyan-300">music.sfx(&quot;coin&quot;);</span> : 内置音效 <span className="text-amber-300">pop / coin / hit / win / fail</span></li>
                    <li>• <span className="text-cyan-300">music.load(&quot;bgm.mp3&quot;, &quot;bgm&quot;); music.play(&quot;bgm&quot;, 1);</span> : 素材音频播放</li>
                  </ul>
                </div>

                <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                  <h4 className="font-semibold text-cyan-400 mb-2">2. 鼠标、键盘、时间与图片素材</h4>
                  <ul className="space-y-1.5 font-mono">
                    <li>• <span className="text-cyan-300">getMX() / getMY()</span> : 当前鼠标坐标（自动按坐标系转换）</li>
                    <li>• <span className="text-cyan-300">isPress() / isClick()</span> : 鼠标按住状态 / 单次点击脉冲</li>
                    <li>• <span className="text-cyan-300">isKey(&quot;a&quot;) / isKey(&quot;up&quot;) / isKey(&quot;space&quot;)</span> : 查询按键按住</li>
                    <li>• <span className="text-cyan-300">getKey()</span> : 读取并消费最近一次按键名</li>
                    <li>• <span className="text-cyan-300">getTime() / clock()</span> : 运行毫秒数；<span className="text-cyan-300">getHour/Minute/Second()</span></li>
                    <li>• <span className="text-cyan-300">image.load(&quot;hero.png&quot;, &quot;h&quot;);</span> : 加载素材库中的图片</li>
                    <li>• <span className="text-cyan-300">image.draw(&quot;h&quot;, x, y, [w, h, angle]);</span> : 绘制并支持旋转缩放</li>
                  </ul>
                </div>
              </div>

              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 font-mono text-[11px]">
                <span className="text-slate-400">// 实时交互推荐模板：main() 初始化静态画面，void update() 按 40 FPS 自动回调</span>
                <pre className="mt-1.5 text-cyan-200 overflow-x-auto">
{`#include <creative.h>
int main() {
    canvas(600, 380); coord(SCREEN); bg(15, 23, 42);
    music.tone("piano");
    return 0;
}
void update() {
    if (isClick()) {
        fill(56, 189, 248);
        circle(getMX(), getMY(), 16);
        music.beep("C5", 260);
    }
}`}
                </pre>
              </div>
            </div>
          )}

          {/* 6. 调试与安全防护 */}
          {activeTab === 'debug' && (
            <div className="space-y-3.5">
              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                <h4 className="font-semibold text-rose-400 mb-2">1. 单步调试与变量观察</h4>
                <ul className="space-y-1.5 text-slate-300">
                  <li>• 点击工具栏 <span className="font-mono text-emerald-300">单步</span> 可逐行推进代码执行，编辑器自动高亮当前行并同步更新画布与输出。</li>
                  <li>• 单步过程中打开底部 <span className="font-mono text-cyan-300">调试与变量</span> 面板，可查看当前函数调用栈与局部变量实时值；随时可点击 <span className="font-mono text-amber-300">继续执行</span> 恢复全速运行。</li>
                  <li>• 当程序执行到 <span className="font-mono text-emerald-300">cin / scanf / getline</span> 且尚未提供输入数据时，控制台浮窗会自动弹出并在输入框闪烁光标等待输入，敲回车后自动从当前行继续。</li>
                </ul>
              </div>

              <div className="bg-slate-950/80 p-3.5 rounded-xl border border-slate-800">
                <h4 className="font-semibold text-amber-400 mb-2">2. 递归熔断、越界检测与运行模式</h4>
                <ul className="space-y-1.5 font-mono">
                  <li>• <span className="text-emerald-300">#define MAX_RECURSION_DEPTH 1000</span> : 也可在顶栏直接调整递归上限，防死递归卡死浏览器。</li>
                  <li>• <span className="text-cyan-300">未初始化局部变量警告</span> : 读取未赋初值的局部变量时给出竞赛级提醒。</li>
                  <li>• <span className="text-cyan-300">数组越界与步数熔断</span> : 自动拦截非法下标和无退出条件的死循环，并定位到具体行号。</li>
                  <li>• <span className="text-amber-300">Auto / CSP / Creative 三模式</span> : 默认智能推导；CSP 模式严格校验标准头文件与 <span className="text-slate-400">using namespace std;</span>。</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CheatSheetModal;
