/**
 * How fine a 3D picture is drawn: 1 = full, 0.4 = coarse.
 * On slow frames it gets coarser instead of jerky. When the computer has time again it gets finer,
 * but a level that was too heavy twice is not tried a third time (else the picture would jump forever).
 */
export class Quality {
  level = 1;
  private mean = 0;
  private seen = 0;
  private failed = new Map<number, number>();

  /** Tell it how long the last frame took, in seconds. Returns true when the level changed. */
  frame(dt: number, hidden = false): boolean {
    // Behind another window the browser itself draws rarely. That says nothing about the graphics chip.
    if (hidden) {
      this.seen = 0;
      return false;
    }
    if (++this.seen < 30) return false; // the first frames after a start or a change are always slow
    this.mean = this.seen === 30 ? dt : this.mean * 0.95 + dt * 0.05;
    if (this.seen < 80) return false;
    if (this.mean > 0.034 && this.level > 0.5) {
      this.failed.set(this.level, (this.failed.get(this.level) ?? 0) + 1);
      return this.go(-0.2);
    }
    const finer = Quality.round(this.level + 0.2);
    if (this.mean < 0.02 && this.seen > 500 && finer <= 1 && (this.failed.get(finer) ?? 0) < 2) return this.go(0.2);
    return false;
  }

  private go(by: number) {
    this.level = Quality.round(this.level + by);
    this.seen = this.mean = 0;
    return true;
  }
  private static round = (n: number) => Math.round(n * 10) / 10;
}
