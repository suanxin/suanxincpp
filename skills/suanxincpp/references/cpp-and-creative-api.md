# SuanxinCPP Language & Creative API Reference

Accurate quick reference for the Suanxin WebC++ Engine (Rust + WebAssembly VM).

## 1. Core C++ & Standard Library (`csp` / `auto`)

### Supported Headers
- `<bits/stdc++.h>`, `<iostream>`, `<cstdio>`, `<iomanip>`, `<string>`
- `<vector>`, `<stack>`, `<queue>`, `<map>`, `<unordered_map>`
- `<algorithm>`, `<cmath>`, `<cstdlib>`, `<cstring>`, `<cctype>`
- Creative headers: `<creative.h>`, `<turtle.h>`

### Language Features
- Primitives: `int`, `unsigned int`, `long long`, `double`, `float`, `char`, `bool`
- Strings: `std::string` (`size`, `length`, `empty`, `clear`, `substr`, `find`, `string::npos`, `replace`, `append`, `push_back`, `pop_back`, `c_str`, `s[i] = 'A'`)
- Arrays & pointers/refs: 1D & multi-D arrays, `int* p = &x; *p = 1;`, reference parameters `void swap(int &a, int &b)`
- Custom types: `struct` with fields and member functions, function `template<typename T>`, `const`, `typedef`, `enum`, `#define`
- Preprocessor compatibility: `ios::sync_with_stdio(false);`, `cin.tie(0);`, `freopen(...)`

### I/O
- Streams: `cin >> a >> b;`, `getline(cin, line);`, `cout << fixed << setprecision(2) << setw(6) << setfill('0') << x << endl;`
- C stdio: `scanf("%d %lf %s", &n, &x, s);`, `printf("%04d %.2f\n", n, x);`, `sprintf`, `sscanf`, `getchar()`

### STL Containers & Algorithms
- `vector<T>`: `push_back`, `pop_back`, `size`, `empty`, `clear`, `resize`, `front`, `back`, `begin`, `end`
- `stack<T>`: `push`, `pop`, `top`, `size`, `empty`
- `queue<T>`: `push`, `pop`, `front`, `back`, `size`, `empty`
- `priority_queue<T>`: max-heap by default; supports `greater<T>` min-heap and struct comparators
- `map<K, V>`, `unordered_map<K, V>`: `mp[k]`, `count`, `erase`, `size`, `empty`, `clear`
- `pair<A, B>`, `make_pair(a, b)`
- Algorithms: `sort`, `reverse`, `fill`, `iota`, `lower_bound`, `upper_bound`, `unique`, `next_permutation`, `swap`, `min`, `max`
- C utils & math: `isdigit`, `isalpha`, `isalnum`, `islower`, `isupper`, `isspace`, `tolower`, `toupper`, `strlen`, `strcmp`, `strcpy`, `strcat`, `atoi`, `to_string`, `memset`, `sqrt`, `pow`, `abs`, `fabs`, `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `floor`, `ceil`, `round`, `PI`, `srand`, `rand()`, `rand(min, max)`

## 2. Canvas, Coordinates & Multi-Layer 2D (`#include <creative.h>`)

- Canvas: `canvas(w, h)` / `createCanvas(w, h)`
- Background: `bg(r, g, b)` / `background("#0f172a")`
- Coordinates:
  - `coord(CENTER)` — default; origin at center, +X right, +Y up
  - `coord(SCREEN)` — origin at top-left, +X right, +Y down (recommended for interactive UI/games)
  - `coord(ox, oy, yUp)` — custom origin
- Layers: `layer(id, [zIndex])`, `addLayer(id, z)`, `setLayer(id)`, `clear(id)` / `clearLayer(id)` (clear single layer without touching background), `clear()` / `clearAll()`, `setTurtleLayer(id)`
- Style: `fill(r, g, b[, a])`, `fill("#hex" | "gold")`, `noFill()`, `stroke(r, g, b[, a])`, `noStroke()`, `width(w)` / `strokeWeight(w)`
- Primitives:
  - `rect(x, y, w, h[, radius])`
  - `circle(x, y, r)`
  - `ellipse(x, y, rx, ry)`
  - `arc(x, y, r, startDeg, sweepDeg)`
  - `line(x1, y1, x2, y2)`
  - `point(x, y)`
  - `bezier(x1, y1, cx1, cy1, cx2, cy2, x2, y2)`
  - `text("Hello", x, y[, fontSize])`
- Animation timing: `delay(ms)`, `wait(sec)`, `frame()`

## 3. Turtle Graphics (Global or `t.` Chainable)

- Movement: `fd(d)` / `forward(d)`, `bk(d)` / `backward(d)`, `lt(deg)` / `left(deg)`, `rt(deg)` / `right(deg)`, `face(deg)` / `seth(deg)` (0=East, 90=North), `goto(x, y)`, `moveTo(x, y)` (teleport without drawing), `lineTo(x, y)`, `home()`, `circle(r[, extent])`, `speed(0..10)` (0 or 10 = instant)
- Pen & fill: `pu()` / `penup()`, `pd()` / `pendown()`, `width(w)`, `color(c)`, `c(0..15)`, `rgb(r, g, b)`, `alp(a)`, `bf()` / `beginFill()`, `ef()` / `endFill()`
- Turtle-centered GoC primitives: `o(r, c)` / `oo(r, c)` (outline/filled circle), `r(w, h, c)` / `rr(w, h, c)` (rect), `e(rx, ry, c)` / `ee(rx, ry, c)` (ellipse), `a(r, sweep[, c])` / `aa(r, sweep[, c])` (arc/sector starting from turtle heading), `dot([x, y,] r)`, `show()`, `hide()`
- Queries: `getX()` / `xcor()`, `getY()` / `ycor()`, `getFace()`
- Built-in 16-color palette (`c(0..15)`): `0:black, 1:red, 2:green, 3:blue, 4:gold/yellow, 5:orange, 6:purple, 7:pink, 8:cyan, 9:light-red, 10:light-green, 11:sky-blue, 12:light-yellow, 13:gray, 14:light-gray, 15:white` (`16` uses current `rgb(r,g,b)`).

## 4. Procedural Audio (`music.` / `mu.`) & Assets (`image.`)

- Tone & volume: `music.tone("piano" | "guzheng" | "bell" | "chip" | "sine")`, `music.vol(0..100)`, `music.tempo(bpm)`
- Non-blocking note (use in games/piano): `music.beep("C4", durationMs)`
- Blocking melody playback: `music.note("5+", beats)`, `music.rest(beats)`, `music.chord("C4 E4 G4", beats)`, `music.play("1 1 5 5 6 6 5 -")`
- Built-in SFX: `music.sfx("pop" | "coin" | "hit" | "win" | "fail")`
- Uploaded audio/image assets: `music.load("bgm.mp3", "bgm"); music.play("bgm", 1);`, `image.load("hero.png", "h"); image.draw("h", x, y[, w, h, angle]);`

## 5. Interactive Input & 40 FPS Game Loop

- Mouse: `getMX()`, `getMY()`, `isPress()` (held), `isClick()` (edge-triggered single click)
- Keyboard: `isKey("a" | "up" | "down" | "left" | "right" | "space")`, `getKey()` (consumes latest key name)
- Clock: `getTime()` / `clock()` (ms), `getHour()`, `getMinute()`, `getSecond()`
- Recommended pattern:

```cpp
#include <creative.h>

int main() {
    canvas(640, 400);
    coord(SCREEN);
    layer(1, 0); bg(15, 23, 42);
    layer(2, 1);
    music.tone("piano");
    return 0;
}

void update() {
    clear(2);
    if (isClick()) {
        music.beep("C5", 260);
    }
    fill(56, 189, 248);
    circle(getMX(), getMY(), 16);
}
```
