// 圆周率数字圆周连线图 (Pi Digits Arc Connections)
// 在圆周上分布 0~9 个数字节点，根据圆周率序列绘制节点间的弧线与跳线连接
#include <iostream>
#include <string>
#include <cmath>
using namespace std;

int x_pos[10], y_pos[10];

void setDigitColor(int digit) {
    int d = digit % 10;
    if (d == 0) pencolor(153, 204, 204);
    else if (d == 1) pencolor(51, 102, 204);
    else if (d == 2) pencolor(204, 204, 153);
    else if (d == 3) pencolor(51, 153, 51);
    else if (d == 4) pencolor(255, 153, 153);
    else if (d == 5) pencolor(204, 51, 51);
    else if (d == 6) pencolor(255, 204, 102);
    else if (d == 7) pencolor(255, 153, 53);
    else if (d == 8) pencolor(204, 204, 204);
    else pencolor(102, 51, 153);
}

int main() {
    screensize(800, 800);
    bgcolor(10, 10, 20);
    hideturtle();
    speed(10);

    string s = "31415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679";

    pensize(3);
    penup();
    home();

    // 1. 在半径 250 的大圆上标定 0~9 十个数字刻度点
    for (int i = 0; i < 10; i++) {
        penup();
        home();
        setheading(i * 36.0);
        forward(250);
        x_pos[i] = (int)round(xcor());
        y_pos[i] = (int)round(ycor());
        setDigitColor(i);
        pendown();
        dot(12);
        penup();
    }

    // 2. 依次连接圆周率相邻数字
    pensize(1);
    for (int i = 1; i < (int)s.length(); i++) {
        int from_digit = s[i - 1] - '0';
        int to_digit = s[i] - '0';

        setDigitColor(to_digit);
        penup();
        goto(x_pos[from_digit], y_pos[from_digit]);
        pendown();

        // 计算贝塞尔控制点向圆心拉动产生平滑弧度
        double mid_x = (x_pos[from_digit] + x_pos[to_digit]) * 0.45;
        double mid_y = (y_pos[from_digit] + y_pos[to_digit]) * 0.45;

        quadraticBezier(
            x_pos[from_digit], y_pos[from_digit],
            mid_x, mid_y,
            x_pos[to_digit], y_pos[to_digit]
        );
    }

    hideturtle();
    done();
    return 0;
}
