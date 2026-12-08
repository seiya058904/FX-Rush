// FX Rush custom effect (PixelFX contract): high-readability ground danger telegraph for boss slams,
// beam zones and jumpable shockwaves. Draws a dark ink-bordered warning strip with a timing indicator
// that converges right at impact, keeping combat readable without blinding the floor.

import { fit, clamp, ease, band } from "pixelfx";

export const meta = {
  name: "Boss telegraph",
  desc: "A crisp pixel danger zone on the floor with a converging timing ring or wave chevrons for jumpable shockwaves.",
  tags: ["ui", "telegraph", "boss", "fxrush"],
  size: [280, 36],
  origin: [140, 22],
  duration: 1.0,
  loop: false,
  fps: 30,
  options: {
    palette: ["#14020a", "#3a0618", "#6e0a2a", "#b8143e", "#ff2d5a", "#ff7a9a", "#ffd0dc", "#ffffff"],
    radius: 30,
    kind: "area", // "area" | "jump"
    dur: 1.0,
    seed: 1,
  },
};

export function create(o) {
  const C = fit(o.palette, 8);
  const dur = Math.max(0.25, o.dur ?? meta.duration);
  const rad = clamp(o.radius ?? 30, 12, 130);
  const kind = o.kind ?? "area";
  let t = 0;

  return {
    update(dt) {
      t += dt;
    },
    draw(p) {
      if (t >= dur - 0.002) return;
      const u = clamp(t / dur);
      const fadeIn = clamp(u / 0.14);
      const fadeOut = u > 0.9 ? clamp((1 - u) / 0.1) : 1;
      const vis = fadeIn * fadeOut;
      if (vis <= 0.02) return;
      const pulse = 0.68 + 0.32 * Math.sin(u * Math.PI * (u > 0.72 ? 12 : 6));
      const hot = u > 0.76;
      const rimC = hot ? C[7] : C[5];
      const inkC = C[0];

      if (kind === "jump") {
        // Low horizontal shockwave lane: clear dashed danger ribbon + upward jump chevrons
        const y = -1;
        const hw = Math.min(130, rad);
        const span = Math.round(hw * ease.outCubic(clamp(u / 0.32)));
        p.line(-span, y + 2, span, y + 2, inkC, 0.75 * vis);
        p.line(-span, y, span, y, rimC, 0.9 * vis * pulse);
        const prog = Math.round(span * ease.inQuad(u));
        if (prog > 1) {
          p.line(-prog, y + 1, prog, y + 1, hot ? C[7] : C[6], 0.95 * vis);
        }
        const step = 22;
        const lift = Math.round((u * 14) % 5);
        for (let x = -span + 10; x <= span - 10; x += step) {
          const cy = -4 - lift;
          p.dot(x, cy - 2, hot ? C[7] : C[6], vis);
          p.dot(x - 1, cy - 1, C[5], 0.9 * vis);
          p.dot(x + 1, cy - 1, C[5], 0.9 * vis);
          p.dot(x - 2, cy, C[4], 0.6 * vis);
          p.dot(x + 2, cy, C[4], 0.6 * vis);
        }
        p.glowLine(-span, y, span, y, 4, C[4], 0.25 * vis * pulse);
        return;
      }

      // Ground impact zone: clean translucent floor wash + sharp outer ring + converging timing ring
      const sy = 0.22;
      const outerR = rad;
      const innerR = Math.max(2, rad * (1 - ease.inQuad(u)));
      // Soft translucent perspective floor wash (no noisy checkerboard, stays inside canvas)
      const ry = Math.max(2, Math.round(outerR * sy));
      const rx = Math.round(outerR);
      for (let yy = -ry; yy <= ry; yy++) {
        const ny = yy / ry;
        const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - ny * ny)));
        const rowA = (1 - Math.abs(ny) * 0.5) * 0.22 * vis;
        for (let xx = -span; xx <= span; xx++) p.blend(xx, yy, C[2], rowA);
      }
      // Outer boundary ring (dark ink shadow + vivid danger rim)
      band(p, 0, 1, outerR, sy, 1.4, 0.7 * vis, [inkC, inkC], undefined, 0);
      band(p, 0, 0, outerR, sy, 1.35, 0.95 * vis * pulse, [C[4], rimC], undefined, hot ? 0.55 : 0.18);
      // Converging timing ring: hits center right at impact
      band(p, 0, 0, innerR, sy, 1.25, 0.95 * vis, [C[5], C[7]], undefined, 0.5);

      // Sharp side bracket ticks + central impact cross
      const bx = Math.round(outerR);
      p.line(-bx, -3, -bx, 1, rimC, 0.95 * vis);
      p.line(bx, -3, bx, 1, rimC, 0.95 * vis);
      const ch = hot ? 5 : 2;
      p.line(-ch, 0, ch, 0, hot ? C[7] : C[6], 0.9 * vis);
      p.line(0, -1, 0, 1, hot ? C[7] : C[6], 0.9 * vis);
      p.glow(0, 0, outerR * 0.65, C[4], (hot ? 0.35 : 0.18) * vis);
    },
  };
}
