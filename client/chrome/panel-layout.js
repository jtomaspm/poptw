const gap = 8;
const fullWidth = 160;
const compactWidth = 42;

export function panelPlacement(viewportWidth, frame) {
  const available = {
    left: Math.max(0, frame.left),
    right: Math.max(0, viewportWidth - frame.right)
  };

  // Prefer the right gutter when it can fit the full panel.
  const side = available.right >= fullWidth + 2 * gap || available.right >= available.left
    ? "right"
    : "left";
  const gutter = available[side];
  if (gutter < compactWidth + 2 * gap)
    return { side, mode: "hidden", width: 0, offset: 0 };

  const room = gutter - 2 * gap;
  const mode = room >= fullWidth ? "full" : "compact";
  const width = mode === "full" ? Math.min(196, room) : compactWidth;
  return { side, mode, width, offset: gutter - gap - width };
}
