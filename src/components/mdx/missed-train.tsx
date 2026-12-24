"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const DURATION = 22.4;
const DECK = 0.94;
const TRACK = -2.78;
const CAR = 13.8;
const GAP = 0.165;
const STOP = -4.4;
const STAIRS_X = -7.15;
const STAIR_START = 8.08;
const TREAD = 0.33;
const RISER = (DECK + 0.58) / 8;
const BENCH_X = 0.75;
const BENCH_Z = 3.82;
const LEAD = 1.6;
const ARRIVAL = 5;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = THREE.MathUtils.lerp;
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function storyAt(seconds: number) {
  const t = seconds % DURATION;
  const depart = Math.max(0, t - 5.57);
  const arriving = t + LEAD >= DURATION ? t + LEAD - DURATION : t + LEAD;
  const train = arriving < ARRIVAL
    ? mix(-80, STOP, 1 - (1 - arriving / ARRIVAL) ** 2)
    : STOP + 4.35 * depart ** 2;
  const doors = smooth((t - 3.45) / 0.55) * (1 - smooth((t - 4.85) / 0.5));
  const climb = clamp((t - 4.22) / 1.52);
  const rush = smooth((t - 5.64) / 1.38);
  const toBench = clamp((t - 8.55) / 1.94);
  const sit = smooth((t - 10.49) / 0.43) * (1 - smooth((t - 14.02) / 0.4));
  const away = clamp((t - 14.42) / 3.08);
  const descend = clamp((t - 17.5) / 1.42);
  const leave = clamp((t - 18.92) / 3.21);
  const enter = clamp((t - 2.1) / 2.12);
  const downstairs = STAIR_START + 0.14;
  const upstairs = STAIR_START - 8 * TREAD;
  const top = (z: number) => -0.58 + Math.min(8, Math.max(0, 1 + Math.floor((STAIR_START - z) / TREAD))) * RISER;
  let x = STAIRS_X;
  let z = downstairs;
  let y = -0.58;
  let direction = Math.PI / 2;
  let travel = 0;
  let moving = 0;

  if (t < 4.22) {
    x = mix(-23, STAIRS_X, enter);
    z += 0.72 * (1 - smooth((enter - 0.78) / 0.22));
    direction = mix(Math.PI / 2, Math.PI, smooth((enter - 0.8) / 0.2));
    travel = 15.85 * enter;
    moving = smooth(enter * 10);
  } else if (t < 5.64) {
    z = mix(downstairs, upstairs, climb);
    y = top(z);
    direction = Math.PI;
    travel = 15.85 + 3.7 * climb;
    moving = 0.83;
  } else if (t < 8.55) {
    z = mix(downstairs, upstairs, climb) - 3.07 * rush;
    y = top(z);
    x += 3.95 * rush;
    direction = mix(Math.PI, 2.24, smooth(rush * 3));
    travel = 19.55 + 5.4 * rush;
    moving = 0.89 * (1 - smooth((rush - 0.74) / 0.26));
  } else if (t < 14.42) {
    x = mix(-3.2, BENCH_X, toBench);
    z = mix(2.37, BENCH_Z + 0.33, smooth(toBench * 1.65)) - 0.33 * sit;
    y = DECK;
    const towardsBench = mix(2.24, 0.88, smooth(toBench * 6)) + 0.69 * smooth((toBench - 0.18) / 0.38);
    direction = mix(towardsBench, 0, smooth((toBench - 0.83) / 0.17));
    travel = 4.78 * toBench;
    moving = 0.48 * smooth(toBench * 8) * (1 - smooth((toBench - 0.88) / 0.12));
  } else if (t < 17.5) {
    x = mix(BENCH_X, STAIRS_X, away);
    z = mix(BENCH_Z + 0.33, upstairs, smooth(away));
    y = DECK;
    direction = -Math.PI / 2 * smooth(away * 9) * (1 - smooth((away - 0.81) / 0.19));
    travel = 8.02 * away;
    moving = 0.52 * smooth(away * 9);
  } else if (t < 18.92) {
    z = mix(upstairs, downstairs, descend);
    y = top(z);
    direction = mix(0, -Math.PI / 2, smooth((descend - 0.85) / 0.15));
    travel = 8.02 + 3.2 * descend;
    moving = 0.47;
  } else {
    x = mix(STAIRS_X, -23, leave);
    z += 0.72 * smooth(leave * 5);
    direction = -Math.PI / 2;
    travel = 11.22 + 15.85 * leave;
    moving = 0.52;
  }

  return {
    t, train, depart, doors, x, y, z, direction, moving, travel, sit,
    seated: t >= 10.92 && t < 14.02,
    visible: t >= 2.1 && t < 22.13,
    rider: Math.floor(seconds / DURATION) % 3,
  };
}

type Settings = {
  speed: number;
  zoom: number;
  pixel: number;
  glow: number;
  shadows: boolean;
};

const DEFAULTS: Settings = { speed: 1, zoom: 1, pixel: 1.65, glow: 1, shadows: true };

const MOMENTS = [
  ["Train arrives", 0],
  ["Doors open", 3.7],
  ["Missed it", 5.9],
  ["On the bench", 11.5],
] as const;

type Paint = (ctx: CanvasRenderingContext2D) => void;
type Material = THREE.Material;

function buildStation(host: HTMLDivElement, settings: Settings) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
  renderer.setClearColor(0x111a23, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = "width:100%;height:100%;display:block;image-rendering:pixelated";
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x17202b, 0.016);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const cameraTarget = new THREE.Vector3(-0.8, 0.85, 0.95);
  camera.position.copy(cameraTarget).add(new THREE.Vector3(-17, 15, 25));
  camera.lookAt(cameraTarget);

  scene.add(new THREE.HemisphereLight(0xbcc8ec, 0x4a4540, 1.35));
  const key = new THREE.DirectionalLight(0xffdcb4, 2.3);
  key.position.set(-9, 16, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.018;
  key.shadow.bias = -0.00015;
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 11, bottom: -13, near: 0.5, far: 38 });
  scene.add(key);

  const cube = new THREE.BoxGeometry();
  const quad = new THREE.PlaneGeometry();
  const cylinder = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  const materials = new Set<Material>();
  const textures = new Set<THREE.Texture>();
  const colors = new Map<number, Material>();
  const model = new THREE.Group();
  scene.add(model);

  function keep<T extends Material>(material: T) {
    materials.add(material);
    return material;
  }

  function lit(color: number) {
    let material = colors.get(color);
    if (!material) {
      material = keep(new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
      colors.set(color, material);
    }
    return material;
  }

  function glow(color: number) {
    return keep(new THREE.MeshBasicMaterial({ color }));
  }

  function mesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: number | Material, x: number, y: number, z: number, w: number, h: number, d: number, shadows = true) {
    const part = new THREE.Mesh(geometry, typeof material === "number" ? lit(material) : material);
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.castShadow = shadows;
    part.receiveShadow = shadows;
    parent.add(part);
    return part;
  }

  function box(parent: THREE.Object3D, material: number | Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    return mesh(parent, cube, material, x, y, z, w, h, d);
  }

  function bar(parent: THREE.Object3D, material: number, a: THREE.Vector3Tuple, b: THREE.Vector3Tuple, width: number) {
    const start = new THREE.Vector3(...a);
    const delta = new THREE.Vector3(...b).sub(start);
    const middle = start.addScaledVector(delta, 0.5);
    const rail = box(parent, material, middle.x, middle.y, middle.z, width, delta.length(), width);
    rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  }

  function paint(w: number, h: number, draw: Paint, repeatX = 1, repeatY = 1, mipmaps = false) {
    const surface = document.createElement("canvas");
    surface.width = w;
    surface.height = h;
    const ctx = surface.getContext("2d")!;
    draw(ctx);
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter;
    texture.generateMipmaps = mipmaps;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    textures.add(texture);
    return texture;
  }

  function floor(map: THREE.Texture, y: number, z: number, length: number, depth: number) {
    const material = keep(new THREE.MeshStandardMaterial({ map, roughness: 1 }));
    const surface = mesh(model, quad, material, 0, y, z, length, depth, 1, false);
    surface.rotation.x = -Math.PI / 2;
    surface.receiveShadow = true;
  }

  function face(parent: THREE.Object3D, material: Material, x: number, y: number, z: number, w: number, h: number) {
    const part = mesh(parent, quad, material, x, y, z, w, h, 1, false);
    part.receiveShadow = true;
    return part;
  }

  let seed = 43;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const ballast = paint(128, 128, (ctx) => {
    ctx.fillStyle = "#2a2a30";
    ctx.fillRect(0, 0, 128, 128);
    const rocks = ["#3c3b40", "#47443f", "#565048", "#312f33", "#5e5752", "#36353b"];
    for (let i = 0; i < 2350; i++) {
      const x = Math.floor(random() * 128);
      const y = Math.floor(random() * 128);
      const w = 1 + Math.floor(random() * 4);
      ctx.fillStyle = rocks[Math.floor(random() * rocks.length)];
      ctx.fillRect(x, y, w, 1 + Math.floor(random() * 3));
      ctx.fillStyle = "#25242a";
      ctx.fillRect(x + 1, y + 2, w, 1);
    }
  }, 13, 2);
  floor(ballast, -0.16, -2.7, 58, 6.5);

  const kota = paint(128, 128, (ctx) => {
    ctx.fillStyle = "#3d3b38";
    ctx.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const shade = 82 + Math.floor(random() * 18);
        const x = col * 32;
        const y = row * 32;
        ctx.fillStyle = `rgb(${shade + 6},${shade + 3},${shade - 3})`;
        ctx.fillRect(x + 1, y + 1, 31, 31);
        ctx.fillStyle = "rgba(220,214,196,.13)";
        ctx.fillRect(x + 1, y + 1, 31, 1);
        for (let i = 0; i < 22; i++) {
          ctx.fillStyle = i % 3 ? "rgba(40,38,34,.16)" : "rgba(220,214,200,.12)";
          ctx.fillRect(x + 2 + Math.floor(random() * 28), y + 2 + Math.floor(random() * 28), 1 + Math.floor(random() * 2), 1);
        }
      }
    }
  }, 14, 1.35);
  box(model, 0x3b3a3c, 0, (DECK - 0.58) / 2, 2.74, 58, DECK + 0.58, 5.42);
  floor(kota, DECK + 0.003, 2.74, 58, 5.42);
  floor(ballast, -0.58, 10.45, 58, 10);
  floor(kota, -0.574, 8.93, 58, 1.98);
  box(model, 0x55524e, 0, -0.567, 9.93, 58, 0.025, 0.09);
  box(model, 0x55524e, 0, -0.567, 7.93, 58, 0.025, 0.09);
  box(model, 0x6a6764, 0, DECK - 0.125, 0.035, 58, 0.25, 0.29);
  box(model, 0xd8d3c4, 0, DECK + 0.012, 0.03, 58, 0.03, 0.12);
  box(model, 0x55565c, 0, DECK - 0.18, 5.48, 58, 0.36, 0.08);

  const tactile = paint(32, 16, (ctx) => {
    ctx.fillStyle = "#c79a2f";
    ctx.fillRect(0, 0, 32, 16);
    ctx.fillStyle = "#9b7528";
    ctx.fillRect(0, 0, 1, 16);
    for (let y = 3; y < 16; y += 4) {
      for (let x = 3; x < 32; x += 4) {
        ctx.fillStyle = "#a67c2a";
        ctx.fillRect(x, y, 3, 3);
        ctx.fillStyle = "#e8bf45";
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, 65);
  floor(tactile, DECK + 0.009, 0.62, 58, 0.39);

  for (let x = -27; x < 28; x += 0.66) {
    box(model, 0x77746e, x, -0.095, TRACK, 0.22, 0.14, 2.5);
    for (const z of [TRACK - 0.9, TRACK + 0.9]) {
      box(model, 0x45423f, x, 0.004, z, 0.2, 0.05, 0.2);
    }
  }
  for (const z of [TRACK - 0.9, TRACK + 0.9]) {
    box(model, 0x4e4a4c, 0, 0.015, z, 58, 0.23, 0.064);
    box(model, 0x9ea1a6, 0, 0.124, z, 58, 0.055, 0.077);
  }
  floor(ballast, -0.163, -10, 58, 9.1);
  box(model, 0x40363a, 0, 0.38, -6.2, 58, 1.15, 0.5);
  box(model, 0x625a55, 0, 0.97, -6.2, 58, 0.12, 0.62);
  for (let x = -28; x <= 28; x += 2.25) {
    box(model, 0x4c4245, x, 0.37, -5.93, 0.18, 1.15, 0.04);
  }
  for (const x of [-16, 4, 24]) {
    box(model, 0x6c747c, x, 2.66, -5.45, 0.16, 5.65, 0.16);
    box(model, 0x7a828a, x, 5.05, -3.64, 0.095, 0.1, 3.85);
    bar(model, 0x5a636c, [x, 4.13, -5.42], [x, 5.04, -3.01], 0.048);
  }
  for (let x = -26; x < 24; x += 10) {
    for (const z of [TRACK - 0.28, TRACK + 0.28]) {
      bar(model, 0x3a434c, [x, 4.83, z], [x + 10, 4.83, z], 0.026);
    }
  }

  for (let i = 0; i < 8; i++) {
    const z = STAIR_START - (i + 0.5) * TREAD;
    const top = -0.58 + RISER * (i + 1);
    box(model, 0x6a6762, STAIRS_X, (top - 0.58) / 2, z, 2.04, top + 0.58, TREAD + 0.004);
    box(model, 0xc9a73c, STAIRS_X, top + 0.005, z + 0.114, 2.03, 0.011, 0.052);
  }
  const railing = 0x3e5a4c;
  for (const x of [STAIRS_X - 1.08, STAIRS_X + 1.08]) {
    bar(model, railing, [x, 0.47, 8.02], [x, 1.89, 5.37], 0.055);
    for (const [y, z] of [[0.04, 7.92], [0.59, 6.75], [1.42, 5.5]]) {
      box(model, railing, x, y, z, 0.048, 0.92, 0.048);
    }
  }
  for (const [x, length] of [[-18.69, 20.62], [11.49, 35.02]]) {
    for (const y of [DECK + 0.29, DECK + 0.83]) {
      box(model, railing, x, y, 5.35, length, 0.047, 0.048);
    }
    for (let dx = -length / 2; dx <= length / 2; dx += 1.25) {
      box(model, railing, x + dx, DECK + 0.41, 5.35, 0.055, 0.86, 0.05);
    }
  }

  const lampTube = glow(0xfff1d2);
  const softSpot = paint(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,226,170,.32)");
    gradient.addColorStop(0.42, "rgba(255,212,150,.15)");
    gradient.addColorStop(1, "rgba(255,190,120,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
  const poolMat = keep(new THREE.MeshBasicMaterial({
    map: softSpot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  for (const x of [-10.7, 0.7, 10.5]) {
    box(model, 0x4b4f52, x, DECK + 0.08, 2.88, 0.35, 0.16, 0.34);
    box(model, 0x5a5f63, x, DECK + 1.65, 2.88, 0.12, 3.3, 0.12);
    box(model, 0x7d8286, x + 0.18, DECK + 3.31, 2.77, 0.64, 0.065, 0.23);
    box(model, lampTube, x + 0.18, DECK + 3.267, 2.77, 0.51, 0.018, 0.155);
    const pool = mesh(model, quad, poolMat, x + 0.18, DECK + 0.016, 2.5, 5.4, 4.65, 1, false);
    pool.rotation.x = -Math.PI / 2;
  }

  for (const x of [BENCH_X - 0.85, BENCH_X + 0.85]) {
    box(model, 0x34413b, x, DECK + 0.23, BENCH_Z, 0.075, 0.46, 0.36);
  }
  box(model, 0x4d5a54, BENCH_X, DECK + 0.41, BENCH_Z, 2.1, 0.08, 0.12);
  for (const dx of [-0.72, 0, 0.72]) {
    box(model, 0x3d6b52, BENCH_X + dx, DECK + 0.49, BENCH_Z, 0.65, 0.078, 0.48);
    const back = box(model, 0x4a7b5f, BENCH_X + dx, DECK + 0.73, BENCH_Z - 0.25, 0.64, 0.43, 0.077);
    back.rotation.x = -0.13;
  }

  function sign(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, map: THREE.Texture) {
    return mesh(parent, quad, keep(new THREE.MeshBasicMaterial({ map })), x, y, z, w, h, 1, false);
  }

  const stationName = paint(320, 128, (ctx) => {
    ctx.fillStyle = "#141414";
    ctx.fillRect(0, 0, 320, 128);
    ctx.fillStyle = "#f2c11d";
    ctx.fillRect(6, 6, 308, 116);
    ctx.fillStyle = "#121212";
    ctx.textAlign = "center";
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("लखनऊ जंक्शन", 160, 44);
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("لکھنؤ جنکشن", 160, 78);
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("LUCKNOW JN.", 160, 112);
  }, 1, 1, true);
  for (const dx of [-1.3, 1.3]) {
    box(model, 0x1b1b1c, 4.2 + dx, DECK + 1.05, 1.59, 0.09, 2.1, 0.09);
    for (const y of [0.15, 0.45]) box(model, 0xe8e2d2, 4.2 + dx, DECK + y, 1.59, 0.095, 0.15, 0.095);
  }
  box(model, 0x1b1b1c, 4.2, DECK + 2.05, 1.59, 3.26, 1.34, 0.08);
  sign(model, 4.2, DECK + 2.05, 1.632, 3.2, 1.28, stationName);

  function indicator(hindi: boolean, gone: boolean) {
    return paint(384, 96, (ctx) => {
      ctx.fillStyle = "#101010";
      ctx.fillRect(0, 0, 384, 96);
      ctx.fillStyle = "#f2c11d";
      ctx.fillRect(0, 0, 84, 96);
      ctx.fillStyle = "#121212";
      ctx.font = "bold 13px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(hindi ? "प्लेटफॉर्म" : "PLATFORM", 42, 22);
      ctx.font = "bold 58px sans-serif";
      ctx.fillText("2", 42, 82);
      ctx.textAlign = "left";
      ctx.fillStyle = "#ff8a2a";
      ctx.font = hindi ? "bold 25px sans-serif" : "bold 22px ui-monospace, monospace";
      ctx.fillText(hindi ? "वंदे भारत एक्सप्रेस" : "VANDE BHARAT EXP", 98, 38);
      ctx.fillStyle = gone ? "#ff3d2e" : "#ffc12e";
      ctx.font = hindi ? "bold 23px sans-serif" : "bold 20px ui-monospace, monospace";
      const status = gone ? (hindi ? "रवाना हो चुकी" : "DEPARTED") : (hindi ? "प्रस्थान" : "DEPARTING");
      ctx.fillText(`23:40  ${status}`, 98, 76);
      ctx.fillStyle = "rgba(0,0,0,.42)";
      for (let x = 88; x < 384; x += 3) ctx.fillRect(x, 0, 1, 96);
      for (let y = 0; y < 96; y += 3) ctx.fillRect(88, y, 296, 1);
    }, 1, 1, true);
  }
  const boards = [[indicator(false, false), indicator(true, false)], [indicator(false, true), indicator(true, true)]];
  for (const x of [-4.49, -1.1]) box(model, 0x2a2b2e, x, DECK + 1.39, 1.03, 0.1, 2.78, 0.1);
  box(model, 0x232428, -2.8, DECK + 2.61, 1.03, 3.63, 0.9, 0.16);
  const departure = keep(new THREE.MeshBasicMaterial({ map: boards[0][0] }));
  mesh(model, quad, departure, -2.8, DECK + 2.61, 1.116, 3.51, 0.8, 1, false);

  for (const x of [6.35, 13.05]) {
    for (const z of [1.73, 4.45]) {
      box(model, 0xd6ccab, x, DECK + 1.51, z, 0.16, 3.02, 0.16);
      box(model, 0x7c2e28, x, DECK + 0.42, z, 0.2, 0.84, 0.2);
    }
    box(model, 0x6a2a25, x, DECK + 3.08, 3.11, 0.13, 0.16, 3.5);
  }
  for (let x = 5.8; x < 13.85; x += 0.19) {
    const roof = box(model, 0x5f6b66, x, DECK + 3.29, 3.1, 0.183, 0.079, 3.63);
    roof.rotation.x = -0.045;
    const rib = box(model, 0x76817b, x, DECK + 3.34, 3.1, 0.044, 0.027, 3.63);
    rib.rotation.x = -0.045;
  }
  box(model, 0x6a2a25, 9.77, DECK + 3.25, 4.95, 8.13, 0.17, 0.09);
  box(model, 0x6a2a25, 9.77, DECK + 3.2, 1.3, 8.13, 0.2, 0.09);
  box(model, lampTube, 11.6, DECK + 3.12, 3.1, 1.6, 0.033, 0.09);

  box(model, 0x1e1e1e, 10.1, DECK + 3.0, 1.45, 0.03, 0.3, 0.03);
  const clockRim = mesh(model, cylinder, 0x232323, 10.1, DECK + 2.6, 1.45, 0.52, 0.09, 0.52);
  clockRim.rotation.x = Math.PI / 2;
  const clockFace = mesh(model, cylinder, glow(0xf3eedf), 10.1, DECK + 2.6, 1.5, 0.44, 0.012, 0.44, false);
  clockFace.rotation.x = Math.PI / 2;
  const hourHand = box(model, 0x151515, 10.1, DECK + 2.64, 1.51, 0.022, 0.12, 0.01);
  hourHand.rotation.z = 0.35;
  hourHand.position.x -= 0.02;
  const minuteHand = box(model, 0x151515, 10.1, DECK + 2.6, 1.512, 0.018, 0.18, 0.01);
  minuteHand.rotation.z = -2.1;
  minuteHand.position.set(10.1 - 0.075, DECK + 2.555, 1.512);

  const fur = 0xc18a52;
  const cream = 0xe6c79c;
  const stray = new THREE.Group();
  stray.position.set(2.55, DECK, 4.35);
  stray.scale.setScalar(1.45);
  model.add(stray);
  const dog = box(stray, fur, 0, 0.13, 0, 0.6, 0.26, 0.3);
  box(stray, fur, -0.2, 0.12, 0.1, 0.3, 0.24, 0.24);
  box(stray, 0x8a5a30, -0.05, 0.262, -0.02, 0.32, 0.02, 0.2);
  for (const dz of [0.1, 0.2]) box(stray, cream, 0.36, 0.03, dz, 0.3, 0.06, 0.07);
  box(stray, cream, -0.12, 0.03, 0.26, 0.24, 0.06, 0.07);
  const dogTail = new THREE.Group();
  dogTail.position.set(-0.32, 0.06, 0.08);
  stray.add(dogTail);
  box(dogTail, fur, -0.12, 0, 0, 0.26, 0.07, 0.07);
  box(dogTail, cream, -0.28, 0, 0, 0.08, 0.07, 0.07);
  const dogHead = new THREE.Group();
  dogHead.position.set(0.3, 0.14, 0.04);
  stray.add(dogHead);
  box(dogHead, fur, 0.1, 0, 0, 0.23, 0.21, 0.24);
  box(dogHead, cream, 0.25, -0.035, 0, 0.13, 0.11, 0.13);
  box(dogHead, 0x1a1412, 0.32, 0, 0, 0.03, 0.05, 0.06);
  for (const dz of [-0.1, 0.1]) box(dogHead, 0x6d4322, 0.05, 0.14, dz, 0.08, 0.12, 0.06);
  const dogEyes = [-0.07, 0.07].map((dz) => box(dogHead, 0x1a1412, 0.217, 0.045, dz, 0.012, 0.035, 0.035));

  const faceCamera: THREE.Mesh[] = [];
  function halo(x: number, y: number, z: number, size: number, color = 0xffffff) {
    const material = keep(new THREE.MeshBasicMaterial({
      map: softSpot, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    }));
    const part = mesh(model, quad, material, x, y, z, size, size, 1, false);
    faceCamera.push(part);
    return material;
  }
  for (const x of [-10.7, 0.7]) halo(x + 0.18, DECK + 3.2, 2.9, 2.1);

  const CART_X = 5.0;
  const CART_Z = 3.95;
  box(model, 0x7a5a3a, CART_X, DECK + 0.34, CART_Z, 1.75, 0.08, 0.86);
  bar(model, 0x4b5257, [CART_X + 0.88, DECK + 0.36, CART_Z - 0.34], [CART_X + 1.22, DECK + 1.05, CART_Z - 0.34], 0.05);
  bar(model, 0x4b5257, [CART_X + 0.88, DECK + 0.36, CART_Z + 0.34], [CART_X + 1.22, DECK + 1.05, CART_Z + 0.34], 0.05);
  box(model, 0x4b5257, CART_X + 1.22, DECK + 1.05, CART_Z, 0.06, 0.06, 0.74);
  for (const dx of [-0.58, 0.58]) {
    for (const dz of [-0.4, 0.4]) {
      const wheel = mesh(model, cylinder, 0x202225, CART_X + dx, DECK + 0.16, CART_Z + dz, 0.32, 0.07, 0.32);
      wheel.rotation.x = Math.PI / 2;
    }
  }
  box(model, 0x8c2f2b, CART_X - 0.45, DECK + 0.62, CART_Z, 0.76, 0.46, 0.56);
  box(model, 0xd3b45e, CART_X - 0.45, DECK + 0.62, CART_Z + 0.285, 0.1, 0.12, 0.02);
  box(model, 0xb99a6b, CART_X + 0.38, DECK + 0.58, CART_Z - 0.12, 0.68, 0.38, 0.5);
  box(model, 0x8a7048, CART_X + 0.38, DECK + 0.58, CART_Z - 0.12, 0.07, 0.4, 0.52);
  box(model, 0x4f6f87, CART_X + 0.3, DECK + 0.89, CART_Z - 0.1, 0.5, 0.24, 0.42);
  const sack = box(model, 0xc8bb98, CART_X - 0.42, DECK + 0.97, CART_Z, 0.6, 0.26, 0.42);
  sack.rotation.y = 0.2;

  const signalLamps = [0, 1].map((index) => {
    const lamp = glow(0x201512);
    mesh(model, cylinder, lamp, -9.4, 4.02 - index * 0.38, -4.72, 0.24, 0.05, 0.24, false).rotation.x = Math.PI / 2;
    return lamp;
  });
  box(model, 0x6c747c, -9.4, 1.8, -4.95, 0.12, 4, 0.12);
  box(model, 0x141619, -9.4, 3.84, -4.86, 0.42, 0.96, 0.2);
  const signalHalo = halo(-9.4, 3.84, -4.5, 1.7);

  const dusk = keep(new THREE.MeshStandardMaterial({ color: 0x272c35, roughness: 1 }));
  const backdrop = mesh(model, quad, dusk, 0, -0.17, -29, 90, 30, 1, false);
  backdrop.rotation.x = -Math.PI / 2;
  const walls = [0x6f6a66, 0x7d6a5b, 0x5f6b72, 0x80746a, 0x6b5d63, 0x67705f];
  const facades = walls.map((wall) => {
    const lights: [number, number, string][] = [];
    const panes = ["#f4c878", "#ffdf9e", "#e8a85a", "#a9c7dc"];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        if (random() < 0.42) lights.push([col, row, panes[Math.floor(random() * panes.length)]]);
      }
    }
    const draw = (lit: boolean) => paint(64, 64, (ctx) => {
      ctx.fillStyle = lit ? "#000" : `#${wall.toString(16)}`;
      ctx.fillRect(0, 0, 64, 64);
      if (!lit) {
        ctx.fillStyle = "rgba(20,20,26,.28)";
        for (let row = 0; row < 3; row++) ctx.fillRect(0, row * 21 + 19, 64, 2);
        ctx.fillStyle = "#23262d";
        for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) ctx.fillRect(col * 16 + 4, row * 21 + 5, 8, 11);
      }
      for (const [col, row, color] of lit ? lights : []) {
        ctx.fillStyle = color;
        ctx.fillRect(col * 16 + 4, row * 21 + 5, 8, 11);
        ctx.fillStyle = "#1a120a";
        ctx.fillRect(col * 16 + 7, row * 21 + 5, 1, 11);
      }
    }, 1, 1, true);
    return keep(new THREE.MeshStandardMaterial({
      map: draw(false), emissiveMap: draw(true), emissive: 0xffffff, emissiveIntensity: 0.8, roughness: 1,
    }));
  });
  for (const [z, low, high] of [[-11, 2, 3.6], [-17, 3.4, 6], [-24, 5, 8]]) {
    for (let x = -34; x < 34;) {
      const w = 3.4 + random() * 2.6;
      const h = low + random() * (high - low);
      const pick = Math.floor(random() * walls.length);
      const depth = 4;
      box(model, walls[pick], x + w / 2, h / 2 - 0.16, z, w, h, depth);
      face(model, facades[pick], x + w / 2, h / 2 - 0.16, z + depth / 2 + 0.01, w, h);
      const side = face(model, facades[(pick + 2) % walls.length], x - 0.01, h / 2 - 0.16, z, depth, h);
      side.rotation.y = -Math.PI / 2;
      box(model, 0x4b4a4e, x + w / 2, h - 0.08, z + depth / 2, w + 0.06, 0.26, 0.1);
      box(model, 0x4b4a4e, x + 0.03, h - 0.08, z, 0.1, 0.26, depth);
      if (random() < 0.7) {
        const tankX = x + 0.8 + random() * (w - 1.6);
        mesh(model, cylinder, 0x17191d, tankX, h + 0.28, z + 0.6, 0.8, 0.7, 0.8);
        mesh(model, cylinder, 0x24272c, tankX, h + 0.67, z + 0.6, 0.4, 0.12, 0.4);
      }
      if (random() < 0.4) {
        box(model, 0x3a3d42, x + w - 0.6, h + 0.5, z, 0.05, 1.3, 0.05);
        box(model, 0x3a3d42, x + w - 0.6, h + 1.05, z, 0.6, 0.04, 0.04);
      }
      x += w + 0.15 + random() * 0.7;
    }
  }
  for (const [x, size] of [[-19, 1.1], [-13.2, 1.35], [-6.4, 1], [1.2, 1.25], [8, 1.1], [15, 1.3]]) {
    box(model, 0x3d3028, x, 0.7, -7.7, 0.22, 1.8, 0.22);
    for (const [dx, dy, dz, w] of [[0, 0, 0, 1.5], [-0.6, -0.25, 0.2, 1], [0.6, -0.15, 0.1, 1.1], [0.1, 0.6, -0.1, 1]]) {
      box(model, dy > 0.3 ? 0x35513c : 0x2b4433, x + dx * size, 2.1 + dy * size, -7.7 + dz * size, w * size, 0.8 * size, 0.95 * size);
    }
  }

  const asphalt = paint(64, 64, (ctx) => {
    ctx.fillStyle = "#2e3037";
    ctx.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = random() < 0.5 ? "#353840" : "#282a30";
      ctx.fillRect(Math.floor(random() * 64), Math.floor(random() * 64), 2, 1);
    }
  }, 24, 16);
  floor(asphalt, -0.57, 32, 80, 40);
  box(model, 0x77736c, 0, -0.52, 12.05, 80, 0.14, 0.2);
  for (let x = -30; x < 32; x += 2.6) box(model, 0xb9b39f, x, -0.565, 15.4, 1.3, 0.012, 0.11);

  const moths = Array.from({ length: 5 }, () => mesh(model, cube, glow(0xfff0c8), 0, 0, 0, 0.045, 0.045, 0.045, false));
  const newspaper = mesh(model, quad, keep(new THREE.MeshStandardMaterial({ color: 0xd8d2c2, side: THREE.DoubleSide, roughness: 1 })), 0, 0, 0, 0.42, 0.3, 1);

  const train = new THREE.Group();
  train.position.z = TRACK;
  scene.add(train);
  const PX = 32;
  const HALF = 1.42;
  const LOW = 0.74;
  const HIGH = 3.5;
  const SHOULDER = HIGH - 0.5;
  const DOOR_W = 0.8;
  const DOOR_AT = 0.55;
  const DOOR_LOW = 1.0;
  const DOOR_HIGH = 2.9;
  const NOSE = 3.2;
  const orange = 0xf0661c;
  const grey = 0x80817c;
  const charcoal = 0x2a2c30;
  const skirt = 0x4b4c4f;

  function livery(lights: boolean, label: string, logoAt: number | null) {
    const w = Math.round(CAR * PX);
    const h = Math.round((SHOULDER - LOW) * PX);
    return paint(w, h, (ctx) => {
      const X = (x: number) => Math.round(x * PX);
      const Y = (y: number) => Math.round((SHOULDER - y) * PX);
      const fill = (color: string, x0: number, y0: number, x1: number, y1: number) => {
        ctx.fillStyle = color;
        ctx.fillRect(X(x0), Y(y1), X(x1) - X(x0), Y(y0) - Y(y1));
      };
      ctx.fillStyle = lights ? "#000" : "#80817c";
      ctx.fillRect(0, 0, w, h);
      if (!lights) {
        fill("#4b4c4f", 0, LOW, CAR, 1.06);
        fill("#2a2c30", 0, 2.02, CAR, SHOULDER);
        fill("#f0661c", 0, 1.8, CAR, 2.02);
        fill("#6c6d69", 0, 1.06, CAR, 1.1);
        ctx.fillStyle = "#80817c";
        for (const [from, sign] of [[DOOR_AT + DOOR_W, 1], [CAR - DOOR_AT - DOOR_W, -1]] as const) {
          ctx.beginPath();
          ctx.moveTo(X(from), Y(2.02));
          ctx.lineTo(X(from + sign * 0.85), Y(2.02));
          ctx.lineTo(X(from + sign * 0.3), Y(SHOULDER));
          ctx.lineTo(X(from), Y(SHOULDER));
          ctx.fill();
        }
        const flagX = X(DOOR_AT + DOOR_W + 0.12);
        ctx.fillStyle = "#ff9933"; ctx.fillRect(flagX, Y(2.86), 6, 1);
        ctx.fillStyle = "#f4f4f4"; ctx.fillRect(flagX, Y(2.86) + 1, 6, 1);
        ctx.fillStyle = "#138808"; ctx.fillRect(flagX, Y(2.86) + 2, 6, 1);
        ctx.fillStyle = "#e9e6dd";
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.fillText(label, X(CAR - DOOR_AT - DOOR_W - 0.62), Y(2.7));
        if (logoAt !== null) {
          ctx.strokeStyle = "#f2f0ea";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(X(logoAt), Y(1.42), 9, Math.PI * 0.7, Math.PI * 1.6);
          ctx.stroke();
          ctx.fillStyle = "#f2f0ea";
          ctx.font = "bold 12px sans-serif";
          ctx.fillText("वंदे भारत", X(logoAt) - 2, Y(1.33));
        }
      }
      for (let x = 2.3; x + 1.08 <= CAR - 2.25; x += 1.22) {
        if (lights) {
          fill("#f6d79c", x, 2.18, x + 1.08, 2.9);
          fill("#d9b67a", x, 2.18, x + 1.08, 2.36);
          for (let seat = x + 0.08; seat < x + 1.0; seat += 0.34) fill("#4a3620", seat, 2.36, seat + 0.2, 2.56);
          if (Math.floor(x * 7) % 3 === 0) fill("#140d07", x + 0.45, 2.36, x + 0.62, 2.78);
        } else {
          fill("#15171b", x, 2.18, x + 1.08, 2.9);
          fill("#3d4148", x, 2.86, x + 1.08, 2.9);
          ctx.fillStyle = "rgba(160,190,220,.08)";
          ctx.fillRect(X(x + 0.1), Y(3.1), 4, Y(2.2) - Y(3.1));
        }
      }
      for (const from of [DOOR_AT, CAR - DOOR_AT - DOOR_W]) {
        if (lights) {
          fill("#e5c387", from, DOOR_LOW, from + DOOR_W, DOOR_HIGH);
          fill("#9c7c4c", from, DOOR_LOW, from + DOOR_W, DOOR_LOW + 0.12);
          fill("#6b5333", from + DOOR_W / 2 - 0.03, DOOR_LOW, from + DOOR_W / 2 + 0.03, DOOR_HIGH);
        } else {
          fill("#1a1b1d", from, DOOR_LOW, from + DOOR_W, DOOR_HIGH);
        }
      }
    }, 1, 1, true);
  }

  const glass = livery(true, "", null);
  const carMaterials = [["C1", 1.9], ["C2", null], ["C3", CAR - 2.6]].map(([label, logoAt]) =>
    keep(new THREE.MeshStandardMaterial({
      map: livery(false, label as string, logoAt as number | null),
      emissiveMap: glass,
      emissive: 0xffffff,
      roughness: 0.55,
      metalness: 0.1,
    })),
  );

  function doorPaint(lights: boolean) {
    const w = Math.round(DOOR_W * PX);
    const h = Math.round((DOOR_HIGH - DOOR_LOW) * PX);
    return paint(w, h, (ctx) => {
      ctx.fillStyle = lights ? "#000" : "#f0661c";
      ctx.fillRect(0, 0, w, h);
      if (lights) {
        ctx.fillStyle = "#f2cf90";
        ctx.fillRect(8, 6, w - 16, 28);
        return;
      }
      ctx.fillStyle = "#b44a12";
      ctx.strokeStyle = "#b44a12";
      ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
      ctx.fillStyle = "#16181b";
      ctx.fillRect(7, 5, w - 14, 30);
      ctx.fillStyle = "#cfd2d0";
      ctx.fillRect(7, 5, w - 14, 1);
      ctx.fillRect(7, 34, w - 14, 1);
      ctx.fillStyle = "#7e7f7b";
      ctx.fillRect(1, h - 7, w - 2, 6);
    }, 1, 1, true);
  }
  const doorMat = keep(new THREE.MeshStandardMaterial({
    map: doorPaint(false), emissiveMap: doorPaint(true), emissive: 0xffffff, roughness: 0.5,
  }));
  const spillMat = keep(new THREE.MeshBasicMaterial({
    map: softSpot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
  }));
  const doors: { part: THREE.Mesh; x: number; slide: number }[] = [];
  const spills: THREE.Mesh[] = [];

  for (let index = 0; index < 3; index++) {
    const x = index * (CAR + GAP);
    box(train, grey, x + CAR / 2, (LOW + SHOULDER) / 2, 0, CAR, SHOULDER - LOW, HALF * 2);
    face(train, carMaterials[index], x + CAR / 2, (LOW + SHOULDER) / 2, HALF + 0.002, CAR, SHOULDER - LOW);
    for (const dx of [3.1, CAR - 3.1]) box(train, 0x67696c, x + dx, HIGH + 0.08, 0, 1.7, 0.16, 1.3);
    box(train, skirt, x + CAR / 2, 0.6, 0, CAR - 4.6, 0.32, HALF * 2 - 0.1);
    box(train, 0x2c2e31, x + CAR / 2, 0.42, 0, CAR - 5.6, 0.22, 1.8);
    for (const dx of [2.2, CAR - 2.2]) {
      box(train, 0x26282b, x + dx, 0.44, 0, 2.2, 0.26, 1.9);
      for (const offset of [-0.6, 0.6]) {
        const axle = mesh(train, cylinder, 0x3a3e43, x + dx + offset, 0.46, 0, 0.62, 2.0, 0.62);
        axle.rotation.x = Math.PI / 2;
        const cap = mesh(train, cylinder, 0x6a7177, x + dx + offset, 0.46, 1.01, 0.22, 0.07, 0.22);
        cap.rotation.x = Math.PI / 2;
      }
    }
    if (index > 0) box(train, 0x1f2124, x - GAP / 2, 2.0, 0, GAP + 0.06, 2.3, 1.6);

    for (const [from, slide] of [[DOOR_AT, 1], [CAR - DOOR_AT - DOOR_W, -1]] as const) {
      const door = mesh(train, cube, doorMat, x + from + DOOR_W / 2, (DOOR_LOW + DOOR_HIGH) / 2, HALF + 0.018, DOOR_W, DOOR_HIGH - DOOR_LOW, 0.03);
      door.receiveShadow = true;
      doors.push({ part: door, x: door.position.x, slide });
      box(train, 0x8d8f8c, x + from + DOOR_W / 2, 0.86, HALF + 0.1, DOOR_W - 0.1, 0.05, 0.22);
      const spill = mesh(train, quad, spillMat, x + from + DOOR_W / 2, DECK + 0.018, 3.35, 2.2, 1.9, 1, false);
      spill.rotation.x = -Math.PI / 2;
      spills.push(spill);
    }
  }

  const panX = CAR + GAP + CAR / 2;
  for (const z of [-0.4, 0.4]) {
    box(train, 0x2b2b2b, panX - 0.55, HIGH + 0.3, z, 0.14, 0.18, 0.14);
    bar(train, 0x3a3c3f, [panX - 0.55, HIGH + 0.36, z], [panX + 0.2, 4.28, z * 0.6], 0.04);
    bar(train, 0x3a3c3f, [panX + 0.2, 4.28, z * 0.6], [panX - 0.2, 4.76, 0], 0.035);
  }
  box(train, 0x6d6f72, panX - 0.2, 4.79, 0, 0.07, 0.035, 1.3);

  const SEG_U = 32;
  const SEG_S = 40;
  const noseShape = (u: number) => {
    const close = clamp((u - 0.78) / 0.22);
    const slope = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, u / 0.85));
    const top = mix(HIGH - (HIGH - 1.62) * slope, 1.18, close ** 2);
    const bottom = 0.62 + 0.56 * clamp((u - 0.7) / 0.3) ** 2;
    const half = HALF * (1 - 0.18 * u * u) * Math.sqrt(Math.max(0, 1 - close * close));
    const round = Math.max(0, Math.min(0.5, half * 0.9, (top - bottom) * 0.45));
    return { top, bottom, half, round };
  };
  function section(s: number, { top, bottom, half, round }: ReturnType<typeof noseShape>): [number, number] {
    if (s <= 0.3) return [half, bottom + (s / 0.3) * (top - round - bottom)];
    if (s <= 0.4) {
      const a = ((s - 0.3) / 0.1) * Math.PI / 2;
      return [half - round + round * Math.cos(a), top - round + round * Math.sin(a)];
    }
    if (s <= 0.6) return [(half - round) * (1 - 2 * (s - 0.4) / 0.2), top];
    if (s <= 0.7) {
      const a = ((s - 0.6) / 0.1) * Math.PI / 2;
      return [-(half - round) - round * Math.sin(a), top - round + round * Math.cos(a)];
    }
    return [-half, top - round - ((s - 0.7) / 0.3) * (top - round - bottom)];
  }
  const noseGeometry = new THREE.BufferGeometry();
  {
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= SEG_U; i++) {
      const u = i / SEG_U;
      const shape = noseShape(u);
      for (let j = 0; j <= SEG_S; j++) {
        const s = j / SEG_S;
        const [z, y] = section(s, shape);
        position.push(-u * NOSE, y, z);
        uv.push(u, s);
        if (i < SEG_U && j < SEG_S) {
          const a = i * (SEG_S + 1) + j;
          const b = a + SEG_S + 1;
          index.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    noseGeometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    noseGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    noseGeometry.setIndex(index);
    noseGeometry.computeVertexNormals();
  }

  function noseLivery(lamps: boolean) {
    const size = 128;
    return paint(size, size, (ctx) => {
      const image = ctx.createImageData(size, size);
      const rgb = (hex: number, at: number) => {
        image.data[at] = hex >> 16;
        image.data[at + 1] = (hex >> 8) & 255;
        image.data[at + 2] = hex & 255;
        image.data[at + 3] = 255;
      };
      for (let py = 0; py < size; py++) {
        const s = 1 - (py + 0.5) / size;
        for (let px = 0; px < size; px++) {
          const u = (px + 0.5) / size;
          const shape = noseShape(u);
          const [, y] = section(s, shape);
          const roof = s > 0.4 && s < 0.6;
          const shoulder = !roof && s > 0.3 && s < 0.7;
          const across = Math.abs((s - 0.5) / 0.1);
          let color: number;
          if (lamps) {
            color = !roof && !shoulder && u > 0.86 && u < 0.94 && y > 1.06 && y < 1.2 ? 0xff3a2c : 0x000000;
          } else if (shape.top < 1.95 && (roof || shoulder)) {
            color = orange;
          } else if (roof) {
            if (u < 0.17) color = 0x9a9b97;
            else if (across > 0.78) color = orange;
            else color = (px + py) % 23 === 0 ? 0x2a3442 : 0x10141a;
          } else if (shoulder) {
            color = orange;
          } else if (y < 1.02) {
            color = u > 0.55 ? 0x8a8b86 : skirt;
          } else if (y < 1.8) {
            const swoosh = y > 1.18 && y < 1.68 && u < 0.72 - (y - 1.18) * 0.35;
            color = swoosh ? grey : orange;
            if (u > 0.86 && u < 0.94 && y > 1.06 && y < 1.2) color = 0x5a1a14;
          } else if (y < 2.02) {
            color = orange;
          } else {
            const cabWindow = u > 0.1 && u < 0.3 && y > 2.2 && y < 3.0;
            color = cabWindow ? 0x14181e : charcoal;
          }
          rgb(color, (py * size + px) * 4);
        }
      }
      ctx.putImageData(image, 0, 0);
    }, 1, 1, true);
  }
  const noseMat = keep(new THREE.MeshStandardMaterial({
    map: noseLivery(false), emissiveMap: noseLivery(true), emissive: 0xffffff,
    roughness: 0.42, metalness: 0.12, side: THREE.DoubleSide,
  }));
  const roofGeometry = new THREE.BufferGeometry();
  {
    const shape = noseShape(0);
    const steps = 24;
    const ring = Array.from({ length: steps + 1 }, (_, j) => 0.3 + (0.4 * j) / steps);
    const position: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (const x of [0, CAR]) {
      for (const s of ring) {
        const [z, y] = section(s, shape);
        position.push(x, y, z);
        uv.push(0.01, s);
      }
    }
    for (let j = 0; j < steps; j++) index.push(j, j + 1, j + steps + 1, j + steps + 1, j + 1, j + steps + 2);
    for (const x of [0, CAR]) {
      const centre = position.length / 3;
      position.push(x, SHOULDER, 0);
      uv.push(0.01, 0.5);
      for (const s of ring) {
        const [z, y] = section(s, shape);
        position.push(x, y, z);
        uv.push(0.01, 0.5);
      }
      for (let j = 0; j < steps; j++) index.push(centre, centre + 1 + j, centre + 2 + j);
    }
    roofGeometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    roofGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    roofGeometry.setIndex(index);
    roofGeometry.computeVertexNormals();
  }
  for (let index = 0; index < 3; index++) {
    const roof = new THREE.Mesh(roofGeometry, noseMat);
    roof.position.x = index * (CAR + GAP);
    roof.castShadow = roof.receiveShadow = true;
    train.add(roof);
  }
  for (const [x, turn] of [[0, 0], [3 * CAR + 2 * GAP, Math.PI]]) {
    const nose = new THREE.Mesh(noseGeometry, noseMat);
    nose.position.x = x;
    nose.rotation.y = turn;
    nose.castShadow = nose.receiveShadow = true;
    train.add(nose);
  }

  const windowLight = new THREE.PointLight(0xffdca6, 9, 3.95, 2);
  windowLight.position.set(3.2, 2.2, 2.7);
  train.add(windowLight);
  const windowLight2 = windowLight.clone();
  windowLight2.position.x = 9.8;
  train.add(windowLight2);

  const rider = new THREE.Group();
  scene.add(rider);
  const hips = new THREE.Group();
  rider.add(hips);
  const torso = new THREE.Group();
  hips.add(torso);
  const shirt = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const cuff = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const bag = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const hat = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const pants = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const skin = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const hair = 0x1b1512;
  const looks = [
    { shirt: 0x7f9cc6, cuff: 0x6884ad, bag: 0x2a2d33, hat: hair, pants: 0x3a3f4a, skin: 0x9a6a4b },
    { shirt: 0xd4853a, cuff: 0xbb7230, bag: 0x8a5a3a, hat: hair, pants: 0xe4dece, skin: 0x86593b },
    { shirt: 0x8e3b46, cuff: 0x79313b, bag: 0x3f566b, hat: 0xe9e4d6, pants: 0x2f3d52, skin: 0xa77555 },
  ];
  box(torso, shirt, 0, 0.26, 0, 0.43, 0.51, 0.27);
  box(torso, cuff, 0, 0.47, 0.142, 0.12, 0.08, 0.023);
  box(torso, cuff, 0, 0.05, 0, 0.42, 0.08, 0.29);
  box(torso, bag, 0, 0.23, -0.195, 0.34, 0.35, 0.19);
  box(torso, bag, 0, 0.10, -0.295, 0.24, 0.13, 0.038);
  for (const x of [-0.15, 0.15]) box(torso, bag, x, 0.29, 0.151, 0.045, 0.37, 0.022);
  const head = new THREE.Group();
  head.position.y = 0.55;
  torso.add(head);
  box(head, skin, 0, 0.094, 0.008, 0.255, 0.245, 0.237);
  box(head, hair, 0, 0.173, -0.024, 0.268, 0.13, 0.231);
  box(head, hat, 0, 0.214, -0.009, 0.276, 0.103, 0.249);
  box(head, hat, 0, 0.166, 0.128, 0.264, 0.046, 0.125);
  for (const x of [-0.062, 0.062]) box(head, 0x2a1c18, x, 0.103, 0.131, 0.018, 0.024, 0.011);

  function pivot(parent: THREE.Object3D, x: number, y: number) {
    const joint = new THREE.Group();
    joint.position.set(x, y, 0);
    parent.add(joint);
    return joint;
  }

  const limbs = [-1, 1].map((side) => {
    const thigh = pivot(hips, side * 0.113, 0);
    box(thigh, pants, 0, -0.19, 0, 0.177, 0.39, 0.185);
    const shin = pivot(thigh, 0, -0.39);
    box(shin, pants, 0, -0.178, 0, 0.147, 0.355, 0.148);
    const shoe = pivot(shin, 0, -0.361);
    box(shoe, 0xd0d2c6, 0, 0, 0.072, 0.161, 0.084, 0.265);
    box(shoe, 0x515b63, 0, -0.047, 0.071, 0.165, 0.025, 0.276);
    const arm = pivot(torso, side * 0.25, 0.437);
    box(arm, shirt, 0, -0.139, 0, 0.115, 0.28, 0.13);
    const forearm = pivot(arm, 0, -0.275);
    box(forearm, cuff, 0, -0.096, 0, 0.106, 0.2, 0.12);
    box(forearm, skin, 0, -0.222, 0, 0.096, 0.088, 0.106);
    return { side, thigh, shin, shoe, arm, forearm };
  });
  const phone = new THREE.Group();
  phone.position.set(-0.08, -0.27, 0.07);
  limbs[1].forearm.add(phone);
  box(phone, 0x15171b, 0, 0, 0, 0.09, 0.17, 0.025);
  box(phone, glow(0xbfe3ff), 0, 0, 0.016, 0.075, 0.145, 0.008);

  function batch(parent: THREE.Group) {
    const groups = new Map<string, THREE.Mesh[]>();
    for (const part of parent.children) {
      if (!(part instanceof THREE.Mesh) || (part.geometry !== cube && part.geometry !== cylinder)) continue;
      if (moths.includes(part) || doors.some((door) => door.part === part)) continue;
      const material = part.material as Material;
      const id = `${part.geometry.id}:${material.id}`;
      const parts = groups.get(id) ?? [];
      parts.push(part);
      groups.set(id, parts);
    }
    for (const parts of groups.values()) {
      if (parts.length < 3) continue;
      const instances = new THREE.InstancedMesh(parts[0].geometry, parts[0].material, parts.length);
      parts.forEach((part, index) => {
        part.updateMatrix();
        instances.setMatrixAt(index, part.matrix);
      });
      instances.castShadow = instances.receiveShadow = true;
      parent.remove(...parts);
      parent.add(instances);
    }
  }
  for (const part of faceCamera) part.quaternion.copy(camera.quaternion);
  batch(model);
  batch(train);

  let currentTime = 0;
  let lastRider = -1;
  let applied = { zoom: 0, pixel: 0, glow: -1 };
  function applySettings() {
    if (settings.zoom !== applied.zoom || settings.pixel !== applied.pixel) {
      applied = { ...applied, zoom: settings.zoom, pixel: settings.pixel };
      resize(false);
    }
    if (settings.glow !== applied.glow) {
      applied.glow = settings.glow;
      for (const material of [...carMaterials, doorMat]) material.emissiveIntensity = settings.glow;
      windowLight.intensity = windowLight2.intensity = 9 * settings.glow;
    }
    key.castShadow = settings.shadows;
  }

  let lastBoard: THREE.Texture | null = null;
  function render(seconds: number) {
    currentTime = seconds;
    applySettings();
    const shot = storyAt(seconds);
    const { t, sit, moving } = shot;
    train.position.x = shot.train;
    train.visible = shot.train < 40;

    const board = boards[shot.depart > 1.7 ? 1 : 0][Math.floor(seconds / 2.6) % 2];
    if (board !== lastBoard) departure.map = lastBoard = board;

    const pop = smooth(shot.doors * 3);
    const slide = smooth((shot.doors - 0.25) / 0.75);
    for (const door of doors) {
      door.part.position.x = door.x + door.slide * DOOR_W * 0.98 * slide;
      door.part.position.z = HALF + 0.018 + 0.07 * pop;
    }
    spillMat.opacity = slide;
    for (const spill of spills) spill.visible = slide > 0;

    const awake = smooth((t - 5.7) / 0.35) * (1 - smooth((t - 9.6) / 0.8));
    const wag = smooth((t - 9.9) / 0.4) * (1 - smooth((t - 14.6) / 0.6));
    dog.scale.y = 0.26 * (1 + 0.07 * Math.sin(seconds * 2.1));
    dogHead.position.y = 0.12 + 0.17 * awake + 0.07 * wag;
    for (const eye of dogEyes) eye.scale.y = awake + wag > 0.3 ? 0.035 : 0.01;
    dogHead.rotation.z = 0.24 * awake;
    dogHead.rotation.y = 0.5 * awake;
    dogTail.rotation.y = 0.7 + 0.5 * Math.sin(seconds * 13) * wag;

    const go = t > 5.1 && t < 9.4;
    signalLamps[0].color.setHex(go ? 0x2a1512 : 0xff3c2a);
    signalLamps[1].color.setHex(go ? 0x4dff9a : 0x10241a);
    signalHalo.color.setHex(go ? 0x38c878 : 0xe0402c);

    moths.forEach((moth, index) => {
      const a = seconds * (1.9 + index * 0.37) + index * 2.1;
      moth.position.set(0.88 + Math.cos(a) * 0.34, DECK + 3.06 + Math.sin(a * 1.7) * 0.18, 2.77 + Math.sin(a) * 0.3);
    });

    const gust = clamp((t - 6.1) / 2.9);
    newspaper.position.set(
      mix(-5.6, 3.1, 1 - (1 - gust) ** 2),
      DECK + 0.02 + Math.abs(Math.sin(gust * Math.PI * 2.5)) * 0.75 * (1 - gust),
      mix(1.35, 2.5, gust),
    );
    const settled = 1 - Math.sin(gust * Math.PI);
    newspaper.rotation.set(-Math.PI / 2 + (1 - settled) * Math.sin(gust * 17) * 1.1, (1 - settled) * Math.sin(gust * 11) * 0.8, 0.3 + gust * 5);

    if (shot.rider !== lastRider) {
      const look = looks[shot.rider];
      shirt.color.setHex(look.shirt);
      cuff.color.setHex(look.cuff);
      bag.color.setHex(look.bag);
      hat.color.setHex(look.hat);
      pants.color.setHex(look.pants);
      skin.color.setHex(look.skin);
      lastRider = shot.rider;
    }
    const phase = shot.travel * 6.9;
    rider.visible = shot.visible;
    rider.position.set(shot.x, shot.y, shot.z);
    rider.rotation.y = shot.direction;
    hips.position.y = mix(0.81 + Math.abs(Math.sin(phase)) * 0.052 * moving, 0.55, sit);
    torso.rotation.x = mix(0.22 * moving, 0.11, sit);
    head.rotation.y = 0.94 * smooth((t - 6.78) / 0.45) * (1 - smooth((t - 8.27) / 0.42));
    if (shot.seated) torso.rotation.x += Math.sin(t * 3) * 0.014;
    const wave = smooth((t - 5.7) / 0.25) * (1 - smooth((t - 6.8) / 0.3));
    const pant = smooth((t - 7.35) / 0.35) * (1 - smooth((t - 8.3) / 0.3));
    const scroll = smooth((t - 11.3) / 0.4) * (1 - smooth((t - 13.45) / 0.35));
    torso.rotation.x = mix(torso.rotation.x, 0.74 + Math.sin(t * 9) * 0.05, pant);
    hips.position.y -= 0.045 * pant;
    head.rotation.x = 0.36 * scroll - 0.5 * pant;
    phone.visible = scroll > 0.02;
    for (const { side, thigh, shin, shoe, arm, forearm } of limbs) {
      const swing = Math.sin(phase) * side * moving;
      thigh.rotation.x = mix(0.65 * swing, -1.25, sit);
      shin.rotation.x = mix(Math.max(0, -0.78 * swing), 1.31, sit);
      shoe.rotation.x = -thigh.rotation.x - shin.rotation.x;
      arm.rotation.x = mix(-0.78 * swing, -0.13, sit);
      forearm.rotation.x = mix(-0.32 - 0.76 * moving, -0.55, sit);
      thigh.rotation.x -= 0.24 * pant;
      shin.rotation.x += 0.42 * pant;
      shoe.rotation.x -= 0.18 * pant;
      arm.rotation.x = mix(arm.rotation.x, -0.98, pant);
      forearm.rotation.x = mix(forearm.rotation.x, -0.16, pant);
      if (side === 1) {
        arm.rotation.x = mix(mix(arm.rotation.x, -2.7 + Math.sin(t * 15) * 0.3, wave), -0.62, scroll);
        forearm.rotation.x = mix(mix(forearm.rotation.x, -0.2, wave), -1.3, scroll);
      }
    }
    renderer.render(scene, camera);
  }

  function resize(draw = true) {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const aspect = w / h;
    const view = Math.max(15.2, 11.5 / aspect) / settings.zoom;
    const pixel = settings.pixel * (w >= 700 ? 1 : 0.73);
    renderer.setSize(Math.round(w / pixel), Math.round(h / pixel), false);
    camera.left = -view * aspect / 2;
    camera.right = view * aspect / 2;
    camera.top = view / 2;
    camera.bottom = -view / 2;
    camera.updateProjectionMatrix();
    if (draw) render(currentTime);
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(host);
  resize();

  return {
    render,
    dispose() {
      observer.disconnect();
      materials.forEach((material) => material.dispose());
      textures.forEach((texture) => texture.dispose());
      cube.dispose();
      quad.dispose();
      cylinder.dispose();
      noseGeometry.dispose();
      roofGeometry.dispose();
      scene.traverse((part) => {
        if (part instanceof THREE.InstancedMesh) part.dispose();
      });
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function MissedTrain({ thumbnail = false }: { thumbnail?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const paneHost = useRef<HTMLDivElement>(null);
  const toggle = useRef<(() => void) | null>(null);
  const settings = useRef<Settings>({ ...DEFAULTS });
  const jump = useRef<((seconds: number) => void) | null>(null);
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    let dispose = () => {};
    let cancelled = false;
    import("tweakpane").then(({ Pane }) => {
      if (cancelled || !paneHost.current) return;
      const s = settings.current;
      const pane = new Pane({ container: paneHost.current, title: "Missed train", expanded: false });
      const story = pane.addFolder({ title: "Story" });
      story.addBinding(s, "speed", { label: "Speed", min: 0.25, max: 2, step: 0.05 });
      for (const [title, seconds] of MOMENTS) {
        story.addButton({ title }).on("click", () => jump.current?.(seconds));
      }
      const scene = pane.addFolder({ title: "Scene" });
      scene.addBinding(s, "glow", { label: "Window glow", min: 0, max: 2, step: 0.05 });
      scene.addBinding(s, "shadows", { label: "Shadows" });
      const view = pane.addFolder({ title: "View" });
      view.addBinding(s, "zoom", { label: "Zoom", min: 0.7, max: 1.8, step: 0.05 });
      view.addBinding(s, "pixel", { label: "Pixel size", min: 1, max: 4, step: 0.05 });
      pane.addButton({ title: "Reset" }).on("click", () => {
        Object.assign(s, DEFAULTS);
        pane.refresh();
        redraw.current?.();
      });
      pane.on("change", () => redraw.current?.());
      dispose = () => pane.dispose();
    });
    return () => {
      cancelled = true;
      dispose();
    };
  }, []);
  const [status, setStatus] = useState<"playing" | "paused" | "unavailable">("playing");

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let station: ReturnType<typeof buildStation>;
    try {
      station = buildStation(element, settings.current);
    } catch {
      const unavailable = requestAnimationFrame(() => setStatus("unavailable"));
      return () => cancelAnimationFrame(unavailable);
    }
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = motion.matches;
    let visible = false;
    let time = paused ? 4.85 : 0;
    let last = 0;
    let frame = 0;
    function tick(now: number) {
      if (last) time += (now - last) / 1000 * settings.current.speed;
      last = now;
      station.render(time);
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && !paused) frame = requestAnimationFrame(tick);
    }
    function setPaused(value: boolean) {
      paused = value;
      setStatus(paused ? "paused" : "playing");
      sync();
    }
    function onMotionChange() {
      setPaused(motion.matches);
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      setStatus(paused ? "paused" : "playing");
      sync();
    });
    observer.observe(element);
    motion.addEventListener("change", onMotionChange);
    toggle.current = () => setPaused(!paused);
    station.render(time);
    jump.current = (seconds) => {
      time = seconds;
      station.render(time);
    };
    redraw.current = () => station.render(time);

    return () => {
      observer.disconnect();
      motion.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
      toggle.current = null;
      jump.current = null;
      redraw.current = null;
      station.dispose();
    };
  }, []);

  return (
    <div className={`${thumbnail ? "pointer-events-none mx-auto aspect-video max-w-md rounded-xl" : "craft-fill not-prose min-h-[30rem]"} relative isolate w-full overflow-hidden bg-[#182532]`}>
      <div
        ref={host}
        role="img"
        aria-label="Lucknow Junction at night, in isometric pixel art. A Vande Bharat train stops, its doors slide open and shut again as a runner climbs the stairs, and it pulls away. The runner waits on the bench beside a sleeping dog, then leaves as the next train rolls in."
        className="absolute inset-0"
      />
      {!thumbnail && <div ref={paneHost} data-og-hide className="absolute top-3 right-3 z-10 w-64" />}
      {status === "unavailable" ? (
        <div className="absolute inset-0 grid place-items-center text-sm text-stone-200">
          This scene needs WebGL.
        </div>
      ) : !thumbnail && (
        <button
          type="button"
          data-og-hide
          onClick={() => toggle.current?.()}
          className="absolute right-4 bottom-4 min-h-11 rounded-sm border border-[#bec6bd]/45 bg-[#19232f]/95 px-3.5 font-mono text-xs text-[#f0dfbd] hover:bg-[#2b3947] sm:right-6 sm:bottom-6"
        >
          {status === "playing" ? "Pause scene" : "Play scene"}
        </button>
      )}
    </div>
  );
}
