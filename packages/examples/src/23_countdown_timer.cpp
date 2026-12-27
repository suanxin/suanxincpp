// 倒计时动态演示程序 (Countdown Timer)
// 从标准输入读取秒数，并在画布中心实时呈现大字号倒计时与提示
#include <iostream>
#include <string>
using namespace std;

int main() {
    int s = 5;

    screensize(600, 400);
    bgcolor(15, 23, 42);
    hideturtle();
    speed(10);

    penup();
    goto(0, 80);
    pencolor(245, 158, 11);
    write("== 倒计时开始 ==");

    for (int t = s; t >= 0; t--) {
        penup();
        goto(0, 0);

        if (t > 3) {
            pencolor(56, 189, 248);
        } else if (t > 0) {
            pencolor(239, 68, 68);
        } else {
            pencolor(34, 197, 94);
        }

        string msg = "剩余时间: " + to_string(t) + " 秒";
        write(msg);

        if (t > 0) {
            wait(0.01);
            clear();
            penup();
            goto(0, 80);
            pencolor(245, 158, 11);
            write("== 倒计时进行中 ==");
        }
    }

    penup();
    goto(0, -60);
    pencolor(239, 68, 68);
    write("时间到！计时结束！");

    done();
    return 0;
}
