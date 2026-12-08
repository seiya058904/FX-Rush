// Title, pause, results and loading screens, in the same pixel style as the HUD.

import { drawText, measureText } from "../engine/text.js";
import { panel, rect, UI } from "./hud.js";
import { icon } from "./icons.js";
import { SKILLS } from "../game/skills.js";
import { W, H } from "../config.js";
import { audioSettings } from "../engine/audio.js";
import { settings } from "../settings.js";
import { view } from "../engine/screen.js";

const INK = UI.ink;

export function drawLogo(ctx, t, y = 30) {
  const word = "FX RUSH", scale = 4, w = measureText(word, { font: "big", scale });
  const x = Math.round(160 - w / 2);
  // a hot shadow, the letters, then a bright top band: chunky, layered, still pixel-exact
  drawText(ctx, word, x, y + scale, { font: "big", scale, color: "#4a0a1a", outline: INK });
  drawText(ctx, word, x, y, { font: "big", scale, color: "#ff5a3a", outline: INK });
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, scale * 3);
  ctx.clip();
  drawText(ctx, word, x, y, { font: "big", scale, color: "#ffd27a" });
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y, W, scale);
  ctx.clip();
  drawText(ctx, word, x, y, { font: "big", scale, color: "#fff8e0" });
  ctx.restore();
  // a glint sweeping across
  const gx = ((t * 120) % 520) - 100;
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx, y - 2, 6, scale * 7 + 4);
  ctx.clip();
  drawText(ctx, word, x, y, { font: "big", scale, color: "#ffffff" });
  ctx.restore();
}

export function drawTitle(ctx, t, loading) {
  drawLogo(ctx, t, 20);
  drawText(ctx, "像素特效 · 爽快自动战斗", 160, 56, { color: "#f0e0ff", align: "center", outline: INK });
  if (loading < 1) {
    rect(ctx, 110, 78, 100, 5, INK);
    rect(ctx, 111, 79, Math.round(98 * loading), 3, "#c86aff");
    drawText(ctx, "载入特效库…", 160, 86, { color: UI.dim, align: "center", shadow: INK });
  } else {
    // Positioned cleanly in the open night sky above the showcasing hero so it never overlaps his sword or legs
    const pulse = 0.72 + 0.28 * Math.sin(t * 4.5);
    panel(ctx, 84, 74, 152, 16, { fill: "rgba(9,6,18,0.78)", rim: pulse > 0.85 ? "#ffd27a" : "#6a5694" });
    drawText(ctx, view.touch ? "轻触屏幕 开始战斗" : "点击 或 按空格/回车 开始", 160, 76, { color: "#ffffff", align: "center", outline: INK, alpha: pulse });
  }
  // a dark strip so the controls stay legible over whatever the hero is showing off
  ctx.fillStyle = "rgba(5,3,10,0.72)";
  ctx.fillRect(0, 153, W, 27);
  ctx.fillStyle = "rgba(200,170,255,0.28)";
  ctx.fillRect(0, 153, W, 1);
  const manual = settings.mode === "manual";
  const manualHint = view.touch ? "手动：点左右攻击 · 上划跳跃" : "手动模式：A/D 移动 · 空格 跳跃 · 点击 攻击";
  drawText(ctx, manual ? manualHint : "托管模式：英雄自动战斗 · 你只管选强化", 160, 156, { color: manual ? "#ffd27a" : "#d0c4e8", align: "center", shadow: INK });
  drawText(ctx, view.touch ? "点此切换模式 · 移动需连接键盘" : "Tab/点此 切换模式 · H 隐藏界面 · Esc 暂停 · M 静音", 160, 167, { color: "#988cb8", align: "center", shadow: INK });
}

const HUD_LABEL = { full: "完整", minimal: "精简", hidden: "纯净" };
export const PAUSE_ITEMS = [
  { id: "resume", label: () => "继续游戏" },
  { id: "build", label: () => "本局构筑" },
  { id: "mode", label: () => `模式：${settings.mode === "manual" ? "手动" : "托管"}` },
  { id: "restart", label: () => "重新开始" },
  { id: "shake", label: () => `震屏：${settings.shake >= 1 ? "强" : settings.shake > 0 ? "弱" : "关"}` },
  { id: "flashes", label: () => `闪光：${settings.flashes ? "开" : "关"}` },
  { id: "autoPick", label: () => `自动选卡：${settings.autoPick ? "开" : "关"}` },
  { id: "fastPick", label: () => `快速选卡：${settings.fastPick ? "1.5秒" : "6秒"}` },
  { id: "hud", label: () => `界面(H)：${HUD_LABEL[settings.hud] ?? "完整"}` },
  { id: "quality", label: () => `画质：${{ auto: "自动", high: "高", mid: "中", low: "低" }[settings.quality]}` },
  { id: "music", label: () => `音乐音量：${Math.round(audioSettings.music * 10)}` },
  { id: "sfx", label: () => `音效音量：${Math.round(audioSettings.sfx * 10)}` },
  { id: "mute", label: () => `声音：${audioSettings.muted ? "静音" : "开"}` },
  { id: "title", label: () => "返回标题" },
];
export function pauseRect(i) {
  return [102, Math.round(20 + i * 10.6), 116, 10];
}
export function drawPause(ctx, sel, fps) {
  ctx.fillStyle = "rgba(5,3,12,0.68)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 94, 4, 132, 173, { hi: "#6a5894" });
  drawText(ctx, "暂停", 160, 7, { color: UI.gold, align: "center", scale: 1, outline: INK });
  rect(ctx, 104, 18, 112, 1, "#3a2e54");
  PAUSE_ITEMS.forEach((it, i) => {
    const [x, y, w, h] = pauseRect(i);
    if (i === sel) {
      rect(ctx, x, y - 1, w, h, "#3a2e5a");
      rect(ctx, x, y - 1, 2, h, UI.gold);
    }
    drawText(ctx, it.label(), 160, y, { color: i === sel ? "#ffffff" : "#c8bce0", align: "center" });
  });
  if (fps) drawText(ctx, `${fps} FPS`, 221, 169, { font: "mini", color: "#7a6a98", align: "right" });
}

export function drawResults(ctx, g, t, sel) {
  const r = g.result;
  const open = Math.min(1, t / 0.4);
  ctx.fillStyle = `rgba(5,3,12,${0.55 * open})`;
  ctx.fillRect(0, 0, W, H);
  const y0 = Math.round(16 + (1 - open) * 20);
  panel(ctx, 40, y0, 240, 150, { rim: r.won ? "#c8a040" : "#5a2a3a", hi: r.won ? "#ffe9a8" : null });
  if (r.won) drawText(ctx, "VICTORY", 160, y0 + 6, { font: "big", scale: 3, color: "#ffd84a", outline: INK, align: "center" });
  else drawText(ctx, "DEFEATED", 160, y0 + 6, { font: "big", scale: 3, color: "#ff5a7a", outline: INK, align: "center" });
  drawText(ctx, r.won ? "虚空之眼已被击碎！" : `倒在了第 ${r.stage} 关`, 160, y0 + 30, { color: "#f0e0ff", align: "center", shadow: INK });
  const mm = Math.floor(r.time / 60), ss = Math.floor(r.time % 60);
  const rows = [
    ["用时", `${mm}:${String(ss).padStart(2, "0")}`],
    ["击杀", `${r.kills}`],
    ["等级", `${r.level}`],
    ["最高连击", `${r.combo}`],
    ["大招", `${r.ultimates}`],
    ["金币", `${r.coins}`],
  ];
  rows.forEach(([k, v], i) => {
    const cx = i < 3 ? 64 : 172, cy = y0 + 46 + (i % 3) * 13;
    drawText(ctx, k, cx, cy, { color: UI.dim });
    drawText(ctx, v, cx + 84, cy + 2, { font: "big", color: "#ffffff", align: "right" });
  });
  rect(ctx, 56, y0 + 84, 208, 1, "#3a2e54");
  // the build
  const ids = Object.keys(r.skills);
  drawText(ctx, "本局技能", 160, y0 + 88, { color: UI.dim, align: "center" });
  const iw = ids.length * 20, ix = Math.round(160 - iw / 2);
  ids.forEach((id, i) => {
    const s = SKILLS[id];
    panel(ctx, ix + i * 20, y0 + 100, 17, 17, { rim: s.color });
    ctx.drawImage(icon(s.icon, s.color), ix + i * 20 + 2, y0 + 102);
    rect(ctx, ix + i * 20 + 10, y0 + 110, 6, 6, INK);
    drawText(ctx, `${r.skills[id]}`, ix + i * 20 + 15, y0 + 111, { font: "mini", color: r.skills[id] === s.max ? UI.gold : "#ffffff", align: "right" });
  });
  const btn = (i, label) => {
    const [x, y, w, h] = resultsButton(i, t);
    const on = sel === i;
    panel(ctx, x, y, w, h, { rim: on ? UI.gold : UI.line, fill: on ? "rgba(70,50,110,0.95)" : UI.panel });
    drawText(ctx, label, x + w / 2, y + 3, { color: on ? "#ffffff" : "#c8bce0", align: "center" });
  };
  btn(0, "再来一次");
  btn(1, "返回标题");
  btn(2, "本局构筑");
}
export function resultsButton(i, t) {
  const y0 = Math.round(16 + (1 - Math.min(1, t / 0.4)) * 20);
  return [50 + i * 76, y0 + 126, 68, 16];
}
