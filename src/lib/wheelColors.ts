const WHEEL_COLORS = [
  "hsl(165, 70%, 46%)",
  "hsl(45, 90%, 55%)",
  "hsl(200, 65%, 50%)",
  "hsl(340, 65%, 55%)",
  "hsl(280, 55%, 55%)",
  "hsl(25, 80%, 55%)",
  "hsl(130, 50%, 45%)",
  "hsl(10, 75%, 55%)",
  "hsl(220, 60%, 55%)",
  "hsl(60, 70%, 50%)",
  "hsl(300, 50%, 50%)",
  "hsl(180, 55%, 45%)",
  "hsl(350, 70%, 50%)",
  "hsl(100, 55%, 45%)",
  "hsl(250, 55%, 55%)",
  "hsl(35, 85%, 50%)",
];

export function getSliceColor(index: number): string {
  return WHEEL_COLORS[index % WHEEL_COLORS.length];
}
