// 椭圆双焦点单光点反射飞行仿真动画
// 数学与物理原理: 从椭圆一焦点发出的任意光线，经内壁镜面反射后，必定精确汇聚于另一焦点！
// 特点: 全程完整保持背景、坐标轴、椭圆壁与双焦点清晰显示，绝不被擦除；
//       高能光点沿折线轨道（源焦点 -> 碰撞反射 -> 目标焦点）平滑飞赴。

double a = 280.0; // 椭圆半长轴
double b = 210.0; // 椭圆半短轴
double c;         // 椭圆半焦距 c = sqrt(a^2 - b^2)

int cx = 380;     // 画布中心 X
int cy = 280;     // 画布中心 Y

int cl = 4;       // 当前发射源颜色 (4:天蓝, 1:玫瑰红)
int cr = 1;       // 当前汇聚目标颜色

// 飞行光点状态
double px, py;    // 相对椭圆中心坐标
double vx, vy;    // 速度单位方向向量
int bounced = 0;  // 是否已发生壁面反射

// 碰撞点标记
double hitX = 0.0, hitY = 0.0;
int hasHit = 0;

void drawScene() {
    background(15, 23, 42); // 深色科技感背景
    
    // 标题与物理原理说明
    fill(255, 255, 255);
    text("椭圆双焦点光子反射飞行仿真 (CSP-J / 几何物理)", 25, 30);
    fill(148, 163, 184);
    text("定理: 从任一焦点发出的光子经内壁反射，必沿折线精确汇聚至对侧焦点", 25, 55);

    // 绘制坐标基准辅助线
    stroke(30, 41, 59);
    strokeWeight(1);
    line(cx - (int)a - 40, cy, cx + (int)a + 40, cy);
    line(cx, cy - (int)b - 30, cx, cy + (int)b + 30);

    // 绘制椭圆内壁反射轨道 (始终完整清晰)
    noFill();
    stroke(71, 85, 105);
    strokeWeight(3);
    ellipse(cx, cy, (int)a, (int)b);

    // 绘制左右双焦点标靶环 (始终完整清晰)
    noFill();
    stroke(244, 63, 94); // 右焦点环 (玫瑰红)
    strokeWeight(2);
    circle(cx + (int)c, cy, 7);
    stroke(56, 189, 248); // 左焦点环 (天蓝)
    circle(cx - (int)c, cy, 7);

    // 若本轮已发生壁面碰撞，保留碰撞处的反光微点
    if (hasHit == 1) {
        stroke(255, 255, 255);
        strokeWeight(2);
        noFill();
        circle(cx + (int)hitX, cy + (int)hitY, 4);
    }
}

// 绘制高能飞行光子 (白炽核心 + 能量辐射外晕)
void drawParticle(double x, double y) {
    noStroke();
    if (cl == 4) {
        fill(56, 189, 248); // 外层天蓝光晕
    } else {
        fill(244, 63, 94);  // 外层玫瑰红光晕
    }
    circle(cx + (int)x, cy + (int)y, 6);

    fill(255, 255, 255);   // 核心白亮光点
    circle(cx + (int)x, cy + (int)y, 2);
}

int main() {
    createCanvas(760, 560);
    coordMode(SCREEN);
    c = sqrt(a * a - b * b); // 焦距计算 c ≈ 185.2

    drawScene();
    printf("=== 椭圆双焦点光子飞行仿真启动 ===\n");
    printf("椭圆参数: a = %.1f, b = %.1f, 焦距 c = %.1f\n", a, b, c);
    printf("运行模式: 全场景元素保真，单光点沿折线轨道平滑飞行\n");
    delay(400);

    int round = 0;
    double speed = 5.0; // 每帧飞行像素 (平滑可调)

    while (1) {
        hasHit = 0;

        // 1. 发射源焦点高能脉冲闪烁预备
        int srcX = cx + (int)(0.0 - c);
        for (int k = 1; k <= 3; k = k + 1) {
            drawScene();
            if (cl == 4) fill(56, 189, 248); else fill(244, 63, 94);
            circle(srcX, cy, 6);
            delay(60);
            drawScene();
            delay(60);
        }

        // 2. 初始化光点于当前源焦点 (-c, 0)
        px = 0.0 - c;
        py = 0.0;
        bounced = 0;

        // 每轮旋转不同发射角度：充分展示各方向光线均能精准汇聚
        double angle = 0.35 + (round * 0.58);
        if (c < 0.0) {
            // 反向发射时基准朝向左侧
            angle = angle + PI;
        }

        vx = cos(angle);
        vy = sin(angle);

        // 3. 核心动画循环: 每帧重绘场景与光点，确保椭圆与双焦点绝不被擦除！
        for (;;) {
            px = px + vx * speed;
            py = py + vy * speed;

            // 阶段一: 飞向壁面，检测是否撞击椭圆
            if (bounced == 0) {
                double ellipseDist = (px * px) / (a * a) + (py * py) / (b * b);
                if (ellipseDist >= 1.0) {
                    // 撞击壁面: 发生镜面反射！
                    bounced = 1;
                    hasHit = 1;
                    hitX = px;
                    hitY = py;

                    // 椭圆光学性质: 反射矢量必精准指向对侧焦点 (c, 0)
                    double dx = c - px;
                    double dy = 0.0 - py;
                    double distToTarget = sqrt(dx * dx + dy * dy);
                    if (distToTarget < 1.0) distToTarget = 1.0;

                    vx = dx / distToTarget;
                    vy = dy / distToTarget;
                }
            } else {
                // 阶段二: 已反射，检测是否飞抵目标焦点 (c, 0)
                double distToTarget = sqrt((px - c) * (px - c) + py * py);
                if (distToTarget <= speed + 2.0) {
                    break; // 顺利到达对侧焦点！
                }
            }

            // 【核心关键】：每帧重绘全景，确保椭圆、坐标轴与焦点始终完整清晰显示！
            drawScene();
            drawParticle(px, py);
            delay(16); // 约 60 FPS 流畅刷新
        }

        // 4. 到达目标焦点，高能脉冲能量绽放
        int dstX = cx + (int)c;
        for (int k = 1; k <= 3; k = k + 1) {
            drawScene();
            if (cr == 1) fill(244, 63, 94); else fill(56, 189, 248);
            circle(dstX, cy, 6 + k * 3);
            delay(70);
        }

        printf("第 %d 次奔赴成功：光子精准抵达对侧焦点！\n", round + 1);
        delay(400);

        // 5. 两极对调：交换焦点坐标、交换颜色，开启下一轮反向穿梭折返
        c = 0.0 - c;
        int tmp = cl;
        cl = cr;
        cr = tmp;
        round = round + 1;
    }

    return 0;
}
