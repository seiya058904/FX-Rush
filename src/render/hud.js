// The in-fight interface, drawn at the game's own 320 x 180 pixel grid: compact bars in the corners, the skill
// rotation along the bottom, combo top-right, the boss bar when it matters, banners for big moments, and the
// level-up cards (the fight stays visible behind them). Everything uses one frame style and one pixel font.

import { drawText, measureText, wrapText } from "../engine/text.js";
import { cineK } from "../game/game.js";
import { icon } from "./icons.js";
import { SKILLS, STAT_CARDS, MAX_SKILLS } from "../game/skills.js";
import { W, H, FLOOR } from "../config.js";
import { view } from "../engine/screen.js";
import { settings } from "../settings.js";

const INK = "#05030a";
export const UI = {
  ink: INK, panel: "rgba(10,8,20,0.82)", line: "#3a2e54", lineHi: "#8a74c0", text: "#f4ecdc", dim: "#9a8eb0",
  hp: "#e8304a", hpHi: "#ff7a8a", hpLow: "#7a1020", xp: "#36d0a8", xpHi: "#b0ffe0", gold: "#ffd84a", rush: "#ff7a2a", rushHi: "#ffe27a", danger: "#ff2d5a",
};

export function rect(ctx, x, y, w, h, c) {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
/** A pixel frame: ink outline, a lit inner rim, notched corners. */
export function panel(ctx, x, y, w, h, o = {}) {
  const { fill = UI.panel, rim = UI.line, hi = null } = o;
  rect(ctx, x + 1, y, w - 2, h, INK);
  rect(ctx, x, y + 1, w, h - 2, INK);
  rect(ctx, x + 1, y + 1, w - 2, h - 2, rim);
  rect(ctx, x + 2, y + 2, w - 4, h - 4, fill);
  if (hi) {
    rect(ctx, x + 2, y + 1, w - 4, 1, hi);
    rect(ctx, x + 1, y + 2, 1, 2, hi);
  }
}
function bar(ctx, x, y, w, h, frac, trail, c, cHi, cBack = "#1a1426") {
  rect(ctx, x, y, w, h, INK);
  rect(ctx, x + 1, y + 1, w - 2, h - 2, cBack);
  const fw = Math.max(0, Math.round((w - 2) * Math.min(1, frac)));
  if (trail > frac) rect(ctx, x + 1 + fw, y + 1, Math.round((w - 2) * Math.min(1, trail)) - fw, h - 2, "#fff4dc");
  rect(ctx, x + 1, y + 1, fw, h - 2, c);
  rect(ctx, x + 1, y + 1, fw, 1, cHi);
}

const trails = { hp: 1, boss: 1 };
export function drawHud(ctx, g, dt) {
  const h = g.hero;
  if (g.mode === "over") return;
  const hudMode = settings.hud ?? "full";
  if (hudMode === "hidden") return;
  const minimal = hudMode === "minimal";
  const cineFade = g.cine ? Math.max(0.18, 1 - cineK(g.cine) * 0.82) : 1;
  ctx.save();
  ctx.globalAlpha = cineFade;
  // ---- top-left: health, level, xp
  const hpF = h.hp / h.maxHp;
  trails.hp = trails.hp > hpF ? Math.max(hpF, trails.hp - dt * 0.6) : hpF;
  if (minimal) {
    panel(ctx, 3, 3, 68, 12);
    bar(ctx, 6, 6, 62, 6, hpF, trails.hp, hpF < 0.3 ? (Math.floor(g.realTime * 6) & 1 ? UI.hpHi : UI.hp) : UI.hp, UI.hpHi);
  } else {
    panel(ctx, 3, 3, 104, 22, { hi: "#544478" });
    drawText(ctx, `Lv${g.level}`, 8, 7, { font: "big", color: UI.gold, shadow: INK });
    const lw = measureText(`Lv${g.level}`, { font: "big" });
    const bx = 12 + lw, bw = 100 - lw - 6;
    const lowBlink = hpF < 0.3 && (Math.floor(g.realTime * 6) & 1);
    bar(ctx, bx, 6, bw, 8, hpF, trails.hp, lowBlink ? UI.hpHi : UI.hp, UI.hpHi);
    drawText(ctx, `${Math.ceil(h.hp)}`, bx + bw - 2, 7, { font: "mini", color: "#ffffff", shadow: INK, align: "right" });
    bar(ctx, bx, 16, bw, 5, g.xp / g.xpNext, 0, UI.xp, UI.xpHi);
  }

  // ---- top-center: stage progress or the boss
  const st = g.stage;
  if (g.boss && !g.boss.removed && g.boss.spawning <= 0 && !g.boss.dead) {
    const b = g.boss, f = Math.max(0, b.hp / b.maxHp);
    trails.boss = trails.boss > f ? Math.max(f, trails.boss - dt * 0.35) : f;
    const p2Pulse = b.phase2 && (Math.floor(g.realTime * 6) & 1);
    panel(ctx, 110, 3, 150, 21, { rim: b.phase2 ? (p2Pulse ? "#ff5a3a" : "#a82038") : "#5a1a2a", hi: b.phase2 ? "#ffae60" : null });
    drawText(ctx, b.title.split(" · ")[0], 185, 5, { align: "center", color: b.phase2 ? "#ffe0a8" : "#ffd0d8", shadow: INK });
    if (b.phase2) drawText(ctx, "P2", 254, 7, { font: "mini", color: "#ff7a4a", outline: INK, align: "right" });
    bar(ctx, 114, 16, 142, 6, f, trails.boss, b.phase2 ? "#ff3a2a" : "#d02a48", b.phase2 ? "#ffd08a" : "#ff8a9a");
    rect(ctx, 114 + 71, 16, 1, 6, INK);
  } else if (!minimal && st && !g.cards) {
    const prog = g.phase === "boss" ? 1 : Math.min(1, g.stageT / st.length);
    panel(ctx, 112, 3, 96, 14, { hi: "#4e3e70" });
    drawText(ctx, st.name, 117, 5, { color: UI.text, shadow: INK });
    const pw = 36, px = 166;
    rect(ctx, px, 8, pw, 4, INK);
    rect(ctx, px + 1, 9, Math.round((pw - 2) * prog), 2, "#c86aff");
    if (prog > 0.05) rect(ctx, px + 1 + Math.round((pw - 2) * prog) - 1, 9, 1, 2, "#ffe8ff");
    // a skull marks the boss at the end of the bar
    rect(ctx, px + pw + 1, 7, 4, 4, prog >= 1 ? UI.danger : "#6a5a80");
    rect(ctx, px + pw + 2, 11, 2, 1, prog >= 1 ? UI.danger : "#6a5a80");
  }

  // ---- top-right: combo & kills
  if (!minimal) {
    if (g.combo.n >= 3) {
      const n = g.combo.n, bounce = Math.round(g.combo.pop * 2);
      const col = n >= 100 ? "#ff7a2a" : n >= 50 ? "#ffd84a" : n >= 25 ? "#ffe9a8" : "#ffffff";
      drawText(ctx, String(n), W - 6, 5 - bounce, { font: "big", scale: 2, color: col, outline: INK, align: "right" });
      drawText(ctx, "COMBO", W - 6, 21, { font: "mini", color: "#ffd0a0", outline: INK, align: "right" });
      const tw = Math.round(40 * Math.max(0, g.combo.t / 2.6));
      rect(ctx, W - 6 - tw, 28, tw, 1, col);
    }
    drawText(ctx, `${g.stats.kills}`, W - 6, 32, { font: "mini", color: UI.dim, outline: INK, align: "right" });
  }

  // ---- bottom-left: the skill rotation
  if (!minimal) {
    const order = g.skills.order;
    let x = 4;
    const y = H - 19;
    for (const id of order) {
      const s = SKILLS[id], lv = g.skills.level(id), cd = g.skills.cooldown(id);
      const casted = g.lastCast?.id === id && g.time - g.lastCast.t < 0.25;
      panel(ctx, x, y, 16, 17, { rim: casted ? "#ffffff" : cd <= 0.02 ? s.color : UI.line, fill: casted ? "rgba(255,255,255,0.28)" : UI.panel });
      ctx.drawImage(icon(s.icon, s.color, cd > 0.02), x + 2, y + 2);
      if (cd > 0.02) {
        const hh = Math.round(12 * cd);
        ctx.fillStyle = "rgba(5,3,10,0.58)";
        ctx.fillRect(x + 2, y + 2, 12, hh);
      }
      // Clear 2px-tall level pips along bottom rim
      for (let i = 0; i < lv; i++) rect(ctx, x + 2 + i * 2 + (i >= 3 ? 1 : 0), y + 14, 1, 2, lv === s.max ? "#ffffff" : s.color);
      x += 17;
    }
  }
  // ---- bottom-right: the rush meter
  const rw = minimal ? 48 : 70, rx = W - rw - 5, ry = H - 11;
  const full = g.rushV >= 100;
  panel(ctx, rx - 2, ry - 4, rw + 4, 12, { rim: full ? UI.rushHi : UI.line, hi: full ? "#ffffff" : null });
  rect(ctx, rx + 1, ry - 1, rw - 2, 6, "#1a1426");
  const rf = Math.round((rw - 2) * (g.rushV / 100));
  rect(ctx, rx + 1, ry - 1, rf, 6, full ? (Math.floor(g.realTime * 10) & 1 ? UI.rushHi : UI.rush) : UI.rush);
  rect(ctx, rx + 1, ry - 1, rf, 1, UI.rushHi);
  if (full && rf > 4) {
    const sheen = rx + 1 + Math.floor((g.realTime * 70) % (rf - 3));
    rect(ctx, sheen, ry - 1, 3, 6, "#ffffff");
  }
  if (!minimal) drawText(ctx, full ? "RUSH!" : "RUSH", rx + 3, ry, { font: "mini", color: full ? "#ffffff" : "#ffd8b0", shadow: INK });

  // ---- touch: a big, quiet attack button
  if (view.touch && settings.mode === "manual") {
    ctx.globalAlpha = 0.35 * cineFade;
    rect(ctx, W - 40, H - 54, 32, 32, INK);
    rect(ctx, W - 39, H - 53, 30, 30, "#3a2e54");
    ctx.globalAlpha = cineFade;
    drawText(ctx, "攻", W - 24, H - 43, { align: "center", color: "#ffffff", alpha: 0.7 });
  }
  // pause hint
  if (!view.touch && !minimal) drawText(ctx, "II", W - 6, 40, { font: "mini", color: "#6a5a80", align: "right" });
  ctx.restore();
}

/** World-space floating numbers and words (the light-weight fallback for PixelFX's number effects). */
export function drawFloats(ctx, g) {
  for (const f of g.floats) {
    const u = f.t / 0.9, sx = f.x - g.camX, sy = FLOOR + f.y - u * 18 - (f.kind === "crit" ? 4 : 0);
    const alpha = u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1;
    if (f.kind === "dmg" || f.kind === "crit") {
      const col = f.kind === "crit" ? "#ffd84a" : f.el === "fire" ? "#ffb070" : f.el === "ice" ? "#b8ecff" : f.el === "shock" ? "#c8e8ff" : f.el === "poison" ? "#b8f070" : f.el === "arcane" ? "#e0b0ff" : "#fff4dc";
      drawText(ctx, f.text, sx, sy, { font: f.kind === "crit" ? "big" : "mini", color: col, outline: INK, align: "center", alpha });
    } else if (f.kind === "hurt") drawText(ctx, f.text, sx, sy, { font: "big", color: "#ff4060", outline: INK, align: "center", alpha });
    else {
      const col = f.kind === "heal" ? "#7ee88a" : f.kind === "warn" ? "#ff8a6a" : f.kind === "skill" ? "#ffe27a" : f.kind === "rush" ? "#ffb070" : "#e0d8f0";
      drawText(ctx, f.text, sx, sy, { color: col, outline: INK, align: "center", alpha });
    }
  }
}

/** An ultimate's show: letterbox bars close in top and bottom, the move's name slides in cleanly without clipping. */
export function drawCinema(ctx, g) {
  const c = g.cine;
  if (!c) return;
  const k = Math.max(0, cineK(c)), bar = Math.round(15 * k);
  ctx.fillStyle = "#05030a";
  ctx.fillRect(0, 0, W, bar);
  ctx.fillRect(0, H - bar, W, bar);
  if (bar > 2) {
    ctx.globalAlpha = k * 0.6;
    ctx.fillStyle = c.color;
    ctx.fillRect(0, bar, W, 1);
    ctx.fillRect(0, H - bar - 1, W, 1);
  }
  const u = Math.min(1, c.t / 0.24), slide = 1 - (1 - u) ** 3;
  const x = Math.round(-128 + slide * 138);
  ctx.globalAlpha = k;
  ctx.fillStyle = "rgba(7,5,14,0.84)";
  ctx.fillRect(x - 4, 24, 144, 38);
  ctx.fillStyle = c.color;
  ctx.fillRect(x - 4, 24, 3, 38);
  ctx.fillRect(x - 4, 61, Math.round(144 * slide), 1);
  drawText(ctx, c.name, x + 5, 26, { scale: 2, color: c.color, outline: INK });
  drawText(ctx, `FX RUSH · ${c.en}`, x + 5, 53, { font: "mini", color: "#e8dcff", outline: INK });
  ctx.globalAlpha = 1;
}

export function drawBanner(ctx, g) {
  const b = g.banner;
  if (!b) return;
  const u = b.t / b.dur, inT = Math.min(1, b.t / 0.16), outT = u > 0.8 ? (u - 0.8) / 0.2 : 0;
  const isLatin = /^[\x00-\x7f]+$/.test(b.title);
  const titleScale = isLatin ? (b.small ? 2 : 3) : (b.small ? 2 : 2);
  const titleH = isLatin ? 7 * titleScale : 12 * titleScale;
  const boxH = titleH + (b.sub ? 18 : 10);
  const y = b.small ? 44 : 52;
  const fullW = b.small ? 216 : 320;
  const w = Math.round(fullW * (1 - (1 - inT) ** 3));
  const x0 = Math.round(160 - w / 2);
  const rim = b.danger ? UI.danger : "#c8a8ff";
  ctx.globalAlpha = 1 - outT;
  rect(ctx, x0, y, w, boxH, "rgba(7,5,14,0.82)");
  rect(ctx, x0, y, w, 1, rim);
  rect(ctx, x0, y + boxH - 1, w, 1, rim);
  if (b.small && inT >= 0.95) {
    rect(ctx, x0 + 2, y + 3, 2, boxH - 6, rim);
    rect(ctx, x0 + w - 4, y + 3, 2, boxH - 6, rim);
  }
  if (inT >= 0.85) {
    const titleY = y + 4;
    if (isLatin) drawText(ctx, b.title, 160, titleY, { font: "big", scale: titleScale, color: b.danger ? "#ff5a7a" : "#fff0c0", outline: INK, align: "center" });
    else drawText(ctx, b.title, 160, titleY, { scale: titleScale, color: b.danger ? "#ff5a7a" : "#fff0c0", outline: INK, align: "center" });
    if (b.sub) drawText(ctx, b.sub, 160, titleY + titleH + 3, { color: "#e4d8f8", align: "center", shadow: INK });
  }
  ctx.globalAlpha = 1;
}

export function drawFlash(ctx, g) {
  const f = g.screenFlash;
  if (!f || !settings.flashes) return;
  ctx.globalAlpha = Math.min(0.3, (f.t / f.dur) * 0.3);
  ctx.fillStyle = f.color;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- level-up cards
export const CARD = { w: 92, h: 86, y: 54, gap: 8 };
export function cardRect(i) {
  const total = CARD.w * 3 + CARD.gap * 2, x0 = Math.round((W - total) / 2);
  return [x0 + i * (CARD.w + CARD.gap), CARD.y, CARD.w, CARD.h];
}
export function drawCards(ctx, g) {
  const cs = g.cards;
  if (!cs) return;
  const open = Math.min(1, cs.t / 0.22), closing = cs.chosen >= 0 ? 1 - Math.max(0, cs.closeT) / 0.28 : 0;
  ctx.fillStyle = `rgba(5,3,12,${0.56 * open * (1 - closing)})`;
  ctx.fillRect(0, 0, W, H);
  drawText(ctx, "LEVEL UP", 160, 8 - (1 - open) * 10, { font: "big", scale: 2, color: UI.gold, outline: INK, align: "center", alpha: 1 - closing });
  drawText(ctx, "选择一项强化", 160, 29, { color: "#f0e6ff", align: "center", outline: INK, alpha: open * (1 - closing) });
  drawText(ctx, `技能 ${g.skills.order.length}/${MAX_SKILLS} · 升级不占新槽位`, 160, 41, { color: "#b6a8d0", align: "center", outline: INK, alpha: open * (1 - closing) });
  cs.list.forEach((c, i) => {
    let [x, y, w, h] = cardRect(i);
    const def = c.skill ? SKILLS[c.id] : STAT_CARDS[c.id];
    const lvNow = c.skill ? g.skills.level(c.id) : g.skills.statLv[c.id] ?? 0;
    const hover = cs.hover === i && cs.chosen < 0, chosen = cs.chosen === i;
    const delay = Math.max(0, Math.min(1, (cs.t - i * 0.05) / 0.2));
    y += Math.round((1 - delay) * 36) - (hover ? 4 : 0);
    if (cs.chosen >= 0 && !chosen) ctx.globalAlpha = 1 - closing;
    if (chosen) y -= Math.round(closing * 8);
    panel(ctx, x, y, w, h, { rim: hover || chosen ? def.color : UI.line, fill: chosen ? "rgba(62,42,96,0.96)" : hover ? "rgba(22,16,42,0.96)" : "rgba(12,9,24,0.93)", hi: hover || chosen ? "#ffffff" : null });
    if (hover || chosen) {
      // Crisp pixel corner brackets highlight the active choice
      const bc = chosen ? "#ffffff" : def.color;
      rect(ctx, x - 1, y - 1, 4, 1, bc); rect(ctx, x - 1, y - 1, 1, 4, bc);
      rect(ctx, x + w - 3, y - 1, 4, 1, bc); rect(ctx, x + w, y - 1, 1, 4, bc);
      rect(ctx, x - 1, y + h, 4, 1, bc); rect(ctx, x - 1, y + h - 3, 1, 4, bc);
      rect(ctx, x + w - 3, y + h, 4, 1, bc); rect(ctx, x + w, y + h - 3, 1, 4, bc);
    }
    // icon block
    rect(ctx, x + w / 2 - 14, y + 4, 28, 28, INK);
    rect(ctx, x + w / 2 - 13, y + 5, 26, 26, hover ? "#261d46" : "#1a1430");
    ctx.drawImage(icon(def.icon, def.color), x + w / 2 - 12, y + 6, 24, 24);
    // clear badge: NEW or LvX->Y / MAX
    if (c.skill && !lvNow) drawText(ctx, "NEW", x + 5, y + 5, { font: "mini", color: "#3af0c0", outline: INK });
    else if (lvNow > 0) drawText(ctx, lvNow + 1 >= def.max ? "MAX" : `L${lvNow + 1}`, x + w - 5, y + 5, { font: "mini", color: lvNow + 1 >= def.max ? UI.gold : def.color, outline: INK, align: "right" });
    drawText(ctx, def.name, x + w / 2, y + 34, { color: def.color, align: "center", outline: INK });
    // level pips
    const max = def.max, pw = max * 5 - 1;
    for (let k = 0; k < max; k++) {
      const filled = k < lvNow, next = k === lvNow;
      rect(ctx, x + w / 2 - pw / 2 + k * 5, y + 47, 4, 2, filled ? def.color : next ? (Math.floor(g.realTime * 4) & 1 ? "#ffffff" : def.color) : "#2a2240");
    }
    // what this level does
    const text = c.skill ? def.desc[Math.min(def.desc.length - 1, lvNow)] : def.desc[0];
    const lines = wrapText(text, w - 10);
    lines.slice(0, 2).forEach((ln, k) => drawText(ctx, ln, x + w / 2, y + 51 + k * 10, { color: UI.text, align: "center" }));
    // hotkey pill
    rect(ctx, x + w / 2 - 6, y + h - 9, 12, 7, hover ? def.color : "#1e1730");
    drawText(ctx, `${i + 1}`, x + w / 2, y + h - 8, { font: "mini", color: hover ? INK : "#a092c0", align: "center" });
    ctx.globalAlpha = 1;
  });
  // high-contrast auto-pick pill with progress bar so it never washes out over fire or floor glow
  if (settings.autoPick && cs.chosen < 0) {
    const total = settings.fastPick ? 1.5 : 6;
    const left = Math.max(0, total - cs.t);
    const pw = 120, px = 160 - pw / 2, py = 146;
    panel(ctx, px, py, pw, 17, { fill: "rgba(7,5,14,0.88)", rim: "#483a68" });
    const frac = Math.max(0, Math.min(1, left / total));
    rect(ctx, px + 4, py + 13, Math.round((pw - 8) * frac), 2, UI.gold);
    drawText(ctx, `${Math.ceil(left)}秒后自动选择`, 160, py + 2, { color: "#e6dcf8", align: "center", shadow: INK });
  }
}
