/**
 * suanxinCPP 虚拟前导头文件 (Virtual Prelude Header)
 *
 * 在解析用户代码前隐式拼合于源码顶端：
 * 1. 声明底层唯一的通用系统调用 __host_syscall；
 * 2. 包装所有的绘图与海龟函数，使其在 C++ 内部完成三角函数和坐标计算；
 * 3. 现有 40 个案例代码 100% 免修改兼容；
 * 4. 新增音频、粒子特效时，Wasm 内核永久免重新编译。
 */
export declare const SUANXINCPP_PRELUDE_HEADER = "\n#ifndef SUANXINCPP_PRELUDE_H\n#define SUANXINCPP_PRELUDE_H\n\n#include <cmath>\n\nextern \"C\" {\n    void __host_syscall(const char* action, double p1 = 0, double p2 = 0, double p3 = 0, double p4 = 0);\n}\n\ninline void createCanvas(int w, int h) { __host_syscall(\"createCanvas\", w, h); }\ninline void line(double x1, double y1, double x2, double y2) { __host_syscall(\"line\", x1, y1, x2, y2); }\ninline void circle(double x, double y, double r) { __host_syscall(\"circle\", x, y, r); }\ninline void rect(double x, double y, double w, double h) { __host_syscall(\"rect\", x, y, w, h); }\ninline void clear() { __host_syscall(\"clear\"); }\ninline void clearAll() { __host_syscall(\"clearAll\"); }\ninline void delay(int ms) { __host_syscall(\"delay\", ms); }\n\nstruct Turtle {\n    double x = 300, y = 200, angle = 0;\n    bool pen_down = true;\n\n    Turtle& fd(double dist) {\n        double rad = angle * 3.141592653589793 / 180.0;\n        double new_x = x + dist * cos(rad);\n        double new_y = y + dist * sin(rad);\n        if (pen_down) {\n            __host_syscall(\"line\", x, y, new_x, new_y);\n        }\n        x = new_x; y = new_y;\n        __host_syscall(\"turtle_state\", x, y, angle);\n        return *this;\n    }\n\n    Turtle& bk(double dist) { return fd(-dist); }\n\n    Turtle& lt(double deg) {\n        angle = fmod(angle - deg + 360.0, 360.0);\n        __host_syscall(\"turtle_state\", x, y, angle);\n        return *this;\n    }\n\n    Turtle& rt(double deg) { return lt(-deg); }\n\n    Turtle& pu() { pen_down = false; return *this; }\n    Turtle& pd() { pen_down = true; return *this; }\n\n    double xcor() const { return x; }\n    double ycor() const { return y; }\n    double heading() const { return angle; }\n};\n\nstatic Turtle t;\n\ninline void fd(double d) { t.fd(d); }\ninline void bk(double d) { t.bk(d); }\ninline void lt(double a) { t.lt(a); }\ninline void rt(double a) { t.rt(a); }\ninline void pu() { t.pu(); }\ninline void pd() { t.pd(); }\n\n#endif\n";
/**
 * 源码拼合注入器
 */
export declare function injectPrelude(userSource: string): string;
//# sourceMappingURL=prelude.d.ts.map