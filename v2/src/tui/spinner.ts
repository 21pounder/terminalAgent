// The Braille cell packs a clockwise perimeter into one terminal column.
// A head and two trailing dots follow the perimeter at a fixed distance.
const perimeter = [0x01, 0x08, 0x10, 0x20, 0x80, 0x40, 0x04, 0x02];

export function snakeFrame(tick: number): string {
  const head = tick % perimeter.length;
  const dots = perimeter[head]!
    | perimeter[(head + perimeter.length - 1) % perimeter.length]!
    | perimeter[(head + perimeter.length - 2) % perimeter.length]!;
  return String.fromCharCode(0x2800 + dots);
}
