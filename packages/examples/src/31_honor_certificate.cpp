// 荣誉奖状 (Honor Certificate) - 证书边框、书法字大标题与格式化排版
int main() {
    t.hide();
    t.speed(50);
    t.rr(800, 400, 14);
    t.rr(600, 400, 5);
    t.moveTo(-350, 200);
    t.rt(180);
    for (int i = 0; i < 3; i++) {
        t.c(15);
        t.fd(i * 100 + 200);
        t.bk(i * 100 + 200);
        t.lt(90).up().fd(50.0 / 2).rt(90).down();
    }
    t.moveTo(350, 200);
    for (int i = 0; i < 3; i++) {
        t.c(15);
        t.fd(i * 100 + 200);
        t.bk(i * 100 + 200);
        t.rt(90).up().fd(50.0 / 2).lt(90).down();
    }
    t.picL(1, "yan2.png").moveTo(350, -150).pic(1, 100, 100);
    t.moveTo(-350, -150).pic(1, 100, 100);

    t.moveTo(-120, 130).font("华文楷体").text("奖", 1, 90).text("奖", 14, 87);
    t.moveTo(120, 130).text("状", 1, 90).text("状", 14, 87);
    t.moveTo(-172, 20).text("孙 铭 鸿", 1);
    t.moveTo(65, 20).text("同学在书城路编程社团学习中", 0);
    t.moveTo(-105, -30).text("表现优异，被评为：", 0);
    t.moveTo(60, -30).text("优秀学生", 1, 30);
    t.moveTo(145, -30).text("。", 1, 24);
    t.moveTo(100, -120).text("编程社团教务处", 0, 20);
    t.moveTo(100, -150).text("二零二一年十月二十九日", 0, 16);
    return 0;
}
