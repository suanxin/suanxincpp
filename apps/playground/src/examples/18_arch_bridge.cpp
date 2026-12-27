// 拱桥 (Arch Bridge) - 基于排序与连续递增差值构建对称拱桥结构
int a[21], b[21];

int main() {
    t.up().hide();
    // 默认示范高度数据
    int demo[10] = {10, 20, 30, 40, 50, 10, 20, 30, 40, 50};
    int n = 10;
    for (int i = 0; i < n; i++) b[i] = demo[i];

    // 冒泡排序
    int tmp = 0;
    for (int i = 0; i < n; i++) {
        for (int k = i + 1; k < n; k++) {
            if (b[i] > b[k]) {
                tmp = b[i];
                b[i] = b[k];
                b[k] = tmp;
            }
        }
    }

    // 取出有重复的数存入 a 数组
    int m = 0;
    for (int i = 0; i < n; ) {
        int o = 0;
        for (int k = i + 1; k < n; k++) {
            if (b[i] == b[k]) o = k;
            else break;
        }
        if (o == 0) {
            i++;
        } else {
            a[m] = b[i];
            m++;
            i = o + 1;
        }
    }
    if (m == 0) return 0;

    // 取出连续加十的数据序列段
    int max_s = 0, max_l = 0;
    int curr_s = -1, curr_l = 1;
    for (int i = 0; i < m - 1; i++) {
        if (a[i] + 10 == a[i + 1]) {
            if (curr_s == -1) curr_s = i;
            curr_l++;
            if (curr_l > max_l) {
                max_s = curr_s;
                max_l = curr_l;
            }
        } else {
            curr_s = -1;
            curr_l = 1;
        }
    }

    t.moveTo(-50, -50);
    for (int i = max_s; i < max_s + max_l; i++) {
        t.fd(a[i] / 2).r(10, a[i]).bk(a[i] / 2).rt(90).fd(10).lt(90);
    }
    for (int i = max_s + max_l - 1; i >= max_s; i--) {
        t.fd(a[i] / 2).r(10, a[i]).bk(a[i] / 2).rt(90).fd(10).lt(90);
    }
    return 0;
}
