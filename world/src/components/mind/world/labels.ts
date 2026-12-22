// Step 24: puts the names over the mountains so that no two lie on top of each other, and none under a panel. Pure, tested.
export type Box = { x: number; y: number; w: number; h: number };
export type Wish = { key: string; x: number; y: number; w: number; h: number; weight: number };

const touch = (a: Box, b: Box, gap: number) => a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;

/** x, y = the point on the screen the name belongs to. Important names choose first; the others move up or down a little, or wait. */
export function arrange(wishes: Wish[], room: Box, blocked: Box[]): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  const placed: Box[] = [];
  for (const l of [...wishes].sort((a, b) => b.weight - a.weight || b.y - a.y)) {
    if (l.w > room.w) continue;
    const x = Math.max(room.x, Math.min(room.x + room.w - l.w, l.x - l.w / 2));
    for (let k = 0; k < 14; k++) {
      const b = { x, y: l.y - l.h + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 17, w: l.w, h: l.h };
      if (b.y < room.y || b.y + b.h > room.y + room.h || placed.some((p) => touch(b, p, 6)) || blocked.some((p) => touch(b, p, 0))) continue;
      placed.push(b);
      out.set(l.key, { x: b.x, y: b.y });
      break;
    }
  }
  return out;
}
