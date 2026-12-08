// FX Rush custom effect (PixelFX contract): crisp wind-cut speed lines, pressure arc and heel dust
// when the hero dashes out of a telegraphed boss zone or lunges into a strike.

import { Particles, P, Rng, fit, ease, clamp } from "pixelfx";

export const meta = {
  name: "Hero dash",
  desc: "Wind-cut streaks, a quick air-break arc and heel dust kicking back behind a swift evade or lunge.",
  tags: ["dash", "wind", "dust", "fxrush"],
  size: [84, 52],
  origin: [56, 44],
  duration: 0.34,
  loop: false,
  fps: 30,
  options: {
    palette: ["#0a1430", "#1a3a6a", "#3a8cc8", "#7cc8ff", "#d8f4ff", "#ffffff"],
    dust: ["#1a1420", "#3a2e42", "#685872", "#9e8ea8"],
    seed: 1,
  },
};

export function create(o) {
  const C = fit(o.palette, 6);
  const D = fit(o.dust, 4);
  const R = new Rng(o.seed ?? 1);
  const ps = new Particles({ rng: R, ground: () => 0 });

  for (let i = 0; i < 6; i++) {
    ps.spawn(
      P.DUST,
      R.range(-6, 4),
      R.range(-4, -1),
      -R.range(24, 72),
      -R.range(10, 38),
      R.range(0.16, 0.28),
      D[R.int(1, 3)],
      R.range(2, 4),
      R.range(0, 0.03),
    );
  }
  for (let i = 0; i < 6; i++) {
    ps.spawn(
      P.MOTE,
      R.range(-10, 2),
      R.range(-26, -6),
      -R.range(50, 120),
      R.range(-12, 12),
      R.range(0.12, 0.24),
      C[R.int(3, 5)],
      1,
      R.range(0, 0.03),
    );
  }

  const lines = [
    { y: -25, len: 28, delay: 0.0, col: 5 },
    { y: -16, len: 36, delay: 0.015, col: 4 },
    { y: -7, len: 24, delay: 0.03, col: 3 },
  ];

  let t = 0;
  return {
    update(dt) {
      t += dt;
      ps.update(dt);
    },
    draw(p) {
      if (t >= meta.duration - 0.002) return;
      ps.draw(p);
      // Opening air-break crescent right behind the torso
      if (t < 0.11) {
        const u = clamp(t / 0.11);
        const a = 1 - ease.inQuad(u);
        p.arc(-4 - u * 6, -17, 10 + u * 4, 1.5, -1.1, 1.1, u < 0.35 ? C[5] : C[3], a);
      }
      for (const ln of lines) {
        const age = t - ln.delay;
        if (age < 0 || age > 0.22) continue;
        const u = clamp(age / 0.22);
        const head = -2 - ease.outCubic(u) * 14;
        const tail = head - ln.len * (1 - ease.inQuad(u));
        const alpha = 1 - ease.inQuad(u);
        p.line(tail, ln.y, head, ln.y, (s) => (s > 0.72 ? C[5] : s > 0.3 ? C[ln.col] : C[2]), alpha);
        if (u < 0.45) p.glowLine(tail, ln.y, head, ln.y, 2, C[3], 0.32 * alpha);
      }
    },
  };
}
