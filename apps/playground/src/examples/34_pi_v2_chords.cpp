// 圆周率数字弦图可视化 V2 (Krzywinski 弦图算法)
// 将圆周率序列映射在圆周的 0~9 个数字扇区，绘制数字之间的跳转弦线
#include <iostream>
#include <string>
#include <cmath>
using namespace std;

int x_pos[10][100], y_pos[10][100];
int m0 = 300, m = 350, m1 = 400;

void setColorByDigit(int i) {
    if (i == 0) pencolor(153, 204, 204);
    else if (i == 1) pencolor(51, 102, 204);
    else if (i == 2) pencolor(204, 204, 153);
    else if (i == 3) pencolor(51, 153, 51);
    else if (i == 4) pencolor(255, 153, 153);
    else if (i == 5) pencolor(204, 51, 51);
    else if (i == 6) pencolor(255, 204, 102);
    else if (i == 7) pencolor(255, 153, 53);
    else if (i == 8) pencolor(204, 204, 204);
    else if (i == 9) pencolor(102, 51, 153);
}

int main() {
    screensize(1000, 1000);
    bgcolor(0, 0, 0);
    hideturtle();
    speed(10);

    string s = "314159237592628723468923652037520623865239856034512342363476523485623945345691561328756398461805618756314856347562348056398453845684568934562378940283498523806210051616085610561985160583415784865409867064325215467546098255598769455780916590639456457654754";

    left(360.0 / 10 / 2);

    // 绘制外圈光晕圆环
    pensize(m1 - m0 - 20);
    pencolor(40, 40, 60);
    penup();
    goto(0, -m);
    pendown();
    circle(m);
    penup();
    goto(0, 0);

    int n = 100;
    double pr = 360.0 / 10 / (n + 10);

    // 1. 预计算内圈 10 个扇区的坐标点阵
    for (int i = 0; i < 10; i++) {
        penup();
        right(pr * 5);
        for (int j = 0; j < n; j++) {
            forward(m0);
            x_pos[i][j] = (int)round(xcor());
            y_pos[i][j] = (int)round(ycor());
            backward(m0);
            right(pr);
        }
        right(pr * 5);
        pendown();
    }

    // 2. 绘制外周刻度标记圆点
    for (int i = 0; i < 10; i++) {
        setColorByDigit(i);
        penup();
        right(pr * 5);
        for (int j = 0; j < n; j++) {
            forward(m);
            dot(5);
            backward(m);
            right(pr);
        }
        right(pr * 5);
        pendown();
    }

    // 3. 按照 Pi 序列绘制数字跳变连线
    pensize(1);
    for (int i = 1; i < (int)s.length() - 1; i += 2) {
        int num = s[i] - '0';
        int next_num = s[i + 1] - '0';

        int x0 = x_pos[num][i % 100];
        int y0 = y_pos[num][i % 100];
        int x1 = x_pos[next_num][(i + 1) % 100];
        int y1 = y_pos[next_num][(i + 1) % 100];

        setColorByDigit(num);
        penup();
        goto(x0, y0);
        pendown();
        goto(x1, y1);
    }

    hideturtle();
    done();
    return 0;
}
