"use client";

import { useEffect, useRef } from "react";

/**
 * Live "digital topography": contour lines of a slowly shifting terrain, drawn on a canvas behind
 * the app. The terrain is 3D simplex noise (x, y, time); contours come from marching squares.
 * Runs at ~30 fps, pauses in hidden tabs, and draws a single still frame for reduced-motion users.
 */

const CELL = 14; // px between samples: lower = smoother lines, more work
const SCALE = 0.0022; // terrain zoom
const SPEED = 0.00005; // how fast the terrain morphs
const LEVELS = 12; // contour lines between the lowest and highest elevation
const FRAME_MS = 33;

export function TopoBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const noise = makeNoise3D(7);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let cols = 0;
    let rows = 0;
    let field = new Float32Array(0);
    let raf = 0;
    let last = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas!.width = w * dpr;
      canvas!.height = h * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / CELL) + 1;
      rows = Math.ceil(h / CELL) + 1;
      field = new Float32Array(cols * rows);
    }

    function draw(t: number) {
      const z = t * SPEED;
      // Two octaves of noise give terrain with both broad hills and small detail.
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = i * CELL * SCALE;
          const y = j * CELL * SCALE;
          field[j * cols + i] = noise(x, y, z) * 0.75 + noise(x * 2.3, y * 2.3, z * 1.6) * 0.25;
        }
      }

      ctx!.clearRect(0, 0, w, h);
      ctx!.lineWidth = 1;
      for (let k = 1; k < LEVELS; k++) {
        const level = -0.85 + (1.7 * k) / LEVELS;
        const index = k % 4 === 0; // every 4th line is an "index contour", drawn brighter
        ctx!.strokeStyle = index ? "rgba(103, 232, 249, 0.22)" : k % 2 ? "rgba(34, 211, 238, 0.09)" : "rgba(167, 139, 250, 0.08)";
        ctx!.beginPath();
        contour(level);
        ctx!.stroke();
      }
    }

    // Marching squares: for each grid cell, connect the points where the edges cross `level`.
    function contour(level: number) {
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = field[j * cols + i];
          const b = field[j * cols + i + 1];
          const c = field[(j + 1) * cols + i + 1];
          const d = field[(j + 1) * cols + i];
          const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
          if (code === 0 || code === 15) continue;
          const x = i * CELL;
          const y = j * CELL;
          const top: [number, number] = [x + CELL * lerp(a, b, level), y];
          const right: [number, number] = [x + CELL, y + CELL * lerp(b, c, level)];
          const bottom: [number, number] = [x + CELL * lerp(d, c, level), y + CELL];
          const left: [number, number] = [x, y + CELL * lerp(a, d, level)];
          switch (code) {
            case 1: case 14: seg(left, bottom); break;
            case 2: case 13: seg(bottom, right); break;
            case 3: case 12: seg(left, right); break;
            case 4: case 11: seg(top, right); break;
            case 5: seg(left, top); seg(bottom, right); break;
            case 6: case 9: seg(top, bottom); break;
            case 7: case 8: seg(left, top); break;
            case 10: seg(left, bottom); seg(top, right); break;
          }
        }
      }
    }

    function seg(p: [number, number], q: [number, number]) {
      ctx!.moveTo(p[0], p[1]);
      ctx!.lineTo(q[0], q[1]);
    }

    function loop(t: number) {
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_MS) return;
      last = t;
      draw(t);
    }

    resize();
    const onResize = () => {
      resize();
      draw(performance.now());
    };
    window.addEventListener("resize", onResize);
    if (reduce) draw(0);
    else raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-20 h-full w-full print:hidden"
      style={{ maskImage: "radial-gradient(ellipse 90% 75% at 50% 20%, black 35%, transparent 100%)" }}
    />
  );
}

function lerp(from: number, to: number, level: number) {
  const t = (level - from) / (to - from);
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

/** Compact 3D simplex noise (after Stefan Gustavson's public-domain version). Returns roughly -1..1. */
function makeNoise3D(seed: number) {
  const grad = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
  ];
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const F3 = 1 / 3;
  const G3 = 1 / 6;
  return (x: number, y: number, z: number) => {
    const sk = (x + y + z) * F3;
    const i = Math.floor(x + sk);
    const j = Math.floor(y + sk);
    const k = Math.floor(z + sk);
    const t = (i + j + k) * G3;
    const x0 = x - (i - t);
    const y0 = y - (j - t);
    const z0 = z - (k - t);
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 1, 0];
      else if (x0 >= z0) [i1, j1, k1, i2, j2, k2] = [1, 0, 0, 1, 0, 1];
      else [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 1, 0, 1];
    } else {
      if (y0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 0, 1, 0, 1, 1];
      else if (x0 < z0) [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 0, 1, 1];
      else [i1, j1, k1, i2, j2, k2] = [0, 1, 0, 1, 1, 0];
    }
    const corners = [
      [x0, y0, z0, 0, 0, 0],
      [x0 - i1 + G3, y0 - j1 + G3, z0 - k1 + G3, i1, j1, k1],
      [x0 - i2 + 2 * G3, y0 - j2 + 2 * G3, z0 - k2 + 2 * G3, i2, j2, k2],
      [x0 - 1 + 3 * G3, y0 - 1 + 3 * G3, z0 - 1 + 3 * G3, 1, 1, 1],
    ];
    const ii = i & 255;
    const jj = j & 255;
    const kk = k & 255;
    let n = 0;
    for (const [cx, cy, cz, di, dj, dk] of corners) {
      let tt = 0.6 - cx * cx - cy * cy - cz * cz;
      if (tt < 0) continue;
      const g = grad[perm[ii + di + perm[jj + dj + perm[kk + dk]]] % 12];
      tt *= tt;
      n += tt * tt * (g[0] * cx + g[1] * cy + g[2] * cz);
    }
    return 32 * n;
  };
}
