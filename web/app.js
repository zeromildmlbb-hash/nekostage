/* NEKOSTAGE prototype 0.1 — web front end (Three.js r128).
   Semua yang bisa diubah tanpa compile ada di file ini dan di folder assets/. */
'use strict';

// ---------------------------------------------------------------- data
const A = 'assets/';
const EXPR = ['normal','blink','sing_soft','sing','shout','happy','focus','surprised','passion'];
const MEMBERS = [
  { id:'riku', skinIdx:2, name:'RIKU', role:'Drum',     skin:'#f7c8a0', inst:'drums',  pos:[0, 0.72, -2.55],
    outfits:['stage','street','hoodie','sport','denim','camo'], styles:['cherry','midnight','pearl','electronic'] },
  { id:'sora', skinIdx:3, name:'SORA', role:'Keyboard', skin:'#efc59c', inst:'keys',   pos:[-3.3, 0, -1.3],
    outfits:['default','suit','turtleneck','tux','polo','zip_hoodie','vest'], styles:['red_stage','black_synth','keytar','grand_piano'] },
  { id:'kai', skinIdx:2,  name:'KAI',  role:'Gitar',    skin:'#f3c49c', inst:'guitar', pos:[-1.9, 0, 0.1],
    outfits:['default','leather','aloha','cozy','track','punk','velvet'], styles:['orange','singlecut','metal_v','pink_strat','acoustic'] },
  { id:'neko', skinIdx:1, name:'NEKO', role:'Vokal',    skin:'#fde2cf', inst:'mic',    pos:[0, 0, 0.9],
    outfits:['default','idol','cat_tee','sailor','yukata','rocker','cheer'], styles:['classic','vintage','wireless','sparkle'] },
  { id:'mira', skinIdx:2, name:'MIRA', role:'Bass',     skin:'#f1c7a0', inst:'bass',   pos:[2.0, 0, 0.1],
    outfits:['default','moon','overall','varsity','goth','sporty','cardigan'], styles:['navy','red_classic','white_jazz','black_5string'] },
];
const STYLE_NAMES = { cherry:'Cherry red', midnight:'Midnight black', pearl:'White pearl', electronic:'Elektrik',
  red_stage:'Stage merah', black_synth:'Synth hitam', keytar:'Keytar', grand_piano:'Grand piano',
  orange:'Orange', singlecut:'Singlecut', metal_v:'Metal V', pink_strat:'Pink strat', acoustic:'Akustik',
  classic:'Mic klasik', vintage:'Mic vintage', wireless:'Mic wireless', sparkle:'Mic sparkle',
  navy:'Navy', red_classic:'Merah klasik', white_jazz:'White jazz', black_5string:'Hitam 5 senar' };
MEMBERS.forEach(m => { m.outfit = m.outfits[0]; m.style = m.styles[0]; });
// stage presets: where the LED goes on each backdrop, how tall the side pieces are, and what fits with it
const STAGES = {
  festival:{ name:'FESTIVAL',   led:{ y:2.6, w:9.2, h:5.18 }, sideH:6.4, sideX:6.4, crowd:'festival', palette:0, bg:'#07070a', frontY:-0.05 },
  club:    { name:'CLUB',       led:{ y:5.4, w:7.2, h:4.05 }, sideH:3.6, sideX:5.4, crowd:'metal',    palette:2, bg:'#0a0607', frontY:-0.05 },
  idol:    { name:'IDOL ARENA', led:{ y:3.5, w:9.8, h:2.95 }, sideH:4.4, sideX:6.0, crowd:'idol',     palette:1, bg:'#0b0810', frontY:-0.05, extra:[{ img:'balloons.png', h:2.0, x:-5.0, z:1.6 }, { img:'balloons.png', h:1.7, x:5.1, z:1.7 }] },
};
const SLEEVELESS = ['riku/stage', 'riku/sport'];
const BAND_ARMS = true;    // stubby cartoon arms on the band (set false to hide them)

const SHOTS = [
  { id:'wide',  label:'Wide' },
  { id:'med',   label:'Medium', target:true },
  { id:'mcu',   label:'Medium close', target:true },
  { id:'cu',    label:'Close up', target:true },
  { id:'low',   label:'Low angle', target:true },
  { id:'crowd', label:'Dari crowd' },
  { id:'orbit', label:'Orbit' },
];
const PALETTES = [
  ['#ff7a1a','#ffd23f','#ff3d6e'], ['#3dd6ff','#7a5cff','#ff4fd8'], ['#ff2b2b','#ffffff','#ff2b2b'], ['#4fffb0','#3d8bff','#e6ff4f'],
];

const S = {   // state
  playing:false, t:0, dur:180, bpm:124, mode:'auto', aspect:'16:9',
  camMode:'auto', shot:'wide', target:'neko', trans:'cut', shake:0.3,
  crowdPreset:'festival', density:60, energy:1.0, props:'mix', palette:0,
  fx:{ beams:true, strobe:true, smoke:true, confetti:true, led:true },
  audio:null, analyser:null, src:null, audioCtx:null, fileName:null,
};

// ---------------------------------------------------------------- three setup
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#07070a');
scene.fog = new THREE.Fog('#07070a', 16, 34);
const camera = new THREE.PerspectiveCamera(40, 16/9, 0.05, 80);
camera.position.set(0, 3.2, 11);

const loader = new THREE.TextureLoader();
const texCache = {};
// pictures imported in this session without the engine live as blob: URLs, keyed by their asset path
const BLOB = {};
const assetURL = path => BLOB[path] || A + path;
// custom pictures cut in the app are stored under assets/custom and named with a "c:" prefix in lists
const CUSTOM = { outfits:{}, faces:{}, styles:{}, crowds:[] };
const isC = v => typeof v === 'string' && v.startsWith('c:');
const outfitBase = (m, o = m.outfit) => isC(o) ? `custom/band/${m.id}/outfits/${o.slice(2)}/` : `band/${m.id}/outfits/${o}/`;
const faceBase = (m, f = m.face || 'default') => isC(f) ? `custom/band/${m.id}/faces/${f.slice(2)}/` : `band/${m.id}/`;
const crowdBase = p => isC(p) ? `custom/crowd/${p.slice(2)}/` : `crowd/${p}/`;
function tex(path){
  if (!texCache[path]) {
    const t = loader.load(assetURL(path));
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    texCache[path] = t;
  }
  return texCache[path];
}
// A flat card anchored at bottom-centre. Size set by width or height once the image is known.
function card(path, { w, h, anchor='bottom', alphaTest=0.45, depthWrite=true, flip=false } = {}){
  const g = new THREE.PlaneGeometry(1, 1);
  if (anchor === 'bottom') g.translate(0, 0.5, 0);
  else if (anchor === 'top') g.translate(0, -0.5, 0);
  const t = tex(path);
  const mat = new THREE.MeshBasicMaterial({ map:t, transparent:true, alphaTest, depthWrite, side:THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat);
  mesh.userData.size = { w:w||1, h:h||1 };
  const fit = () => {
    const ar = t.image.width / t.image.height;
    if (w) mesh.scale.set(w, w / ar, 1); else mesh.scale.set(h * ar, h, 1);
    mesh.userData.size = { w:mesh.scale.x, h:mesh.scale.y };
    if (flip) mesh.scale.x *= -1;
  };
  if (t.image && t.image.width) fit(); else { const iv = setInterval(() => { if (t.image && t.image.width){ fit(); clearInterval(iv);} }, 50); }
  return mesh;
}
function setCardTex(mesh, path){ mesh.material.map = tex(path); mesh.material.needsUpdate = true; }

// ---------------------------------------------------------------- arms
// Slim cartoon arms from assets/band/arms (upper_N / lower_N, N = skin tone), bent at the elbow with 2-bone IK.
// Gripping hands (sticks, mic, pick) are a drawn fist; open hands use the full lower-arm picture.
// Sleeves are a flat tube in the outfit colour laid over the arm.
const ARM_K = 0.14 / 100, ARM_W = 0.14;   // crowd arm sprites
const INKC = '#241726';
const SLEEVES = {   // outfit -> [type, sleeve colour]   type: long | short | none
  'riku/camo':['short','#8a8a8a'], 'riku/denim':['short','#2a2a2e'], 'riku/hoodie':['long','#2a2a2e'], 'riku/sport':['none'], 'riku/stage':['none'], 'riku/street':['long','#c0302c'],
  'kai/aloha':['short','#f08a2c'], 'kai/cozy':['long','#a3a5ab'], 'kai/default':['short','#f2f0ea'], 'kai/leather':['long','#24242a'], 'kai/punk':['short','#2a2a2e'], 'kai/track':['long','#24242a'], 'kai/velvet':['long','#7a1c2c'],
  'mira/cardigan':['short','#eee1c4'], 'mira/default':['long','#a77bd6'], 'mira/goth':['short','#222226'], 'mira/moon':['short','#222226'], 'mira/overall':['short','#f4f4f4'], 'mira/sporty':['short','#7e3fc0'], 'mira/varsity':['long','#f2f0f6'],
  'sora/default':['long','#d9a23a'], 'sora/polo':['short','#24304f'], 'sora/suit':['long','#28324f'], 'sora/turtleneck':['long','#efe0c0'], 'sora/tux':['long','#f2f2f2'], 'sora/vest':['long','#b9d4ec'], 'sora/zip_hoodie':['short','#2a2a2e'],
  'neko/cat_tee':['short','#222226'], 'neko/cheer':['none'], 'neko/default':['long','#f3ead6'], 'neko/idol':['none'], 'neko/rocker':['none'], 'neko/sailor':['long','#f6f6f6'], 'neko/yukata':['long','#f08a2c'],
};
const ARM = { L1:0.2, L2:0.18, w:0.15, ink:0.018, hand:0.27 };
const linC = c => new THREE.Color(c).convertSRGBToLinear();
const flat = c => new THREE.MeshBasicMaterial({ color:linC(c), side:THREE.DoubleSide });
function capsule(len, w){
  const r = w / 2, s = new THREE.Shape();
  s.absarc(0, 0, r, 0, Math.PI, false); s.lineTo(-r, -len); s.absarc(0, -len, r, Math.PI, Math.PI * 2, false); s.lineTo(r, 0);
  return new THREE.ShapeGeometry(s, 10);
}
// a closed fist seen from the front, drawn once per skin colour
const fistCache = {};
function fistTex(skin){
  if (fistCache[skin]) return fistCache[skin];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = INKC; x.fillStyle = skin;
  x.beginPath(); x.ellipse(64, 64, 46, 40, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  x.lineWidth = 6; x.beginPath(); x.ellipse(34, 80, 17, 13, -0.5, 0, Math.PI * 2); x.fill(); x.stroke();   // thumb
  x.lineWidth = 4.5; for (const kx of [58, 76, 93]){ x.beginPath(); x.moveTo(kx, 36); x.lineTo(kx - 2, 60); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return fistCache[skin] = t;
}
// a fist holding a drumstick that runs straight up through it (up = toward the stick tip):
// fingers curl across the stick, knuckles on the right, the thumb lies over the stick at the top
const gripCache = {};
function gripTex(skin){
  if (gripCache[skin]) return gripCache[skin];
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INKC; x.fillStyle = skin;
  const rr = (x0, y0, w, h, r) => { x.beginPath(); x.moveTo(x0 + r, y0); x.arcTo(x0 + w, y0, x0 + w, y0 + h, r); x.arcTo(x0 + w, y0 + h, x0, y0 + h, r); x.arcTo(x0, y0 + h, x0, y0, r); x.arcTo(x0, y0, x0 + w, y0, r); x.closePath(); };
  // curled fingers: four stacked rounded bars, knuckle ends on the right
  for (let i = 3; i >= 0; i--){ rr(38, 40 + i * 15, 62, 19, 9); x.lineWidth = 6; x.fill(); x.stroke(); }
  // back of the hand / palm block on the left, behind the thumb
  rr(30, 38, 34, 62, 14); x.lineWidth = 6; x.fill(); x.stroke();
  // thumb over the stick, pointing toward the tip
  x.beginPath(); x.ellipse(56, 38, 13, 21, 0.35, 0, Math.PI * 2); x.lineWidth = 6; x.fill(); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return gripCache[skin] = t;
}
// fretting hand seen from the audience: palm under the neck, four fingers curling up across the fretboard
const FRET_PALM_Y = 122;   // palm centre in the 128x160 picture; the hand's pivot sits there
const fretCache = {};
function fretTex(skin){
  if (fretCache[skin]) return fretCache[skin];
  const c = document.createElement('canvas'); c.width = 128; c.height = 160; const x = c.getContext('2d');
  x.lineJoin = x.lineCap = 'round'; x.strokeStyle = INKC; x.fillStyle = skin;
  const finger = (bx, tx, ty, w) => {   // a capsule from the palm (bx, 118) to the tip (tx, ty)
    const a = Math.atan2(ty - 118, tx - bx), nx = Math.sin(a) * w / 2, ny = -Math.cos(a) * w / 2;
    x.beginPath(); x.moveTo(bx + nx, 118 + ny); x.lineTo(tx + nx, ty + ny);
    x.arc(tx, ty, w / 2, a - Math.PI / 2, a + Math.PI / 2, true); x.lineTo(bx - nx, 118 - ny); x.closePath();
    x.lineWidth = 6; x.fill(); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(tx - nx * 0.7 + (bx - tx) * 0.22, ty - ny * 0.7 + (118 - ty) * 0.22); x.lineTo(tx + nx * 0.7 + (bx - tx) * 0.22, ty + ny * 0.7 + (118 - ty) * 0.22); x.stroke();   // knuckle crease
  };
  finger(34, 30, 50, 19); finger(54, 52, 36, 20); finger(74, 74, 38, 20); finger(94, 98, 52, 18);
  x.lineWidth = 7; x.beginPath(); x.ellipse(64, FRET_PALM_Y, 38, 23, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return fretCache[skin] = t;
}
function thumbTex(skin){
  const k = 'thumb' + skin; if (fretCache[k]) return fretCache[k];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.strokeStyle = INKC; x.fillStyle = skin; x.lineWidth = 6; x.beginPath(); x.ellipse(32, 34, 17, 23, 0, 0, Math.PI * 2); x.fill(); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return fretCache[k] = t;
}
// a plane showing rows f0..f1 (0 = top) of a picture, hanging down from its top edge
function cropCard(path, w, h, f0, f1){
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, -0.5, 0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - (f0 + (1 - uv.getY(i)) * (f1 - f0)));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map:tex(path), transparent:true, alphaTest:0.45, side:THREE.DoubleSide }));
  m.scale.set(w, h, 1); return m;
}
const SKIN_HEX = { 1:'#fde2cf', 2:'#f3c49c', 3:'#efc59c', 4:'#d9a06a', 5:'#c68654', 6:'#8f5a36' };
// Arm = upper segment (shoulder..elbow) + forearm (elbow..wrist), each stretched to the length it needs
// (a forearm pointing at the camera looks shorter, like in a drawing), and a hand that keeps its size.
function makeArm(m, side){
  const [type, col] = SLEEVES[m.id + '/' + m.outfit] || ['long', '#888888'];
  // RIKU (drums) has his own arm look tuned to the reference; the others keep the earlier look
  const big = m.inst === 'drums';
  const g = new THREE.Group(), N = m.skinIdx, A = `band/arms/`, w = big ? ARM.w : 0.1, HS = big ? ARM.hand : 0.15;
  const up = new THREE.Group(), lo = new THREE.Group(), hand = new THREE.Group(); g.add(up, lo, hand);
  // unit-length segments (scaled along y each frame); the skin pictures keep their round ends
  let upS, loS;
  if (big){
    // RIKU: drawn arms instead of picture pieces: one skin tube with an ink edge, the forearm narrowing to the wrist;
    // the round elbow disc below joins the two into one smooth bent arm
    const skinC = SKIN_HEX[N] || m.skin;
    const tube = (wt, wb) => { const q = new THREE.Shape(); q.moveTo(-wt / 2, 0); q.lineTo(wt / 2, 0); q.lineTo(wb / 2, -1); q.lineTo(-wb / 2, -1); q.lineTo(-wt / 2, 0); return new THREE.ShapeGeometry(q); };
    const pair = (G, wt, wb, z) => { const o = new THREE.Mesh(tube(wt + ARM.ink * 2, wb + ARM.ink * 2), flat(INKC)), f = new THREE.Mesh(tube(wt, wb), flat(skinC)); o.position.z = z; f.position.z = z + 0.0006; G.add(o, f); return f; };
    upS = pair(up, w, w * 0.94, 0); loS = pair(lo, w * 0.94, w * 0.74, 0.002);
  } else {
    upS = cropCard(A + `upper_${N}.png`, w * 1.1, 1, 0.08, 0.92); up.add(upS);
    loS = cropCard(A + `lower_${N}.png`, w * 1.05, 1, 0.04, 0.62); loS.position.z = 0.002; lo.add(loS);
  }
  if (type !== 'none'){
    // sleeve on the upper arm: a tube that flares a little toward its opening
    const len = type === 'short' ? 0.55 : 1, sh = (ww, l) => { const q = new THREE.Shape(); q.moveTo(-ww * 0.45, 0); q.lineTo(ww * 0.45, 0); q.lineTo(ww * 0.55, -l); q.lineTo(-ww * 0.55, -l); q.lineTo(-ww * 0.45, 0); return new THREE.ShapeGeometry(q); };
    const sw = big ? 1.18 : 1.35; const o = new THREE.Mesh(sh(w * sw + ARM.ink * 2, len + 0.02), flat(INKC)), f = new THREE.Mesh(sh(w * sw, len), flat(col));
    o.position.z = 0.001; f.position.z = 0.0015; up.add(o, f); }
  if (type === 'long'){ const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), flat(INKC)), f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), flat(col));
    const lw = big ? 1.1 : 1.2; o.scale.set(w * lw + ARM.ink * 2, 0.86, 1); f.scale.set(w * lw, 0.84, 1); o.position.z = 0.003; f.position.z = 0.0035; lo.add(o, f); }
  // shoulder cap: round end of the sleeve (or skin) so the joint with the body is clean
  const capC = type === 'none' ? (SKIN_HEX[N] || m.skin) : col;
  const cap = new THREE.Group(); const cr = big || type === 'none' ? 0.5 : 0.66; const co = new THREE.Mesh(new THREE.CircleGeometry(w * cr + ARM.ink, 20), flat(INKC)), cf = new THREE.Mesh(new THREE.CircleGeometry(w * cr, 20), flat(capC));
  // RIKU: the drawn arm tube is cut flat at the top; the cap rounds it into a shoulder (it sits behind the shirt with the arm)
  co.position.z = 0.0005; cf.position.z = 0.0018; cap.add(co, cf); g.add(cap);
  // elbow joint: ink disc below the segments, fill disc above them, so the bend reads as one smooth arm
  const elC = type === 'long' ? col : (SKIN_HEX[N] || m.skin);
  // RIKU: the fill disc is exactly as wide as the arm, so the bend has no ring around it
  const elR = big ? (type === 'long' ? 0.58 : 0.485) : (type === 'long' ? 0.58 : 0.44);
  const el = new THREE.Group(); const eo = new THREE.Mesh(new THREE.CircleGeometry(w * 0.5 + ARM.ink * (big ? 1 : 0.8), 24), flat(INKC)), ef = new THREE.Mesh(new THREE.CircleGeometry(w * elR, 24), flat(elC));
  eo.position.z = -0.001; ef.position.z = 0.0045; el.add(eo, ef); g.add(el);
  // RIKU's fist grips the stick: the picture's up axis is turned along the stick each frame (see the drum pose)
  const FS = big ? 0.2 : HS;
  const fist = new THREE.Mesh(new THREE.PlaneGeometry(FS, FS), new THREE.MeshBasicMaterial({ map:(big ? gripTex : fistTex)(SKIN_HEX[N] || m.skin), transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
  if (big && side < 0) fist.scale.x = -1;   // knuckles on the outer side for both hands
  const open = cropCard(A + `lower_${N}.png`, HS * 0.95, HS * 1.25, 0.6, 1); open.position.y = HS * 0.12;
  if (side > 0){ upS.scale.x *= -1; loS.scale.x *= -1; open.scale.x *= -1; }
  fist.position.z = open.position.z = 0.006; hand.add(fist, open);
  // fretting hand (guitar / bass): pivot at the palm, fingers point along local +y; the thumb tip sits behind the neck
  const skinC = SKIN_HEX[N] || m.skin, fh = HS * 1.25, px = fh / 160;
  const fret = new THREE.Group(); fret.visible = false; hand.add(fret);
  const fpl = new THREE.Mesh(new THREE.PlaneGeometry(HS, fh), new THREE.MeshBasicMaterial({ map:fretTex(skinC), transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
  // the arm itself is placed behind the instrument; only this hand plane comes forward over the neck
  fpl.position.set(0, (FRET_PALM_Y - 80) * px, 0.06); fret.add(fpl);
  const thumb = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.045), new THREE.MeshBasicMaterial({ map:thumbTex(skinC), transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
  thumb.position.set(-0.012, 0.1, 0); fret.add(thumb);
  g.userData = { up, lo, hand, cap, el, fist, open, fret, side, mid:m.id, big };
  return g;
}
// place an arm: shoulder (sx,sy) -> elbow (ex,ey) -> wrist (hx,hy); grip = closed fist, otherwise open hand
// POSE: hand-made adjustments from the pose editor, per member and arm: { e:[dx,dy] elbow, h:[dx,dy] hand }
const POSE = {};
function poseArm(arm, sx, sy, ex, ey, hx, hy, z, grip = true){
  const U = arm.userData; arm.visible = BAND_ARMS;
  const P = POSE[U.mid] && POSE[U.mid][U.side < 0 ? 'L' : 'R'];
  if (P){ if (P.e){ ex += P.e[0]; ey += P.e[1]; } if (P.h){ hx += P.h[0]; hy += P.h[1]; } }
  const rot = (vx, vy) => Math.atan2(vx, -vy);
  // arms never stretch: segments are capped at their real length (they may only look shorter, pointing at the camera)
  let l1 = Math.hypot(ex - sx, ey - sy); if (U.big && l1 > ARM.L1 * 1.05){ const k = ARM.L1 * 1.05 / l1; ex = sx + (ex - sx) * k; ey = sy + (ey - sy) * k; l1 = ARM.L1 * 1.05; }
  let l2 = Math.hypot(hx - ex, hy - ey); if (U.big && l2 > ARM.L2 * 1.08){ const k = ARM.L2 * 1.08 / l2; hx = ex + (hx - ex) * k; hy = ey + (hy - ey) * k; l2 = ARM.L2 * 1.08; }
  l1 = Math.max(0.05, l1); l2 = Math.max(0.04, l2);
  // depth: the shoulder sits on the body, the hand at the instrument, the elbow in between,
  // so from a low or side camera the arm still grows out of the shoulder instead of floating in front of it
  // RIKU (tank top): shoulder and elbow sit just behind the shirt (body z 0.02), so the armhole edge covers the top of the arm
  const zs = U.big ? -0.01 : 0.05, zh = z, ze = U.big ? 0.005 : zs + (zh - zs) * 0.55;
  // turn in the picture plane first, then tilt toward the camera (never flips, even pointing straight up)
  const seg = (G, ax, ay, az, bx, by, bz) => { const l = Math.hypot(bx - ax, by - ay), dz = bz - az;
    G.position.set(ax, ay, az); G.rotation.set(-Math.atan2(dz, Math.max(1e-4, l)), 0, rot(bx - ax, by - ay), 'ZYX'); G.scale.y = Math.max(0.04, Math.hypot(l, dz)); };
  seg(U.up, sx, sy, zs, ex, ey, ze);
  seg(U.lo, ex, ey, ze, hx, hy, zh);
  U.cap.position.set(sx, sy, zs); U.el.position.set(ex, ey, ze);
  U.hand.position.set(hx, hy, zh); U.hand.rotation.set(0, 0, rot(hx - ex, hy - ey) * (grip ? 0.3 : 1));
  U.fist.visible = grip; U.open.visible = !grip; if (U.fret) U.fret.visible = false;
  arm.position.z = 0;
  U.handXY = [hx, hy];
}
// old call style (shoulder -> hand): the elbow hangs at the side of the body, below the shoulder
function aimArm(arm, x1, y1, x2, y2, z, grip = true){
  const sd = arm.userData.side;
  const ex = x1 + sd * 0.05, ey = Math.min(y1 - ARM.L1 * 0.85, (y1 + y2) / 2 + 0.06);
  poseArm(arm, x1, y1, ex, ey, x2, y2, z, grip);
}
// a drumstick held in the hand
function makeStick(){
  const c = document.createElement('canvas'); c.width = 24; c.height = 256; const x = c.getContext('2d');
  x.lineCap = 'round'; x.strokeStyle = '#241726'; x.lineWidth = 16; x.beginPath(); x.moveTo(12, 12); x.lineTo(12, 244); x.stroke();
  x.strokeStyle = '#e8bf86'; x.lineWidth = 9; x.beginPath(); x.moveTo(12, 12); x.lineTo(12, 244); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map:t, transparent:true, alphaTest:0.4, side:THREE.DoubleSide }));
  m.scale.set(0.045, 0.55, 1); return m;
}
// main colour of an outfit, taken from the side of the torso image
function outfitColor(path, cb){
  const t = tex(path);
  const go = () => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d');
    const im = t.image; x.drawImage(im, im.width * 0.14, im.height * 0.45, 4, 4, 0, 0, 1, 1);
    const d = x.getImageData(0, 0, 1, 1).data; cb(`rgb(${d[0]},${d[1]},${d[2]})`); };
  if (t.image && t.image.width) go(); else { const iv = setInterval(() => { if (t.image && t.image.width){ clearInterval(iv); go(); } }, 50); }
}

// ---------------------------------------------------------------- stage
const stage = new THREE.Group(); scene.add(stage);
// props the user can move / hide; the layout is kept per stage preset: S.propLayout[stage][id] = { x, z, hidden }
const PROPS = [];
S.propLayout = {};
function propState(id){ const L = S.propLayout[S.stage] || {}; return L[id]; }
function setPropState(id, v){ (S.propLayout[S.stage] = S.propLayout[S.stage] || {})[id] = v; applyPropLayout(); }
function applyPropLayout(){
  for (const p of PROPS){ const st = propState(p.id) || {};
    p.g.position.x = st.x ?? p.home[0]; p.g.position.z = st.z ?? p.home[1]; p.g.visible = !st.hidden; }
  if (typeof refreshProps === 'function') refreshProps();
}
// is (x, z) on top of the drum riser (wherever it was moved to)?
function onRiser(x, z){ const r = PROPS.find(p => p.id === 'riser'); if (!r || !r.g.visible) return false;
  return Math.abs(x - r.g.position.x) < 1.65 && z <= r.g.position.z + 0.05 && z >= r.g.position.z - 1.4; }
function buildStage(name = S.stage || 'festival'){
  S.stage = name; const C = STAGES[name], P = `stage/${name}/`;
  stage.clear();
  scene.background = new THREE.Color(C.bg); scene.fog.color.set(C.bg);
  const back = card(P + 'backdrop.jpg', { w:24, anchor:'center', alphaTest:0 });
  back.position.set(0, 4.2, -5.2); stage.add(back);
  // LED panel fitted onto the screen area of this backdrop
  const lt = tex(P + 'led_screen.jpg');
  const led = new THREE.Mesh(new THREE.PlaneGeometry(C.led.w, C.led.h), new THREE.MeshBasicMaterial({ map:lt }));
  led.position.set(0, C.led.y, -5.15); led.name = 'led'; stage.add(led);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(C.led.w + 0.16, C.led.h + 0.16), new THREE.MeshBasicMaterial({ color:'#15131a' }));
  frame.position.set(0, C.led.y, -5.16); frame.name = 'ledframe'; stage.add(frame);
  const floorT = tex(P + 'floor.jpg'); floorT.wrapS = floorT.wrapT = THREE.RepeatWrapping; floorT.repeat.set(3, 1.5);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 7.6), new THREE.MeshBasicMaterial({ map:floorT }));
  floor.rotation.x = -Math.PI/2; floor.position.set(0, 0, -1.4); stage.add(floor);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(14, 1), new THREE.MeshBasicMaterial({ color:'#121216' }));
  front.position.set(0, -0.5, 2.4); stage.add(front);
  // movable props: each one is a group whose x/z the user can change (or hide) in "Props panggung"
  PROPS.length = 0;
  const prop = (id, label, x, z, ...objs) => { const g = new THREE.Group(); g.position.set(x, 0, z); objs.forEach(o => g.add(o));
    g.userData.prop = id; stage.add(g); PROPS.push({ id, label, g, home:[x, z] }); return g; };
  const riser = card(P + 'riser.png', { w:3.4 });
  const rtop = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.4), new THREE.MeshBasicMaterial({ color:'#2a2b31' }));
  rtop.rotation.x = -Math.PI/2; rtop.position.set(0, 0.72, -0.7);
  prop('riser', 'Riser drum', 0, -2.0, riser, rtop);
  const sl = card(P + 'side_left.png', { h:C.sideH }); prop('side_left', 'Tower kiri', -C.sideX, -1.6, sl);
  const sr = card(P + 'side_right.png', { h:C.sideH }); prop('side_right', 'Tower kanan', C.sideX, -1.6, sr);
  const fp = card(P + 'front_props.png', { w:12.5 }); fp.position.y = C.frontY; prop('front', 'Monitor & speaker depan', 0, 2.25, fp);
  (C.extra || []).forEach((x, i) => { const e = card(P + x.img, { h:x.h }); prop('extra' + i, x.img.replace(/\.png$/, '').replace(/_/g, ' ') + ' ' + (i + 1), x.x, x.z, e); });
  applyPropLayout();
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ color:'#0b0b0e' }));
  pit.rotation.x = -Math.PI/2; pit.position.set(0, -1, 10); stage.add(pit);
}
buildStage();

// a 3D stage microphone (round mesh head, ring, tapered handle), flat cartoon colours with an ink outline.
// The group's pivot is the centre of the head; the handle runs down its -Y axis.
const MIC_LOOK = { classic:{ h:'#2a2a2e', g:'#c9ccd4', r:0.055 }, vintage:{ h:'#d8dbe2', g:'#eef0f5', r:0.068 },
                   wireless:{ h:'#1b1b1f', g:'#3c3c44', r:0.055 }, sparkle:{ h:'#ff8ccf', g:'#ffd1ec', r:0.058 } };
function grilleTex(col){
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = col; x.fillRect(0, 0, 128, 128); x.strokeStyle = 'rgba(36,23,38,0.45)'; x.lineWidth = 2;
  for (let i = -128; i < 256; i += 12){ x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.stroke(); x.beginPath(); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); return t;
}
// 3D mic stand: heavy round base, pole and a clip at the top; pole height is set every frame
function makeStand3D(){
  const g = new THREE.Group(), col = new THREE.MeshBasicMaterial({ color:linC('#2a2a30') }), ink = new THREE.MeshBasicMaterial({ color:linC(INKC), side:THREE.BackSide });
  const withInk = (geo, sx, sy, sz) => { const m = new THREE.Mesh(geo, col), o = new THREE.Mesh(geo, ink); o.scale.set(sx, sy, sz); m.add(o); return m; };
  const base = withInk(new THREE.CylinderGeometry(0.13, 0.15, 0.035, 28), 1.08, 1.4, 1.08); base.position.y = 0.018; g.add(base);
  const pole = withInk(new THREE.CylinderGeometry(0.015, 0.015, 1, 12), 1.9, 1.0, 1.9); g.add(pole);
  const clip = withInk(new THREE.CylinderGeometry(0.03, 0.026, 0.07, 14), 1.35, 1.15, 1.35); g.add(clip);
  g.userData = { pole, clip };
  return g;
}
function makeMic3D(style){
  const L = MIC_LOOK[style] || MIC_LOOK.classic, g = new THREE.Group(), ink = new THREE.MeshBasicMaterial({ color:linC(INKC), side:THREE.BackSide });
  const add = (geo, mat, y, out = 0.008) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m);
    const o = new THREE.Mesh(geo, ink); o.position.y = y; o.scale.setScalar(1 + out / 0.05); g.add(o); return m; };
  add(new THREE.SphereGeometry(L.r, 24, 16), new THREE.MeshBasicMaterial({ map:grilleTex(L.g) }), 0);
  add(new THREE.CylinderGeometry(L.r * 0.82, L.r * 0.7, 0.03, 20), new THREE.MeshBasicMaterial({ color:linC('#1b1b1f') }), -L.r * 0.95);
  const hdl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.22, 16), new THREE.MeshBasicMaterial({ color:linC(L.h) })); hdl.position.y = -L.r - 0.12; g.add(hdl);
  const ho = new THREE.Mesh(hdl.geometry, ink); ho.position.copy(hdl.position); ho.scale.set(1.35, 1.04, 1.35); g.add(ho);
  if (style === 'sparkle') for (let i = 0; i < 6; i++){ const s = new THREE.Mesh(new THREE.CircleGeometry(0.008, 6), new THREE.MeshBasicMaterial({ color:'#ffffff', side:THREE.DoubleSide }));
    s.position.set(Math.cos(i) * 0.027, -0.1 - i * 0.025, Math.sin(i) * 0.027); g.add(s); }
  g.userData = { size:{ w:L.r * 2, h:0.34 }, len:L.r + 0.23 };
  return g;
}

// ---------------------------------------------------------------- band rigs
const rigs = {};
function buildMember(m){
  const g = new THREE.Group(); g.position.set(...m.pos);
  const base = outfitBase(m);
  const r = { m, g, hit:{}, exprT:0, expr:'normal', blinkT:2+Math.random()*3, bob:0, act:0 };
  r.shoes = card(base + 'shoes.png', { w:0.62 }); r.shoes.position.z = 0.03;
  r.legs  = card(base + 'legs.png',  { w:0.5 });  r.legs.position.z = 0.01;
  r.body  = card(base + 'body.png',  { w:0.95 }); r.body.position.z = 0.02;
  r.head  = card(faceBase(m) + 'head_normal.png', { w:0.92 }); r.head.position.z = 0.05;
  EXPR.forEach(e => tex(faceBase(m) + `head_${e}.png`));  // preload
  r.armL = makeArm(m, -1); r.armR = makeArm(m, 1);
  g.add(r.shoes, r.legs, r.body, r.head, r.armL, r.armR);
  r.inst = new THREE.Group(); r.inst.position.z = 0.07; g.add(r.inst);
  const I = 'instruments/', st = m.style;
  r.seat = 0;
  if (m.inst === 'guitar' || m.inst === 'bass' || st === 'keytar'){
    // held across the belly; guitar & bass turned 180 degrees (not mirrored) so the neck points to the viewer's right
    const p = isC(st) ? `custom/instruments/${m.inst}/${st.slice(2)}/axe.png`
      : m.inst === 'guitar' ? `${I}guitar/${st}/guitar.png` : m.inst === 'bass' ? `${I}bass/${st}/bass.png` : `${I}keyboard/keytar/keyboard.png`;
    r.axe = card(p, { w: m.inst === 'bass' ? 1.5 : st === 'keytar' ? 1.45 : 1.3, anchor:'center', flip: st === 'keytar' });
    r.axeTurn = st === 'keytar' ? 0 : Math.PI;
    r.inst.add(r.axe);
  } else if (m.inst === 'mic'){
    r.stand = makeStand3D();
    r.mic = makeMic3D(isC(st) ? 'classic' : st);   // 3D so it keeps pointing at her mouth from any camera
    r.inst.add(r.stand, r.mic);
  } else if (st === 'grand_piano'){
    // SORA sits at the piano: the piano stands in front of him, he is lowered onto the bench
    r.piano = card(`${I}keyboard/grand_piano/keyboard.png`, { w:2.2 }); r.piano.position.set(0.85, 0, 0.3);
    r.inst.add(r.piano); r.seat = -0.25;   // SORA sits at the keys: the piano covers his legs, the lid opens to his right
  } else if (m.inst === 'keys'){
    // stand in front of the player; the keyboard is a real box lying on it, keys turned toward the player
    const synth = st === 'black_synth';
    r.kstand = card(`${I}keyboard/${st}/keyboard_stand.png`, { w:synth ? 1.15 : 1.0 }); r.kstand.position.set(0, 0, 0.42);
    const kt = loader.load(`${A}${I}keyboard/${st}/keyboard.png`); kt.encoding = THREE.sRGBEncoding;
    kt.center.set(0.5, 0.5); kt.rotation = Math.PI;
    const lin = c => new THREE.Color(c).convertSRGBToLinear();
    const face = new THREE.MeshBasicMaterial({ color:lin(synth ? '#2b2a2e' : '#d9303a') }), dark = new THREE.MeshBasicMaterial({ color:lin(synth ? '#6b4426' : '#8e1f28') });
    const top = new THREE.MeshBasicMaterial({ map:kt });
    r.keys = new THREE.Mesh(new THREE.BoxGeometry(synth ? 1.4 : 1.6, synth ? 0.18 : 0.13, synth ? 0.55 : 0.45), [dark, dark, top, dark, face, dark]);
    r.keys.add(new THREE.LineSegments(new THREE.EdgesGeometry(r.keys.geometry), new THREE.LineBasicMaterial({ color:'#241726' })));
    r.keys.position.set(0, synth ? 0.8 : 0.92, 0.38);
    r.inst.add(r.kstand, r.keys);
  } else if (m.inst === 'drums'){
    const D = `${I}drums/${st}/`;
    const kit = r.kit = {};
    r.stickL = makeStick(); r.stickR = makeStick(); g.add(r.stickL, r.stickR);
    const put = (k, opt, x, y, z) => { const c = card(D+k+'.png', opt); c.position.set(x, y, z); r.inst.add(c); kit[k] = c; };
    // kit sits on the riser in front of the drummer
    put('hihat', { h:2.0 }, -1.45, 0, 0.05);
    put('crash', { h:2.6 },  1.55, 0, 0.05);
    put('floortom', { w:0.78 }, 1.0, 0, 0.12);
    put('snare', { w:0.72 }, -0.82, 0.3, 0.14);
    put('kick',  { w:1.35 },  0.0, 0, 0.2);
    put('tom1',  { w:0.5 }, -0.3, 1.2, 0.25);
    put('tom2',  { w:0.55 },  0.33, 1.2, 0.25);
    r.inst.position.set(0, -0.2, 0.16);   // kit close to the body so hands don't float forward from low cameras   // kit sits lower so the toms are at belly height and his arms show (like the reference)
  }
  scene.add(g);
  return r;
}
function rebuildMember(m){ if (rigs[m.id]) scene.remove(rigs[m.id].g); rigs[m.id] = buildMember(m); rigs[m.id].g.visible = m.onStage !== false; }
MEMBERS.forEach(m => { m.home = m.pos.slice(); m.onStage = true; });   // home = default spot, for "Posisi awal"
MEMBERS.forEach(rebuildMember);

function setExpr(r, e, hold=0){
  if (r.expr === e && hold <= 0) return;
  r.expr = e; r.exprT = hold;
  setCardTex(r.head, faceBase(r.m) + `head_${e}.png`);
}

// ---------------------------------------------------------------- crowd
const crowdG = new THREE.Group(); scene.add(crowdG);
let crowd = [];
function rand(seed){ let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
let RNG = rand(20261209);
function buildCrowd(){
  crowdG.clear(); crowd = [];
  const R = rand(7), n = S.density;
  const propList = { mix:['lighter','phone','lightstick_pink','lightstick_blue','sign','foam_hand'], lightstick:['lightstick_pink','lightstick_blue'], phone:['phone'], none:[] }[S.props];
  for (let i = 0; i < n; i++){
    const row = Math.floor(i / 14), col = i % 14;
    const x = -7 + col + (row % 2 ? 0.5 : 0) + (R() - 0.5) * 0.4;
    const z = 3.2 + row * 0.85 + (R() - 0.5) * 0.3;
    const k = 1 + Math.floor(R() * 8);
    const c = card(crowdBase(S.crowdPreset) + `back_${String(k).padStart(2,'0')}.png`, { h:1.15 + R() * 0.2 });
    c.position.set(x, -1, z);
    const p = { c, x, z, ph:R() * 6.28, amp:0.6 + R() * 0.6, prop:null };
    const hasProp = propList.length && R() < 0.3;
    if (hasProp || R() < 0.3){
      // raised arm(s): seen from behind, pointing up, swaying to the beat
      const skin = 1 + Math.floor(R() * 6), both = !hasProp && R() < 0.5;
      p.arms = [];
      for (const sd of both ? [-1, 1] : [1]){
        const g = new THREE.Group();
        const up = card(`band/arms/upper_${skin}.png`, { h:252 * ARM_K * 1.1, anchor:'top', flip: sd < 0 });
        const lo = card(`band/arms/lower_${skin}.png`, { h:354 * ARM_K * 1.1, anchor:'top', flip: sd < 0 });
        up.rotation.z = Math.PI; lo.rotation.z = Math.PI; lo.position.y = 252 * ARM_K * 1.1 - ARM_W * 0.5;
        g.add(up, lo); crowdG.add(g); p.arms.push({ g, sd, len: (252 + 354 * 0.8) * ARM_K * 1.1 });
      }
    }
    if (hasProp){
      const pr = propList[Math.floor(R() * propList.length)];
      p.prop = card(`crowd/props/${pr}.png`, { h: pr === 'sign' ? 0.5 : 0.42, anchor:'center' });
      crowdG.add(p.prop);
    }
    crowdG.add(c); crowd.push(p);
  }
}
buildCrowd();

// ---------------------------------------------------------------- lights & fx
const strobeQuad = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color:'#ffffff', transparent:true, opacity:0, depthTest:false, depthWrite:false }));
strobeQuad.position.z = -0.3; strobeQuad.renderOrder = 999; camera.add(strobeQuad); scene.add(camera);
const beams = [];
function coneTex(){
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 128); return new THREE.CanvasTexture(c);
}
const ctex = coneTex();
for (let i = 0; i < 8; i++){
  const g = new THREE.ConeGeometry(0.9, 9, 24, 1, true); g.translate(0, -4.5, 0);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map:ctex, transparent:true, opacity:0.16, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide }));
  m.position.set(-5.6 + i * 1.6, 7.2, -2.6 + (i % 2) * 1.2);
  scene.add(m); beams.push(m);
}
// smoke: soft sprites drifting on the stage floor
function smokeTex(){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const smoke = []; const stex = smokeTex();
for (let i = 0; i < 14; i++){
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map:stex, transparent:true, opacity:0.22, depthWrite:false, color:'#b9b6c8' }));
  s.scale.set(4, 2, 1); s.position.set(-7 + i, 0.5, 1.6 - (i % 3)); s.userData.v = 0.15 + Math.random() * 0.2;
  scene.add(s); smoke.push(s);
}
// confetti
const CONF = 500;
const confGeo = new THREE.BufferGeometry();
const confPos = new Float32Array(CONF * 3), confCol = new Float32Array(CONF * 3), confVel = new Float32Array(CONF * 3);
confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size:0.09, vertexColors:true }));
confetti.visible = false; scene.add(confetti);
let confT = 0;
function burstConfetti(){
  if (!S.fx.confetti) return;
  const pal = PALETTES[TL ? lightsAt(S.t) : S.palette].map(c => new THREE.Color(c));
  for (let i = 0; i < CONF; i++){
    confPos.set([(RNG() - 0.5) * 14, 6 + RNG() * 3, (RNG() - 0.3) * 8], i * 3);
    confVel.set([(RNG() - 0.5) * 0.6, -1 - RNG() * 1.2, (RNG() - 0.5) * 0.6], i * 3);
    const c = pal[i % pal.length]; confCol.set([c.r, c.g, c.b], i * 3);
  }
  confGeo.attributes.color.needsUpdate = true; confetti.visible = true; confT = 6;
}

// ---------------------------------------------------------------- timeline document (TL)
// Everything that happens in the song lives in TL and is edited in the timeline at the bottom:
//   drums  : hit times per drum          parts : when each player is playing [[start, end], ...]
//   camera : shot cuts                   fx    : confetti bursts
const beat = { kick:0, snare:0, hat:0, crash:0, vox:0, inst:{ guitar:0, bass:0, keys:0 }, strum:{ guitar:0, bass:0, keys:0 } };
const PARTS = ['guitar','bass','keys','vocal'];
const PART_OF = { kai:'guitar', mira:'bass', sora:'keys', neko:'vocal', riku:'drums' };   // riku's 'drums' clips say when he plays
const TR = {};   // loaded audio: { mix | drums | guitar | bass | keys | vocal : { file, an } }
let TL = null;
let last = performance.now(), prevT = 0;

function emptyTL(dur, bpm){
  return { dur, bpm, drums:{ kick:[], snare:[], hat:[], crash:[] }, parts:{ guitar:[], bass:[], keys:[], vocal:[], drums:[] },
           camera:[], fx:{ confetti:[] }, env:{}, env_dt:0.05, wave:[], fromAudio:false };
}
function demoTL(){
  const bpm = 124, bl = 60 / bpm, bar = bl * 4, dur = 64 * bar, T = emptyTL(+dur.toFixed(2), bpm);
  for (let i = 0; i * bl / 2 < dur; i++){
    const t = +(i * bl / 2).toFixed(3), st = i % 8;
    T.drums.hat.push(t); if (st % 2 === 0) T.drums.kick.push(t); if (st === 2 || st === 6) T.drums.snare.push(t); if (i % 64 === 0) T.drums.crash.push(t);
  }
  const R = (a, b) => [+(a * bar).toFixed(2), +(b * bar).toFixed(2)];
  T.parts.bass = [R(0, 64)]; T.parts.guitar = [R(4, 28), R(32, 64)]; T.parts.keys = [R(8, 16), R(24, 32), R(48, 64)];
  for (let b = 8; b < 64; b += 4) T.parts.vocal.push(R(b, b + 3));
  T.fx.confetti = T.drums.crash.filter(t => t >= 16 * bar);
  const R2 = rand(3); T.wave = Array.from({ length:900 }, (_, i) => +(0.25 + 0.55 * R2() * (0.6 + 0.4 * Math.sin(i / 40))).toFixed(3));
  autoCamera(T); return T;
}
function lb(arr, t){ let lo = 0, hi = arr.length; while (lo < hi){ const m = (lo + hi) >> 1; if (arr[m] < t) lo = m + 1; else hi = m; } return lo; }
function anyIn(arr, a, b){ if (!arr) return false; const i = lb(arr, a); return i < arr.length && arr[i] <= b; }
function inRegion(regs, t){ if (!regs) return false; for (const r of regs){ if (t >= r[0] && t < r[1]) return true; if (r[0] > t) return false; } return false; }
function partActive(part, t){ return inRegion(TL.parts[part], t); }
function drumsActive(t){ return inRegion(TL.parts.drums, t); }
// RIKU's clips from his hits (audio or MIDI): hits closer than 2 bars belong to one clip
function drumRegions(T){
  const all = ['kick','snare','hat','crash'].flatMap(k => T.drums[k] || []).sort((a, b) => a - b), gap = 60 / T.bpm * 8, out = [];
  for (const t of all){ const l = out[out.length - 1]; if (l && t - l[1] <= gap) l[1] = t; else out.push([t, t]); }
  return out.map(([a, b]) => [+a.toFixed(3), +Math.min(T.dur, b + 60 / T.bpm).toFixed(3)]).filter(g => g[1] - g[0] > 0.2);
}
const regionAt = (regs, t) => { if (regs) for (const r of regs){ if (r[0] > t) break; if (t < r[1]) return r; } return null; };
// does this drum clip have hits of its own (audio / MIDI / typed in)? otherwise RIKU plays a basic groove on the beat
const clipHasHits = (r) => ['kick','snare','hat','crash'].some(k => anyIn(TL.drums[k], r[0] - 1e-3, r[1]));
function memberActive(m, t){ return m.inst === 'drums' ? drumsActive(t) : partActive(PART_OF[m.id], t); }
function envVal(name, t){ const e = TL.env[name]; if (!e || !e.length) return null; return e[Math.min(e.length - 1, Math.max(0, Math.floor(t / TL.env_dt)))]; }
// every timeline gets the effect lanes, even ones saved before they existed
function ensureLanes(T){
  T.lights = T.lights && T.lights.length ? T.lights : [{ t:0, pal:S.palette || 0 }];
  T.fx = T.fx || {}; T.fx.confetti = T.fx.confetti || [];
  T.parts = T.parts || {}; if (!T.parts.drums) T.parts.drums = drumRegions(T);   // projects from before drum clips
  T.fx.strobe = T.fx.strobe || [[0, T.dur]];
  T.fx.smoke = T.fx.smoke || [[0, T.dur]];
  T.crowd = T.crowd && T.crowd.length ? T.crowd : [[0, 0.7]];
  return T;
}
function setTL(T){ TL = ensureLanes(T); S.dur = T.dur; S.bpm = T.bpm; if (S.t > S.dur) S.t = 0; }
// light keyframes: {t, pal}; {base:true} = back to the default (lights[0]); a base lights[0] = the panel colour
function lightsAt(t){ const L = TL.lights; let p = L[0]; for (const q of L){ if (q.t <= t) p = q; else break; } if (p && p.base) p = L[0]; return p && !p.base ? p.pal : (S.palette || 0); }
// crowd energy: straight lines between the keyframes
function crowdAt(t){ const k = TL.crowd; if (!k.length) return 0.7; if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]){ const [t0, v0] = k[i - 1], [t1, v1] = k[i]; return v0 + (v1 - v0) * (t - t0) / Math.max(1e-6, t1 - t0); }
  return k[k.length - 1][1]; }
const hasData = () => !!(TL && TL.fromAudio);

// director: one camera clip every 4 bars, aimed at someone who is actually playing
function autoCamera(T){
  T.camera = []; const R = rand(42), bar = 60 / T.bpm * 4;
  const seq = ['med','mcu','cu','wide','crowd','low','mcu','orbit','cu','med'];
  for (let t = 0, i = 0; t < T.dur; t += bar * 4, i++){
    const mid = t + bar * 2, who = [];
    if (inRegion(T.parts.vocal, mid)) who.push('neko', 'neko');
    if (inRegion(T.parts.guitar, mid)) who.push('kai');
    if (inRegion(T.parts.bass, mid)) who.push('mira');
    if (inRegion(T.parts.keys, mid)) who.push('sora');
    if (inRegion(T.parts.drums, mid)) who.push('riku');
    T.camera.push({ t:+t.toFixed(2), shot: i === 0 ? 'wide' : seq[Math.floor(R() * seq.length)], target: who.length ? who[Math.floor(R() * who.length)] : 'neko' });
  }
}
// the camera keyframe being edited (picked in the timeline / panel), or null
function camEditing(){ return typeof sel !== 'undefined' && sel.kind === 'cam' && TL && TL.camera[sel.i] && !TL.camera[sel.i].base && S.camMode === 'auto' ? TL.camera[sel.i] : null; }
function camOffAt(t){
  if (S.camMode !== 'auto' || !TL) return null;
  const ed = camEditing(); if (ed && !S.playing) return camOffOf(ed, Math.min(Math.max(t, ed.t), camEndOf(ed) - 1e-3));
  return camOffOf(camAt(t), t);
}
// end of a camera clip (the next keyframe, or the song end)
function camEndOf(q){ const c = TL.camera, i = c.indexOf(q); return i >= 0 && i + 1 < c.length ? c[i + 1].t : TL.dur; }
// the piece of the camera row playing at t (a clip, or a stretch of the default between clips)
function camPieceAt(t){ const c = TL.camera; let i = 0; for (let j = 0; j < c.length; j++){ if (c[j].t <= t) i = j; else break; }
  return { t0:c[i].t, t1:i + 1 < c.length ? c[i + 1].t : TL.dur }; }
// manual nudge of a clip at time t: [right, up, forward, zoom]. With keyframes (q.keys = [[time in clip, x, y, z, zoom], ...])
// it glides smoothly from one to the next; without, the clip's fixed nudge (q.off).
function camOffOf(q, t){
  const K = q && q.keys; if (!K || !K.length) return (q && q.off) || null;
  const u = t - (q.t || 0);
  if (u <= K[0][0]) return K[0].slice(1);
  for (let i = 1; i < K.length; i++) if (u <= K[i][0]){
    const a = K[i - 1], b = K[i], f = (u - a[0]) / Math.max(1e-6, b[0] - a[0]), e = f * f * (3 - 2 * f);
    return [1, 2, 3, 4].map(j => a[j] + (b[j] - a[j]) * e);
  }
  return K[K.length - 1].slice(1);
}
// camera moves: slow motion on top of the shot, speed set per clip (q.spd)
const CAM_MOVES = [['', 'Diam'], ['push', 'Dolly in · maju pelan'], ['pull', 'Dolly out · mundur pelan'], ['parallax', 'Parallax · geser samping bolak-balik'],
  ['truck', 'Truck · geser lurus kiri → kanan'], ['pan', 'Pan · nengok kiri-kanan'], ['crane', 'Crane naik'], ['drop', 'Crane turun'],
  ['arc', 'Arc · muter pelan di depan'], ['zoom', 'Zoom in pelan'], ['vertigo', 'Vertigo · dolly zoom'], ['hand', 'Handheld · goyang tangan'], ['float', 'Drone · melayang']];
function applyMove(pose, mv, ph){
  const P = new THREE.Vector3(...pose.pos), L = new THREE.Vector3(...pose.look), up = new THREE.Vector3(0, 1, 0);
  const dist = L.distanceTo(P), dir = L.clone().sub(P).normalize(), right = dir.clone().cross(up).normalize();
  const ease = x => 1 - Math.exp(-x);
  switch (mv){
    case 'push': P.addScaledVector(dir, Math.min(dist * 0.55, 2.4 * ease(ph * 0.22))); break;
    case 'pull': P.addScaledVector(dir, -3 * ease(ph * 0.22)); break;
    case 'parallax': { const s = Math.sin(ph * 0.45); P.addScaledVector(right, s * 1.8); L.addScaledVector(right, s * 0.3); break; }
    case 'truck': { const s = -1.6 + Math.min(3.2, ph * 0.3); P.addScaledVector(right, s); L.addScaledVector(right, s); break; }
    case 'pan': L.addScaledVector(right, Math.sin(ph * 0.35) * 0.25 * dist); break;
    case 'crane': { const e = ease(ph * 0.22); P.y += 2.6 * e; L.y += 0.35 * e; break; }
    case 'drop': { const e = 1 - ease(ph * 0.3); P.y += 2.6 * e; L.y += 0.35 * e; break; }
    case 'arc': { const a = Math.sin(ph * 0.3) * 0.6, dx = P.x - L.x, dz = P.z - L.z;
      P.x = L.x + dx * Math.cos(a) - dz * Math.sin(a); P.z = L.z + dx * Math.sin(a) + dz * Math.cos(a); break; }
    case 'zoom': pose.fov *= 1 - 0.42 * ease(ph * 0.15); break;
    case 'vertigo': { const back = 3.2 * ease(ph * 0.2); P.addScaledVector(dir, -back);
      pose.fov = 2 * Math.atan(Math.tan(pose.fov * Math.PI / 360) * dist / (dist + back)) * 180 / Math.PI; break; }
    case 'hand': P.x += (Math.sin(ph * 2.1) + 0.5 * Math.sin(ph * 4.3)) * 0.05; P.y += (Math.sin(ph * 2.7 + 1) + 0.5 * Math.sin(ph * 5.1)) * 0.04;
      L.x += Math.sin(ph * 1.7) * 0.05; L.y += Math.sin(ph * 2.3) * 0.03; break;
    case 'float': P.y += Math.sin(ph * 0.5) * 0.35; P.addScaledVector(right, Math.sin(ph * 0.3) * 0.7); L.addScaledVector(right, Math.sin(ph * 0.3) * 0.2); break;
  }
  pose.pos = P.toArray(); pose.look = L.toArray();
}
function camAt(t){ const c = TL.camera; let p = c[0]; for (const q of c){ if (q.t <= t) p = q; else break; } if (p && p.base) p = c[0];
  if (p && p.base){ p = null; for (const q of c){ if (q.base) continue; if (q.t <= t || !p) p = q; if (q.t > t) break; } }   // no default: hold the shot before (or the first)
  return p || { shot:'wide', target:'neko' }; }

// TL from analysed audio: drums from the mix (AUTO) or the drum stem (STEMS), playing regions per instrument
function tlFromAnalysis(){
  const stems = S.mode === 'stems';
  const have = stems ? Object.keys(SLOTS).filter(k => TR[k] && TR[k].an) : (TR.mix && TR.mix.an ? ['mix'] : []);
  if (!have.length) return null;
  const ref = stems ? TR[have.includes('drums') ? 'drums' : have[0]] : TR.mix;
  const dur = Math.max(...have.map(k => TR[k].an.duration));
  const T = emptyTL(+dur.toFixed(2), Math.round(ref.an.bpm));
  const d = stems ? (TR.drums && TR.drums.an) : TR.mix.an;
  if (d) for (const k of ['kick','snare','hat','crash']) T.drums[k] = d[k].slice();
  T.parts.drums = drumRegions(T);
  for (const p of PARTS){
    const an = stems ? (TR[p] && TR[p].an) : TR.mix.an;
    if (!an) continue;
    const env = stems ? an.env.full : an.env[p];
    T.parts[p] = Analyzer.regions(env, an.env_dt, stems ? 0.2 : 0.42);
    if (p === 'vocal') T.env.vocal = env;
  }
  T.env_dt = ref.an.env_dt; T.wave = ref.an.wave; T.fromAudio = true;
  T.fx.confetti = T.drums.crash.slice();
  autoCamera(T); return T;
}

// what happens between t0 and t1
function tlEvents(t0, t1){
  const ev = [];
  if (t1 < t0) return ev;                       // jumped backwards: no burst of old hits
  const dr = regionAt(TL.parts.drums, t1);
  if (dr && clipHasHits(dr)){ for (const k of ['kick','snare','hat','crash']) if (anyIn(TL.drums[k], Math.max(t0, dr[0] - 1e-3) + 1e-6, t1)) ev.push(k); }
  else if (dr){   // basic groove: hi-hat on 8ths, kick on 1 and 3, snare on 2 and 4, crash where the clip starts
    const e8 = 60 / TL.bpm / 2, i1 = Math.floor((t1 - dr[0]) / e8 + 1e-6), i0 = t0 < dr[0] ? -1 : Math.floor((t0 - dr[0]) / e8 + 1e-6);
    if (i1 > i0){ const st = i1 % 8; ev.push('hat'); if (st === 0 || st === 4) ev.push('kick'); if (st === 2 || st === 6) ev.push('snare'); if (i1 === 0) ev.push('crash'); }
  }
  if (anyIn(TL.fx.confetti, t0 + 1e-6, t1)) ev.push('confetti');
  if (partActive('vocal', t1)){
    const e = envVal('vocal', t1);
    beat.vox = e === null ? 0.45 + 0.4 * Math.abs(Math.sin(t1 * 5.3) * Math.sin(t1 * 1.7)) : e;
  } else beat.vox = 0;
  const e8 = 60 / TL.bpm / 2, crossed = Math.floor(t1 / e8) > Math.floor(t0 / e8);
  for (const p of ['guitar','bass','keys']){ const on = partActive(p, t1); beat.inst[p] = on ? 1 : 0; if (on && crossed) beat.strum[p] = 1; }
  return ev;
}

function shotPose(shot, targetId, t){
  const r = rigs[targetId], p = r ? r.g.position : new THREE.Vector3();
  const headY = p.y + (r ? r.headY : 1.6);
  switch (shot){
    case 'wide':  return { pos:[0, 3.0, 11.5], look:[0, 1.3, -0.5], fov:40 };
    case 'crowd': return { pos:[1.6, 0.25, 8.8], look:[0, 1.9, -1], fov:44 };
    // swings back and forth across the front of the stage (about ±52°); a full circle would end up behind
    // the backdrop, where there is only its grey back and an empty backstage
    case 'orbit': { const a = Math.sin(t * 0.12) * 0.9; return { pos:[Math.sin(a) * 9, 3.4, 2 + Math.cos(a) * 9], look:[0, 1.2, -0.8], fov:40 }; }
    case 'med':   return { pos:[p.x * 0.85, headY - 0.1, p.z + 4.3], look:[p.x, headY - 0.55, p.z], fov:36 };
    case 'mcu':   return { pos:[p.x * 0.9, headY + 0.05, p.z + 2.7], look:[p.x, headY - 0.3, p.z], fov:34 };
    case 'cu':    return { pos:[p.x, headY + 0.05, p.z + 1.55], look:[p.x, headY - 0.05, p.z], fov:32 };
    case 'low':   return { pos:[p.x + 0.6, p.y + 0.75, Math.min(p.z + 1.95, 2.1)], look:[p.x, headY - 0.3, p.z], fov:50 };   // stays in front of the floor monitors
  }
}
const camState = { pos:new THREE.Vector3(0, 3, 11.5), look:new THREE.Vector3(0, 1.3, 0), fov:40, key:'' };

// one animation step at time t; used by the live preview and by the exporter
function step(t, dt, playing){
  const ev = playing ? tlEvents(prevT, t) : [];
  if (!playing){ beat.vox = 0; for (const k in beat.inst) beat.inst[k] = 0; }
  prevT = t;
  for (const e of ev) if (e in beat) beat[e] = 1;
  if (ev.includes('confetti')) burstConfetti();
  for (const k of ['kick','snare','hat','crash']) beat[k] = Math.max(0, beat[k] - dt * (k === 'hat' ? 9 : 5));
  for (const k in beat.strum) beat.strum[k] = Math.max(0, beat.strum[k] - dt * 6);
  animateBand(t, dt, ev);
  animateCrowd(t);
  animateFx(t, dt, ev);
  animateCamera(t, dt);
  renderer.render(scene, camera);
}

function tick(now){
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!EXP.running){
    if (S.playing){
      const m = master();
      if (m){ S.t = m.currentTime; syncStems(); if (m.ended) togglePlay(false); }
      else { S.t += dt; if (S.t >= S.dur) S.t = 0; }
    }
    step(S.t, dt, S.playing);
    meters();
    if (typeof drawTimeline === 'function') drawTimeline();
  }
  requestAnimationFrame(tick);
}

function animateBand(t, dt, ev){
  updateStagePositions(t, dt);
  const pulse = beat.kick;
  for (const m of MEMBERS){
    const r = rigs[m.id];
    const on = S.playing && !!TL && memberActive(m, t);   // only players whose instrument is sounding move
    const L = r.legs.userData.size, B = r.body.userData.size, H = r.head.userData.size;
    const bob = on ? Math.pow(m.inst === 'mic' ? Math.max(pulse * 0.6, beat.vox * 0.5) : pulse, 2) * 0.06 : 0;
    const legsY = 0.12 + (m.inst === 'drums' ? 0.25 : 0) + (r.seat || 0);  // drummer on the throne, pianist on the bench
    const bodyY = legsY + L.h * 0.82 - bob;
    const bodyTop = bodyY + B.h;
    r.legs.position.y = legsY;
    r.body.position.y = bodyY;
    r.body.scale.y = B.h; // keep fitted size
    r.head.position.y = bodyTop - H.h * 0.12 - bob * 0.5;
    r.headY = r.head.position.y + H.h * 0.5;
    const nod = on ? Math.sin(t * Math.PI * 2 * S.bpm / 120) * 0.05 : 0;
    r.head.rotation.z = nod * (m.id === 'riku' ? 1.6 : 1);
    // RIKU: shoulder inside the armhole of the tank top, so the round top of the arm is hidden behind the shirt
    const shY = bodyTop - (m.inst === 'drums' ? 0.2 : 0.18), shX = B.w * (m.inst === 'drums' ? 0.3 : 0.31);   // top of the arm meets the top of the shoulder
    let act = 0;

    if (r.axe){
      const strum = on ? Math.sin(t * Math.PI * 2 * S.bpm / 60 * 2) : 0;
      // held like the reference photos: body on the player's right hip (viewer's left),
      // neck rising to the viewer's right, picking hand over the pickups, fretting hand under the neck
      const len = r.axe.userData.size.w, tilt = m.inst === 'keys' ? 0.22 : 0.38;
      const cx = 0.1, cy = bodyY + B.h * (m.inst === 'bass' ? 0.42 : 0.36);   // both sit up at the belly, away from the legs
      r.inst.position.set(cx, cy, 0.07);
      r.axe.rotation.z = r.axeTurn + tilt + strum * 0.01 + (beat.strum[m.inst] || 0) * 0.04;
      // f runs along the strings (+ toward the headstock), p across them (+ up-left, away from the floor)
      const along = (f, p = 0) => [cx + Math.cos(tilt) * f * len - Math.sin(tilt) * p, cy + Math.sin(tilt) * f * len + Math.cos(tilt) * p];
      const isBass = m.inst === 'bass', axe = isBass || m.inst === 'guitar';
      // picking hand: on the string line over the pickups (the image centre is still on the fretboard),
      // the stroke swings across the strings, not straight up and down
      const stroke = on ? Math.sin(t * Math.PI * 2 * S.bpm / 60 * 2) * (isBass ? 0.03 : 0.045) : 0;
      const pick = along(isBass ? -0.35 : axe ? -0.24 : -0.08, stroke);
      // fretting hand: slides between chord / note positions on the beat, presses down, small vibrato
      let fretF = axe ? 0.25 : 0.3, fretP = -0.01;
      if (on && axe){
        const FR = isBass ? [0.26, 0.26, 0.18, 0.22, 0.12, 0.12, 0.2, 0.26] : [0.27, 0.27, 0.2, 0.14, 0.22, 0.22, 0.17, 0.24];
        const b = t * S.bpm / 60 / (isBass ? 1 : 2), seg = Math.floor(b), u = b - seg;   // bass moves every beat, guitar every 2 beats
        const at = i => FR[((i % FR.length) + FR.length) % FR.length];
        const k = Math.min(1, u / 0.22), e = k * k * (3 - 2 * k);                       // quick slide at the start of each step
        fretF = at(seg - 1) + (at(seg) - at(seg - 1)) * e + Math.sin(t * 22) * 0.004;
        fretP = -0.01 + (1 - e) * 0.025 - (beat.strum[m.inst] || 0) * 0.008;           // lifts while sliding, presses on the hit
      }
      // the arm ends at the palm, under the neck; only the fingers reach over the fretboard
      const fret = along(fretF, fretP - (axe ? 0.056 : 0));
      aimArm(r.armL, -shX, shY, pick[0], pick[1], 0.1);   // picking hand over the strings
      // fretting arm: elbow hangs low by the side so the forearm comes up to the neck from below, never across it
      // the whole arm sits behind the instrument (z 0.04 < 0.07); the hand plane is pushed forward over the neck
      if (axe) poseArm(r.armR, shX, shY, shX + 0.05, Math.min(shY - ARM.L1 * 0.95, fret[1] - 0.1), fret[0], fret[1], 0.04);
      else aimArm(r.armR, shX, shY, fret[0], fret[1], 0.1);    // fretting hand on the neck
      if (axe){ const U = r.armR.userData; U.fist.visible = U.open.visible = false; U.fret.visible = true; U.hand.rotation.z = tilt; }
      act = on ? 0.5 + beat.strum[m.inst] * 0.5 : 0;
    } else if (m.inst === 'mic'){
      // mic stays in the stand clip, its head just under her mouth; the stand is resized to reach it
      r.inst.position.set(0, 0, 0.07);
      const mouthY = r.head.position.y + H.h * 0.26;
      // mic head just in front of her mouth, tilted back toward it; the stand meets the bottom of the handle
      const micH = r.mic.userData.size.h, tilt = -0.6, ax = [Math.cos(tilt), Math.sin(tilt)];   // axis (y, z) in the inst group
      const hy = mouthY - 0.05, hz = 0.12;
      r.mic.position.set(0, hy, hz); r.mic.rotation.set(tilt, 0, 0);
      const ml = r.mic.userData.len, by = hy - ax[0] * ml, bz = hz - ax[1] * ml;      // bottom of the handle
      const micY = hy - ax[0] * 0.2, gripZ = hz - ax[1] * 0.2 + 0.07;                 // where the hand holds it (member coords)
      const SU = r.stand.userData; r.stand.position.set(0, 0, bz);
      SU.pole.scale.y = by - 0.02; SU.pole.position.y = (by - 0.02) / 2;
      SU.clip.position.set(0, by, 0); SU.clip.rotation.set(tilt, 0, 0);
      const reach = ARM.L1 + ARM.L2 + 0.05;
      const wave = on ? Math.sin(t * Math.PI * 2 * S.bpm / 120) * 0.06 : 0;
      // the mic stays in its stand: her hands hold the stand pole just under the clip, not the mic
      const poleY = by - 0.1, poleZ = bz + 0.05;
      // poses blend smoothly instead of snapping every frame with the vocal level:
      // hold = one hand on the stand, raise = the other hand comes up open on loud lines
      const nk = r.nk = r.nk || { hold:0, raise:0 };
      const holdT = on || beat.vox > 0.2 ? 1 : 0, raiseT = beat.vox > 0.8 ? 1 : 0;
      nk.hold += (holdT - nk.hold) * Math.min(1, dt * 6);
      nk.raise += (raiseT - nk.raise) * Math.min(1, dt * (raiseT > nk.raise ? 7 : 2.5));
      const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      const hangY = shY - reach * 0.95, elY = shY - ARM.L1 * 0.95, sway = on ? wave * 0.25 : 0;
      // right hand: grips the pole under the clip; the elbow stays out by her side, lower than the hand,
      // so the forearm rises toward the stand instead of lying flat across her chest
      const rH = mix([shX + 0.06, hangY], [0.04, poleY], nk.hold), rE = mix([shX + 0.05, elY], [shX + 0.03, Math.min(shY - 0.24, poleY - 0.22)], nk.hold);
      poseArm(r.armR, shX, shY, rE[0], rE[1], rH[0], rH[1], 0.06 + (poleZ - 0.06) * nk.hold, nk.hold > 0.5);
      // left hand: relaxed by her side (a little sway with the beat), up and open to the side on loud lines
      const lH = mix([-shX - 0.06 + sway, hangY], [-shX - 0.2, shY + 0.02 + wave], nk.raise), lE = mix([-shX - 0.05, elY], [-shX - 0.15, shY - 0.17], nk.raise);
      poseArm(r.armL, -shX, shY, lE[0], lE[1], lH[0], lH[1], 0.06 + 0.24 * nk.raise, false);
      act = beat.vox;
      // singer expression follows vocal level
      if (r.exprT <= 0){
        if (beat.vox > 0.85) setExpr(r, RNG() < 0.5 ? 'passion' : 'sing', 0.35);
        else if (beat.vox > 0.55) setExpr(r, 'sing', 0.25);
        else if (beat.vox > 0.15) setExpr(r, 'sing_soft', 0.2);
        else if (on && beat.crash > 0.9) setExpr(r, 'shout', 0.6);
      }
    } else if (r.piano){
      r.inst.position.set(0, 0, 0.07);
      const ph = on ? Math.sin(t * 9) : 0;
      aimArm(r.armL, -shX, shY, -0.05, shY - 0.3 + Math.max(0, ph) * 0.03, 0.02);
      aimArm(r.armR, shX, shY, 0.45, shY - 0.3 + Math.max(0, -ph) * 0.03, 0.02);
      act = on ? 0.4 + Math.abs(ph) * 0.3 : 0;
    } else if (m.inst === 'keys'){
      r.inst.position.set(0, 0, 0.07);
      const k = r.keys.position.y + 0.08, ph = on ? Math.sin(t * 9) : 0;
      const ph2 = on ? Math.sin(t * 9 + 1.7) : 0;
      aimArm(r.armL, -shX, shY, -0.24 + ph * 0.05, k + 0.04 + Math.max(0, ph) * 0.04, 0.5, false);
      aimArm(r.armR, shX, shY, 0.24 + ph2 * 0.03, k + 0.04 + Math.max(0, ph2) * 0.03, 0.5, false);   // hands rest on the keys
      act = on ? 0.35 + Math.abs(ph) * 0.3 : 0;
    } else if (m.inst === 'drums'){
      const kit = r.kit;
      const hit = k => on ? beat[k] : 0;
      for (const [k, e] of [['kick','kick'],['snare','snare'],['hihat','hat'],['crash','crash'],['tom1','snare'],['floortom','kick']]){
        const c = kit[k]; if (!c) continue;
        const s = c.userData.size, v = hit(e) * (k === 'tom1' || k === 'floortom' ? 0.3 : 1);
        c.scale.set(s.w * (1 + v * 0.06), s.h * (1 - v * 0.05), 1);
        if (k === 'crash' || k === 'hihat') c.rotation.z = (k === 'crash' ? -1 : 1) * v * 0.08;
      }
      // where a stick tip lands on each piece, as a fraction of its picture (x from the centre, y from the bottom):
      // the drum heads near their top rim, the cymbals on the edge facing the drummer
      const ip = r.inst.position;
      const spot = (k, fx, fy) => { const c = kit[k], s = c.userData.size; return [ip.x + c.position.x + fx * s.w, ip.y + c.position.y + fy * s.h]; };
      const SPOT = { hihat:spot('hihat', 0.43, 0.77), snare:spot('snare', 0.12, 0.84), tom2:spot('tom2', -0.08, 0.8), crash:spot('crash', -0.33, 0.8) };
      const EV = { hihat:'hat', snare:'snare', tom2:'snare', crash:'crash' };
      // viewer-left hand: hi-hat on the hats, snare on the backbeat; viewer-right hand: tom on the backbeat, crash on crashes.
      // a hand moves to a piece when that piece is hit and stays there until the next hit
      if (on){
        if (beat.snare > 0.95) r.drumL = 'snare'; else if (beat.hat > 0.95 && beat.snare < 0.5) r.drumL = 'hihat';
        if (beat.crash > 0.95) r.drumR = 'crash'; else if (beat.snare > 0.95) r.drumR = 'tom2';
      }
      r.drumL = r.drumL || 'hihat'; r.drumR = r.drumR || 'tom2';
      const ease = Math.min(1, dt * 28);
      for (const [arm, st, sd, key, tk] of [[r.armL, r.stickL, -1, r.drumL, 'tipL'], [r.armR, r.stickR, 1, r.drumR, 'tipR']]){
        const T = SPOT[key]; r[tk] = r[tk] || T.slice();
        r[tk][0] += (T[0] - r[tk][0]) * ease; r[tk][1] += (T[1] - r[tk][1]) * ease;   // quick swing to the new piece
        const hv = on ? beat[EV[key]] : 0, lift = on ? 1 - hv : 0.5;                     // 0 right on the hit, 1 fully raised
        // on the lift the stick swings up from the wrist: the tip rises a lot, the fist only a little
        const tipX = r[tk][0] + sd * lift * 0.06, tipY = r[tk][1] + lift * 0.36;   // raised: the tip points up and a little out
        // fist a little above the piece, elbow out by the side at about the fist's height,
        // so the forearm points at the camera (short) like the reference; stick from the fist down to the tip
        const reachOut = key === 'hihat' || key === 'crash' ? 0.5 : 0.35;   // cymbals sit further out: the fist follows
        const hx = tipX * reachOut + sd * (shX + 0.2) * (1 - reachOut), hy = r[tk][1] + 0.13 + lift * 0.07;
        const ex = sd * (shX + 0.15), ey = Math.max(shY - ARM.L1, hy - 0.05);
        poseArm(arm, sd * shX, shY, ex, ey, hx, hy, 0.5);
        const [ax, ay] = arm.userData.handXY;
        const dx = tipX - ax, dy = tipY - ay, dl = Math.hypot(dx, dy) || 1, butt = 0.11;   // the butt sticks out behind the fist
        st.position.set(ax - dx / dl * butt, ay - dy / dl * butt, 0.497);
        st.rotation.z = Math.atan2(-dx, dy);
        st.scale.y = Math.max(0.3, dl + butt);
        st.visible = BAND_ARMS;
        arm.userData.hand.rotation.z = st.rotation.z;   // the fist turns with the stick, so the stick runs through it
      }
      act = on ? Math.max(beat.kick, beat.snare) : 0;
      if (r.exprT <= 0 && on){
        if (beat.crash > 0.9) setExpr(r, 'shout', 0.7);
        else if (beat.snare > 0.95 && RNG() < 0.08) setExpr(r, 'focus', 0.8);
      }
    }
    // shared: blink & settle back to a resting face
    r.exprT -= dt; r.blinkT -= dt;
    if (r.exprT <= 0){
      if (r.blinkT <= 0){ setExpr(r, 'blink', 0.13); r.blinkT = 2 + RNG() * 4; }
      else if (on && beat.kick > 0.9 && RNG() < 0.04) setExpr(r, 'happy', 1.2);
      else setExpr(r, 'normal', 0);
    }
    r.act += (act - r.act) * 0.2;
    const bar = document.querySelector(`.member[data-id="${m.id}"] .act i`); if (bar) bar.style.width = (r.act * 100).toFixed(0) + '%';
    // face the camera, but only around the vertical axis
    r.g.rotation.y = Math.atan2(camera.position.x - r.g.position.x, camera.position.z - r.g.position.z) * 0.85;
  }
  // drum kit stands on the stage floor in front of the riser, but belongs to RIKU's rig
}

function animateCrowd(t){
  const e = Math.min(1.5, (TL ? crowdAt(t) : 0.7) * S.energy) * (S.playing ? 1 : 0.15);
  for (const p of crowd){
    const jump = Math.max(0, Math.sin(t * Math.PI * 2 * S.bpm / 60 / 2 + p.ph)) * 0.22 * e * p.amp + beat.kick * 0.06 * e;
    p.c.position.y = -1 + jump;
    p.c.rotation.y = Math.atan2(camera.position.x - p.x, camera.position.z - p.z);
    const H = p.c.userData.size.h, W = p.c.userData.size.w;
    if (p.arms) p.arms.forEach((a, i) => {
      // arms come up from the shoulder, behind the body, and always lean outward so they never cross the head
      const sway = (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * S.bpm / 60 / 2 + p.ph + i)) * 0.3 * (0.3 + e);
      a.g.position.set(p.x + a.sd * W * 0.34, -1 + H * 0.4 + jump, p.z - 0.02);
      a.g.rotation.set(0, p.c.rotation.y, -a.sd * (0.22 + sway));
      a.hand = [a.g.position.x - Math.sin(a.g.rotation.z) * a.len, a.g.position.y + Math.cos(a.g.rotation.z) * a.len];
    });
    if (p.prop){
      const hnd = p.arms && p.arms[0].hand;
      if (hnd) p.prop.position.set(hnd[0], hnd[1] + 0.05, p.z + 0.06);
      else p.prop.position.set(p.x + 0.18, -1 + H + 0.1 + jump, p.z + 0.02);
      p.prop.rotation.z = p.arms ? p.arms[0].g.rotation.z * 0.6 : 0;
      p.prop.rotation.y = p.c.rotation.y;
    }
  }
}

let smokeLevel = 1;
function animateFx(t, dt, ev){
  const pal = PALETTES[TL ? lightsAt(t) : S.palette];
  beams.forEach((b, i) => {
    b.visible = S.fx.beams;
    b.rotation.z = Math.sin(t * 0.7 + i) * 0.45;
    b.rotation.x = 0.25 + Math.cos(t * 0.5 + i * 1.3) * 0.2;
    b.material.color.set(pal[i % pal.length]);
    b.material.opacity = 0.1 + beat.kick * 0.12;
  });
  const smokeOn = S.fx.smoke && TL && inRegion(TL.fx.smoke, t);
  smokeLevel += ((smokeOn ? 1 : 0) - smokeLevel) * Math.min(1, dt * 1.5);   // fades in and out
  smoke.forEach(s => { s.visible = smokeLevel > 0.02; s.material.opacity = 0.22 * smokeLevel; s.position.x += s.userData.v * dt; if (s.position.x > 8) s.position.x = -8; });
  const led = stage.getObjectByName('led'); if (led){ led.visible = S.fx.led; const k = 0.75 + beat.kick * 0.25; led.material.color.setRGB(k, k, k); }
  strobeQuad.material.opacity = S.fx.strobe && S.playing && TL && inRegion(TL.fx.strobe, t) ? beat.snare * 0.16 : 0;
  if (confetti.visible){
    confT -= dt; if (confT <= 0) confetti.visible = false;
    for (let i = 0; i < CONF; i++){
      confPos[i*3] += confVel[i*3] * dt; confPos[i*3+1] += confVel[i*3+1] * dt; confPos[i*3+2] += confVel[i*3+2] * dt;
      confVel[i*3] += Math.sin(t * 3 + i) * dt * 0.4;
    }
    confGeo.attributes.position.needsUpdate = true;
  }
}

function animateCamera(t, dt){
  let shot = S.shot, target = S.target;
  let trans = S.trans, q = null, tq = t;
  if (S.camMode === 'auto' && TL){ q = camAt(t); shot = q.shot; target = q.target; if (q.trans) trans = q.trans; }
  // paused with a camera clip picked: preview that clip (at the playhead, kept inside the clip)
  const ed = camEditing(); if (ed && !S.playing){ q = ed; shot = ed.shot; target = ed.target; trans = 'cut'; tq = Math.min(Math.max(t, ed.t), camEndOf(ed) - 1e-3); }
  const pose = shotPose(shot, target, tq);
  // manual nudge of the clip on top of its preset (fixed, or from its keyframes): [right, up, forward, zoom]
  const off = q ? camOffOf(q, tq) : null;
  if (off){
    const P0 = new THREE.Vector3(...pose.pos), L0 = new THREE.Vector3(...pose.look), up = new THREE.Vector3(0, 1, 0);
    const dir = L0.clone().sub(P0).normalize(), right = dir.clone().cross(up).normalize();
    const mv = right.multiplyScalar(off[0]).add(up.clone().multiplyScalar(off[1]));
    P0.add(mv).add(dir.clone().multiplyScalar(off[2])); L0.add(mv);
    pose.pos = P0.toArray(); pose.look = L0.toArray(); pose.fov = Math.max(8, Math.min(80, pose.fov - (off[3] || 0)));
  }
  // camera move of the clip, timed from where its piece starts
  if (q && q.move){ const p0 = q === ed && !S.playing ? ed.t : camPieceAt(tq).t0; applyMove(pose, q.move, Math.max(0, tq - p0) * (q.spd || 1)); }
  if (camera.aspect < 1){
    // 9:16: keep the target in the middle and narrow the shot so nobody important falls off the sides
    const wideish = ['wide','crowd','orbit'].includes(shot), r = rigs[target];
    if (wideish && r){ const tx0 = r.g.position.x * 0.75; pose.pos[0] += tx0; pose.look[0] += tx0; }
    const hf = 2 * Math.atan(Math.tan(pose.fov * Math.PI / 360) * 16 / 9) * (wideish ? 0.62 : 0.85);
    pose.fov = 2 * Math.atan(Math.tan(hf / 2) / camera.aspect) * 180 / Math.PI;
  }
  const key = shot + target + (off ? off.join(',') : '');
  const P = new THREE.Vector3(...pose.pos), L = new THREE.Vector3(...pose.look);
  const snap = trans === 'cut' && key !== camState.key;
  const k = snap ? 1 : 1 - Math.pow(0.02, dt);
  camState.pos.lerp(P, k); camState.look.lerp(L, k); camState.fov += (pose.fov - camState.fov) * k;
  camState.key = key;
  const sh = S.shake * 0.06;
  camera.position.copy(camState.pos).add(new THREE.Vector3(Math.sin(t * 1.3) * sh, Math.sin(t * 1.7 + 1) * sh * 0.6, 0));
  camera.lookAt(camState.look);
  camera.fov = camState.fov; camera.updateProjectionMatrix();
  document.getElementById('shotName').textContent = SHOTS.find(s => s.id === shot).label.toUpperCase();
  const st = SHOTS.find(s => s.id === shot).target;
  document.getElementById('shotTarget').textContent = st ? MEMBERS.find(m => m.id === target).name + (rigs[target] && !rigs[target].g.visible ? ' (belum di panggung)' : '') : '';
  document.querySelectorAll('#shotBtns button').forEach(b => b.classList.toggle('on', b.dataset.shot === shot));
  document.querySelectorAll('#targetBtns button').forEach(b => b.classList.toggle('on', b.dataset.t === target));
}

function meters(){
  const set = (id, v) => document.getElementById(id).style.width = (Math.min(1, v) * 100).toFixed(0) + '%';
  set('mKick', beat.kick); set('mSnare', beat.snare); set('mHat', beat.hat); set('mVox', beat.vox);
  const t = S.t; document.getElementById('clock').textContent = `${String(Math.floor(t / 60)).padStart(2,'0')}:${(t % 60).toFixed(1).padStart(4,'0')}`;
  document.getElementById('bpm').textContent = `${S.bpm} BPM`;
}

// (the timeline editor lives in timeline.js)

// ---------------------------------------------------------------- UI wiring
function seg(id, attr, fn){
  const el = document.getElementById(id);
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
    el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset[attr]); });
}
seg('modeSeg', 'mode', v => { S.mode = v; document.getElementById('autoPanel').hidden = v !== 'auto'; document.getElementById('stemPanel').hidden = v !== 'stems'; });
seg('aspectSeg', 'aspect', v => { S.aspect = v; document.getElementById('view').classList.toggle('vertical', v === '9:16'); resize(); });
seg('camMode', 'cm', v => { S.camMode = v; document.getElementById('camBar').classList.toggle('auto', v === 'auto'); });
seg('transSeg', 'tr', v => S.trans = v);
document.getElementById('camBar').classList.add('auto');

const shotBtns = document.getElementById('shotBtns');
SHOTS.forEach(s => { const b = document.createElement('button'); b.textContent = s.label; b.dataset.shot = s.id; shotBtns.appendChild(b); });
shotBtns.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; manual(); S.shot = b.dataset.shot; });
const tgtBtns = document.getElementById('targetBtns');
MEMBERS.forEach(m => { const b = document.createElement('button'); b.textContent = m.name; b.dataset.t = m.id; tgtBtns.appendChild(b); });
tgtBtns.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; manual(); S.target = b.dataset.t; if (!SHOTS.find(s => s.id === S.shot).target) S.shot = 'mcu'; });
function manual(){
  if (S.camMode !== 'manual'){
    const p = camAt(S.t); S.shot = p.shot; S.target = p.target;
    document.querySelector('#camMode [data-cm="manual"]').click();
  }
}

const band = document.getElementById('bandList');
const optLabel = v => isC(v) ? '★ ' + v.slice(2) : v === 'default' ? 'default' : (STYLE_NAMES[v] || v.replace('_', ' '));
function fillMemberCard(m){
  const d = document.querySelector(`.member[data-id="${m.id}"]`);
  const fill = (sel, list, cur, pre) => { sel.innerHTML = list.map(v => `<option value="${v}">${pre}${optLabel(v)}</option>`).join(''); sel.value = cur; };
  fill(d.querySelector('.selOutfit'), m.outfits.concat((CUSTOM.outfits[m.id] || []).map(n => 'c:' + n)), m.outfit, 'outfit: ');
  fill(d.querySelector('.selStyle'), m.styles.concat((CUSTOM.styles[m.id] || []).map(n => 'c:' + n)), m.style, '');
  const faces = (CUSTOM.faces[m.id] || []).map(n => 'c:' + n);
  const fs = d.querySelector('.selFace'); fs.hidden = !faces.length; fill(fs, ['default'].concat(faces), m.face || 'default', 'wajah: ');
  d.querySelector('img').src = assetURL(faceBase(m) + 'head_normal.png');
}
MEMBERS.forEach(m => {
  m.face = 'default';
  const d = document.createElement('div'); d.className = 'member'; d.dataset.id = m.id;
  d.innerHTML = `<img alt=""><div class="nm">${m.name}<small>${m.role}</small></div>
    <select class="selOutfit" title="Outfit"></select><select class="selStyle" title="Alat"></select><select class="selFace" title="Wajah" hidden></select><div class="act"><i></i></div>`;
  d.querySelector('.selOutfit').addEventListener('change', e => { m.outfit = e.target.value; rebuildMember(m); });
  d.querySelector('.selStyle').addEventListener('change', e => { m.style = e.target.value; rebuildMember(m); });
  d.querySelector('.selFace').addEventListener('change', e => { m.face = e.target.value; rebuildMember(m); fillMemberCard(m); });
  d.querySelectorAll('select').forEach(s => s.addEventListener('click', e => e.stopPropagation()));
  d.addEventListener('click', () => { manual(); S.target = m.id; if (!SHOTS.find(s => s.id === S.shot).target) S.shot = 'mcu'; placeSel = m.id; refreshPlace(); });
  // drag the card onto the timeline to place this player's part where it is dropped
  d.draggable = true;
  d.addEventListener('dragstart', e => {
    if (e.target.tagName === 'SELECT'){ e.preventDefault(); return; }
    e.dataTransfer.setData('text/nekostage-member', m.id); e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setDragImage(d.querySelector('img'), 22, 22);
    d.classList.add('dragging'); window.dragMember = m.id;
  });
  d.addEventListener('dragend', () => { d.classList.remove('dragging'); window.dragMember = null; if (typeof tlDropEnd === 'function') tlDropEnd(); viewDropCancel(); });
  band.appendChild(d); fillMemberCard(m);
});
// ---------------------------------------------------------------- stage placement (right panel, "Posisi di panggung")
// x: left/right, z: back/front. Standing on the drum riser lifts the player onto it.
// Every player has a main spot (m.pos). A timeline clip can have its own spot (clip[3] = [x, z]):
// while that clip plays the player walks there, and back to the main spot after it.
const PLACE = { x:[-5.2, 5.2], z:[-3.2, 1.6] };
const DOT_COL = { riku:'#ff7a1a', sora:'#ff4f6e', kai:'#ff8a3d', neko:'#4fd18b', mira:'#a77bff' };
let placeSel = 'neko', placeClip = null;   // placeClip: { part, i } = editing that clip's own spot
const placeMap = document.getElementById('placeMap');
const clampP = (v, [a, b]) => Math.max(a, Math.min(b, v));
const memberById = id => MEMBERS.find(q => q.id === id);
function curClip(){
  if (!placeClip || !TL || PART_OF[placeSel] !== placeClip.part) return null;
  return TL.parts[placeClip.part][placeClip.i] || null;
}
// where the player stands at time t (the spot being edited wins while paused, so the edit is visible)
function posAt(m, t){
  const p = PART_OF[m.id];
  if (!S.playing && m.id === placeSel){ const c = curClip(); if (c) return c[3] || [m.pos[0], m.pos[2]]; }
  if (p && TL) for (const g of TL.parts[p]){ if (g[0] > t) break; if (t < g[1] && g[3]) return g[3]; }
  return [m.pos[0], m.pos[2]];
}
// is the player on stage at time t? A player with clips comes on when the first one starts and leaves
// after the last one ends (gaps in between don't make him blink off). Without clips: as placed.
// While one of his clips is being edited he stays visible so the spot can be set.
function shownAt(m, t){
  if (!m.onStage) return false;
  const regs = TL && PART_OF[m.id] ? TL.parts[PART_OF[m.id]] : null;
  if ((viewDrop && viewDrop.m === m) || (stageDrag && stageDrag.m === m)) return true;   // being placed right now
  if (!regs || !regs.length) return !TL || !TL.blank;   // project made by hand: no clip in the timeline = not on stage
  if (!S.playing && m.id === placeSel && curClip()) return true;
  return t >= regs[0][0] && t < regs[regs.length - 1][1];
}
// is there a camera cut close to t? (a change of shot with the Cut transition) -- a player's change of
// spot there happens off screen, so he jumps instead of walking in front of the new shot
function camCutNear(t, win = 0.4){
  if (!TL || S.camMode !== 'auto') return false;
  const c = TL.camera;
  for (let i = 1; i < c.length; i++){ const q = c[i]; if (q.t > t + win) break; if (q.t < t - win) continue;
    const own = q.base ? c[0] : q; if ((own.trans || S.trans) === 'cut') return true; }
  return false;
}
// once per frame: players walk to their spot (instantly while paused or exporting a still frame,
// and in one jump when the spot changes right at a camera cut)
function updateStagePositions(t, dt){
  for (const m of MEMBERS){
    const r = rigs[m.id]; if (!r) continue;
    r.g.visible = shownAt(m, t);
    const [x, z] = posAt(m, t), spot = x + ',' + z, moved = r.spot !== undefined && r.spot !== spot; r.spot = spot;
    if (moved && S.playing && camCutNear(t)) r.jump = true;
    if (r.jump && Math.abs(x - r.g.position.x) + Math.abs(z - r.g.position.z) < 0.01) r.jump = false;
    const k = !S.playing || r.jump ? 1 : Math.min(1, dt * 3.5);
    r.g.position.x += (x - r.g.position.x) * k; r.g.position.z += (z - r.g.position.z) * k;
    r.g.position.y = onRiser(r.g.position.x, r.g.position.z) ? 0.72 : 0;
  }
}
// main = true: always the main spot (e.g. dropping a card on the stage)
function placeMember(m, x, z, main){
  x = +clampP(x, PLACE.x).toFixed(2); z = +clampP(z, PLACE.z).toFixed(2);
  const c = !main && m.id === placeSel ? curClip() : null;
  if (c){ if (c[2] === undefined) c[2] = ''; c[3] = [x, z]; }
  else m.pos = [x, onRiser(x, z) ? 0.72 : 0, z];
  const r = rigs[m.id]; if (r){ r.g.position.x = x; r.g.position.z = z; r.g.position.y = onRiser(x, z) ? 0.72 : 0; }
  refreshPlace();
}
// in a project made by hand the timeline says who is on stage: a player needs a clip there
function hasClips(m){ const regs = TL && PART_OF[m.id] ? TL.parts[PART_OF[m.id]] : null; return !TL || !TL.blank || !!(regs && regs.length); }
// put a player on stage from the stage view / panel: give him a 4-bar clip at the playhead if he has none
function ensureClip(m){
  if (hasClips(m) || typeof regsOf !== 'function') return;
  const row = PART_OF[m.id]; if (!row) return;
  if (typeof pushUndo === 'function') pushUndo();
  const a = snapT(S.t), b = Math.min(TL.dur, a + 60 / TL.bpm * 16);
  regsOf(row).push([a, +b.toFixed(3)]); normParts(row);
}
function setOnStage(id, on){
  const m = memberById(id); if (!m) return;
  m.onStage = on; if (rigs[id]) rigs[id].g.visible = on; refreshPlace();
}
// called by the timeline when a clip of a player gets selected (or nothing is)
function setPlaceClip(part, i){
  if (part == null){ if (placeClip){ placeClip = null; refreshPlace(); } return; }
  const m = MEMBERS.find(q => PART_OF[q.id] === part); if (!m) return;
  placeSel = m.id; placeClip = { part, i }; refreshPlace();
  if (typeof openFold === 'function') openFold(document.getElementById('placeSec'));   // picking a clip's spot needs the panel
}
const pctX = x => (x - PLACE.x[0]) / (PLACE.x[1] - PLACE.x[0]) * 100, pctZ = z => (z - PLACE.z[0]) / (PLACE.z[1] - PLACE.z[0]) * 100;
function refreshPlace(){
  const m = memberById(placeSel), c = curClip(), [x, z] = c ? (c[3] || [m.pos[0], m.pos[2]]) : [m.pos[0], m.pos[2]];
  document.querySelectorAll('#placeWho button').forEach(b => { const q = memberById(b.dataset.id);
    b.classList.toggle('on', q.id === placeSel); b.classList.toggle('off', !q.onStage); });
  document.getElementById('placeOn').textContent = m.onStage && hasClips(m) ? `Turunkan ${m.name} dari panggung` : `Naikkan ${m.name} ke panggung`;
  const mode = document.getElementById('placeMode');
  mode.classList.toggle('clip', !!c);
  mode.querySelector('span').textContent = c
    ? `${m.name} · klip "${c[2] || (placeClip.part === 'vocal' ? 'nyanyi' : 'main')}" ${fmtTime(c[0])}–${fmtTime(c[1])}${c[3] ? '' : ' (masih ikut posisi utama)'}`
    : `Posisi utama ${m.name}`;
  document.getElementById('placeClipMain').hidden = !(c && c[3]);
  document.getElementById('placeClipExit').hidden = !c;
  // a clip is picked: the panel only edits that clip's player (others are locked and faded)
  document.getElementById('placeSec').classList.toggle('clipMode', !!c);
  document.getElementById('placeWho').hidden = !!c;
  document.getElementById('placeResetAll').hidden = !!c;
  document.getElementById('placeReset').textContent = c ? 'Ikut posisi utama' : 'Posisi awal';
  document.getElementById('placeX').value = x; document.getElementById('placeZ').value = z;
  document.getElementById('placeXv').textContent = Math.abs(x) < 0.05 ? 'tengah' : (x < 0 ? 'kiri ' : 'kanan ') + Math.abs(x).toFixed(1);
  document.getElementById('placeZv').textContent = Math.abs(z) < 0.05 ? 'tengah' : (z < 0 ? 'belakang ' : 'depan ') + Math.abs(z).toFixed(1);
  for (const q of MEMBERS){
    const d = placeMap.querySelector(`.dot[data-id="${q.id}"]`); if (!d) continue;
    const [qx, qz] = q.id === placeSel ? [x, z] : [q.pos[0], q.pos[2]];
    d.style.left = pctX(qx) + '%'; d.style.top = pctZ(qz) + '%';
    d.classList.toggle('cur', q.id === placeSel); d.classList.toggle('hid', !(q.onStage && hasClips(q))); d.classList.toggle('clip', q.id === placeSel && !!c);
    d.classList.toggle('lock', !!c && q.id !== placeSel);
    const card = document.querySelector(`.member[data-id="${q.id}"]`); if (card) card.classList.toggle('offstage', !q.onStage);
  }
  // riser outline follows the riser prop
  const rz = placeMap.querySelector('.riser'), rp = PROPS.find(p => p.id === 'riser');
  if (rz){ rz.hidden = !rp || !rp.g.visible;
    if (rp){ const gx = rp.g.position.x, gz = rp.g.position.z;
      Object.assign(rz.style, { left:pctX(gx - 1.65) + '%', width:(pctX(gx + 1.65) - pctX(gx - 1.65)) + '%', top:Math.max(0, pctZ(gz - 1.4)) + '%', height:(pctZ(gz) - Math.max(0, pctZ(gz - 1.4))) + '%' }); } }
}
{
  const who = document.getElementById('placeWho');
  placeMap.innerHTML = `<div class="riser"></div><div class="front">depan panggung</div>`;
  for (const m of MEMBERS){
    const b = document.createElement('button'); b.textContent = m.name; b.dataset.id = m.id;
    b.onclick = () => { placeSel = m.id; placeClip = null; refreshPlace(); }; who.appendChild(b);
    const d = document.createElement('div'); d.className = 'dot'; d.dataset.id = m.id; d.textContent = m.name[0]; d.title = m.name;
    d.style.background = DOT_COL[m.id] || '#ccc'; placeMap.appendChild(d);
  }
  // drag the dots on the mini map
  let moving = null;
  const fromPointer = e => { const r = placeMap.getBoundingClientRect();
    return [PLACE.x[0] + (e.clientX - r.left) / r.width * (PLACE.x[1] - PLACE.x[0]), PLACE.z[0] + (e.clientY - r.top) / r.height * (PLACE.z[1] - PLACE.z[0])]; };
  placeMap.addEventListener('pointerdown', e => {
    const d = e.target.closest('.dot'); if (!d || d.classList.contains('lock')) return;
    moving = memberById(d.dataset.id); if (moving.id !== placeSel){ placeSel = moving.id; placeClip = null; }
    placeMap.setPointerCapture(e.pointerId); refreshPlace();
  });
  placeMap.addEventListener('pointermove', e => { if (moving){ const [x, z] = fromPointer(e); placeMember(moving, x, z); } });
  placeMap.addEventListener('pointerup', () => moving = null);
  const cur = () => memberById(placeSel);
  const shown = () => { const c = curClip(), m = cur(); return c && c[3] ? c[3] : [m.pos[0], m.pos[2]]; };
  document.getElementById('placeX').addEventListener('input', e => placeMember(cur(), +e.target.value, shown()[1]));
  document.getElementById('placeZ').addEventListener('input', e => placeMember(cur(), shown()[0], +e.target.value));
  document.querySelectorAll('#placeSec .arrows button').forEach(b => b.onclick = () => {
    const [dx, dz] = b.dataset.d.split(',').map(Number), [x, z] = shown(); placeMember(cur(), x + dx * 0.25, z + dz * 0.25); });
  document.getElementById('placeOn').onclick = () => { const m = cur(), on = !(m.onStage && hasClips(m)); setOnStage(placeSel, on); if (on) ensureClip(m); };
  const clipMain = () => { const c = curClip(); if (c){ c.length = 3; if (!c[2]) c.length = 2; refreshPlace(); } };
  document.getElementById('placeReset').onclick = () => { if (curClip()) clipMain(); else { const m = cur(); placeMember(m, m.home[0], m.home[2]); } };
  document.getElementById('placeClipMain').onclick = clipMain;
  document.getElementById('placeClipExit').onclick = () => { placeClip = null; if (typeof tlSelectNone === 'function') tlSelectNone(); refreshPlace(); };
  document.getElementById('placeResetAll').onclick = () => { placeClip = null; MEMBERS.forEach(m => placeMember(m, m.home[0], m.home[2], true)); };
  refreshPlace();
}

// ---------------------------------------------------------------- camera keyframes (right panel, "Kamera")
// every clip in the timeline's Kamera row is a keyframe: a preset shot (+ who it aims at) and a manual nudge
const CAM_OFF = [['camX', 0, v => Math.abs(v) < 0.03 ? 'tengah' : (v < 0 ? 'kiri ' : 'kanan ') + Math.abs(v).toFixed(1)],
                 ['camY', 1, v => Math.abs(v) < 0.03 ? 'pas' : (v < 0 ? 'turun ' : 'naik ') + Math.abs(v).toFixed(1)],
                 ['camZ', 2, v => Math.abs(v) < 0.03 ? 'pas' : (v < 0 ? 'mundur ' : 'maju ') + Math.abs(v).toFixed(1)],
                 ['camF', 3, v => v === 0 ? 'pas' : (v > 0 ? 'zoom in ' : 'zoom out ') + Math.abs(v)]];
// which keyframe the panel edits: the one picked in the timeline, otherwise the one under the playhead
function camKeyIndex(){
  if (!TL) return -1;
  if (typeof sel !== 'undefined' && sel.kind === 'cam' && TL.camera[sel.i]) return sel.i;
  let i = TL.camera.length - 1; while (i > 0 && TL.camera[i].t > S.t) i--; return TL.camera[i].base ? 0 : i;
}
function camKey(){ const i = camKeyIndex(); return i >= 0 ? TL.camera[i] : null; }
function camPick(i, k){   // select clip i (and its move keyframe k) in the timeline (so preview + timeline highlight follow)
  if (typeof sel === 'undefined') return;
  sel = { kind:'cam', i }; if (k != null && k >= 0) sel.k = k; if (typeof updateCamSel === 'function') updateCamSel();
  if (S.camMode !== 'auto') document.querySelector('#camMode [data-cm="auto"]').click();
}
let camLastKey = '';
function refreshCamPanel(){
  const q = camKey(), sec = document.getElementById('camSec'); if (!sec) return;
  const i = camKeyIndex(), end = i + 1 < (TL ? TL.camera.length : 0) ? TL.camera[i + 1].t : (TL ? TL.dur : 0);
  sec.querySelector('#camInfo span').textContent = q ? `Keyframe ${i + 1} dari ${TL.camera.length} · ${fmtTime(q.t)}–${fmtTime(end)}` + (sel && sel.kind === 'cam' ? '' : ' (di playhead)') : 'Belum ada klip kamera';
  if (!q) return;
  const shot = SHOTS.find(s => s.id === q.shot);
  document.querySelectorAll('#camShots button').forEach(b => b.classList.toggle('on', b.dataset.shot === q.shot));
  document.querySelectorAll('#camTgts button').forEach(b => { b.classList.toggle('on', b.dataset.t === q.target); b.disabled = !shot || !shot.target; });
  const K = q.keys || [], selK = sel && sel.kind === 'cam' && sel.i === i && sel.k != null ? K[sel.k] : null;
  const off = selK ? selK.slice(1) : (camOffOf(q, Math.min(Math.max(S.t, q.t || 0), end - 1e-3)) || [0, 0, 0, 0]);
  if (K.length) sec.querySelector('#camInfo span').textContent += selK ? ` · ◆ keyframe di ${fmtTime((q.t || 0) + selK[0])}` : ` · ${K.length} ◆ (nilai di playhead)`;
  document.getElementById('camMove').value = q.move || '';
  document.getElementById('camSpd').value = q.spd || 1; document.getElementById('camSpdV').textContent = (q.spd || 1).toFixed(2).replace(/\.?0+$/, '') + '×';
  document.getElementById('camMkDel').disabled = !K.length;
  document.querySelectorAll('#camCurve button').forEach(b => b.classList.toggle('on', +b.dataset.p === ckParam));
  for (const [id, k, fmt] of CAM_OFF){ document.getElementById(id).value = off[k] || 0; document.getElementById(id + 'v').textContent = fmt(off[k] || 0); }
  document.getElementById('camTrans').value = q.trans || '';
  document.getElementById('camKeyDel').disabled = i <= 0;
}
// which nudge the move-keyframe lane shows and drags: 0 right, 1 up, 2 forward, 3 zoom
let ckParam = 1;
const CK_RANGE = [[-4, 4], [-2, 3], [-5, 4], [-20, 20]], CK_COL = ['#ff7a1a', '#4fd18b', '#3dd6ff', '#ffd23f'], CK_NAME = ['Kiri ↔ Kanan', 'Bawah ↔ Atas', 'Mundur ↔ Maju', 'Zoom'];
const clampCk = (p, v) => { const [lo, hi] = CK_RANGE[p]; v = Math.max(lo, Math.min(hi, v)); return p === 3 ? Math.round(v) : +v.toFixed(2); };
// change the clip's nudge: with move keyframes, the picked one (or the one at the playhead, made if missing)
function camOffEdit(fn){
  camEdit(q => {
    if (!(q.keys && q.keys.length)){ const o = (q.off || [0, 0, 0, 0]).slice(); fn(o); q.off = o; return; }
    let k = sel && sel.kind === 'cam' && sel.k != null ? q.keys[sel.k] : null;
    if (!k){ const u = +Math.max(0, Math.min(camEndOf(q) - (q.t || 0), S.t - (q.t || 0))).toFixed(3);
      k = q.keys.find(z => Math.abs(z[0] - u) < 0.05);
      if (!k){ k = [u, ...(camOffOf(q, (q.t || 0) + u) || [0, 0, 0, 0])]; q.keys.push(k); q.keys.sort((a, b) => a[0] - b[0]); } }
    const o = k.slice(1); fn(o); for (let j = 0; j < 4; j++) k[j + 1] = clampCk(j, o[j]);
    return q.keys.indexOf(k);
  });
}
function camEdit(fn){   // change the edited keyframe (one undo step per burst of changes)
  const i = camKeyIndex(), q = camKey(); if (!q) return;
  const k = 'cam' + i; if (camLastKey !== k && typeof pushUndo === 'function'){ pushUndo(); camLastKey = k; }
  if (q.base){ delete q.base; q.shot = q.shot || 'wide'; q.target = q.target || 'neko'; }
  const kk = sel && sel.kind === 'cam' && sel.i === i ? sel.k : undefined;
  const r = fn(q); if (q.off && q.off.every(v => !v)) delete q.off;
  camPick(i, r !== undefined ? r : kk); refreshCamPanel();
}
{
  const shots = document.getElementById('camShots'), tg = document.getElementById('camTgts');
  SHOTS.forEach(s => { const b = document.createElement('button'); b.textContent = s.label; b.dataset.shot = s.id; shots.appendChild(b); });
  MEMBERS.forEach(m => { const b = document.createElement('button'); b.textContent = m.name; b.dataset.t = m.id; tg.appendChild(b); });
  shots.addEventListener('click', e => { const b = e.target.closest('button'); if (b) camEdit(q => { q.shot = b.dataset.shot; }); });
  tg.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) camEdit(q => { q.target = b.dataset.t; }); });
  for (const [id, k] of CAM_OFF) document.getElementById(id).addEventListener('input', e => camOffEdit(o => { o[k] = +e.target.value; }));
  document.querySelectorAll('#camSec .arrows button').forEach(b => b.onclick = () => {
    const [dx, dy, dz] = b.dataset.d.split(',').map(Number);
    camOffEdit(o => { o[0] = +(o[0] + dx * 0.25).toFixed(2); o[1] = +(o[1] + dy * 0.25).toFixed(2); o[2] = +(o[2] + dz * 0.5).toFixed(2); }); });
  // camera move + speed
  const mvSel = document.getElementById('camMove');
  CAM_MOVES.forEach(([v, l]) => { const o = document.createElement('option'); o.value = v; o.textContent = l; mvSel.appendChild(o); });
  mvSel.onchange = () => camEdit(q => { if (mvSel.value) q.move = mvSel.value; else delete q.move; });
  document.getElementById('camSpd').addEventListener('input', e => camEdit(q => { const v = +e.target.value; if (Math.abs(v - 1) < 0.01) delete q.spd; else q.spd = v; }));
  // move keyframes: which curve the lane shows, add / remove at the playhead
  const cv = document.getElementById('camCurve');
  CK_NAME.forEach((n, p) => { const b = document.createElement('button'); b.dataset.p = p; b.innerHTML = `<i style="background:${CK_COL[p]}"></i>${n}`; cv.appendChild(b); });
  cv.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; ckParam = +b.dataset.p;
    if (typeof R === 'function') R('camkeys').label = '↳ kurva: ' + CK_NAME[ckParam]; refreshCamPanel(); });
  document.getElementById('camMkAdd').onclick = () => camEdit(q => {
    const u = +Math.max(0, Math.min(camEndOf(q) - (q.t || 0), S.t - (q.t || 0))).toFixed(3), o = camOffOf(q, (q.t || 0) + u) || [0, 0, 0, 0];
    q.keys = q.keys || []; delete q.off;
    let k = q.keys.find(z => Math.abs(z[0] - u) < 0.05); if (!k){ k = [u, ...o.map((v, j) => clampCk(j, v || 0))]; q.keys.push(k); q.keys.sort((a, b) => a[0] - b[0]); }
    return q.keys.indexOf(k); });
  document.getElementById('camMkDel').onclick = () => camEdit(q => { const K = q.keys; if (!K) return;
    let j = sel && sel.kind === 'cam' && sel.k != null ? sel.k : -1;
    if (j < 0){ const u = S.t - (q.t || 0); let best = 1e9; K.forEach((k, n) => { const d = Math.abs(k[0] - u); if (d < best){ best = d; j = n; } }); }
    if (j >= 0){ const keep = K[j].slice(1); K.splice(j, 1); if (!K.length){ delete q.keys; if (keep.some(v => v)) q.off = keep; } }
    if (sel) delete sel.k; return -1; });
  document.getElementById('camTrans').onchange = e => camEdit(q => { if (e.target.value) q.trans = e.target.value; else delete q.trans; });
  document.getElementById('camReset').onclick = () => camEdit(q => { delete q.off; delete q.keys; return -1; });
  // new keyframe at the playhead: copies the shot that is running there, ready to be changed
  document.getElementById('camKeyAdd').onclick = () => {
    if (!TL) return; const t = +S.t.toFixed(2), C = TL.camera;
    let i = C.length - 1; while (i > 0 && C[i].t > t) i--;
    if (C[i] && Math.abs(C[i].t - t) < 0.25) return camPick(i), refreshCamPanel();   // already a keyframe here
    if (typeof pushUndo === 'function') pushUndo();
    const nq = JSON.parse(JSON.stringify((C[i] && C[i].base ? C[0] : C[i]) || { shot:'wide', target:'neko' })); nq.t = t; delete nq.base;
    C.splice(i + 1, 0, nq); camLastKey = ''; camPick(i + 1); refreshCamPanel();
  };
  document.getElementById('camKeyDel').onclick = () => { const i = camKeyIndex(); if (i <= 0) return;
    if (typeof pushUndo === 'function') pushUndo(); removeClip('camera', i); if (typeof tlSelectNone === 'function') tlSelectNone(); camLastKey = ''; refreshCamPanel(); };
}

// ---------------------------------------------------------------- stage props (right panel, "Props panggung")
const PROP_LIM = { x:[-7.5, 7.5], z:[-3.6, 2.6] };
let propSel = null;
function moveProp(id, x, z){
  const p = PROPS.find(q => q.id === id); if (!p) return;
  const st = Object.assign({}, propState(id));
  st.x = +clampP(x, PROP_LIM.x).toFixed(2); st.z = +clampP(z, PROP_LIM.z).toFixed(2);
  setPropState(id, st);
}
window.refreshProps = function(){
  const list = document.getElementById('propList'); if (!list) return;
  if (!PROPS.find(p => p.id === propSel)) propSel = PROPS[0] ? PROPS[0].id : null;
  list.innerHTML = PROPS.map(p => `<div class="prow${p.id === propSel ? ' sel' : ''}${p.g.visible ? '' : ' hid'}" data-id="${p.id}">
    <button class="eye" title="${p.g.visible ? 'Sembunyikan' : 'Tampilkan'}">${p.g.visible ? '👁' : '—'}</button><span>${p.label}</span></div>`).join('');
  const p = PROPS.find(q => q.id === propSel);
  document.getElementById('propEdit').hidden = !p;
  if (p){
    const x = p.g.position.x, z = p.g.position.z;
    document.getElementById('propX').value = x; document.getElementById('propZ').value = z;
    document.getElementById('propXv').textContent = x.toFixed(1); document.getElementById('propZv').textContent = z.toFixed(1);
  }
  if (typeof refreshPlace === 'function' && typeof placeSel !== 'undefined') refreshPlace();
};
{
  const list = document.getElementById('propList');
  list.addEventListener('click', e => {
    const row = e.target.closest('.prow'); if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest('.eye')){ const st = Object.assign({}, propState(id)); st.hidden = !st.hidden; setPropState(id, st); }
    else { propSel = id; refreshProps(); }
  });
  const curP = () => PROPS.find(q => q.id === propSel);
  document.getElementById('propX').addEventListener('input', e => { const p = curP(); if (p) moveProp(p.id, +e.target.value, p.g.position.z); });
  document.getElementById('propZ').addEventListener('input', e => { const p = curP(); if (p) moveProp(p.id, p.g.position.x, +e.target.value); });
  document.querySelectorAll('#propSec .arrows button').forEach(b => b.onclick = () => {
    const p = curP(); if (!p) return; const [dx, dz] = b.dataset.d.split(',').map(Number); moveProp(p.id, p.g.position.x + dx * 0.25, p.g.position.z + dz * 0.25); });
  document.getElementById('propReset').onclick = () => { const p = curP(); if (p){ const st = Object.assign({}, propState(p.id)); delete st.x; delete st.z; setPropState(p.id, st); } };
  document.getElementById('propShowAll').onclick = () => { S.propLayout[S.stage] = {}; applyPropLayout(); };
  refreshProps();
}

// ---------------------------------------------------------------- band <-> stage, right on the 3D view
// · drag a Band card onto the view: the player walks on where the mouse points (live while dragging)
// · drag a player on the view: move them around the stage floor (their clip's spot when a clip is picked)
// · with "Geser props langsung di panggung" on: drag props too
const viewEl = document.getElementById('view'), ray = new THREE.Raycaster(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function rayAt(e){ const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera); }
// where on the stage floor the mouse points; above the horizon (backdrop, LED, sky) it falls back to the
// back line of the stage at that left/right spot, so a drop anywhere on the view still places the player
const backPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -PLACE.z[0]);
function floorAt(e){
  rayAt(e); const p = new THREE.Vector3();
  if (ray.ray.intersectPlane(floorPlane, p) && p.z > PLACE.z[0] - 3) return [p.x, p.z];
  if (ray.ray.intersectPlane(backPlane, p)) return [p.x, PLACE.z[0]];
  return null;
}
function pickIn(e, groups){
  rayAt(e);
  const hit = ray.intersectObjects(groups, true)[0]; if (!hit) return null;
  let o = hit.object; while (o && !groups.includes(o)) o = o.parent; return o;
}
function memberAt(e){
  const only = curClip() ? placeSel : null;   // a clip is picked: only its player can be moved
  const o = pickIn(e, MEMBERS.filter(m => m.onStage && rigs[m.id] && (!only || m.id === only)).map(m => rigs[m.id].g));
  return o ? MEMBERS.find(m => rigs[m.id].g === o) : null;
}
function propAt(e){
  if (!document.getElementById('propDrag').checked) return null;
  const o = pickIn(e, PROPS.filter(p => p.g.visible).map(p => p.g));
  return o ? PROPS.find(p => p.g === o) : null;
}
let viewDrop = null;   // { m, was:{ on, pos } } while a card hovers over the view
viewEl.addEventListener('dragover', e => {
  const m = memberById(window.dragMember); if (!m) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  if (!viewDrop || viewDrop.m !== m){ viewDrop = { m, was:{ on:m.onStage, pos:m.pos.slice() } }; placeSel = m.id; placeClip = null; }
  const p = floorAt(e); if (p){ m.onStage = true; rigs[m.id].g.visible = true; placeMember(m, p[0], p[1], true); }
  viewEl.classList.add('dropping');
});
function viewDropCancel(){
  if (viewDrop){ const { m, was } = viewDrop; placeMember(m, was.pos[0], was.pos[2], true); setOnStage(m.id, was.on); viewDrop = null; }
  viewEl.classList.remove('dropping');
}
viewEl.addEventListener('dragleave', e => { if (!viewEl.contains(e.relatedTarget)) viewDropCancel(); });
viewEl.addEventListener('drop', e => {
  e.preventDefault(); if (!viewDrop) return;
  const m = viewDrop.m; viewDrop = null; viewEl.classList.remove('dropping');
  setOnStage(m.id, true); ensureClip(m); placeSel = m.id; refreshPlace();
});
// move players (or props) by dragging them on the stage
let stageDrag = null;
canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  const p = floorAt(e); if (!p) return;
  const m = memberAt(e);
  if (m){
    if (m.id !== placeSel){ placeSel = m.id; placeClip = null; }
    const c = curClip(), [x, z] = c && c[3] ? c[3] : [m.pos[0], m.pos[2]];
    stageDrag = { m, dx:x - p[0], dz:z - p[1] }; refreshPlace();
  } else {
    const pr = propAt(e); if (!pr) return;
    propSel = pr.id; refreshProps();
    stageDrag = { prop:pr, dx:pr.g.position.x - p[0], dz:pr.g.position.z - p[1] };
  }
  canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointermove', e => {
  if (stageDrag && !(e.buttons & 1)) stageDrag = null;   // button released outside / missed pointerup
  if (stageDrag){ const p = floorAt(e); if (!p) return;
    if (stageDrag.m) placeMember(stageDrag.m, p[0] + stageDrag.dx, p[1] + stageDrag.dz);
    else moveProp(stageDrag.prop.id, p[0] + stageDrag.dx, p[1] + stageDrag.dz);
    return; }
  if (e.buttons === 0) canvas.style.cursor = memberAt(e) || propAt(e) ? 'grab' : '';
});
const endStageDrag = () => { if (stageDrag){ stageDrag = null; canvas.style.cursor = 'grab'; } };
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, endStageDrag);
function fillCrowdOptions(){
  const sel = document.getElementById('crowdPreset'), cur = S.crowdPreset;
  sel.querySelectorAll('option.c').forEach(o => o.remove());
  for (const n of CUSTOM.crowds){ const o = document.createElement('option'); o.className = 'c'; o.value = 'c:' + n; o.textContent = '★ ' + n; sel.appendChild(o); }
  sel.value = cur;
}

const range = (id, valId, fn, fmt) => { const el = document.getElementById(id); el.addEventListener('input', () => { fn(+el.value); document.getElementById(valId).textContent = fmt(+el.value); }); };
range('crowdDensity', 'densVal', v => { S.density = v; buildCrowd(); }, v => v);
range('crowdEnergy', 'enVal', v => S.energy = v / 100, v => v + '%');
range('shake', 'shakeVal', v => S.shake = v / 100, v => v + '%');
document.getElementById('crowdPreset').addEventListener('change', e => { S.crowdPreset = e.target.value; buildCrowd(); });
document.getElementById('stagePreset').addEventListener('change', e => {
  buildStage(e.target.value);
  // each stage comes with a crowd and light colours that fit; both can still be changed after
  const C = STAGES[e.target.value]; setVal('crowdPreset', C.crowd); document.querySelectorAll('#palette button')[C.palette].click();
});
document.getElementById('crowdProps').addEventListener('change', e => { S.props = e.target.value; buildCrowd(); });
['beams','strobe','smoke','confetti','led'].forEach(k => document.getElementById('fx' + k[0].toUpperCase() + k.slice(1)).addEventListener('change', e => S.fx[k] = e.target.checked));
const pal = document.getElementById('palette');
PALETTES.forEach((p, i) => { const b = document.createElement('button'); b.style.background = `linear-gradient(90deg,${p.join(',')})`; if (!i) b.classList.add('on');
  b.onclick = () => { S.palette = i; pal.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (TL && !applyingProject){ pushUndo(); let q = TL.lights[0]; for (const c of TL.lights){ if (c.t <= S.t) q = c; else break; } if (q && q.base) q = TL.lights[0]; if (q && !q.base) q.pal = i; } }; pal.appendChild(b); });

// ---------------------------------------------------------------- engine (nekostage.exe)
S.server = false; S.players = {}; S.project = 'testing';
const EXP = { running:false, cancel:false };
const api = (p, o) => fetch('api/' + p, o).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
S.ready = fetch('api/ping').then(r => r.json()).then(j => {
  S.server = !!j.ok; S.ffmpeg = !!j.ffmpeg;
  document.getElementById('liveTag').textContent = 'ENGINE ' + j.version;
  document.getElementById('liveTag').style.color = '#4fd18b';
}).catch(() => { S.server = false; });

const SLOTS = { drums:'Drum', guitar:'Gitar', bass:'Bass', keys:'Keyboard', vocal:'Vokal' };
function activeSlots(){ return S.mode === 'auto' ? ['mix'] : Object.keys(SLOTS); }
function master(){ for (const k of activeSlots()) if (S.players[k]) return S.players[k]; return S.audio || null; }
function syncStems(){
  if (S.mode !== 'stems') return;
  for (const k of activeSlots()){ const p = S.players[k]; if (p && Math.abs(p.currentTime - S.t) > 0.08) p.currentTime = S.t; }
}
function seek(s){
  S.t = s; prevT = s;
  for (const k of activeSlots()) if (S.players[k]) S.players[k].currentTime = s;
  if (S.audio) S.audio.currentTime = s;
}

// transport
function togglePlay(force){
  S.playing = force === undefined ? !S.playing : force;
  document.getElementById('btnPlay').innerHTML = S.playing ? '&#10074;&#10074;' : '&#9654;';
  for (const k of Object.keys(S.players)){
    const p = S.players[k];
    if (S.playing && activeSlots().includes(k)){ p.currentTime = S.t; p.play().catch(() => {}); } else p.pause();
  }
  if (S.audio){ if (S.playing){ S.audioCtx.resume(); S.audio.play(); } else S.audio.pause(); }
}
document.getElementById('btnPlay').onclick = () => togglePlay();
document.getElementById('btnStart').onclick = () => seek(0);
addEventListener('keydown', e => { if (e.code === 'Space' && !['INPUT','SELECT','BUTTON'].includes(e.target.tagName) && !e.target.isContentEditable){ e.preventDefault(); togglePlay(); } });

// ---------------------------------------------------------------- loading tracks
function fmtTime(s){ return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
function setPlayer(slot, url){ if (S.players[slot]) S.players[slot].pause(); const p = new Audio(url); p.preload = 'auto'; S.players[slot] = p; }
async function loadTrack(slot, file, label){
  togglePlay(false);
  const say = m => { label.textContent = m; S.audioMsg = m; };   // also shown in the timeline's Audio row
  try {
    const name = (slot === 'mix' ? '' : slot + '_') + file.name;
    let url;
    if (S.server){ say('Upload…'); await api('upload?name=' + encodeURIComponent(name), { method:'POST', body:file }); url = 'media/' + encodeURIComponent(name); }
    else url = URL.createObjectURL(file);
    say('Membaca audio…');
    const an = await Analyzer.analyze(await Analyzer.decode(file), p => say(`Mendeteksi ketukan… ${Math.round(p * 100)}%`));
    TR[slot] = { file:name, an, url };
    setPlayer(slot, url);
    label.textContent = `${file.name} · ${fmtTime(an.duration)} · ${Math.round(an.bpm)} BPM · ${an.kick.length} kick`;
    // a project the user is arranging by hand keeps its arrangement: only length, tempo and waveform come from the song
    if (TL && TL.blank) adoptAudio(); else autoDetect(true);
  } catch (e){ console.error(e); label.textContent = 'Gagal: ' + e.message; }
  S.audioMsg = null;
}
// analyse again (e.g. after opening a project) and rebuild the whole timeline from the audio
async function autoDetect(quiet){
  const slots = activeSlots().filter(k => TR[k]);
  if (!slots.length){ if (!quiet) alert(S.mode === 'auto' ? 'Masukkan lagu dulu lewat "Pilih file…".' : 'Masukkan minimal satu stem dulu.'); return; }
  if (!quiet && !confirm('Deteksi ulang akan mengganti semua isi timeline (ketukan, bagian main, kamera, efek). Lanjut?')) return;
  for (const k of slots) if (!TR[k].an){
    const buf = await (await fetch(TR[k].url)).arrayBuffer();
    TR[k].an = await Analyzer.analyze(await Analyzer.decode(buf));
  }
  const T = tlFromAnalysis(); if (!T) return;
  if (typeof pushUndo === 'function') pushUndo();
  setTL(T); seek(0);
  if (typeof tlFit === 'function') tlFit();
}
// blank project + new song: take the song's length, tempo, waveform and envelopes, keep what the user placed
function adoptAudio(){
  const A = tlFromAnalysis(); if (!A) return;
  if (typeof pushUndo === 'function') pushUndo();
  const T = TL, d = A.dur;
  Object.assign(T, { dur:d, bpm:A.bpm, wave:A.wave, env:A.env, env_dt:A.env_dt, fromAudio:true });
  // RIKU follows the song's drum hits inside his clips (unless hits were already set by hand / MIDI)
  if (!['kick','snare','hat','crash'].some(k => T.drums[k].length)) T.drums = A.drums;
  const cutR = regs => regs.filter(g => g[0] < d).map(g => { g[1] = Math.min(g[1], d); return g; });
  for (const p of PARTS) T.parts[p] = cutR(T.parts[p]);
  for (const k in T.drums) T.drums[k] = T.drums[k].filter(t => t < d);
  T.fx.confetti = T.fx.confetti.filter(t => t < d); T.fx.strobe = cutR(T.fx.strobe); T.fx.smoke = cutR(T.fx.smoke);
  T.camera = T.camera.filter((q, i) => !i || q.t < d); T.lights = T.lights.filter((q, i) => !i || q.t < d);
  setTL(T); seek(0); if (typeof tlFit === 'function') tlFit();
}
// File > New: empty timeline, no song, band still on stage waiting for the user to drag players in
function blankTL(){
  const T = emptyTL(120, 120);
  T.blank = true; T.camera = [{ t:0, shot:'wide', target:'neko' }]; T.lights = [{ t:0, base:true }];
  T.fx.strobe = []; T.fx.smoke = [];
  return T;
}
function newProject(){
  togglePlay(false);
  for (const k of Object.keys(S.players)){ S.players[k].pause(); delete S.players[k]; }
  for (const k of Object.keys(TR)) delete TR[k];
  document.getElementById('mixName').textContent = 'Belum ada lagu';
  document.querySelectorAll('.stem .sname').forEach(e => e.textContent = 'belum ada file');
  setProjectName('testing');
  if (typeof undoStack !== 'undefined') undoStack.length = 0;
  // empty stage: players walk on when they are dragged into the timeline, at their usual spot
  placeClip = null; S.propLayout = {}; applyPropLayout();
  for (const m of MEMBERS){ placeMember(m, m.home[0], m.home[2], true); setOnStage(m.id, false); }
  setTL(blankTL()); seek(0);
  if (typeof tlFit === 'function') tlFit();
  if (typeof tlSelectNone === 'function') tlSelectNone();
}
// "Baru" opens the empty project in a new tab, so the project open here stays as it is (handy for testing)
document.getElementById('btnNew').onclick = () => {
  const w = window.open(location.pathname + '?new', '_blank');
  if (!w && confirm('Tab baru diblokir browser. Kosongkan project di tab ini saja? (yang belum disimpan hilang)')) newProject();
};
const fileIn = document.getElementById('fileIn');
document.getElementById('btnLoad').onclick = () => fileIn.click();
fileIn.addEventListener('change', () => { const f = fileIn.files[0]; if (f) loadTrack('mix', f, document.getElementById('mixName')); fileIn.value = ''; });
// audio files dragged in from the computer: drop anywhere in the app (on a stem slot = that stem)
const isFileDrag = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
const isAudio = f => f.type.startsWith('audio/') || /\.(wav|mp3|ogg|oga|flac|m4a|aac|opus|webm)$/i.test(f.name);
let fileDragN = 0;
const fileDragEnd = () => { fileDragN = 0; document.body.classList.remove('fileDrag'); };
addEventListener('dragenter', e => { if (isFileDrag(e)){ fileDragN++; document.body.classList.add('fileDrag'); } });
addEventListener('dragleave', e => { if (isFileDrag(e) && --fileDragN <= 0) fileDragEnd(); });
addEventListener('dragover', e => { if (isFileDrag(e)){ e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
addEventListener('drop', e => {
  if (!isFileDrag(e)) return;
  e.preventDefault(); fileDragEnd();
  const files = [...e.dataTransfer.files].filter(isAudio);
  if (!files.length){ alert('Itu bukan file audio. Pakai wav, mp3, ogg, flac atau m4a.'); return; }
  if (typeof openFold === 'function') openFold(document.getElementById('audioSec'));
  const stem = e.target.closest && e.target.closest('.stem[data-slot]');
  if (stem && files.length === 1){ loadTrack(stem.dataset.slot, files[0], stem.querySelector('.sname')); return; }
  // several files (or STEMS mode): each one goes to the player its name points at
  if (files.length > 1 || S.mode === 'stems') loadStems(files);
  else { if (S.mode !== 'auto') document.querySelector('#modeSeg [data-mode="auto"]').click(); loadTrack('mix', files[0], document.getElementById('mixName')); }
});
// which stem slot a file name points at (drums.wav, 02 Guitar L.wav, lead vox.mp3, ...)
const STEM_WORDS = [['drums', /drum|kick|snare|perc|hat|cymbal|overhead|\bkit\b|\btom/i], ['bass', /bass|\bsub\b/i],
  ['guitar', /guit|gtr|\bgit\b|gitar/i], ['keys', /key|piano|synth|organ|\bpad\b|\brhodes|\bep\b/i], ['vocal', /voc|vox|voice|sing|lead|\bvo\b|choir|bv\b|backing/i]];
function stemSlotOf(name){ for (const [slot, re] of STEM_WORDS) if (re.test(name.replace(/\.[^.]+$/, ''))) return slot; return null; }
async function loadStems(files){
  if (S.mode !== 'stems') document.querySelector('#modeSeg [data-mode="stems"]').click();
  const free = Object.keys(SLOTS).filter(k => !files.some(f => stemSlotOf(f.name) === k));
  const plan = [], skipped = [];
  for (const f of files){ let slot = stemSlotOf(f.name);
    if (!slot || plan.some(p => p.slot === slot)) slot = free.shift() || null;   // unknown name: the next empty player
    if (slot) plan.push({ slot, f }); else skipped.push(f.name); }
  for (const { slot, f } of plan){
    const el = document.querySelector(`.stem[data-slot="${slot}"]`);
    await loadTrack(slot, f, el ? el.querySelector('.sname') : document.getElementById('mixName'));
  }
  if (skipped.length) alert('Tidak kebagian slot (sudah 5 stem): ' + skipped.join(', '));
}

// STEMS panel: one slot per player
const stemPanel = document.getElementById('stemPanel');
stemPanel.innerHTML = Object.entries(SLOTS).map(([k, v]) => `
  <div class="stem" data-slot="${k}"><b>${v}</b><span class="sname">belum ada file</span>
    <button class="sbtn">Pilih…</button><input type="file" accept="audio/*" hidden>
    ${k === 'drums' ? '<div class="lanes"><i>kick</i><i>snare</i><i>hihat</i><i>crash</i></div>' : ''}</div>`).join('') +
  '<p class="note">STEMS: tiap pemain digerakkan track-nya sendiri. Drum menggerakkan kick, snare, hi-hat dan crash; vokal menggerakkan mulut NEKO.</p>';
stemPanel.querySelectorAll('.stem').forEach(el => {
  const inp = el.querySelector('input');
  el.querySelector('.sbtn').onclick = () => inp.click();
  inp.onchange = () => { const f = inp.files[0]; if (f) loadTrack(el.dataset.slot, f, el.querySelector('.sname')); inp.value = ''; };
});
document.querySelectorAll('#modeSeg button').forEach(b => b.addEventListener('click', () => togglePlay(false)));

// ---------------------------------------------------------------- projects
// project name: click it in the header to rename (Enter = done, Esc = cancel)
const projEl = document.getElementById('projName');
const cleanName = s => String(s || '').replace(/[\\/:*?"<>|\r\n]+/g, '').trim().slice(0, 60);
function setProjectName(n){ S.project = cleanName(n) || 'testing'; projEl.textContent = S.project; document.title = 'NEKOSTAGE · ' + S.project; }
projEl.addEventListener('keydown', e => {
  if (e.key === 'Enter'){ e.preventDefault(); projEl.blur(); }
  if (e.key === 'Escape'){ projEl.textContent = S.project; projEl.blur(); }
});
projEl.addEventListener('blur', () => setProjectName(projEl.textContent));
projEl.addEventListener('focus', () => { const r = document.createRange(); r.selectNodeContents(projEl); getSelection().removeAllRanges(); getSelection().addRange(r); });
function projectState(){
  return {
    app:'NEKOSTAGE', version:1, name:S.project, mode:S.mode, aspect:S.aspect,
    tracks:Object.fromEntries(Object.entries(TR).map(([k, v]) => [k, v.file])),
    timeline:TL,
    outfits:Object.fromEntries(MEMBERS.map(m => [m.id, m.outfit])),
    styles:Object.fromEntries(MEMBERS.map(m => [m.id, m.style])), faces:Object.fromEntries(MEMBERS.map(m => [m.id, m.face])), stage:S.stage,
    crowd:{ preset:S.crowdPreset, density:S.density, energy:S.energy, props:S.props },
    fx:S.fx, palette:S.palette,
    camera:{ mode:S.camMode, shot:S.shot, target:S.target, trans:S.trans, shake:S.shake },
    pose:POSE,
    positions:Object.fromEntries(MEMBERS.map(m => [m.id, [m.pos[0], m.pos[2]]])),
    onStage:Object.fromEntries(MEMBERS.map(m => [m.id, m.onStage])),
    propLayout:S.propLayout,
  };
}
function setVal(id, v){ const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change')); }
let applyingProject = false;
async function applyProject(p){
  applyingProject = true;
  S.propLayout = JSON.parse(JSON.stringify(p.propLayout || {})); placeClip = null;
  if (p.pose){ for (const k in POSE) delete POSE[k]; Object.assign(POSE, JSON.parse(JSON.stringify(p.pose))); }
  setProjectName(p.name || S.project);
  document.querySelector(`#modeSeg [data-mode="${p.mode || 'auto'}"]`).click();
  document.querySelector(`#aspectSeg [data-aspect="${p.aspect || '16:9'}"]`).click();
  if (p.stage && STAGES[p.stage]){ buildStage(p.stage); document.getElementById('stagePreset').value = p.stage; }
  for (const m of MEMBERS){
    const o = p.outfits && p.outfits[m.id], st = p.styles && p.styles[m.id];
    const fc = p.faces && p.faces[m.id];
    if (o && (m.outfits.includes(o) || isC(o))) m.outfit = o;
    if (st && (m.styles.includes(st) || isC(st))) m.style = st;
    m.face = fc || 'default';
    // projects from before 0.5.7 have no positions: everyone at the usual spot, on stage
    const ps = p.positions && p.positions[m.id]; m.onStage = !(p.onStage && p.onStage[m.id] === false);
    m.pos = m.home.slice(); rebuildMember(m); fillMemberCard(m);
    placeMember(m, ps ? ps[0] : m.home[0], ps ? ps[1] : m.home[2], true);
  }
  if (p.crowd){ setVal('crowdPreset', p.crowd.preset); setVal('crowdDensity', p.crowd.density); setVal('crowdEnergy', Math.round(p.crowd.energy * 100)); setVal('crowdProps', p.crowd.props); }
  if (p.fx) for (const k in p.fx){ S.fx[k] = p.fx[k]; const el = document.getElementById('fx' + k[0].toUpperCase() + k.slice(1)); if (el) el.checked = p.fx[k]; }
  if (p.palette !== undefined) document.querySelectorAll('#palette button')[p.palette].click();
  if (p.camera){ document.querySelector(`#camMode [data-cm="${p.camera.mode}"]`).click(); S.shot = p.camera.shot; S.target = p.camera.target;
    document.querySelector(`#transSeg [data-tr="${p.camera.trans}"]`).click(); setVal('shake', Math.round(p.camera.shake * 100)); }
  for (const k of Object.keys(TR)) delete TR[k];
  togglePlay(false);
  for (const [slot, file] of Object.entries(p.tracks || {})){
    // engine running and the file is in media/ -> play the original; otherwise the small preview copy
    const prev = p.preview && p.preview[slot];
    let url = 'media/' + encodeURIComponent(file);
    if (prev && (!S.server || !(await fetch(url, { headers:{ Range:'bytes=0-1' } }).then(r => r.ok).catch(() => false)))) url = prev;
    TR[slot] = { file, url, an:null }; setPlayer(slot, url);
    const lab = slot === 'mix' ? document.getElementById('mixName') : document.querySelector(`.stem[data-slot="${slot}"] .sname`);
    if (lab) lab.textContent = file.replace(/^(drums|guitar|bass|keys|vocal)_/, '');
  }
  if (p.timeline) setTL(p.timeline);
  applyingProject = false;
  seek(0); if (typeof tlFit === 'function') tlFit();
}
document.getElementById('btnSave').onclick = async () => {
  if (!S.server) return alert('Simpan project butuh nekostage.exe yang lagi jalan.');
  const n = prompt('Nama project:', S.project); if (!n) return;
  setProjectName(n);
  try { await api('project/save?name=' + encodeURIComponent(n), { method:'POST', body:JSON.stringify(projectState(), null, 1) }); }
  catch (e){ alert('Gagal simpan: ' + e.message); }
};
document.getElementById('btnOpen').onclick = async () => {
  if (!S.server) return alert('Buka project butuh nekostage.exe yang lagi jalan.');
  const list = await api('project/list'); if (!list.length) return alert('Belum ada project tersimpan.');
  const n = prompt('Buka project:\n' + list.join('\n'), list[list.length - 1]); if (!n) return;
  try { await applyProject(await api('project/load?name=' + encodeURIComponent(n))); } catch (e){ alert('Gagal buka: ' + e.message); }
};

// ---------------------------------------------------------------- export
const exModal = document.getElementById('exportModal');
document.getElementById('btnExport').onclick = () => {
  exModal.hidden = false;
  document.getElementById('exName').value = S.project;
  document.getElementById('exFrom').value = '0:00'; document.getElementById('exTo').value = fmtTime(TL.dur);
  const ok = S.server && S.ffmpeg;
  document.getElementById('exStart').disabled = !ok;
  document.getElementById('exNote').textContent = !S.server ? 'Export butuh nekostage.exe yang lagi jalan.'
    : !S.ffmpeg ? 'ffmpeg belum ketemu. Taruh ffmpeg.exe di sebelah nekostage.exe.'
    : hasData() ? `Durasi ${fmtTime(TL.dur)}. Hasilnya masuk folder exports/.`
    : 'Belum ada lagu: yang dirender 30 detik demo tanpa suara.';
};
document.getElementById('exClose').onclick = () => { if (EXP.running) EXP.cancel = true; else exModal.hidden = true; };
document.getElementById('exStart').onclick = runExport;
async function runExport(){
  const [W, H] = document.getElementById('exRes').value.split('x').map(Number);
  const fps = +document.getElementById('exFps').value;
  const name = document.getElementById('exName').value || 'nekostage';
  const audio = S.server ? activeSlots().filter(k => TR[k]).map(k => TR[k].file) : [];
  const parseT = s => { s = String(s).trim(); if (!s) return null; const p = s.split(':').map(Number); return p.some(isNaN) ? null : p.length === 2 ? p[0] * 60 + p[1] : p[0]; };
  const full = audio.length ? TL.dur : Math.min(TL.dur, 30);
  const t0 = Math.max(0, Math.min(full - 0.5, parseT(document.getElementById('exFrom').value) ?? 0));
  const t1 = Math.max(t0 + 0.5, Math.min(full, parseT(document.getElementById('exTo').value) ?? full));
  const dur = t1 - t0;
  const frames = Math.ceil(dur * fps);
  const bar = document.getElementById('exBar'), note = document.getElementById('exNote'), btn = document.getElementById('exStart');
  togglePlay(false);
  try { await api('export/start', { method:'POST', body:JSON.stringify({ w:W, h:H, fps, audio, name, dur:frames / fps, start:t0 }) }); }
  catch (e){ note.textContent = 'Gagal mulai: ' + e.message; return; }
  EXP.running = true; EXP.cancel = false; btn.disabled = true;
  document.getElementById('exClose').textContent = 'Batal';
  // fresh, repeatable run
  RNG = rand(20261209); prevT = t0 - 1e-3; for (const k of ['kick','snare','hat','crash','vox']) beat[k] = 0;
  const pr = renderer.getPixelRatio();
  renderer.setPixelRatio(1); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  S.playing = true;
  const gl = renderer.getContext(), buf = new Uint8Array(W * H * 4);
  const tStart = performance.now();
  let failed = null;
  for (let f = 0; f < frames; f++){
    if (EXP.cancel) break;
    step(t0 + f / fps, 1 / fps, true);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    try { await api('export/frame', { method:'POST', body:buf }); } catch (e){ failed = e.message; break; }
    if (f % 3 === 0){
      const p = (f + 1) / frames, el = (performance.now() - tStart) / 1000;
      bar.style.width = (p * 100).toFixed(1) + '%';
      note.textContent = `Frame ${f + 1} / ${frames} · sisa ± ${fmtTime(el / p - el)}`;
    }
  }
  S.playing = false; EXP.running = false;
  renderer.setPixelRatio(pr); resize();
  document.getElementById('exClose').textContent = 'Tutup'; btn.disabled = false;
  if (EXP.cancel || failed){ await api('export/cancel', { method:'POST' }).catch(() => {}); note.textContent = failed ? 'Gagal: ' + failed : 'Dibatalkan.'; bar.style.width = '0'; return; }
  note.textContent = 'Menyelesaikan video…';
  try { const r = await api('export/finish', { method:'POST' }); bar.style.width = '100%'; note.textContent = 'Selesai: ' + r.out; api('open-exports', { method:'POST' }).catch(() => {}); }
  catch (e){ note.textContent = 'Gagal: ' + e.message; }
}

// ---------------------------------------------------------------- side panels: fold-out sections
// each section of the left / right panel opens and closes from its title; which ones are open is remembered
const FOLD_KEY = 'nekostage.folds', FOLD_DEFAULT = { 'Band':1, 'Audio':1 };
const FOLD_ICON = { 'Shot kamera':'📷', 'Lampu':'💡', 'Kamera':'🎬', 'Band':'🎸', 'Panggung':'🏟️', 'Crowd':'🙌', 'Audio':'🎵', 'Posisi di panggung':'📍', 'Props panggung':'🧱', 'Efek panggung':'✨', 'Transisi kamera':'🎥' };
let folds; try { folds = JSON.parse(localStorage.getItem(FOLD_KEY)) || FOLD_DEFAULT; } catch (e){ folds = FOLD_DEFAULT; }
function openFold(sec, open = true){
  if (!sec || !sec.dataset.fold) return;
  sec.classList.toggle('closed', !open); folds[sec.dataset.fold] = open ? 1 : 0;
  try { localStorage.setItem(FOLD_KEY, JSON.stringify(folds)); } catch (e){}
  if (open) resize();
}
document.querySelectorAll('aside > section').forEach(sec => {
  const h = sec.querySelector(':scope > h3'); if (!h) return;
  const name = h.textContent.trim(), body = document.createElement('div'); body.className = 'fbody';
  while (h.nextSibling) body.appendChild(h.nextSibling);
  sec.appendChild(body); sec.dataset.fold = name; h.classList.add('fold');
  h.innerHTML = `<span class="ico">${FOLD_ICON[name] || '•'}</span><span>${name}</span>`;
  sec.classList.toggle('closed', !folds[name]);
  h.addEventListener('click', () => openFold(sec, sec.classList.contains('closed')));
});

// layout
function resize(){
  if (EXP.running) return;
  const v = document.getElementById('view');
  const wrap = document.getElementById('viewWrap');
  const ar = S.aspect === '9:16' ? 9/16 : 16/9;
  let w = wrap.clientWidth - 20, h = w / ar;
  if (h > wrap.clientHeight - 20){ h = wrap.clientHeight - 20; w = h * ar; }
  v.style.width = w + 'px'; v.style.height = h + 'px';
  renderer.setSize(w, h, false); camera.aspect = ar; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
addEventListener('load', () => requestAnimationFrame(tick));   // start once every script (timeline.js too) is in

setTL(demoTL());
// open with the band template (5 stems, directed camera); if it is missing, play the silent demo
// default: start on an empty project called "testing". ?demo opens the band template (the old demo project) instead.
// start: the saved default project (templates/default_project.json, with its songs in media/);
// ?new = empty project, ?demo = the old demo band
const QS = new URLSearchParams(location.search);
if (QS.has('demo')) S.ready.then(() => fetch('templates/template_band.json')).then(r => { if (!r.ok) throw new Error('no template'); return r.json(); })
  .then(p => applyProject(p))
  .catch(() => togglePlay(true));
else S.ready.then(async () => {
  const p = QS.has('new') ? null : await fetch('templates/default_project.json', { cache:'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (p){ await applyProject(p); analyzeLoaded(); } else newProject();
  if (location.search) history.replaceState(null, '', location.pathname);
});
// songs of an opened project: read them in the background so their lanes (waveforms) show; the timeline stays as saved
async function analyzeLoaded(){
  for (const [k, tr] of Object.entries(TR)){
    if (tr.an) continue;
    try { S.audioMsg = `Membaca ${tr.file.replace(/^(drums|guitar|bass|keys|vocal)_/, '')}…`;
      const buf = await (await fetch(tr.url)).arrayBuffer(); if (TR[k] !== tr) continue;
      tr.an = await Analyzer.analyze(await Analyzer.decode(buf)); } catch (e){ console.warn('audio', k, e); }
  }
  S.audioMsg = null;
}
