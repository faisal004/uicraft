"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as THREE from "three";

const DURATION = 22.4;
const DECK = 0.94;
const TRACK = -2.78;
const CAR = 13.8;
const STAIRS_X = -7.15;
const STAIR_START = 8.08;
const TREAD = 0.33;
const RISER = (DECK + 0.58) / 8;
const BENCH_X = 0.75;
const BENCH_Z = 3.82;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = THREE.MathUtils.lerp;
const smooth = (value: number) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function storyAt(seconds: number) {
  const t = seconds % DURATION;
  const depart = Math.max(0, t - 5.57);
  const train = mix(-64, -9.35, 1 - (1 - clamp(t / 3.4)) ** 2) + 4.35 * depart ** 2;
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
    // Finish the last tread as the car starts to roll.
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
    t, train, depart, x, y, z, direction, moving, travel, sit,
    seated: t >= 10.92 && t < 14.02,
    visible: t >= 2.1 && t < 22.13,
    rider: Math.floor(seconds / DURATION) % 3,
  };
}

type Paint = (ctx: CanvasRenderingContext2D) => void;
type Material = THREE.Material;

function buildStation(host: HTMLDivElement) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
  renderer.setClearColor(0x111a23, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = "width:100%;height:100%;display:block;image-rendering:pixelated";
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x17232e, 0.016);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const cameraTarget = new THREE.Vector3(-1.9, 0.85, 0.95);
  camera.position.copy(cameraTarget).add(new THREE.Vector3(-17, 15, 25));
  camera.lookAt(cameraTarget);

  scene.add(new THREE.HemisphereLight(0xb4c8f2, 0x414555, 1.35));
  const key = new THREE.DirectionalLight(0xffdfbd, 2.3);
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

  function paint(w: number, h: number, draw: Paint, repeatX = 1, repeatY = 1) {
    const surface = document.createElement("canvas");
    surface.width = w;
    surface.height = h;
    const ctx = surface.getContext("2d")!;
    draw(ctx);
    const texture = new THREE.CanvasTexture(surface);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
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

  let seed = 43;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const ballast = paint(128, 128, (ctx) => {
    ctx.fillStyle = "#282934";
    ctx.fillRect(0, 0, 128, 128);
    const rocks = ["#3a3c46", "#45444a", "#54515a", "#302f36", "#5c5758", "#33343f"];
    for (let i = 0; i < 2350; i++) {
      const x = Math.floor(random() * 128);
      const y = Math.floor(random() * 128);
      const w = 1 + Math.floor(random() * 4);
      ctx.fillStyle = rocks[Math.floor(random() * rocks.length)];
      ctx.fillRect(x, y, w, 1 + Math.floor(random() * 3));
      ctx.fillStyle = "#24242e";
      ctx.fillRect(x + 1, y + 2, w, 1);
    }
  }, 13, 2);
  floor(ballast, -0.16, -2.7, 58, 6.5);

  const concrete = paint(128, 128, (ctx) => {
    ctx.fillStyle = "#414850";
    ctx.fillRect(0, 0, 128, 128);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 8; col++) {
        const shade = 78 + Math.floor(random() * 25);
        const x = col * 16 + (row % 2) * 8;
        const y = row * 16;
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
        ctx.fillRect(x + 1, y + 1, 15, 15);
        ctx.fillStyle = "rgba(210,217,224,.19)";
        ctx.fillRect(x + 1, y + 1, 15, 1);
        for (let i = 0; i < 10; i++) {
          ctx.fillStyle = i % 3 ? "rgba(30,31,37,.17)" : "rgba(210,211,225,.15)";
          ctx.fillRect(x + 1 + Math.floor(random() * 14), y + 2 + Math.floor(random() * 13), 2, 1);
        }
      }
    }
  }, 14, 1.4);
  box(model, 0x363d48, 0, (DECK - 0.58) / 2, 2.74, 58, DECK + 0.58, 5.42);
  floor(concrete, DECK + 0.003, 2.74, 58, 5.42);
  floor(ballast, -0.58, 10.45, 58, 10);
  floor(concrete, -0.574, 8.93, 58, 1.98);
  box(model, 0x535d66, 0, -0.567, 9.93, 58, 0.025, 0.09);
  box(model, 0x535d66, 0, -0.567, 7.93, 58, 0.025, 0.09);
  box(model, 0x656670, 0, DECK - 0.125, 0.035, 58, 0.25, 0.29);
  box(model, 0x8c847c, 0, DECK + 0.015, 0.022, 58, 0.03, 0.043);
  box(model, 0x535968, 0, DECK - 0.18, 5.48, 58, 0.36, 0.08);

  const tactile = paint(32, 16, (ctx) => {
    ctx.fillStyle = "#c39939";
    ctx.fillRect(0, 0, 32, 16);
    ctx.fillStyle = "#98752d";
    ctx.fillRect(0, 0, 1, 16);
    for (let y = 3; y < 16; y += 4) {
      for (let x = 3; x < 32; x += 4) {
        ctx.fillStyle = "#a67c30";
        ctx.fillRect(x, y, 3, 3);
        ctx.fillStyle = "#e6bf52";
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }, 65);
  floor(tactile, DECK + 0.009, 0.59, 58, 0.39);
  box(model, 0x626c70, 0, DECK + 0.008, 4.78, 58, 0.013, 0.045);

  for (let x = -27; x < 28; x += 0.72) {
    box(model, 0x655854, x, -0.095, TRACK, 0.24, 0.15, 2.32);
    for (const z of [TRACK - 0.83, TRACK + 0.83]) {
      box(model, 0x534b4b, x, 0.004, z, 0.22, 0.055, 0.23);
    }
  }
  for (const z of [TRACK - 0.83, TRACK + 0.83]) {
    box(model, 0x504b51, 0, 0.015, z, 58, 0.23, 0.064);
    box(model, 0x9a9ea8, 0, 0.124, z, 58, 0.055, 0.077);
  }
  floor(ballast, -0.163, -10, 58, 9.1);
  box(model, 0x33404c, 0, 0.38, -6.2, 58, 1.15, 0.5);
  box(model, 0x4c5964, 0, 0.97, -6.2, 58, 0.12, 0.65);
  for (let x = -28; x <= 28; x += 2.25) {
    box(model, 0x424d59, x, 0.37, -5.93, 0.05, 1.15, 0.035);
  }
  for (const x of [-16, 4, 24]) {
    box(model, 0x53616e, x, 2.66, -5.45, 0.14, 5.65, 0.15);
    box(model, 0x6b727a, x, 5.05, -3.64, 0.095, 0.1, 3.85);
    bar(model, 0x46525e, [x, 4.13, -5.42], [x, 5.04, -3.01], 0.048);
  }
  for (let x = -26; x < 24; x += 10) {
    for (const z of [TRACK - 0.28, TRACK + 0.28]) {
      bar(model, 0x36434f, [x, 4.83, z], [x + 10, 4.83, z], 0.026);
    }
  }

  for (let i = 0; i < 8; i++) {
    const z = STAIR_START - (i + 0.5) * TREAD;
    const top = -0.58 + RISER * (i + 1);
    box(model, 0x656870, STAIRS_X, (top - 0.58) / 2, z, 2.04, top + 0.58, TREAD + 0.004);
    box(model, 0xa4a299, STAIRS_X, top + 0.005, z + 0.114, 2.03, 0.011, 0.052);
  }
  for (const x of [STAIRS_X - 1.08, STAIRS_X + 1.08]) {
    bar(model, 0x858e98, [x, 0.47, 8.02], [x, 1.89, 5.37], 0.055);
    for (const [y, z] of [[0.04, 7.92], [0.59, 6.75], [1.42, 5.5]]) {
      box(model, 0x627180, x, y, z, 0.048, 0.92, 0.048);
    }
  }
  for (const [x, length] of [[-18.69, 20.62], [11.49, 35.02]]) {
    for (const y of [DECK + 0.29, DECK + 0.83]) {
      box(model, 0x75818b, x, y, 5.35, length, 0.047, 0.048);
    }
    for (let dx = -length / 2; dx <= length / 2; dx += 1.25) {
      box(model, 0x566571, x + dx, DECK + 0.41, 5.35, 0.055, 0.86, 0.05);
    }
  }

  const lampTube = glow(0xffedc1);
  const poolTexture = paint(64, 64, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,224,167,.32)");
    gradient.addColorStop(0.42, "rgba(255,211,151,.15)");
    gradient.addColorStop(1, "rgba(255,191,124,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
  const poolMat = keep(new THREE.MeshBasicMaterial({
    map: poolTexture, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  for (const x of [-10.7, 0.7, 10.5]) {
    box(model, 0x586674, x, DECK + 0.08, 2.88, 0.35, 0.16, 0.34);
    box(model, 0x5d727e, x, DECK + 1.65, 2.88, 0.12, 3.3, 0.12);
    box(model, 0x7c8a91, x + 0.18, DECK + 3.31, 2.77, 0.64, 0.065, 0.23);
    box(model, lampTube, x + 0.18, DECK + 3.267, 2.77, 0.51, 0.018, 0.155);
    const pool = mesh(model, quad, poolMat, x + 0.18, DECK + 0.016, 2.5, 5.4, 4.65, 1, false);
    pool.rotation.x = -Math.PI / 2;
  }

  for (const x of [BENCH_X - 0.85, BENCH_X + 0.85]) {
    box(model, 0x485b67, x, DECK + 0.23, BENCH_Z, 0.075, 0.46, 0.36);
  }
  box(model, 0x657585, BENCH_X, DECK + 0.41, BENCH_Z, 2.1, 0.08, 0.12);
  for (const dx of [-0.72, 0, 0.72]) {
    box(model, 0x326d81, BENCH_X + dx, DECK + 0.49, BENCH_Z, 0.65, 0.078, 0.48);
    const back = box(model, 0x40859b, BENCH_X + dx, DECK + 0.73, BENCH_Z - 0.25, 0.64, 0.43, 0.077);
    back.rotation.x = -0.13;
  }

  function signFace(parent: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, map: THREE.Texture) {
    mesh(parent, quad, keep(new THREE.MeshBasicMaterial({ map })), x, y, z, w, h, 1, false);
  }

  const stationName = paint(320, 112, (ctx) => {
    ctx.fillStyle = "#d5ddd8";
    ctx.fillRect(0, 0, 320, 112);
    ctx.fillStyle = "#578346";
    ctx.fillRect(0, 77, 320, 35);
    ctx.fillStyle = "#26363e";
    ctx.font = "bold 39px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("夜見台", 160, 46);
    ctx.font = "18px sans-serif";
    ctx.fillText("Y o m i d a i", 160, 68);
    ctx.fillStyle = "#e6eee0";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("‹                            ›", 160, 100);
  });
  box(model, 0x526675, 4.2, DECK + 1.03, 1.59, 0.1, 2.06, 0.1);
  box(model, 0x566570, 4.2, DECK + 1.87, 1.59, 2.37, 0.88, 0.095);
  signFace(model, 4.2, DECK + 1.87, 1.642, 2.24, 0.78, stationName);

  function timetable(ended: boolean) {
    return paint(384, 94, (ctx) => {
      ctx.fillStyle = "#23272c";
      ctx.fillRect(0, 0, 384, 94);
      ctx.fillStyle = "#64834b";
      ctx.fillRect(0, 0, 88, 94);
      ctx.fillStyle = "#edf3da";
      ctx.font = "bold 60px sans-serif";
      ctx.fillText("2", 27, 67);
      ctx.fillStyle = "#f5c56e";
      ctx.font = "29px sans-serif";
      ctx.fillText(ended ? "運行終了" : "最終電車", 105, 44);
      ctx.font = "17px ui-monospace, monospace";
      ctx.fillText(ended ? "SERVICE ENDED" : "LAST TRAIN   23:58", 107, 74);
    });
  }
  for (const x of [-4.49, -1.1]) box(model, 0x5f6c78, x, DECK + 1.39, 1.03, 0.1, 2.78, 0.1);
  box(model, 0x4c5968, -2.8, DECK + 2.61, 1.03, 3.63, 0.9, 0.16);
  const departure = keep(new THREE.MeshBasicMaterial({ map: timetable(false) }));
  const ended = timetable(true);
  const open = departure.map;
  mesh(model, quad, departure, -2.8, DECK + 2.61, 1.116, 3.51, 0.80, 1, false);

  for (const x of [6.35, 13.05]) {
    for (const z of [1.73, 4.45]) {
      box(model, 0x667780, x, DECK + 1.51, z, 0.14, 3.02, 0.14);
      box(model, 0x909799, x, DECK + 0.14, z, 0.28, 0.28, 0.27);
    }
    box(model, 0x596872, x, DECK + 3.08, 3.11, 0.13, 0.16, 3.5);
  }
  for (let x = 5.8; x < 13.85; x += 0.19) {
    const roof = box(model, 0x576773, x, DECK + 3.29, 3.1, 0.183, 0.079, 3.63);
    roof.rotation.x = -0.045;
    const rib = box(model, 0x697681, x, DECK + 3.34, 3.1, 0.044, 0.027, 3.63);
    rib.rotation.x = -0.045;
  }
  box(model, 0x334a5b, 9.77, DECK + 3.25, 4.95, 8.13, 0.17, 0.09);
  box(model, lampTube, 8.5, DECK + 3.16, 3.65, 1.95, 0.033, 0.09);
  const shelterLight = new THREE.PointLight(0xffe0b7, 16, 5.7, 2);
  shelterLight.position.set(8.5, DECK + 2.82, 3.65);
  scene.add(shelterLight);

  const machineX = 7;
  const machineZ = 4.1;
  box(model, 0xb6bdba, machineX, DECK + 0.96, machineZ, 1.05, 1.92, 0.63);
  box(model, 0x376e81, machineX, DECK + 0.39, machineZ + 0.323, 0.93, 0.62, 0.03);
  box(model, 0x292e38, machineX - 0.14, DECK + 0.29, machineZ + 0.35, 0.54, 0.19, 0.04);
  const cans = [0xcc764b, 0x97b78b, 0xe4ae54, 0xb46d71, 0x81a2aa, 0xe4d1b2];
  for (let row = 0; row < 3; row++) {
    const y = DECK + 0.91 + row * 0.28;
    box(model, lampTube, machineX, y, machineZ + 0.319, 0.88, 0.24, 0.012);
    for (let col = 0; col < 6; col++) {
      const x = machineX - 0.36 + col * 0.14;
      box(model, cans[(row * 3 + col) % 6], x, y + 0.018, machineZ + 0.337, 0.075, 0.13, 0.02);
      box(model, 0xe1e9db, x, y + 0.05, machineZ + 0.351, 0.077, 0.032, 0.009);
      box(model, 0x58635d, x, y - 0.076, machineZ + 0.347, 0.054, 0.023, 0.012);
    }
  }

  const train = new THREE.Group();
  train.position.z = TRACK;
  scene.add(train);
  const silver = 0x9da7ac;
  const duskSilver = 0x717d8a;
  const lime = 0x8faf46;
  const dark = 0x29343d;
  const glass = 0x253540;
  const warmWindow = glow(0xffd5a4);
  const windowShade = glow(0xb28569);
  const tail = glow(0xff493c);
  const headlamp = glow(0xfff4d3);
  const arrivalDisplay = paint(192, 40, (ctx) => {
    ctx.fillStyle = "#192223";
    ctx.fillRect(0, 0, 192, 40);
    ctx.fillStyle = "#a8dc77";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("山手線", 96, 30);
  });

  for (let index = 0; index < 3; index++) {
    const x = index * (CAR + 0.165);
    box(train, silver, x + CAR / 2, 2.12, 0, CAR, 2.78, 2.61);
    box(train, dark, x + CAR / 2, 0.64, 0, CAR - 0.6, 0.35, 2.16);
    box(train, duskSilver, x + CAR / 2, 0.85, 0, CAR - 0.18, 0.25, 2.68);
    box(train, 0xadb5b5, x + CAR / 2, 3.54, 0, CAR - 0.12, 0.18, 2.38);
    box(train, 0x8a969d, x + CAR / 2, 3.66, 0, CAR - 0.36, 0.095, 1.99);
    for (const dx of [4.13, 9.4]) {
      box(train, 0x68757f, x + dx, 3.78, 0, 1.57, 0.17, 1.36);
      for (let vent = -0.59; vent < 0.65; vent += 0.13) {
        box(train, 0x4e5a65, x + dx + vent, 3.878, 0, 0.033, 0.022, 1.05);
      }
    }

    for (const dx of [2, CAR - 2]) {
      box(train, dark, x + dx, 0.42, 0, 1.42, 0.27, 1.7);
      for (const offset of [-0.54, 0.54]) {
        const axle = mesh(train, cylinder, 0x3d454d, x + dx + offset, 0.48, 0, 0.63, 1.85, 0.63);
        axle.rotation.x = Math.PI / 2;
        const cap = mesh(train, cylinder, 0x647178, x + dx + offset, 0.48, 0.94, 0.23, 0.07, 0.23);
        cap.rotation.x = Math.PI / 2;
      }
    }

    for (const z of [-1, 1]) {
      const side = (color: number | Material, dx: number, y: number, w: number, h: number, layer = 0) =>
        box(train, color, x + dx, y, z * (1.313 + layer), w, h, 0.017);
      side(0x657483, CAR / 2, 2.95, CAR - 0.12, 0.045);
      side(0xb7c1c2, CAR / 2, 1.17, CAR - 0.12, 0.044);
      side(0x8b9aa2, CAR / 2, 1.04, CAR - 0.12, 0.029);
      for (const dx of [1.54, 4.99, 8.45, 11.89]) {
        side(0x414e58, dx, 1.92, 1.48, 1.92, 0.011);
        side(lime, dx, 1.94, 1.39, 1.85, 0.022);
        side(0xa7c16b, dx, 2.79, 1.39, 0.10, 0.029);
        side(0x536044, dx, 1.92, 0.032, 1.84, 0.035);
        for (const door of [-0.33, 0.33]) {
          side(glass, dx + door, 2.35, 0.48, 0.67, 0.032);
          side(warmWindow, dx + door, 2.35, 0.38, 0.53, 0.045);
          side(windowShade, dx + door, 2.14, 0.38, 0.12, 0.057);
          side(0x48544e, dx + door / 3, 1.71, 0.055, 0.17, 0.048);
        }
      }
      for (const dx of [3.28, 6.73, 10.17, 13.17]) {
        const w = dx > 13 ? 0.46 : 1.48;
        side(glass, dx, 2.34, w, 0.82, 0.012);
        side(warmWindow, dx, 2.34, w - 0.13, 0.68, 0.025);
        side(windowShade, dx, 2.08, w - 0.13, 0.17, 0.037);
        side(0x6f665f, dx, 2.34, 0.035, 0.68, 0.045);
        side(0xffedd1, dx, 2.63, w - 0.19, 0.046, 0.046);
      }
    }
    if (index > 0) {
      box(train, 0x29333b, x - 0.085, 1.71, 0, 0.21, 1.82, 1.43);
    }
  }

  for (const front of [false, true]) {
    const cab = new THREE.Group();
    cab.position.x = front ? CAR * 3 + 0.33 : 0;
    cab.rotation.y = front ? Math.PI : 0;
    train.add(cab);
    box(cab, lime, -0.052, 2.13, 0, 0.14, 2.67, 2.61);
    box(cab, dark, -0.133, 2.46, 0, 0.052, 1.84, 2.31);
    box(cab, 0x405359, -0.164, 2.59, 0, 0.024, 0.92, 2.05);
    box(cab, 0x6b7e85, -0.178, 2.93, 0, 0.013, 0.11, 1.96);
    box(cab, 0x687682, -0.1, 0.81, 0, 0.2, 0.27, 2.46);
    box(cab, dark, -0.22, 0.63, 0, 0.32, 0.15, 0.32);
    for (const z of [-0.92, 0.92]) {
      box(cab, 0x1d2730, -0.168, 1.57, z, 0.05, 0.19, 0.32);
      box(cab, front ? headlamp : tail, -0.2, 1.57, z, 0.016, 0.072, 0.22);
    }
    const cabLabel = mesh(cab, quad, keep(new THREE.MeshBasicMaterial({ map: arrivalDisplay })), -0.192, 3.175, 0, 1.25, 0.235, 1, false);
    cabLabel.rotation.y = -Math.PI / 2;
  }

  const windowLight = new THREE.PointLight(0xffcda4, 9, 3.95, 2);
  windowLight.position.set(1.53, 2.05, 2.7);
  train.add(windowLight);
  const windowLight2 = windowLight.clone();
  windowLight2.position.x = 8.44;
  train.add(windowLight2);

  const rider = new THREE.Group();
  scene.add(rider);
  const hips = new THREE.Group();
  rider.add(hips);
  const torso = new THREE.Group();
  hips.add(torso);
  const jacket = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const cuff = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const bag = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const hat = keep(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
  const looks = [
    { coat: 0xb98253, cuff: 0x9a6947, bag: 0x456f6b, hat: 0xc6a778 },
    { coat: 0x667e9a, cuff: 0x4f678a, bag: 0x875248, hat: 0x8e8c92 },
    { coat: 0xa4675f, cuff: 0x90574f, bag: 0x545e68, hat: 0xb49a7e },
  ];
  const pants = 0x374f64;
  const skin = 0xd6a582;
  box(torso, jacket, 0, 0.26, 0, 0.43, 0.51, 0.27);
  box(torso, 0xdee0d0, 0, 0.35, 0.142, 0.12, 0.3, 0.023);
  box(torso, cuff, 0, 0.05, 0, 0.42, 0.08, 0.29);
  box(torso, bag, 0, 0.23, -0.195, 0.34, 0.35, 0.19);
  box(torso, bag, 0, 0.10, -0.295, 0.24, 0.13, 0.038);
  for (const x of [-0.15, 0.15]) box(torso, bag, x, 0.29, 0.151, 0.045, 0.37, 0.022);
  const head = new THREE.Group();
  head.position.y = 0.55;
  torso.add(head);
  box(head, skin, 0, 0.094, 0.008, 0.255, 0.245, 0.237);
  box(head, 0x302923, 0, 0.173, -0.024, 0.268, 0.13, 0.231);
  box(head, hat, 0, 0.214, -0.009, 0.276, 0.103, 0.249);
  box(head, hat, 0, 0.166, 0.128, 0.264, 0.046, 0.125);
  for (const x of [-0.062, 0.062]) box(head, 0x493534, x, 0.103, 0.131, 0.018, 0.024, 0.011);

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
    box(arm, jacket, 0, -0.139, 0, 0.115, 0.28, 0.13);
    const forearm = pivot(arm, 0, -0.275);
    box(forearm, cuff, 0, -0.096, 0, 0.106, 0.2, 0.12);
    box(forearm, skin, 0, -0.222, 0, 0.096, 0.088, 0.106);
    return { side, thigh, shin, shoe, arm, forearm };
  });

  // The platform geometry is static. Batch opaque boxes of the same material into one draw.
  function batch(parent: THREE.Group) {
    const groups = new Map<Material, THREE.Mesh[]>();
    for (const part of parent.children) {
      if (!(part instanceof THREE.Mesh) || part.geometry !== cube) continue;
      const material = part.material as Material;
      const parts = groups.get(material) ?? [];
      parts.push(part);
      groups.set(material, parts);
    }
    for (const [material, parts] of groups) {
      if (parts.length < 3) continue;
      const instances = new THREE.InstancedMesh(cube, material, parts.length);
      parts.forEach((part, index) => {
        part.updateMatrix();
        instances.setMatrixAt(index, part.matrix);
      });
      instances.castShadow = instances.receiveShadow = true;
      parent.remove(...parts);
      parent.add(instances);
    }
  }
  batch(model);
  batch(train);

  let currentTime = 0;
  let lastRider = -1;
  function render(seconds: number) {
    currentTime = seconds;
    const shot = storyAt(seconds);
    const { t, sit, moving } = shot;
    train.position.x = shot.train;
    train.visible = shot.train < 34;
    departure.map = shot.depart > 1.7 ? ended : open;

    if (shot.rider !== lastRider) {
      const look = looks[shot.rider];
      jacket.color.setHex(look.coat);
      cuff.color.setHex(look.cuff);
      bag.color.setHex(look.bag);
      hat.color.setHex(look.hat);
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
    for (const { side, thigh, shin, shoe, arm, forearm } of limbs) {
      const swing = Math.sin(phase) * side * moving;
      thigh.rotation.x = mix(0.65 * swing, -1.25, sit);
      shin.rotation.x = mix(Math.max(0, -0.78 * swing), 1.31, sit);
      shoe.rotation.x = -thigh.rotation.x - shin.rotation.x;
      arm.rotation.x = mix(-0.78 * swing, -0.13, sit);
      forearm.rotation.x = mix(-0.32 - 0.76 * moving, -0.55, sit);
    }
    renderer.render(scene, camera);
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    const aspect = w / h;
    const view = Math.max(13.4, 18.5 / aspect);
    const pixel = w >= 700 ? 1.65 : 1.2;
    renderer.setSize(Math.round(w / pixel), Math.round(h / pixel), false);
    camera.left = -view * aspect / 2;
    camera.right = view * aspect / 2;
    camera.top = view / 2;
    camera.bottom = -view / 2;
    camera.updateProjectionMatrix();
    render(currentTime);
  }
  const observer = new ResizeObserver(resize);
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
      scene.traverse((part) => {
        if (part instanceof THREE.InstancedMesh) part.dispose();
      });
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function MissedTrain() {
  const host = useRef<HTMLDivElement>(null);
  const toggle = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<"playing" | "paused" | "unavailable">("playing");

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let station: ReturnType<typeof buildStation>;
    try {
      station = buildStation(element);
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
      if (last) time += (now - last) / 1000;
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

    return () => {
      observer.disconnect();
      motion.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
      toggle.current = null;
      station.dispose();
    };
  }, []);

  return (
    <div className="craft-fill relative isolate w-full min-h-[min(30rem,75svh)] overflow-hidden bg-[#182532]">
      <div
        ref={host}
        role="img"
        aria-label="An isometric Japanese station at night. A runner climbs the stairs just as a train pulls away. He waits on the bench and leaves. Another train and runner arrive."
        className="absolute inset-0"
      />
      {status === "unavailable" ? (
        <div className="absolute inset-0 grid place-items-center text-sm text-stone-200">
          This scene needs WebGL.
        </div>
      ) : (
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

export function MissedTrainThumbnail() {
  return (
    <Image
      src="/og/missed-train.png"
      alt=""
      width={1200}
      height={630}
      unoptimized
      className="h-full w-full object-cover [image-rendering:pixelated]"
    />
  );
}
