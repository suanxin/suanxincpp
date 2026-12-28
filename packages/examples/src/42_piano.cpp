// ========================================================
// 创意电子钢琴 (Interactive Piano)
// 使用算心CPP (SuanxinCPP) 创意组件纯 C++ 语法实现：
//   - 绘图：canvas / coord / layer / rect / line / text
//   - 交互：getMX / getMY / isPress / isClick / isKey
//   - 音频：music.tone / music.vol / music.beep
//   - 帧循环：main() 初始化静态面板，update() 实时响应鼠键与示范曲
// ========================================================

#include <creative.h>

// ── 琴键布局常量 ──
const int CANVAS_W = 760;
const int CANVAS_H = 440;
const int KEY_Y = 132;
const int WHITE_W = 68;
const int WHITE_H = 264;
const int BLACK_W = 42;
const int BLACK_H = 160;
const int KEY_START_X = 40;

// 10 个白键：C4 ~ E5
string whiteNote[10]  = {"C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5", "D5", "E5"};
string whiteSolfa[10] = {"1",  "2",  "3",  "4",  "5",  "6",  "7",  "1+", "2+", "3+"};
string whiteName[10]  = {"Do", "Re", "Mi", "Fa", "Sol", "La", "Si", "Do+", "Re+", "Mi+"};
string whiteKey[10]   = {"a",  "s",  "d",  "f",  "g",  "h",  "j",  "k",  "l",  ";"};
string whiteKeyLbl[10]= {"A",  "S",  "D",  "F",  "G",  "H",  "J",  "K",  "L",  ";"};
string whiteNumKey[10]= {"1",  "2",  "3",  "4",  "5",  "6",  "7",  "8",  "9",  "0"};

// 7 个黑键：位于对应白键右侧交界处（跳过 E-F 与 B-C）
int    blackSlot[7]   = {0, 1, 3, 4, 5, 7, 8};
string blackNote[7]   = {"C#4", "D#4", "F#4", "G#4", "A#4", "C#5", "D#5"};
string blackSolfa[7]  = {"#1",  "#2",  "#4",  "#5",  "#6",  "#1+", "#2+"};
string blackKey[7]    = {"w",   "e",   "t",   "y",   "u",   "o",   "p"};
string blackKeyLbl[7] = {"W",   "E",   "T",   "Y",   "U",   "O",   "P"};

// 4 种内置合成音色
string toneId[4]   = {"piano", "guzheng", "bell", "chip"};
string toneName[4] = {"钢琴",  "古筝",    "铃铛", "电子"};
int currentTone = 0;

// 示范曲：《小星星》白键索引序列（0~9）与节拍时长（毫秒）
const int DEMO_LEN = 28;
int demoKey[28] = {
    0, 0, 4, 4, 5, 5, 4,
    3, 3, 2, 2, 1, 1, 0,
    4, 4, 3, 3, 2, 2, 1,
    4, 4, 3, 3, 2, 2, 1
};
int demoDur[28] = {
    340, 340, 340, 340, 340, 340, 680,
    340, 340, 340, 340, 340, 340, 680,
    340, 340, 340, 340, 340, 340, 680,
    340, 340, 340, 340, 340, 340, 680
};

// ── 运行时交互状态 ──
int whiteActive[10];     // 当前亮起的白键状态
int blackActive[7];      // 当前亮起的黑键状态
int prevKeyWhite[10];    // 上一帧键盘白键状态（做边缘检测）
int prevKeyBlack[7];     // 上一帧键盘黑键状态

int mouseHeldType = 0;   // 0=无, 1=白键, 2=黑键
int mouseHeldIdx = -1;   // 当前鼠标按住的琴键下标
int lastMouseDown = 0;

int demoPlaying = 0;     // 示范曲是否播放中
int demoIndex = 0;       // 当前播到第几个音
int demoNextTime = 0;    // 下一个音的触发时间
int demoLitIdx = -1;     // 示范曲当前点亮的白键

string statusNote = "准备就绪 · 点击琴键或按 A~; 弹奏";
int needsRedraw = 0;

int getBlackX(int i) {
    return KEY_START_X + (blackSlot[i] + 1) * WHITE_W - BLACK_W / 2;
}

// 绘制静态机身底座与说明文字（图层 1，仅初始化画一次）
void drawStaticBody() {
    layer(1, 10);
    bg(10, 15, 28);

    // 琴箱主体外壳
    fill(19, 27, 46);
    stroke(51, 65, 85);
    width(2);
    rect(18, 16, CANVAS_W - 36, CANVAS_H - 32, 16);

    // 顶部金属装饰红/绿丝带线（经典电钢毛毡条）
    noStroke();
    fill(16, 185, 129);
    rect(40, 126, WHITE_W * 10, 6, 3);

    // 顶部品牌标牌
    fill(241, 245, 249);
    text("算心电钢  Suanxin Piano", 42, 44, 18);

    // 底部快捷键提示条
    fill(148, 163, 184);
    text("白键: 鼠标点击 / 键盘 A S D F G H J K L ; (或 1~0)    黑键: W E T Y U O P    支持按住滑奏", 42, 418, 12);
}

// 绘制顶部状态屏、音色按钮与 17 个黑白琴键（图层 2，仅在状态改变时重绘）
void drawDynamicPanel() {
    layer(2, 20);
    clear(2);

    // 1. 左侧 LCD 状态屏
    fill(7, 13, 24);
    stroke(30, 64, 80);
    width(1.5);
    rect(40, 64, 314, 44, 8);

    noStroke();
    fill(52, 211, 153);
    text(statusNote, 54, 86, 13);

    // 2. 中部 4 个音色切换按钮
    for (int i = 0; i < 4; i++) {
        int bx = 372 + i * 62;
        int by = 66;
        if (i == currentTone) {
            fill(16, 185, 129);
            stroke(110, 231, 183);
            width(1.5);
        } else {
            fill(30, 41, 59);
            stroke(71, 85, 105);
            width(1);
        }
        rect(bx, by, 54, 38, 8);

        noStroke();
        if (i == currentTone) {
            fill(6, 30, 22);
        } else {
            fill(203, 213, 225);
        }
        text(toneName[i], bx + 13, by + 19, 13);
    }

    // 3. 右侧示范曲按钮
    int dx = 626;
    int dy = 66;
    if (demoPlaying == 1) {
        fill(225, 29, 72);
        stroke(253, 164, 175);
        width(1.5);
    } else {
        fill(14, 116, 144);
        stroke(56, 189, 248);
        width(1.5);
    }
    rect(dx, dy, 94, 38, 8);
    noStroke();
    fill(255, 255, 255);
    if (demoPlaying == 1) {
        text("■ 停止示范", dx + 14, dy + 19, 13);
    } else {
        text("▶ 小星星", dx + 18, dy + 19, 13);
    }

    // 4. 先画 10 个白键
    for (int i = 0; i < 10; i++) {
        int kx = KEY_START_X + i * WHITE_W;
        int pressed = whiteActive[i];
        if (pressed == 1) {
            fill(167, 243, 208);
            stroke(16, 185, 129);
            width(2);
            rect(kx + 2, KEY_Y + 3, WHITE_W - 4, WHITE_H - 3, 8);
        } else {
            fill(248, 250, 252);
            stroke(148, 163, 184);
            width(1.5);
            rect(kx + 2, KEY_Y, WHITE_W - 4, WHITE_H, 8);

            // 未按下时底部轻微立体厚度条
            noStroke();
            fill(203, 213, 225);
            rect(kx + 4, KEY_Y + WHITE_H - 9, WHITE_W - 8, 6, 3);
        }

        // 白键音名、简谱与对应键盘字母
        noStroke();
        if (pressed == 1) {
            fill(6, 78, 59);
        } else {
            fill(30, 41, 59);
        }
        text(whiteSolfa[i], kx + 26, KEY_Y + 196, 18);

        if (pressed == 1) {
            fill(4, 120, 87);
        } else {
            fill(100, 116, 139);
        }
        text(whiteNote[i], kx + 23, KEY_Y + 222, 13);
        text(whiteKeyLbl[i], kx + 28, KEY_Y + 244, 11);
    }

    // 5. 再画 7 个黑键（叠加在白键上方）
    for (int i = 0; i < 7; i++) {
        int bx = getBlackX(i);
        int pressed = blackActive[i];
        if (pressed == 1) {
            fill(16, 185, 129);
            stroke(167, 243, 208);
            width(2);
            rect(bx, KEY_Y + 2, BLACK_W, BLACK_H - 2, 6);
        } else {
            fill(15, 23, 42);
            stroke(51, 65, 85);
            width(1.5);
            rect(bx, KEY_Y, BLACK_W, BLACK_H, 6);

            // 黑键内侧反光面板
            noStroke();
            fill(30, 41, 59);
            rect(bx + 5, KEY_Y + 6, BLACK_W - 10, BLACK_H - 22, 4);
        }

        noStroke();
        if (pressed == 1) {
            fill(2, 44, 34);
        } else {
            fill(148, 163, 184);
        }
        text(blackKeyLbl[i], bx + 15, KEY_Y + 114, 12);
        text(blackSolfa[i], bx + 12, KEY_Y + 136, 11);
    }
}

void triggerWhite(int idx, int durMs) {
    if (idx < 0 || idx >= 10) return;
    music.beep(whiteNote[idx], durMs);
    statusNote = "音符 " + whiteNote[idx] + "  (" + whiteSolfa[idx] + " / " + whiteName[idx] + ")  [" + toneName[currentTone] + "]";
    needsRedraw = 1;
}

void triggerBlack(int idx, int durMs) {
    if (idx < 0 || idx >= 7) return;
    music.beep(blackNote[idx], durMs);
    statusNote = "音符 " + blackNote[idx] + "  (" + blackSolfa[idx] + ")  [" + toneName[currentTone] + "]";
    needsRedraw = 1;
}

void stopDemo() {
    if (demoPlaying == 1) {
        demoPlaying = 0;
        if (demoLitIdx >= 0 && demoLitIdx < 10) {
            whiteActive[demoLitIdx] = 0;
            demoLitIdx = -1;
        }
        needsRedraw = 1;
    }
}

// 命中检测：优先黑键，再白键；返回 0=未命中, 1=白键, 2=黑键
int hitTestKey(double mx, double my, int &outIdx) {
    // 1. 先检查黑键（黑键叠在白键上半部）
    if (my >= KEY_Y && my <= KEY_Y + BLACK_H) {
        for (int i = 0; i < 7; i++) {
            int bx = getBlackX(i);
            if (mx >= bx && mx <= bx + BLACK_W) {
                outIdx = i;
                return 2;
            }
        }
    }
    // 2. 再检查白键
    if (my >= KEY_Y && my <= KEY_Y + WHITE_H &&
        mx >= KEY_START_X && mx < KEY_START_X + WHITE_W * 10) {
        int idx = (int)((mx - KEY_START_X) / WHITE_W);
        if (idx >= 0 && idx < 10) {
            outIdx = idx;
            return 1;
        }
    }
    outIdx = -1;
    return 0;
}

int main() {
    canvas(CANVAS_W, CANVAS_H);
    coord(SCREEN);
    t.hide();

    music.tone(toneId[currentTone]);
    music.vol(85);

    for (int i = 0; i < 10; i++) {
        whiteActive[i] = 0;
        prevKeyWhite[i] = 0;
    }
    for (int i = 0; i < 7; i++) {
        blackActive[i] = 0;
        prevKeyBlack[i] = 0;
    }

    drawStaticBody();
    drawDynamicPanel();

    cout << "创意电子钢琴已启动！点击画布琴键或按键盘 A~; / W E T Y U O P 即可弹奏。" << endl;
    return 0;
}

// 每帧自动回调：处理鼠标点击/滑奏、键盘弹奏与示范曲演奏
void update() {
    double mx = getMX();
    double my = getMY();
    bool down = isPress();
    bool clicked = isClick();

    // ── 1. 顶部按钮点击检测（音色切换 + 示范曲开关） ──
    if (clicked) {
        // 4 个音色按钮
        if (my >= 66 && my <= 104) {
            for (int i = 0; i < 4; i++) {
                int bx = 372 + i * 62;
                if (mx >= bx && mx <= bx + 54) {
                    currentTone = i;
                    music.tone(toneId[i]);
                    music.beep("C5", 220);
                    statusNote = "已切换音色: " + toneName[i];
                    needsRedraw = 1;
                }
            }
            // 示范曲按钮
            if (mx >= 626 && mx <= 720) {
                if (demoPlaying == 1) {
                    stopDemo();
                    statusNote = "已停止示范演奏";
                } else {
                    demoPlaying = 1;
                    demoIndex = 0;
                    demoNextTime = getTime();
                    statusNote = "正在自动演奏《小星星》...";
                    needsRedraw = 1;
                }
            }
        }
    }

    // ── 2. 鼠标点按与滑奏琴键 ──
    if (down || clicked) {
        int hitIdx = -1;
        int hitType = hitTestKey(mx, my, hitIdx);
        if (hitType != 0) {
            if (demoPlaying == 1) stopDemo();
            if (hitType != mouseHeldType || hitIdx != mouseHeldIdx || (clicked && lastMouseDown == 0)) {
                // 释放之前鼠标按住的键（保留键盘仍按住的高亮）
                if (mouseHeldType == 1 && mouseHeldIdx >= 0 && prevKeyWhite[mouseHeldIdx] == 0) {
                    whiteActive[mouseHeldIdx] = 0;
                }
                if (mouseHeldType == 2 && mouseHeldIdx >= 0 && prevKeyBlack[mouseHeldIdx] == 0) {
                    blackActive[mouseHeldIdx] = 0;
                }

                mouseHeldType = hitType;
                mouseHeldIdx = hitIdx;
                if (hitType == 1) {
                    whiteActive[hitIdx] = 1;
                    triggerWhite(hitIdx, 420);
                } else {
                    blackActive[hitIdx] = 1;
                    triggerBlack(hitIdx, 420);
                }
            }
        } else if (mouseHeldType != 0) {
            if (mouseHeldType == 1 && mouseHeldIdx >= 0 && prevKeyWhite[mouseHeldIdx] == 0) {
                whiteActive[mouseHeldIdx] = 0;
            }
            if (mouseHeldType == 2 && mouseHeldIdx >= 0 && prevKeyBlack[mouseHeldIdx] == 0) {
                blackActive[mouseHeldIdx] = 0;
            }
            mouseHeldType = 0;
            mouseHeldIdx = -1;
            needsRedraw = 1;
        }
    } else if (mouseHeldType != 0) {
        if (mouseHeldType == 1 && mouseHeldIdx >= 0 && prevKeyWhite[mouseHeldIdx] == 0) {
            whiteActive[mouseHeldIdx] = 0;
        }
        if (mouseHeldType == 2 && mouseHeldIdx >= 0 && prevKeyBlack[mouseHeldIdx] == 0) {
            blackActive[mouseHeldIdx] = 0;
        }
        mouseHeldType = 0;
        mouseHeldIdx = -1;
        needsRedraw = 1;
    }
    lastMouseDown = down ? 1 : 0;

    // ── 3. 电脑键盘多键弹奏（支持和弦） ──
    for (int i = 0; i < 10; i++) {
        int cur = (isKey(whiteKey[i]) || isKey(whiteNumKey[i])) ? 1 : 0;
        if (cur == 1 && prevKeyWhite[i] == 0) {
            if (demoPlaying == 1) stopDemo();
            whiteActive[i] = 1;
            triggerWhite(i, 450);
        } else if (cur == 0 && prevKeyWhite[i] == 1) {
            if (!(mouseHeldType == 1 && mouseHeldIdx == i)) {
                whiteActive[i] = 0;
                needsRedraw = 1;
            }
        }
        prevKeyWhite[i] = cur;
    }

    for (int i = 0; i < 7; i++) {
        int cur = isKey(blackKey[i]) ? 1 : 0;
        if (cur == 1 && prevKeyBlack[i] == 0) {
            if (demoPlaying == 1) stopDemo();
            blackActive[i] = 1;
            triggerBlack(i, 450);
        } else if (cur == 0 && prevKeyBlack[i] == 1) {
            if (!(mouseHeldType == 2 && mouseHeldIdx == i)) {
                blackActive[i] = 0;
                needsRedraw = 1;
            }
        }
        prevKeyBlack[i] = cur;
    }

    // ── 4. 非阻塞示范曲推进（《小星星》） ──
    if (demoPlaying == 1) {
        int now = getTime();
        if (now >= demoNextTime) {
            if (demoLitIdx >= 0 && demoLitIdx < 10) {
                whiteActive[demoLitIdx] = 0;
            }
            if (demoIndex >= DEMO_LEN) {
                demoPlaying = 0;
                demoLitIdx = -1;
                statusNote = "《小星星》演奏完毕 · 试试自己弹吧！";
                needsRedraw = 1;
            } else {
                int k = demoKey[demoIndex];
                int d = demoDur[demoIndex];
                demoLitIdx = k;
                whiteActive[k] = 1;
                triggerWhite(k, d + 80);
                demoNextTime = now + d;
                demoIndex = demoIndex + 1;
            }
        }
    }

    // ── 5. 仅在状态变更时重绘动态层，零闪烁且极省性能 ──
    if (needsRedraw == 1) {
        drawDynamicPanel();
        needsRedraw = 0;
    }
}
