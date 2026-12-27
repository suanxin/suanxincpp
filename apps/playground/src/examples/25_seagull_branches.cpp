// 树枝与海鸥 (Seagull Branches) - 分形递归树枝与小圆果实
void aa(double len) {
    if (len > 10) {
        double len2 = len * 0.7;
        double dis = len * 0.25;
        t.fd(len).bk(dis);
        t.rt(30).fd(len2).o(dis);
        t.bk(len2);
        t.lt(60).fd(len2).o(dis);
        t.bk(len2);
        t.rt(30).fd(dis).rt(10);
        aa(len2);
    }
}

int main() {
    t.moveTo(0, -300);
    t.speed(5);
    t.hide();
    aa(200);
    return 0;
}
