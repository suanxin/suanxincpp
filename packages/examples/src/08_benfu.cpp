// 双向奔赴
// 椭圆双焦点光线反射与回波仿真动画
// 数学与物理原理: 从椭圆一焦点发出的任意光线，经内壁镜面反射后，必定精确聚焦于另一焦点！
// 本动画基于 WebCPP 原生 C++ 语法与内置图形引擎实现

const int n = 45;
double ps[45][8]; // 粒子状态表: [0]弧度, [1]sin, [2]cos, [3]x, [4]y, [5]已反射标记, [6]保留, [7]已到达标记
int finisheds = 0;
int sd = 1;

double a = 280.0; // 椭圆半长轴
double b = 210.0; // 椭圆半短轴
double c;         // 椭圆半焦距 c = sqrt(a^2 - b^2)

int cx = 380;     // 画布中心 X
int cy = 280;     // 画布中心 Y

int cl = 4;       // 当前发射源颜色 (4:天蓝, 1:玫瑰红)
int cr = 1;       // 当前汇聚目标颜色

void compute(int i) {
    // 将 360 度圆周均匀划分为 n 等份，计算初速度发射矢量
    double theta = i * 2.0 * PI / n;
    ps[i][0] = theta;
    ps[i][1] = sin(theta);
    ps[i][2] = cos(theta);
    ps[i][3] = 0.0 - c;    // 初始位于左焦点 (-c, 0)
    ps[i][4] = 0.0;
    ps[i][5] = 0.0;        // 尚未撞击椭圆壁
    ps[i][6] = 0.0;
    ps[i][7] = 0.0;        // 尚未到达目标
}

void compute2(int i) {
    // 几何光学核心：椭圆镜面反射线必然精准指向对侧焦点 (c, 0)
    double x1 = ps[i][3];
    double y1 = ps[i][4];
    double dist = sqrt((x1 - c) * (x1 - c) + y1 * y1);
    if (dist < 1.0) dist = 1.0;

    ps[i][1] = (0.0 - y1) / dist; // 指向对侧焦点的 Y 轴单位分量
    ps[i][2] = (c - x1) / dist;   // 指向对侧焦点的 X 轴单位分量
    ps[i][5] = 1.0;               // 标记已完成反射
}

void drawScene() {
    background(15, 23, 42); // 深色科技感背景
    
    // 标题与物理原理说明
    fill(255, 255, 255);
    text("椭圆双焦点光线反射与回波动画 (CSP-J / 几何物理仿真)", 25, 30);
    fill(148, 163, 184);
    text("定理: 从椭圆一焦点发出的所有光线经内壁反射，必全部精准汇聚于对侧焦点", 25, 55);

    // 绘制坐标基准辅助线
    stroke(30, 41, 59);
    strokeWeight(1);
    line(cx - (int)a - 40, cy, cx + (int)a + 40, cy);
    line(cx, cy - (int)b - 30, cx, cy + (int)b + 30);

    // 绘制椭圆内壁反射轨道
    noFill();
    stroke(71, 85, 105);
    strokeWeight(3);
    ellipse(cx, cy, (int)a, (int)b);

    // 绘制左右双焦点标靶环
    noFill();
    stroke(244, 63, 94); // 红焦点环
    strokeWeight(2);
    circle(cx + (int)c, cy, 7);
    stroke(56, 189, 248); // 蓝焦点环
    circle(cx - (int)c, cy, 7);
}

void run(int i) {
    double spd = (sd / 113.0 + 1.0) * 3.5;
    double dx = spd * ps[i][2];
    double dy = spd * ps[i][1];

    // 擦除上一帧粒子位置
    fill(15, 23, 42);
    noStroke();
    circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 1);

    // 更新位移
    ps[i][3] = ps[i][3] + dx;
    ps[i][4] = ps[i][4] + dy;

    // 绘制当前新位置粒子
    if (cl == 4) {
        fill(56, 189, 248); // 天蓝
    } else {
        fill(244, 63, 94);  // 玫瑰红
    }
    noStroke();
    circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 1);
}

int check(int i) {
    if (ps[i][5] != 0.0) return 0; // 已反射过的粒子跳过检测
    
    double xx = (ps[i][3] * ps[i][3]) / (a * a) + (ps[i][4] * ps[i][4]) / (b * b);
    if (xx >= 0.96 || abs(xx - 1.0) < 0.04) {
        return 1;
    }
    return 0;
}

int check2(int i) {
    // 已反射且未到达终点，判定是否靠近目标焦点 (c, 0)
    if (ps[i][5] != 0.0 && ps[i][7] == 0.0) {
        if (abs(ps[i][4]) <= 7.0 && abs(ps[i][3] - c) <= 7.0) {
            // 擦除到达终点的粒子
            fill(15, 23, 42);
            noStroke();
            circle(cx + (int)ps[i][3], cy + (int)ps[i][4], 1);

            ps[i][7] = 1.0;
            if (finisheds < n) {
                finisheds = finisheds + 1;
            }
            return 1;
        }
    }
    return 0;
}

int main() {
    createCanvas(760, 560);
    coordMode(SCREEN);
    c = sqrt(a * a - b * b); // 焦距计算 c ≈ 185.2

    drawScene();
    printf("=== 椭圆双焦点光线反射仿真启动 ===\n");
    printf("椭圆参数: a = %.1f, b = %.1f, 焦距 c = %.1f\n", a, b, c);
    printf("光线发射总数: %d 条\n", n);
    delay(600);

    while (1) { // 循环奔赴与两极穿梭
        drawScene();

        // 1. 发射源焦点闪烁预备（高能汇聚）
        int srcX = cx + (int)(0.0 - c);
        for (int k = 1; k <= 5; k = k + 1) {
            if (cl == 4) fill(56, 189, 248); else fill(244, 63, 94);
            circle(srcX, cy, 6);
            delay(100 / k);
            fill(15, 23, 42);
            circle(srcX, cy, 6);
            delay(80 / k);
        }

        // 2. 模拟能量脉冲全场微闪
        noFill();
        stroke(255, 255, 255);
        strokeWeight(4);
        ellipse(cx, cy, (int)a, (int)b);
        delay(40);
        drawScene();

        // 3. 计算 45 条射线的初始发射角度与参数
        for (int i = 0; i < n; i = i + 1) {
            compute(i);
        }

        finisheds = 0;
        sd = 1;

        // 4. 动画主循环: 粒子发散 -> 撞壁反射 -> 汇聚目标焦点
        for (;;) {
            if (finisheds >= n) {
                break; // 45 条光线全部到达目标焦点
            }

            sd = sd + 1;
            for (int i = 0; i < n; i = i + 1) {
                if (check2(i) == 1) {
                    continue;
                }
                run(i);
                if (check(i) == 1) {
                    compute2(i);
                }
            }
            delay(10); // 帧率刷新间隔
        }

        // 5. 汇聚成功！目标焦点光芒绽放
        int dstX = cx + (int)c;
        if (cr == 1) fill(244, 63, 94); else fill(56, 189, 248);
        circle(dstX, cy, 8);
        printf("光线全部到达对侧焦点！准备反向折返...\n");
        delay(1000);

        // 6. 两极对调：交换焦点坐标正负、交换颜色，开始下一轮反向穿梭
        c = 0.0 - c;
        int tmp = cl;
        cl = cr;
        cr = tmp;
    }

    return 0;
}
