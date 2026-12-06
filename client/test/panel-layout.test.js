import assert from "node:assert/strict";
import test from "node:test";
import { panelPlacement } from "../chrome/panel-layout.js";

test("places the full panel in the right gutter without covering the game", () => {
  assert.deepEqual(panelPlacement(2560, { left: 846, right: 1764 }), {
    side: "right", mode: "full", width: 196, offset: 592
  });
});

test("uses a compact left badge when the left gutter has more room", () => {
  assert.deepEqual(panelPlacement(1028, { left: 83, right: 981 }), {
    side: "left", mode: "compact", width: 42, offset: 33
  });
});

test("hides the widget when neither gutter has room", () => {
  assert.deepEqual(panelPlacement(900, { left: 0, right: 918 }), {
    side: "right", mode: "hidden", width: 0, offset: 0
  });
});
