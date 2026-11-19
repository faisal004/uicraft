import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as THREE from "three";
import ts from "typescript";

const source = readFileSync(new URL("./missed-train.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(`${source}\nexport { storyAt, DURATION, DECK };`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
});
const scene = {};
const require = createRequire(import.meta.url);
runInNewContext(outputText, { exports: scene, require: (name) => name === "three" ? THREE : require(name) });

test("each train arrives, narrowly misses a runner, and leaves room for the next loop", () => {
  const { storyAt, DURATION, DECK } = scene;
  assert.ok(storyAt(1).train > storyAt(0).train);
  assert.equal(storyAt(3.4).train, storyAt(5.5).train);
  assert.equal(storyAt(3.4).visible, true);
  assert.ok(storyAt(4.8).y < DECK);
  assert.ok(storyAt(5.74).train > storyAt(5.5).train);
  assert.ok(Math.abs(storyAt(5.74).y - DECK) < 1e-8);
  assert.equal(storyAt(3.2).doors, 0);
  assert.equal(storyAt(4.3).doors, 1);
  assert.equal(storyAt(5.4).doors, 0);
  assert.ok(storyAt(DURATION - 0.5).train < storyAt(0).train);
  assert.equal(storyAt(12).seated, true);
  assert.equal(storyAt(14.5).seated, false);
  assert.equal(storyAt(DURATION - 0.1).visible, false);
  assert.equal(storyAt(DURATION).train, storyAt(0).train);
  assert.notEqual(storyAt(DURATION + 3).rider, storyAt(3).rider);
});
