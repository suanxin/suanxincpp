/**
 * 零垃圾回收 (Zero-GC) 静态粒子对象池
 * 基于连续 Float32Array 存储，老机房单核 CPU 亦能 60 帧极速吞吐
 */
export class ParticlePool {
  public readonly capacity: number;
  // 每个粒子 8 个属性槽位
  // [0: x, 1: y, 2: vx, 3: vy, 4: life (1->0), 5: decayRate, 6: size, 7: colorIdx]
  private readonly STRIDE = 8;
  private readonly data: Float32Array;
  private activeCount = 0;
  private nextFreeIndex = 0;

  constructor(capacity = 180) {
    this.capacity = capacity;
    this.data = new Float32Array(capacity * this.STRIDE);
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  /**
   * 在指定坐标生成 N 颗微粒（零额外堆内存分配）
   */
  public spawn(
    originX: number,
    originY: number,
    count: number,
    paletteLength: number,
    burstMultiplier = 1.0
  ): void {
    for (let i = 0; i < count; i++) {
      // 循环寻找未存活槽位
      let slot = -1;
      for (let attempt = 0; attempt < this.capacity; attempt++) {
        const idx = (this.nextFreeIndex + attempt) % this.capacity;
        if (this.data[idx * this.STRIDE + 4] <= 0) {
          slot = idx;
          this.nextFreeIndex = (idx + 1) % this.capacity;
          break;
        }
      }

      // 如果对象池已满，直接覆盖当前指针
      if (slot === -1) {
        slot = this.nextFreeIndex;
        this.nextFreeIndex = (this.nextFreeIndex + 1) % this.capacity;
      }

      const offset = slot * this.STRIDE;
      const angle = Math.random() * Math.PI * 2;
      const speed = (Math.random() * 90 + 35) * burstMultiplier;

      this.data[offset + 0] = originX + (Math.random() - 0.5) * 4; // x
      this.data[offset + 1] = originY + (Math.random() - 0.5) * 4; // y
      this.data[offset + 2] = Math.cos(angle) * speed;             // vx
      this.data[offset + 3] = Math.sin(angle) * speed - 15;        // vy (微上抛)
      this.data[offset + 4] = 1.0;                                 // life
      this.data[offset + 5] = Math.random() * 1.5 + 2.2;           // decayRate (0.35s~0.45s 存活期)
      this.data[offset + 6] = Math.random() * 2.2 + 1.4;           // size
      this.data[offset + 7] = Math.floor(Math.random() * Math.max(1, paletteLength)); // colorIdx

      if (this.data[offset + 4] > 0) {
        this.activeCount = Math.min(this.capacity, this.activeCount + 1);
      }
    }
  }

  /**
   * 步进物理更新并渲染到 Canvas
   */
  public updateAndDraw(
    dt: number,
    ctx: CanvasRenderingContext2D,
    palette: string[],
    gravity = 140
  ): number {
    let currentActive = 0;
    const stride = this.STRIDE;

    for (let i = 0; i < this.capacity; i++) {
      const offset = i * stride;
      let life = this.data[offset + 4];

      if (life <= 0) continue;

      // 物理模拟
      life -= this.data[offset + 5] * dt;
      if (life <= 0) {
        this.data[offset + 4] = 0;
        continue;
      }

      this.data[offset + 4] = life;
      this.data[offset + 0] += this.data[offset + 2] * dt; // x += vx * dt
      this.data[offset + 1] += this.data[offset + 3] * dt; // y += vy * dt
      this.data[offset + 3] += gravity * dt;               // vy += g * dt

      const x = this.data[offset + 0];
      const y = this.data[offset + 1];
      const size = this.data[offset + 6] * life;
      const colorIdx = Math.floor(this.data[offset + 7]);
      const color = palette[colorIdx % palette.length] || '#00e5ff';

      // 渲染粒子
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, life));
      ctx.fillStyle = color;

      // 小巧硬朗方块（极客感强、绘制成本只有 arc 的 1/3）
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
      ctx.restore();

      currentActive++;
    }

    this.activeCount = currentActive;
    return currentActive;
  }

  public clear(): void {
    this.data.fill(0);
    this.activeCount = 0;
    this.nextFreeIndex = 0;
  }
}
