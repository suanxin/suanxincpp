// 五子棋棋盘绘制、胜负判断与开局演示
// 对应例程: 五子棋少年.cpp

int ww = 22; // 每个格子的像素间距 (适配标准画布)
int map[400];

int check(int idx) {
    int x = idx % 15;
    int y = idx / 15;
    int color = map[idx];
    if (color == 0) return 0;
    
    // 1. 横向检查
    int len = 0, max_len = 0;
    for (int i = 0; i < 15; i++) {
        if (map[y * 15 + i] == color) {
            len++;
            if (len > max_len) max_len = len;
        } else {
            len = 0;
        }
    }
    if (max_len >= 5) return 1;

    // 2. 纵向检查
    len = 0; max_len = 0;
    for (int i = 0; i < 15; i++) {
        if (map[i * 15 + x] == color) {
            len++;
            if (len > max_len) max_len = len;
        } else {
            len = 0;
        }
    }
    if (max_len >= 5) return 1;

    // 3. 右下斜对角线
    len = 0; max_len = 0;
    int x0 = 0, y0 = y - x;
    if (y0 < 0) {
        x0 = -y0;
        y0 = 0;
    }
    while (x0 < 15 && y0 < 15) {
        if (map[y0 * 15 + x0] == color) {
            len++;
            if (len > max_len) max_len = len;
        } else {
            len = 0;
        }
        x0++; y0++;
    }
    if (max_len >= 5) return 1;

    // 4. 右上斜对角线
    len = 0; max_len = 0;
    x0 = 0; y0 = x + y;
    if (y0 >= 15) {
        x0 = y0 - 14;
        y0 = 14;
    }
    while (x0 < 15 && y0 >= 0) {
        if (map[y0 * 15 + x0] == color) {
            len++;
            if (len > max_len) max_len = len;
        } else {
            len = 0;
        }
        x0++; y0--;
    }
    if (max_len >= 5) return 1;

    return 0;
}

void draw_board() {
    t.speed(10).hide();
    
    // 木质棋盘外框
    int board_sz = 14 * ww + 36;
    t.up().moveTo(0, 0);
    t.size(3).c(6); // 褐色边框
    t.rr(board_sz + 8, board_sz + 8, 14); // 棋盘木纹底色
    t.r(board_sz + 8, board_sz + 8, 6);
    
    // 绘制网格线 15 x 15
    int start_pos = -7 * ww;
    int end_pos = 7 * ww;
    t.size(1).c(0); // 黑色线条
    
    for (int i = 0; i < 15; i++) {
        int pos = start_pos + i * ww;
        // 横线
        t.up().moveTo(start_pos, pos).down();
        t.lineTo(end_pos, pos);
        // 竖线
        t.up().moveTo(pos, start_pos).down();
        t.lineTo(pos, end_pos);
    }
    
    // 绘制 5 个星位 (四角与天元)
    int star_offset = 4 * ww;
    t.up();
    t.moveTo(0, 0).oo(4, 0); // 天元
    t.moveTo(star_offset, star_offset).oo(3, 0);
    t.moveTo(-star_offset, star_offset).oo(3, 0);
    t.moveTo(star_offset, -star_offset).oo(3, 0);
    t.moveTo(-star_offset, -star_offset).oo(3, 0);
    
    // 标题
    t.moveTo(0, 175);
    t.text("经典五子棋对局演示", 1, 16);
}

void place_stone(int grid_x, int grid_y, int color) {
    int idx = grid_y * 15 + grid_x;
    map[idx] = color;
    int px = (grid_x - 7) * ww;
    int py = (grid_y - 7) * ww;
    t.up().moveTo(px, py);
    if (color == 1) {
        // 黑子
        t.oo(9, 0);
    } else {
        // 白子 (带黑细边)
        t.oo(9, 15);
        t.size(1).c(8).o(9);
    }
}

int main() {
    draw_board();
    
    // 初始化棋盘数据
    for (int i = 0; i < 400; i++) {
        map[i] = 0;
    }
    
    // 经典对局开局演示序列
    place_stone(7, 7, 1); // 黑：天元 (H8)
    place_stone(8, 8, 2); // 白：I9
    place_stone(8, 7, 1); // 黑：I8
    place_stone(6, 6, 2); // 白：G7
    place_stone(9, 7, 1); // 黑：J8
    place_stone(6, 7, 2); // 白：G8 (阻挡)
    place_stone(8, 6, 1); // 黑：I7
    place_stone(8, 9, 2); // 白：I10
    
    cout << "五子棋 15x15 经典棋盘与开局棋子已成功绘制完成！" << endl;
    return 0;
}
