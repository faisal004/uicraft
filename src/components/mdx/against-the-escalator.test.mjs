import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as THREE from "three";
import ts from "typescript";

const source = readFileSync(new URL("./against-the-escalator.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(
  `${source}\nexport { storyAt, heightAt, DURATION, STEP, SPEED, LENGTH, TOP, T_CLIMB, T_REST, T_STUMBLE, T_LOOK, riderAt, IN_TIME, RIDE, LANE_UP };`,
  { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } },
);
const scene = {};
const require = createRequire(import.meta.url);
runInNewContext(outputText, { exports: scene, require: (name) => name === "three" ? THREE : require(name) });

test("the escalator path is flat at both ends and climbs continuously", () => {
  const { heightAt, LENGTH, TOP } = scene;
  assert.equal(heightAt(0), 0);
  assert.ok(Math.abs(heightAt(LENGTH) - TOP) < 1e-9);
  for (let s = 0; s < LENGTH; s += 0.01) {
    assert.ok(heightAt(s + 0.01) >= heightAt(s) - 1e-12);
    assert.ok(heightAt(s + 0.01) - heightAt(s) < 0.0062);
  }
});

test("the climber gets partway up, stalls, and is carried back to where they started", () => {
  const { storyAt, DURATION, STEP, SPEED, LENGTH, T_CLIMB, T_REST, T_STUMBLE, T_LOOK } = scene;
  const peak = Math.max(...Array.from({ length: 200 }, (_, i) => storyAt(T_CLIMB + ((T_REST - T_CLIMB) * i) / 199).s));
  assert.ok(peak > LENGTH * 0.4 && peak < LENGTH * 0.65);
  assert.ok(storyAt(T_REST).s < peak);
  assert.ok(Math.abs(storyAt(T_STUMBLE - 1e-6).s) < 1e-4);
  assert.equal(storyAt(T_REST + 1).resting, true);
  assert.equal(storyAt(T_LOOK + 0.2).s, storyAt(0).s);
  // The belt has moved a whole number of steps by the time the loop restarts.
  const steps = (DURATION * SPEED) / STEP;
  assert.ok(Math.abs(steps - Math.round(steps)) < 1e-9);
  assert.equal(storyAt(DURATION).s, storyAt(0).s);
});

test("commuters ride the up escalator standing still and arrive on the upper floor", () => {
  const { riderAt, IN_TIME, RIDE, LANE_UP, LENGTH, TOP, SPEED, heightAt } = scene;
  const start = riderAt(IN_TIME + 0.01, 0);
  assert.equal(start.riding, true);
  assert.equal(start.z, LANE_UP);
  const mid = riderAt(IN_TIME + RIDE / 2, 0);
  assert.equal(mid.gait, 0);
  assert.ok(Math.abs(mid.x - (SPEED * RIDE) / 2) < 1e-9);
  assert.ok(Math.abs(mid.y - heightAt(mid.x)) < 1e-9);
  const off = riderAt(IN_TIME + RIDE + 0.5, 0);
  assert.equal(off.riding, false);
  assert.ok(off.x >= LENGTH && Math.abs(off.y - TOP) < 1e-9);
});
