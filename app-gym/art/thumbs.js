// Gym app — placeholder machine thumbnails (v1).
// Each thumbnail = body muscle map (bodymap.js, MIT) cropped to the part that works,
// the main muscle in red, helper muscles in pink, the machine part as a small sketch,
// and red arrows for the move. phase 0..1 animates the move (used on the machine page).
// Pro illustrations replace these later (spec/gym.html → Open → Future).
import { BODY } from './bodymap.js';

const INK = '#2a3437', RED = '#e0303a';
let K = 1;      // stroke scale for the current crop
let UID = 0;    // unique gradient ids per SVG

// ---------- drawing helpers (body units: front 100×200, back 100×220) ----------
const f = n => +n.toFixed(2);
function arrow(x1, y1, x2, y2) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 3.2 * K;
  return `<g stroke="${RED}" stroke-width="${1.6 * K}" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M${f(x1)},${f(y1)} L${f(x2)},${f(y2)}"/>
    <path d="M${f(x2 - h * Math.cos(a - .6))},${f(y2 - h * Math.sin(a - .6))} L${f(x2)},${f(y2)} L${f(x2 - h * Math.cos(a + .6))},${f(y2 - h * Math.sin(a + .6))}"/></g>`;
}
function arc(cx, cy, r, a0, a1) { // degrees, arrow head at a1
  const R = d => d * Math.PI / 180, p = a => [cx + r * Math.cos(R(a)), cy + r * Math.sin(R(a))];
  const [x0, y0] = p(a0), [x1, y1] = p(a1), large = Math.abs(a1 - a0) > 180 ? 1 : 0, sw = a1 > a0 ? 1 : 0;
  const t = R(a1) + (sw ? Math.PI / 2 : -Math.PI / 2), h = 3.2 * K;
  return `<g stroke="${RED}" stroke-width="${1.6 * K}" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M${f(x0)},${f(y0)} A${r},${r} 0 ${large} ${sw} ${f(x1)},${f(y1)}"/>
    <path d="M${f(x1 - h * Math.cos(t - .6))},${f(y1 - h * Math.sin(t - .6))} L${f(x1)},${f(y1)} L${f(x1 - h * Math.cos(t + .6))},${f(y1 - h * Math.sin(t + .6))}"/></g>`;
}
function tube(d, w = 1.8) {
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + .7}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${d}" fill="none" stroke="url(#metal${UID})" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="${d}" fill="none" stroke="#fff" stroke-width="${w * .22}" stroke-linecap="round" opacity=".7" transform="translate(0,-${w * .22})"/>`;
}
const line = (x1, y1, x2, y2) => `<path d="M${f(x1)},${f(y1)} L${f(x2)},${f(y2)}" stroke="#4a5358" stroke-width=".55"/>`;
function grip(cx, cy, len, ang) {
  let r = '';
  for (let i = -len / 2 + 1.2; i < len / 2 - 1; i += 1.3) r += `<path d="M${f(i)},-1.25 L${f(i)},1.25" stroke="#111" stroke-width=".25"/>`;
  return `<g transform="translate(${f(cx)},${f(cy)}) rotate(${ang})"><rect x="${-len / 2}" y="-1.5" width="${len}" height="3" rx="1.5" fill="#2b2f33" stroke="${INK}" stroke-width=".35"/>${r}
    <rect x="${-len / 2 + .6}" y="-1.1" width="${len - 1.2}" height=".6" rx=".3" fill="#fff" opacity=".25"/></g>`;
}
function hub(cx, cy, r = 2.2) {
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${r}" fill="url(#metal${UID})" stroke="${INK}" stroke-width=".4"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${r * .35}" fill="#f2a516"/>`;
}
function pulley(cx, cy) {
  let sp = '';
  for (let a = 0; a < 180; a += 45) { const r = a * Math.PI / 180; sp += `<path d="M${f(cx - 3.2 * Math.cos(r))},${f(cy - 3.2 * Math.sin(r))} L${f(cx + 3.2 * Math.cos(r))},${f(cy + 3.2 * Math.sin(r))}" stroke="${INK}" stroke-width=".25"/>`; }
  return `<circle cx="${cx}" cy="${cy}" r="4.2" fill="url(#metal${UID})" stroke="${INK}" stroke-width=".45"/>${sp}<circle cx="${cx}" cy="${cy}" r="1" fill="#fff" stroke="${INK}" stroke-width=".3"/>`;
}
function pad(cx, cy, w, h, ang = 0) { // upholstered pad
  return `<g transform="translate(${f(cx)},${f(cy)}) rotate(${ang})">
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${Math.min(w, h) * .45}" fill="url(#pad${UID})" stroke="${INK}" stroke-width=".45"/>
    <rect x="${-w / 2 + .9}" y="${-h / 2 + .9}" width="${w - 1.8}" height="${h - 1.8}" rx="${Math.min(w, h) * .38}" fill="none" stroke="#6b7378" stroke-width=".25" stroke-dasharray=".7 .5"/>
    <rect x="${-w / 2 + 1.4}" y="${-h / 2 + 1}" width="${w * .35}" height="${h - 2}" rx="${Math.min(w, h) * .3}" fill="#fff" opacity=".12"/></g>`;
}
function roller(x1, x2, y, r = 3.4) { // foam roller across the legs
  return `<rect x="${x1}" y="${f(y - r)}" width="${x2 - x1}" height="${2 * r}" rx="${r}" fill="url(#roll${UID})" stroke="${INK}" stroke-width=".45"/>
    ${[0.25, .5, .75].map(t => `<path d="M${f(x1 + (x2 - x1) * t)},${f(y - r + .5)} L${f(x1 + (x2 - x1) * t)},${f(y + r - .5)}" stroke="#555d62" stroke-width=".3"/>`).join('')}
    ${hub(x1 - 1.6, y, 1.6)}${hub(x2 + 1.6, y, 1.6)}`;
}
function plate(cx, cy, h) { // weight plate seen edge-on
  return `<rect x="${f(cx - 1.6)}" y="${f(cy - h / 2)}" width="3.2" height="${h}" rx="1.2" fill="#24292c" stroke="${INK}" stroke-width=".4"/>
    <rect x="${f(cx - 1)}" y="${f(cy - h / 2 + 1)}" width=".7" height="${h - 2}" rx=".3" fill="#fff" opacity=".18"/>`;
}
function barbell(x1, x2, y, ph = 13) {
  return `${tube(`M${x1},${f(y)} L${x2},${f(y)}`, 1.5)}${plate(x1 + 3, y, ph)}${plate(x1 + 6.6, y, ph * .8)}${plate(x2 - 3, y, ph)}${plate(x2 - 6.6, y, ph * .8)}
    ${grip((x1 + x2) / 2 - 16, y, 8, 0)}${grip((x1 + x2) / 2 + 16, y, 8, 0)}`;
}
function dumbbell(cx, cy, ang = 0, s = 1) {
  return `<g transform="translate(${f(cx)},${f(cy)}) rotate(${ang}) scale(${s})">${tube('M-5,0 L5,0', 1.4)}
    <rect x="-7.6" y="-3.6" width="3.4" height="7.2" rx="1" fill="#24292c" stroke="${INK}" stroke-width=".4"/>
    <rect x="4.2" y="-3.6" width="3.4" height="7.2" rx="1" fill="#24292c" stroke="${INK}" stroke-width=".4"/>
    <rect x="-7" y="-3" width=".8" height="6" rx=".3" fill="#fff" opacity=".2"/><rect x="4.8" y="-3" width=".8" height="6" rx=".3" fill="#fff" opacity=".2"/>${grip(0, 0, 6, 0)}</g>`;
}
function rope(cx, top, y, spread) { // cable rope attachment with two knobs
  return `${line(cx, top, cx, y - 3)}<circle cx="${cx}" cy="${f(y - 2.4)}" r="1.1" fill="url(#metal${UID})" stroke="${INK}" stroke-width=".35"/>
    <path d="M${cx},${f(y - 2)} Q${f(cx - spread * .3)},${f(y + 1)} ${f(cx - spread)},${f(y + 4)}" fill="none" stroke="#2b2f33" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M${cx},${f(y - 2)} Q${f(cx + spread * .3)},${f(y + 1)} ${f(cx + spread)},${f(y + 4)}" fill="none" stroke="#2b2f33" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="${f(cx - spread)}" cy="${f(y + 4.6)}" r="1.7" fill="#2b2f33"/><circle cx="${f(cx + spread)}" cy="${f(y + 4.6)}" r="1.7" fill="#2b2f33"/>`;
}
function vHandle(cx, y) {
  return `${tube(`M${cx - 6},${f(y + 4)} L${cx},${f(y - 2)} L${cx + 6},${f(y + 4)}`, 1.4)}${grip(cx - 6.5, y + 6, 6, 70)}${grip(cx + 6.5, y + 6, 6, -70)}`;
}
function latBar(y, w = 41) {
  const d = `M${50 - w},${f(y + 6)} Q${50 - w + 1.5},${f(y)} ${50 - w + 9},${f(y)} L${50 + w - 9},${f(y)} Q${50 + w - 1.5},${f(y)} ${50 + w},${f(y + 6)}`;
  return `${tube(d, 2.1)}${grip(50 - w + 1.4, y + 2.6, 13, -56)}${grip(50 + w - 1.4, y + 2.6, 13, 56)}
    <path d="M48.6,${f(y - 3.4)} h2.8 v1.6 q0,1 -1.4,1 q-1.4,0 -1.4,-1z" fill="url(#metal${UID})" stroke="${INK}" stroke-width=".3"/>`;
}
function leverGrip(cx, cy, side, len = 16, up = false) { // vertical grip on a lever arm
  const d = up ? `M${cx},${f(cy + 5)} Q${f(cx + side)},${f(cy - 6)} ${f(cx + side * 9)},${f(cy - len)}` : `M${cx},${f(cy - 5)} Q${f(cx + side)},${f(cy + 6)} ${f(cx + side * 9)},${f(cy + len)}`;
  const e = up ? [cx + side * 9, cy - len] : [cx + side * 9, cy + len];
  return `${tube(d, 1.8)}${grip(cx, up ? cy + 10 : cy - 10, 10, 90)}${hub(e[0], e[1], 2)}`;
}
function kneePad(cx, cy, side) {
  const ax = cx + side * .5, py = cy + 18;
  return `${tube(`M${ax},${cy + 7} L${ax},${py - 2} Q${ax},${py} ${ax - side * 3},${py}`, 1.6)}${hub(ax - side * 3, py, 2.2)}${pad(cx, cy, 7.2, 17)}`;
}
function rails(x1, x2, y1, y2) { // Smith machine uprights
  return [x1, x2].map(x => `${tube(`M${x},${y1} L${x},${y2}`, 2.2)}${[0, 1, 2, 3, 4, 5].map(i => `<circle cx="${x}" cy="${y1 + 6 + i * (y2 - y1 - 10) / 5}" r=".5" fill="${INK}"/>`).join('')}`).join('');
}
function step(cx, y, w) { return `<rect x="${cx - w / 2}" y="${y}" width="${w}" height="6" rx="1" fill="url(#metal${UID})" stroke="${INK}" stroke-width=".45"/>${[1, 2, 3].map(i => `<path d="M${cx - w / 2 + 1},${y + i * 1.5} L${cx + w / 2 - 1},${y + i * 1.5}" stroke="#555d62" stroke-width=".25"/>`).join('')}`; }
function footPlate(cx, y, w, ang = 0) {
  let g = ''; for (let i = -w / 2 + 2; i < w / 2 - 1; i += 2.4) g += `<path d="M${f(i)},-1.6 L${f(i)},1.6" stroke="#9aa3a8" stroke-width=".35"/>`;
  return `<g transform="translate(${cx},${f(y)}) rotate(${ang})"><rect x="${-w / 2}" y="-2.6" width="${w}" height="5.2" rx="1" fill="#2d3337" stroke="${INK}" stroke-width=".45"/>${g}</g>`;
}

// ---------- the machines (id → crop, muscles, machine part + move) ----------
// box = [x, y, size] in body units; hit = red; soft = pink helpers.
export const MACHINES = [
  // Chest
  { id: 'chest-press', name: 'Chest Press', group: 'chest', view: 'front', box: [4, 20, 92], hit: ['chest'], soft: ['front-deltoids', 'triceps'],
    part: p => `${leverGrip(20 - p * 8, 56, -1, 14, true)}${leverGrip(80 + p * 8, 56, 1, 14, true)}${arrow(9, 72, 19, 64)}${arrow(91, 72, 81, 64)}` },
  { id: 'pec-fly', name: 'Pec Fly', group: 'chest', view: 'front', box: [-4, 16, 108], hit: ['chest'], soft: ['front-deltoids'],
    part: p => { const x = 4 + p * 20; return `${tube(`M${x},${52} L${x},${30} L${x - 4},${22}`, 1.8)}${grip(x, 56, 10, 90)}${tube(`M${100 - x},${52} L${100 - x},${30} L${104 - x},${22}`, 1.8)}${grip(100 - x, 56, 10, 90)}${hub(x - 4, 22)}${hub(104 - x, 22)}${arc(50, 70, 40, 200, 235)}${arc(50, 70, 40, 340, 305)}`; } },
  { id: 'decline-press', name: 'Decline Press', group: 'chest', view: 'front', box: [4, 24, 92], hit: ['chest'], soft: ['triceps'],
    part: p => `${leverGrip(22 - p * 6, 66, -1, 14, true)}${leverGrip(78 + p * 6, 66, 1, 14, true)}${arrow(10, 70, 18, 80)}${arrow(90, 70, 82, 80)}` },
  { id: 'smith-incline-press', name: 'Smith Incline Press', group: 'chest', view: 'front', box: [-2, -4, 104], hit: ['chest'], soft: ['front-deltoids', 'triceps'],
    part: p => `${rails(4, 96, -2, 98)}${barbell(1, 99, 40 - p * 24)}${arrow(14, 60, 14, 48)}${arrow(86, 60, 86, 48)}` },
  { id: 'db-bench-press', name: 'Dumbbell Bench Press', group: 'chest', view: 'front', box: [0, 14, 100], hit: ['chest'], soft: ['triceps', 'front-deltoids'],
    part: p => `${dumbbell(18 + p * 8, 48 - p * 14, 0)}${dumbbell(82 - p * 8, 48 - p * 14, 0)}${arrow(10, 64, 10, 50)}${arrow(90, 64, 90, 50)}` },
  // Back
  { id: 'lat-pulldown', name: 'Lat Pulldown', group: 'back', view: 'back', box: [4, -16, 92], hit: ['upper-back'], soft: ['back-deltoids'],
    part: p => { const y = -3 + p * 8; return `${pulley(50, -10)}${line(50, -6, 50, y - 3.2)}${latBar(y)}${arrow(15, y + 9, 15, y + 21)}${arrow(85, y + 9, 85, y + 21)}`; } },
  { id: 'chin-assist', name: 'Chin Assist', group: 'back', view: 'back', box: [4, -16, 92], hit: ['upper-back'], soft: ['back-deltoids', 'biceps'],
    part: p => `${tube('M6,-6 L22,-2 L22,4', 2)}${tube('M94,-6 L78,-2 L78,4', 2)}${grip(18, -3, 9, 15)}${grip(82, -3, 9, -15)}${arrow(12, 40 + (1 - p) * 4, 12, 28 + (1 - p) * 4)}${arrow(88, 40 + (1 - p) * 4, 88, 28 + (1 - p) * 4)}` },
  { id: 'seated-row', name: 'Seated Row', group: 'back', view: 'back', box: [4, 18, 92], hit: ['upper-back'], soft: ['back-deltoids', 'trapezius'],
    part: p => `${leverGrip(14 + p * 5, 92, -1)}${leverGrip(86 - p * 5, 92, 1)}${arrow(24, 58, 38, 58)}${arrow(76, 58, 62, 58)}` },
  { id: 'cable-low-row', name: 'Cable Low Row', group: 'back', view: 'back', box: [4, 18, 92], hit: ['upper-back'], soft: ['back-deltoids', 'biceps'],
    part: p => `${line(50, 120, 50, 104 - p * 4)}${vHandle(50, 98 - p * 4)}${arrow(24, 58, 38, 58)}${arrow(76, 58, 62, 58)}` },
  { id: 'rear-delt', name: 'Rear Delt Fly', group: 'back', view: 'back', box: [-4, 10, 108], hit: ['back-deltoids'], soft: ['upper-back', 'trapezius'],
    part: p => { const x = 14 - p * 12; return `${tube(`M${x},${44} L${x + 8},${24}`, 1.8)}${grip(x, 48, 10, 90)}${hub(x + 8, 24)}${tube(`M${100 - x},${44} L${92 - x},${24}`, 1.8)}${grip(100 - x, 48, 10, 90)}${hub(92 - x, 24)}${arc(50, 70, 42, 235, 200)}${arc(50, 70, 42, 305, 340)}`; } },
  { id: 'shrug', name: 'Shrug', group: 'back', view: 'back', box: [4, 4, 92], hit: ['trapezius'], soft: ['back-deltoids'],
    part: p => `${dumbbell(8, 92 - p * 6, 90, .9)}${dumbbell(92, 92 - p * 6, 90, .9)}${arrow(30, 40, 30, 28)}${arrow(70, 40, 70, 28)}` },
  { id: 'db-row', name: 'Dumbbell Row', group: 'back', view: 'back', box: [-2, 14, 100], hit: ['upper-back'], soft: ['back-deltoids', 'biceps'],
    part: p => `${dumbbell(8, 96 - p * 26, 90, .9)}${arrow(16, 96, 16, 80)}` },
  // Shoulders
  { id: 'shoulder-press', name: 'Shoulder Press', group: 'shoulders', view: 'front', box: [4, -10, 92], hit: ['front-deltoids'], soft: ['triceps'],
    part: p => { const y = 26 - p * 18; return `${tube(`M18,${y + 5} L12,${y + 20}`, 1.8)}${grip(18, y, 10, 90)}${tube(`M82,${y + 5} L88,${y + 20}`, 1.8)}${grip(82, y, 10, 90)}${hub(12, y + 20)}${hub(88, y + 20)}${arrow(8, 22, 8, 8)}${arrow(92, 22, 92, 8)}`; } },
  { id: 'face-pull', name: 'Face Pull', group: 'shoulders', view: 'back', box: [4, -14, 92], hit: ['back-deltoids'], soft: ['trapezius', 'upper-back'],
    part: p => `${pulley(50, -9)}${rope(50, -5, 6, 10 + p * 10)}${arrow(30, 12, 16, 12)}${arrow(70, 12, 84, 12)}` },
  { id: 'db-lateral-raise', name: 'Lateral Raise', group: 'shoulders', view: 'front', box: [-6, 14, 112], hit: ['front-deltoids'], soft: [],
    part: p => `${dumbbell(4 - p * 4, 96 - p * 30, 90, .9)}${dumbbell(96 + p * 4, 96 - p * 30, 90, .9)}${arc(28, 40, 30, 150, 190)}${arc(72, 40, 30, 30, -10)}` },
  // Arms
  { id: 'dependent-curl', name: 'Dependent Curl', group: 'arms', view: 'front', box: [-6, 30, 112], hit: ['biceps'], soft: ['forearm'],
    part: p => { const y = 96 - p * 30; return `${grip(4, y, 9, 0)}${tube(`M0,${y} L-4,${y + 3}`, 1.6)}${grip(96, y, 9, 0)}${tube(`M100,${y} L104,${y + 3}`, 1.6)}${arc(16, 70, 20, 110, 195)}${arc(84, 70, 20, 70, -15)}`; } },
  { id: 'dip-assist', name: 'Dip Assist', group: 'arms', view: 'front', box: [0, 30, 100], hit: ['triceps'], soft: ['chest', 'front-deltoids'],
    part: p => `${tube('M-2,96 L12,96', 2)}${tube('M102,96 L88,96', 2)}${grip(6, 96, 9, 0)}${grip(94, 96, 9, 0)}${pad(50, 126 - p * 6, 30, 6)}${arrow(14, 54, 14, 68)}${arrow(86, 54, 86, 68)}` },
  { id: 'pushdown', name: 'Triceps Pushdown', group: 'arms', view: 'front', box: [4, 36, 92], hit: ['triceps'], soft: ['forearm'],
    part: p => { const y = 82 + p * 14; return `${line(50, 36, 50, y - 2)}${tube(`M38,${y + 2} L44,${y} L56,${y} L62,${y + 2}`, 1.8)}${grip(40, y + 1.4, 6, 18)}${grip(60, y + 1.4, 6, -18)}${arrow(30, 76, 30, 90)}${arrow(70, 76, 70, 90)}`; } },
  { id: 'db-curl', name: 'Dumbbell Curl', group: 'arms', view: 'front', box: [-6, 30, 112], hit: ['biceps'], soft: ['forearm'],
    part: p => `${dumbbell(4, 98 - p * 30, 0, .9)}${dumbbell(96, 98 - p * 30, 0, .9)}${arc(16, 70, 20, 110, 195)}${arc(84, 70, 20, 70, -15)}` },
  { id: 'hammer-curl', name: 'Hammer Curl', group: 'arms', view: 'front', box: [-6, 30, 112], hit: ['forearm'], soft: ['biceps'],
    part: p => `${dumbbell(4, 98 - p * 28, 90, .9)}${dumbbell(96, 98 - p * 28, 90, .9)}${arc(16, 70, 20, 110, 195)}${arc(84, 70, 20, 70, -15)}` },
  // Legs
  { id: 'leg-press', name: 'Leg Press', group: 'legs', view: 'front', box: [3, 96, 94], hit: ['quadriceps'], soft: ['abductors', 'calves'],
    part: p => `${footPlate(50, 178 + p * 8, 62)}${arrow(12, 150, 12, 166)}${arrow(88, 150, 88, 166)}` },
  { id: 'leg-extension', name: 'Leg Extension', group: 'legs', view: 'front', box: [3, 96, 94], hit: ['quadriceps'], soft: ['knees'],
    part: p => `${roller(22, 78, 180 - p * 14)}${arrow(12, 176, 12, 160)}${arrow(88, 176, 88, 160)}` },
  { id: 'leg-curl', name: 'Seated Leg Curl', group: 'legs', view: 'back', box: [3, 110, 94], hit: ['hamstring'], soft: ['calves', 'gluteal'],
    part: p => `${roller(22, 78, 190 + p * 8)}${arrow(12, 176, 12, 192)}${arrow(88, 176, 88, 192)}` },
  { id: 'hip-adductor', name: 'Hip Adductor', group: 'legs', view: 'front', box: [12, 72, 76], hit: ['abductors'], soft: [],
    part: p => { const g = 6 - p * 4; return `${kneePad(50 - g - 5.5, 128, -1)}${kneePad(50 + g + 5.5, 128, 1)}${arrow(22, 112, 33, 112)}${arrow(78, 112, 67, 112)}`; } },
  { id: 'hack-squat', name: 'Hack Squat', group: 'legs', view: 'front', box: [-25, -2, 150], hit: ['quadriceps'], soft: ['abductors', 'calves'],
    part: p => `${pad(31, 34, 14, 7, -18)}${pad(69, 34, 14, 7, 18)}${tube('M22,38 L22,30', 1.8)}${tube('M78,38 L78,30', 1.8)}${grip(22, 26, 7, 90)}${grip(78, 26, 7, 90)}${arrow(-10, 70 + p * 6, -10, 90 + p * 6)}${arrow(110, 70 + p * 6, 110, 90 + p * 6)}` },
  { id: 'leg-press-45', name: 'Leg Press 45°', group: 'legs', view: 'front', box: [3, 96, 94], hit: ['quadriceps'], soft: ['abductors', 'calves'],
    part: p => `${footPlate(50, 180 + p * 6, 66, -6)}${plate(14, 182 + p * 6, 18)}${plate(86, 178 + p * 6, 18)}${arrow(14, 146, 8, 164)}${arrow(86, 146, 92, 164)}` },
  { id: 'barbell-squat', name: 'Barbell Squat', group: 'legs', view: 'front', box: [-25, -2, 150], hit: ['quadriceps'], soft: ['abductors'],
    part: p => `${barbell(-20, 120, 30 + p * 6, 20)}${arrow(-12, 70, -12, 92)}${arrow(112, 70, 112, 92)}` },
  { id: 'smith-calf-raise', name: 'Smith Calf Raise', group: 'legs', view: 'back', box: [4, 128, 92], hit: ['calves', 'left-soleus', 'right-soleus'], soft: [],
    part: p => `${step(50, 212 - p * 4, 64)}${arrow(12, 196, 12, 182)}${arrow(88, 196, 88, 182)}` },
  // Glutes
  { id: 'hip-thrust', name: 'Hip Thrust', group: 'glutes', view: 'back', box: [8, 72, 84], hit: ['gluteal'], soft: ['hamstring'],
    part: p => `${pad(50, 104 - p * 8, 54, 7)}${hub(20, 104 - p * 8)}${hub(80, 104 - p * 8)}${arrow(14, 140, 14, 124)}${arrow(86, 140, 86, 124)}` },
  { id: 'hip-abductor', name: 'Hip Abductor', group: 'glutes', view: 'back', box: [4, 84, 92], hit: ['gluteal'], soft: [],
    part: p => { const g = 2 + p * 5; return `${kneePad(24 - g, 150, 1)}${kneePad(76 + g, 150, -1)}${arrow(30, 134, 16, 134)}${arrow(70, 134, 84, 134)}`; } },
  { id: 'squat-lunge', name: 'Squat / Lunge', group: 'glutes', view: 'front', box: [-25, -2, 150], hit: ['quadriceps'], soft: ['abductors'],
    part: p => `${pad(31, 34, 14, 7, -18)}${pad(69, 34, 14, 7, 18)}${tube('M14,42 L4,42', 1.6)}${grip(4, 46, 7, 90)}${tube('M86,42 L96,42', 1.6)}${grip(96, 46, 7, 90)}${arrow(-10, 70 + p * 6, -10, 90 + p * 6)}${arrow(110, 70 + p * 6, 110, 90 + p * 6)}` },
  { id: 'perfect-squat', name: 'Perfect Squat', group: 'glutes', view: 'back', box: [-25, 4, 150], hit: ['gluteal'], soft: ['hamstring'],
    part: p => `${pad(32, 30, 14, 7, -18)}${pad(68, 30, 14, 7, 18)}${tube('M20,40 L8,46', 1.8)}${grip(8, 50, 7, 90)}${tube('M80,40 L92,46', 1.8)}${grip(92, 50, 7, 90)}${arrow(-10, 80 + p * 6, -10, 100 + p * 6)}${arrow(110, 80 + p * 6, 110, 100 + p * 6)}` },
  { id: 'cable-kickback', name: 'Cable Kickback', group: 'glutes', view: 'back', box: [8, 86, 84], hit: ['gluteal'], soft: ['hamstring'],
    part: p => `<rect x="54" y="${164 - p * 6}" width="14" height="4.4" rx="1.6" fill="#2b2f33" stroke="${INK}" stroke-width=".4"/>${line(61, 168 - p * 6, 84, 176)}${pulley(86, 174)}${arc(70, 150, 16, 70, 20)}` },
  { id: 'barbell-rdl', name: 'Romanian Deadlift', group: 'glutes', view: 'back', box: [-25, 34, 150], hit: ['hamstring'], soft: ['gluteal', 'lower-back'],
    part: p => `${barbell(-20, 120, 104 + p * 26, 20)}${arrow(-12, 150, -12, 130)}${arrow(112, 150, 112, 130)}` },
  // Core
  { id: 'knee-raise', name: 'Knee Raise', group: 'core', view: 'front', box: [-25, 20, 150], hit: ['abs'], soft: ['obliques', 'quadriceps'],
    part: p => `${pad(13, 52, 16, 6)}${pad(87, 52, 16, 6)}${grip(4, 46, 7, 90)}${grip(96, 46, 7, 90)}${arrow(-8, 150 - p * 4, -8, 128 - p * 4)}${arrow(108, 150 - p * 4, 108, 128 - p * 4)}` },
  { id: 'cable-crunch', name: 'Cable Crunch', group: 'core', view: 'front', box: [6, -6, 88], hit: ['abs'], soft: ['obliques'],
    part: p => `${pulley(50, -2)}${rope(50, 2, 10 + p * 8, 12)}${arrow(14, 50, 14, 66)}${arrow(86, 50, 86, 66)}` },
  { id: 'woodchop', name: 'Cable Woodchop', group: 'core', view: 'front', box: [-4, 6, 108], hit: ['obliques'], soft: ['abs'],
    part: p => { const x = 92 - p * 72, y = 22 + p * 70; return `${pulley(100, 12)}${line(98, 15, x + 2, y - 2)}${grip(x, y, 8, 45)}${arrow(84, 40, 58, 74)}`; } },
  // Cardio
  { id: 'elliptical', name: 'Elliptical', group: 'cardio', view: 'front', box: [-25, 34, 150], hit: ['quadriceps', 'calves'], soft: ['biceps', 'triceps', 'front-deltoids', 'chest'],
    part: p => `${tube(`M${4 + p * 4},${60} L${-4 + p * 4},${140}`, 2)}${grip(4 + p * 4, 66, 10, 80)}${tube(`M${96 - p * 4},${60} L${104 - p * 4},${140}`, 2)}${grip(96 - p * 4, 66, 10, 100)}${footPlate(34, 180 - p * 6, 14)}${footPlate(66, 174 + p * 6, 14)}${arc(50, 120, 60, 200, 250)}${arc(50, 120, 60, 340, 290)}` },
  { id: 'climbmill', name: 'ClimbMill', group: 'cardio', view: 'front', box: [-25, 40, 150], hit: ['quadriceps', 'calves'], soft: ['abductors'],
    part: p => `${tube('M-6,60 L-6,150', 2)}${tube('M106,60 L106,150', 2)}${grip(-6, 70, 12, 90)}${grip(106, 70, 12, 90)}${step(50, 182 + p * 4, 70)}${step(50, 172 + p * 4, 70)}${arrow(-16, 120, -16, 100)}${arrow(116, 120, 116, 100)}` },
];

export const GROUP_COLOR = { chest: '#e07b2e', back: '#3b82c4', shoulders: '#7a5af0', arms: '#d04a7a', legs: '#12a366', glutes: '#b07a00', core: '#0a9c97', cardio: '#e5484d' };

// ---------- render ----------
export function thumbSVG(id, phase = 0.7, px = 234) {
  const m = MACHINES.find(x => x.id === id); if (!m) return '';
  const [bx, by, bs] = m.box; K = bs / 92; UID++;
  const side = m.view === 'back' ? 'posterior' : 'anterior', pulse = 0.55 + 0.45 * phase;
  const poly = (o, fill, extra = '') => o.p.map(pt => `<polygon points="${pt}" fill="${fill}" stroke="#fff" stroke-width=".7" stroke-linejoin="round" ${extra}/>`).join('');
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx} ${by} ${bs} ${bs}" width="${px}" height="${px}" role="img" aria-label="${m.name}">
  <defs>
    <radialGradient id="mus${UID}" cx="45%" cy="35%" r="80%"><stop offset="0" stop-color="#ff6b6b"/><stop offset=".6" stop-color="#e0303a"/><stop offset="1" stop-color="#a3161f"/></radialGradient>
    <linearGradient id="metal${UID}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9dfe3"/><stop offset=".45" stop-color="#8e989e"/><stop offset="1" stop-color="#4b5459"/></linearGradient>
    <linearGradient id="pad${UID}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a5257"/><stop offset=".4" stop-color="#2d3337"/><stop offset="1" stop-color="#1c2023"/></linearGradient>
    <linearGradient id="roll${UID}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6267"/><stop offset=".35" stop-color="#2d3337"/><stop offset="1" stop-color="#15191b"/></linearGradient>
    <filter id="gl${UID}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${1.6 * K}"/></filter>
  </defs>
  <rect x="${bx - 10}" y="${by - 10}" width="${bs + 20}" height="${bs + 20}" fill="#fff"/>`;
  for (const o of BODY[side]) if (!m.hit.includes(o.m)) s += poly(o, m.soft.includes(o.m) ? '#f6c9cb' : '#e3e9eb');
  for (const o of BODY[side]) if (m.hit.includes(o.m)) s += `<g filter="url(#gl${UID})" opacity="${0.5 * pulse}">${poly(o, RED)}</g>` + poly(o, `url(#mus${UID})`, `opacity="${pulse}"`);
  return s + m.part(phase) + '</svg>';
}
