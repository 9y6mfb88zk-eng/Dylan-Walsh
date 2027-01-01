// Auto glass: SABLE lightens the Liquid Glass only when this device really can't draw it smoothly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide } from "../public/js/smooth.js";

const frames = (ms, n) => Array.from({ length: n }, () => ms);
test("a laptop holding 60 fps (or 120) is never downgraded", () => {
  assert.equal(decide(frames(16.7, 200), "balanced").next, null);
  assert.equal(decide(frames(8.3, 400), "balanced").next, null);
  // the odd slow frame (a page being built) doesn't count against it
  assert.equal(decide([...frames(16.7, 180), ...frames(120, 8)], "balanced").next, null);
});
test("choppy frames step down one level; very slow goes straight to Solid", () => {
  assert.equal(decide(frames(33.3, 100), "balanced").next, "light");
  assert.equal(decide(frames(33.3, 100), "light").next, "solid");
  assert.equal(decide(frames(50, 60), "balanced").next, "solid");
  assert.equal(decide(frames(50, 60), "solid").next, null, "nothing below Solid");
  // a quarter of frames at 30 fps or worse is enough
  assert.equal(decide([...frames(16.7, 120), ...frames(40, 50)], "balanced").next, "light");
});
test("it waits for enough moving frames before deciding", () => {
  assert.equal(decide(frames(33, 30), "balanced"), undefined);
  assert.equal(decide(frames(16.7, 100), "balanced"), undefined, "1.7 s isn't enough");
});
