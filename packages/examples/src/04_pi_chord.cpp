// ========================================================
// 圆周率数字之美：弦图可视化 (Pi Chord Diagram)
// 灵感源自 Cristian Ilies Vasile & Martin Krzywinski 经典科学艺术作品
// 使用 WebCPP 原生硬件加速的三次贝塞尔曲线指令 bezier()
// 展示圆周率前 1000 位数字在 10 个扇区之间的转换轨迹与贝塞尔弦网
// ========================================================

// 10 种代表色 (0:绯红, 1:橙红, 2:暖橙, 3:金黄, 4:淡黄, 5:橄榄绿, 6:青绿, 7:蓝绿, 8:板岩蓝, 9:深海蓝)
int digitR[10] = {226, 235, 243, 233, 240, 144,  75,  53,  74,  42};
int digitG[10] = { 62, 107, 156, 184, 220, 185, 175, 155, 125, 120};
int digitB[10] = { 87,  52,  60,  75, 115, 115, 145, 160, 160, 175};

// 绘制单条平滑三次贝塞尔弦线 (使用引擎原生硬件加速的 bezier 指令)
void drawChord(double x1, double y1, double rad1,
               double x2, double y2, double rad2,
               double cx, double cy, double rc,
               int r, int g, int b) {
    stroke(r, g, b);
    double c1x = cx + rc * cos(rad1);
    double c1y = cy - rc * sin(rad1);
    double c2x = cx + rc * cos(rad2);
    double c2y = cy - rc * sin(rad2);

    bezier((int)x1, (int)y1, (int)c1x, (int)c1y, (int)c2x, (int)c2y, (int)x2, (int)y2);
}

int main() {
    int canvasSize = 760;
    createCanvas(canvasSize, canvasSize);
    coordMode(SCREEN);
    background(0, 0, 0); // 纯黑背景

    // 圆周率前 1000 位连续数字串 (以 3 开头，共 1000 位纯数字)
    string pi = "3141592653589793238462643383279502884197169399375105820974944592307816406286208998628034825342117067982148086513282306647093844609550582231725359408128481117450284102701938521105559644622948954930381964428810975665933446128475648233786783165271201909145648566923460348610454326648213393607260249141273724587006606315588174881520920962829254091715364367892590360011330530548820466521384146951941511609433057270365759591953092186117381932611793105118548074462379962749567351885752724891227938183011949129833673362440656643086021394946395224737190702179860943702770539217176293176752384674818467669405132000568127145263560827785771342757789609173637178721468440901224953430146549585371050792279689258923542019956112129021960864034418159813629774771309960518707211349999998372978049951059731732816096318595024459455346908302642522308253344685035261931188171010003137838752886587533208381420617177669147303598253490428755468731159562863882353787593751957781857780532171226806613001927876611195909216420198";
    int n = pi.length();
    if (n > 1000) n = 1000;

    printf("=== 圆周率前 %d 位数字之美：弦图可视化 ===\n", n);
    printf("π = 3.1415926535897932384626433832795...\n\n");

    // 1. 统计各数字频次
    int counts[10];
    for (int d = 0; d < 10; ++d) counts[d] = 0;
    for (int i = 0; i < n; ++i) {
        int d = pi[i] - '0';
        counts[d] = counts[d] + 1;
    }

    printf("各数字出现频次统计 (体现均匀随机分布特性)：\n");
    for (int d = 0; d < 10; ++d) {
        printf("  数字 [%d]: %3d 次\n", d, counts[d]);
    }

    // 几何基础参数
    double cx = 380.0;
    double cy = 380.0;
    double R = 300.0;          // 外环圆弧半径
    double R_inner = 245.0;    // 径向梳齿向内过渡半径
    double gapDeg = 3.5;       // 扇区间黑色空隙
    double sectorDeg = 36.0;   // 每个数字占 36 度
    double PI = 3.141592653589793;

    // 2. 预计算每个数字在圆周上的端点坐标 (分配充足容量防止越界)
    double ox[1024]; // 外半径坐标
    double oy[1024];
    double ix[1024]; // 内半径坐标 (贝塞尔弦起点)
    double iy[1024];
    double prad[1024];
    int pdigit[1024];

    int curCount[10];
    for (int d = 0; d < 10; ++d) curCount[d] = 0;

    for (int i = 0; i < n; ++i) {
        int d = pi[i] - '0';
        int idx = curCount[d];
        curCount[d] = curCount[d] + 1;

        // 该数字在所属扇区内的角度 (逆时针排布：0在右，2在顶，7在底)
        double startDeg = d * sectorDeg + gapDeg / 2.0;
        double endDeg = (d + 1) * sectorDeg - gapDeg / 2.0;
        double frac = (idx + 0.5) / counts[d];
        double deg = startDeg + frac * (endDeg - startDeg);
        double rad = deg * PI / 180.0;

        ox[i] = cx + R * cos(rad);
        oy[i] = cy - R * sin(rad);
        ix[i] = cx + R_inner * cos(rad);
        iy[i] = cy - R_inner * sin(rad);
        prad[i] = rad;
        pdigit[i] = d;
    }

    // 3. 绘制径向梳齿线 (从外圆弧 R 到内过渡圆 R_inner)
    strokeWeight(1);
    noFill();
    for (int i = 0; i < n; ++i) {
        int d = pdigit[i];
        stroke(digitR[d], digitG[d], digitB[d]);
        line((int)ox[i], (int)oy[i], (int)ix[i], (int)iy[i]);
    }
    delay(100); // 梳齿光环呈现轻微停顿

    // 4. 绘制相继数字之间的贝塞尔曲线弦网 (平滑交织动画)
    double rc = 0.08 * R_inner;
    for (int i = 0; i < n - 1; ++i) {
        int d = pdigit[i];
        drawChord(ix[i], iy[i], prad[i],
                  ix[i + 1], iy[i + 1], prad[i + 1],
                  cx, cy, rc,
                  digitR[d], digitG[d], digitB[d]);

        // 每隔 25 条弦线微延时，呈现彩虹丝线在圆心空间流畅交错穿梭的动画
        if ((i + 1) % 25 == 0) {
            delay(25);
        }
    }
    delay(50);

    // 5. 绘制外圈 10 个数字扇区圆弧 (粗线 7px)
    strokeWeight(7);
    for (int d = 0; d < 10; ++d) {
        stroke(digitR[d], digitG[d], digitB[d]);
        double startDeg = d * sectorDeg + gapDeg / 2.0;
        double endDeg = (d + 1) * sectorDeg - gapDeg / 2.0;

        int arcSteps = 20;
        double pArcX = cx + R * cos(startDeg * PI / 180.0);
        double pArcY = cy - R * sin(startDeg * PI / 180.0);

        for (int s = 1; s <= arcSteps; ++s) {
            double deg = startDeg + (endDeg - startDeg) * ((double)s / arcSteps);
            double rad = deg * PI / 180.0;
            double curArcX = cx + R * cos(rad);
            double curArcY = cy - R * sin(rad);
            line((int)pArcX, (int)pArcY, (int)curArcX, (int)curArcY);
            pArcX = curArcX;
            pArcY = curArcY;
        }
    }

    // 6. 绘制外圈白色数字标签 0 ~ 9
    fill(255, 255, 255);
    double labelR = R + 34.0;
    for (int d = 0; d < 10; ++d) {
        double midDeg = d * sectorDeg + sectorDeg / 2.0;
        double rad = midDeg * PI / 180.0;
        int lx = (int)(cx + labelR * cos(rad)) - 4;
        int ly = (int)(cy - labelR * sin(rad)) + 6;
        text(d, lx, ly);
    }

    printf("\n🎉 圆周率前 1000 位弦图全部绘制完成！\n");
    printf("共绘制 %d 个数字扇区、%d 组梳齿与 %d 条贝塞尔弦线。\n", 10, n, n - 1);
    printf("注：第 762 位的费曼点 (连续六个 9: 999999) 汇聚在 9 号扇区形成特征闭环簇。\n");
    return 0;
}
