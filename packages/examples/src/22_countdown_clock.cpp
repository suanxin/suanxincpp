// 倒计时时钟 (Countdown Clock) - 表盘刻度、双图层动态指针与倒计时文字
int main() {
    t.cav(-1).oo(300, 1).oo(280, 9).rt(360.0 / 12).speed(10).c(6);
    for (int i = 1; i < 13; i++) {
        t.up().fd(250).text(i).fd(15).down().fd(15).up().bk(280).rt(360.0 / 12);
    }
    t.cav(1).hide();
    t.cav(0).speed(10).lt(30).down();
    int a = 1;
    for (int i = 0; a - i / 60 - 1 >= 0 && 60 - i % 60 >= 0; i++) {
        t.cav(1).moveTo(-100, 0).text(a - i / 60 - 1, 1, 100);
        t.moveTo(100, 0).text(60 - i % 60, 1, 100).moveTo(0, 0).oo(10, 14).text(":", 1, 100).cav(0);
        int s1 = getSecond(), m1 = getMinute(), h1 = getHour();
        h1 = h1 % 12 * 30 + m1 * 0.5;
        m1 = (m1 + s1 / 60) * 6;
        s1 = s1 * 6;
        t.size(10).c(2).rt(h1).fd(100).bk(100).lt(h1);
        t.size(5).c(12).rt(m1).fd(150).bk(150).lt(m1);
        t.size(2).c(4).rt(s1).fd(200).bk(200).lt(s1);
        wait(1);
        t.cav(0).cls().cav(1).cls();
        if (i >= 5) break; // 演示阶段展示若干秒
    }

    t.text("考试结束", 6, 160);
    t.soundL(1, "rub.mp3").sound(1);
    return 0;
}
