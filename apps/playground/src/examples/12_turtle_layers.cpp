// ========================================================
// Photoshop 级多图层与海龟探秘
// 演示特性：
// 1. 默认图层 1 (绘画层) 与图层 2 (海龟层)
// 2. addLayer(id, zIndex): 创建自定义图层
// 3. layer(id): 自由切换绘制目标图层
// 4. clear(): 仅清空当前活跃图层，背景与海龟完好无损！
// ========================================================

void drawBackground() {
    // 切换到底层图层 1 绘制静止背景
    layer(1);
    background(10, 15, 30); // 暗夜宇宙

    // 绘制群星闪烁
    fill(255, 255, 255);
    noStroke();
    circle(80, 70, 2);
    circle(150, 110, 3);
    circle(240, 50, 2);
    circle(420, 80, 3);
    circle(520, 120, 2);
    circle(320, 90, 4);

    // 绘制一轮皎洁明月
    fill(253, 224, 71); // 月光金黄
    circle(500, 70, 35);
    fill(10, 15, 30);   // 遮罩出弯月
    circle(488, 62, 30);

    // 地平线草地
    fill(22, 101, 52);
    rect(0, 400, 600, 80);

    fill(255, 255, 255);
    text("Layer 1: 静态背景层 (星空与明月)", 20, 30);
    text("Layer 3: 动态海龟绘画层 (独立 clear() 擦除不伤背景)", 20, 55);
}

int main() {
    createCanvas(600, 480);
    coordMode(SCREEN);
    showturtle();

    printf("=== 多图层绘图与局部清屏演示 ===\n");
    drawBackground();
    delay(400);

    // 新增图层 3 (z-index 设为 15，介于背景层1和海龟层2之间)
    addLayer(3, 15);
    layer(3); // 切换当前画笔至图层 3

    // 第一阶段：海龟在图层 3 绘制金黄太阳花
    printf("1. 海龟在图层 3 绘制几何多边形...\n");
    goto(300, 240);
    pensize(2);
    pencolor("#fbbf24"); // 金黄色

    for (int i = 0; i < 36; i++) {
        fd(60);
        rt(170);
        delay(20);
    }

    delay(800);
    printf("2. 演示 clear()：只清空图层 3，背景星月与海龟光标保持完好！\n");
    clear(); // 仅清除图层 3！背景与海龟不动
    delay(500);

    // 第二阶段：海龟在图层 3 重新绘制绿色几何多角星
    printf("3. 海龟在图层 3 重新绘制绿色几何多角星...\n");
    goto(300, 240);
    pencolor("#34d399"); // 翠绿色
    pensize(3);

    for (int k = 0; k < 6; k++) {
        fd(100);
        rt(144);
        delay(60);
    }

    printf("🎉 多图层演示完毕！Photoshop 级分层渲染生效。\n");
    return 0;
}
