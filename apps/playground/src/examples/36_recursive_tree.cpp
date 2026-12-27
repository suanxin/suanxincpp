// 递归树 (Recursive Tree) - 树枝分叉与粗细渐变经典分形模型
double rate = 0.75;

double sz(double l) {
    return l / 10.0;
}

void f(double l) {
    if (l < 6) return;
    t.size(sz(l));
    t.lt(30).fd(l);
    f(l * rate);
    t.size(sz(l));
    t.bk(l).rt(60).fd(l);
    f(l * rate);
    t.size(sz(l));
    t.bk(l).lt(30);
}

int main() {
    t.speed(9).hide();
    int len = 70;
    rate = 0.75;
    t.moveTo(0, -200);
    t.size(len / 10).fd(len);
    f(len);
    return 0;
}
