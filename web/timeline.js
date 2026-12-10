/* NEKOSTAGE timeline editor.
   Rows: ruler · audio · RIKU drum hits (kick/snare/hat/crash) · KAI / MIRA / SORA / NEKO playing regions · camera clips · effects.
   Mouse: click = add · drag = move / resize · right-click (or Alt+click) = delete · double-click a camera clip = cut it in two
   Wheel = scroll · Ctrl+wheel = zoom · Delete = remove selection · Ctrl+Z = undo */
'use strict';
const tl = document.getElementById('tl'), tctx = tl.getContext('2d');
const SHOT_COL = { wide:'#5b6cff', med:'#ff7a1a', mcu:'#ffb066', cu:'#ff4f6e', low:'#4fd18b', crowd:'#3dd6ff', orbit:'#b07aff' };
const LBL = 150;
const ROWS = [
  { id:'ruler', h:20 },
  { id:'drums', h:22, label:'RIKU · Drum', col:'#ff7a1a', who:'riku' },
  // RIKU's single hits: hidden until a drum clip is double-clicked (manual / MIDI editing)
  { id:'hits', h:0, full:52, label:'↳ ketukan RIKU', sub:['kick','snare','hat','crash'], subLabel:['kick','snare','hi-hat','crash'],
    col:{ kick:'#ff7a1a', snare:'#ffd23f', hat:'#9aa0ad', crash:'#3dd6ff' } },
  { id:'guitar', h:22, label:'KAI · Gitar', col:'#ff8a3d', who:'kai' },
  { id:'bass', h:22, label:'MIRA · Bass', col:'#a77bff', who:'mira' },
  { id:'keys', h:22, label:'SORA · Keyboard', col:'#ff4f6e', who:'sora' },
  { id:'vocal', h:22, label:'NEKO · Vokal', col:'#4fd18b', who:'neko' },
  { id:'camera', h:26, label:'Kamera' },
  { id:'camkeys', h:36, label:'↳ kurva: Bawah ↔ Atas' },   // manual move keyframes of the camera clips
  { id:'lights', h:20, label:'Warna lampu' },
  { id:'audio', h:24, label:'Audio' },
  { id:'aud_drums',  h:0, full:22, label:'Drum',     slot:'drums',  col:'#ff7a1a' },
  { id:'aud_guitar', h:0, full:22, label:'Gitar',    slot:'guitar', col:'#ff8a3d' },
  { id:'aud_bass',   h:0, full:22, label:'Bass',     slot:'bass',   col:'#a77bff' },
  { id:'aud_keys',   h:0, full:22, label:'Keyboard', slot:'keys',   col:'#ff4f6e' },
  { id:'aud_vocal',  h:0, full:22, label:'Vokal',    slot:'vocal',  col:'#4fd18b' },
  { id:'fx', h:18, label:'Confetti', col:'#ffd23f' },
  { id:'strobe', h:17, label:'Strobe', col:'#e8e8f0' },
  { id:'smoke', h:17, label:'Asap', col:'#8f90a6' },
  { id:'crowd', h:32, label:'Energi crowd', col:'#3dd6ff' },
];
const REG_ROWS = ['drums','guitar','bass','keys','vocal','strobe','smoke'];   // rows made of [start, end] regions
const isPart = id => id === 'drums' || PARTS.includes(id);                   // a player's clips (TL.parts)
const regsOf = id => isPart(id) ? TL.parts[id] : TL.fx[id];
const setRegs = (id, v) => { if (isPart(id)) TL.parts[id] = v; else TL.fx[id] = v; };
let TL_H = 0;
function layoutRows(){ let y = 0; for (const r of ROWS){ r.y = y; y += r.h; } TL_H = y; fitTimelineHeight(); }
function fitTimelineHeight(){
  const h = TL_H + 68 + (document.body.classList.contains('hitsOpen') ? 36 : 0);
  document.body.style.gridTemplateRows = `48px 1fr ${h}px`; const el = document.getElementById('timeline'); if (el) el.style.height = h + 'px';
}
// Audio group: ▾ open shows one lane per stem file, ▸ closed folds them into the Audio row
let audioOpen = true, audKey = '';
function syncAudioRows(){
  const stems = S.mode === 'stems' ? Object.keys(SLOTS).filter(k => TR[k] && TR[k].an) : [];
  const key = audioOpen + ':' + stems.join(',');
  if (key === audKey) return; audKey = key;
  for (const r of ROWS) if (r.slot) r.h = audioOpen && stems.includes(r.slot) ? r.full : 0;
  R('audio').label = stems.length ? (audioOpen ? '▾ ' : '▸ ') + `Audio · ${stems.length} file` : 'Audio';
  layoutRows(); if (typeof resize === 'function') requestAnimationFrame(resize);
}
layoutRows();
// open / close the lane with RIKU's single hits
let hitsOpen = false;
function setHitsOpen(on){ hitsOpen = on; R('hits').h = on ? R('hits').full : 0; layoutRows();
  const b = document.getElementById('tlDrum'); if (b) b.hidden = !on;
  document.body.classList.toggle('hitsOpen', on); fitTimelineHeight(); if (typeof resize === 'function') requestAnimationFrame(resize); }
const R = id => ROWS.find(r => r.id === id);
const V = { t0:0, pps:6 };          // view: time at the left edge, pixels per second
let sel = { kind:null };            // selection: drum | region | cam | fx
let drag = null, snap = true, drop = null, lastSelKey = '', lastCamKey = '';   // drop: band card being dragged over the timeline { who, row, t }
const undoStack = [];

function pushUndo(){ if (!TL) return; undoStack.push(JSON.stringify(TL)); if (undoStack.length > 80) undoStack.shift(); }
function undo(){ const s = undoStack.pop(); if (s){ setTL(JSON.parse(s)); sel = { kind:null }; updateCamSel(); } }
const areaW = () => Math.max(50, tl.clientWidth - LBL);
const tx = t => LBL + (t - V.t0) * V.pps;
const xt = x => V.t0 + (x - LBL) / V.pps;
const clampT = t => Math.max(0, Math.min(TL.dur, t));
function snapT(t){ t = clampT(t); if (!snap) return +t.toFixed(3); const g = 60 / TL.bpm / 4; return +(Math.round(t / g) * g).toFixed(3); }
// ---------------------------------------------------------------- magnet snap
// While dragging, clip edges stick to: other clips' edges (every row), the playhead, bar lines, start/end.
// Once stuck, they stay until the mouse moves clearly away (hysteresis), so the clip doesn't flicker
// between the magnet and the beat grid. Hold Shift to drag freely.
let magnet = true, guide = null;            // guide: time of the line drawn while something is stuck
const MAG_PX = 9, MAG_HOLD = 1.6;
function magnetTargets(skip){
  const out = [0, TL.dur, S.t];
  for (const p of REG_ROWS) regsOf(p).forEach((g, i) => { if (!(skip && skip.part === p && skip.i === i)) out.push(g[0], g[1]); });
  TL.camera.forEach((q, i) => { if (!(skip && skip.row === 'camera' && (skip.i === i || skip.i2 === i))) out.push(q.t); });
  TL.lights.forEach((q, i) => { if (!(skip && skip.row === 'lights' && (skip.i === i || skip.i2 === i))) out.push(q.t); });
  if (!(skip && skip.row === 'drums')) for (const k in TL.drums){ const a = TL.drums[k]; if (a.length) out.push(a[0], a[a.length - 1]); }
  const bar = 60 / TL.bpm * 4, t0 = Math.max(0, V.t0 - bar), t1 = xt(tl.clientWidth) + bar;
  for (let b = Math.floor(t0 / bar); b * bar <= t1; b++) out.push(b * bar);
  return out;
}
// raw: candidate times to stick (e.g. a clip's start and end), returns the shift to apply, or null
function magnetShift(raws, skip, st, shift){
  if (!magnet || shift){ if (st) st.mag = null; return null; }
  const tol = MAG_PX / V.pps;
  if (st && st.mag){ const d = st.mag.to - raws[st.mag.k]; if (Math.abs(d) < tol * MAG_HOLD) return st.mag; }
  let best = null;
  const T = magnetTargets(skip);
  raws.forEach((r, k) => { for (const to of T){ const d = Math.abs(to - r); if (d < tol && (!best || d < best.d)) best = { d, to, k }; } });
  if (st) st.mag = best;
  return best;
}
function stick(raws, skip, st, shift){
  const m = magnetShift(raws, skip, st, shift);
  if (m){ guide = m.to; return +(m.to - raws[m.k]).toFixed(4); }
  guide = null; return null;
}
function clampView(){ const vis = areaW() / V.pps; V.t0 = Math.max(0, Math.min(V.t0, Math.max(0, TL.dur - vis * 0.95))); }
function tlFit(){ if (!TL) return; V.pps = Math.max(1, (areaW() - 10) / Math.max(1, TL.dur)); V.t0 = 0; }
function zoom(f, atX){ const t = xt(atX ?? (LBL + areaW() / 2)); V.pps = Math.min(400, Math.max(0.5, V.pps * f)); V.t0 = t - ((atX ?? (LBL + areaW() / 2)) - LBL) / V.pps; clampView(); }
function rowAt(y){ return ROWS.find(r => y >= r.y && y < r.y + r.h); }
function nearest(arr, t, tol){ let best = -1, bd = tol; for (let i = Math.max(0, lb(arr, t - tol)); i < arr.length && arr[i] <= t + tol; i++){ const d = Math.abs(arr[i] - t); if (d <= bd){ bd = d; best = i; } } return best; }
function normParts(p){ const r = regsOf(p).filter(g => g[1] - g[0] > 0.05).sort((a, b) => a[0] - b[0]); const out = [];
  // clips that only touch stay separate; one inside another melts into it; one that overlaps the
  // end of the clip before cuts that clip short (both keep their own name / spot / camera)
  for (const g of r){ const l = out[out.length - 1];
    if (l && g[0] < l[1] - 1e-3 && g[1] <= l[1] + 1e-3){ if (!l[2] && g[2]) l[2] = g[2]; if (!l[3] && g[3]){ l[2] = l[2] || ''; l[3] = g[3]; } continue; }
    if (l && g[0] < l[1]){ l[1] = g[0]; if (l[1] - l[0] < 0.05) out.pop(); }
    out.push([g[0], g[1], ...g.slice(2)]); }
  setRegs(p, out); }
// default text on a clip that has no name of its own
const regLabel = (p, g) => g[2] || (p === 'vocal' ? 'nyanyi' : isPart(p) ? 'main' : '');
const crowdY = (r, v) => r.y + r.h - 4 - v * (r.h - 8);
const crowdV = (r, y) => Math.min(1, Math.max(0, (r.y + r.h - 4 - y) / (r.h - 8)));
// generic "clips" rows (camera shots, light colours): each item starts at .t and lasts until the next one
const CLIPS = { camera:() => TL.camera, lights:() => TL.lights };
function rr(c, x, y, w, h, r){ r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

// ---------------------------------------------------------------- drawing
function drawTimeline(){
  const Wc = tl.clientWidth, H = tl.clientHeight, dpr = devicePixelRatio;
  if (tl.width !== Math.round(Wc * dpr) || tl.height !== Math.round(H * dpr)){ tl.width = Math.round(Wc * dpr); tl.height = Math.round(H * dpr); }
  const c = tctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, Wc, H);
  if (!TL) return;
  syncAudioRows();
  // a player's clip picked -> the "Posisi di panggung" panel edits that clip's own spot
  const sk = sel.kind === 'region' && isPart(sel.part) ? sel.part + ':' + sel.i : '';
  if (sk !== lastSelKey){ lastSelKey = sk; if (typeof setPlaceClip === 'function') sk ? setPlaceClip(sel.part, sel.i) : setPlaceClip(null); }
  const ck = sel.kind === 'cam' ? 'cam' + sel.i + ':' + sel.k : 'p' + camKeyIndex();
  if (ck !== lastCamKey){ if (sel.kind === 'cam' && !lastCamKey.startsWith('cam' + sel.i)) openFold(document.getElementById('camSec')); lastCamKey = ck; camLastKey = ''; refreshCamPanel(); }
  if (S.playing && !drag){ const x = tx(S.t); if (x > LBL + areaW() * 0.9 || x < LBL){ V.t0 = S.t - areaW() * 0.1 / V.pps; clampView(); } }
  ROWS.forEach((r, i) => { if (!r.h) return; c.fillStyle = i === 0 ? '#121317' : r.id === 'hits' ? '#101116' : (i % 2 ? '#17181d' : '#1b1c22'); c.fillRect(0, r.y, Wc, r.h); c.fillStyle = '#24252c'; c.fillRect(0, r.y + r.h - 1, Wc, 1); });
  c.save(); c.beginPath(); c.rect(LBL, 0, Wc - LBL, H); c.clip();
  const t1 = xt(Wc), bar = 60 / TL.bpm * 4;
  // bars
  let every = 1; while (bar * every * V.pps < 42) every *= 2;
  c.font = '10px system-ui';
  for (let b = Math.floor(V.t0 / bar / every) * every; b * bar < t1; b += every){
    const x = tx(b * bar);
    c.fillStyle = '#25262e'; c.fillRect(x, ROWS[1].y, 1, TL_H - ROWS[1].y);
    c.fillStyle = '#8b8c96'; c.fillText(String(b + 1), x + 3, 12); c.fillRect(x, 15, 1, 7);
  }
  if (V.pps * 60 / TL.bpm > 10){ c.fillStyle = '#4a4b55'; for (let b = Math.floor(V.t0 / (bar / 4)); b * bar / 4 < t1; b++) c.fillRect(tx(b * bar / 4), 18, 1, 4); }
  // audio
  const ra = R('audio'), w = TL.wave, openStems = ROWS.filter(r => r.slot && r.h);
  // the song as one clip named after its file
  if (TL.fromAudio){ const x0 = tx(0), x1 = tx(TL.dur); c.fillStyle = '#26314a'; rr(c, x0 + 1, ra.y + 2, x1 - x0 - 2, ra.h - 4, 4); c.fill(); }
  if (w && w.length){
    const per = TL.dur / w.length, i0 = Math.max(0, Math.floor(V.t0 / per)), i1 = Math.min(w.length, Math.ceil(t1 / per)), st = Math.max(1, Math.floor((i1 - i0) / Wc));
    c.fillStyle = TL.fromAudio ? '#4b4e5c' : '#33343c';
    for (let i = i0; i < i1; i += st){ const h = Math.max(1, w[i] * (ra.h - 8)); c.fillRect(tx(i * per), ra.y + ra.h / 2 - h / 2, Math.max(1, per * V.pps * st - 0.5), h); }
  }
  if (S.audioMsg){ c.fillStyle = '#ffd23f'; c.font = 'bold 11px system-ui'; c.fillText('🎵 ' + S.audioMsg, LBL + 8, ra.y + ra.h / 2 + 4); c.font = '10px system-ui'; }
  else if (!TL.fromAudio){ c.fillStyle = '#6b6c76'; c.fillText(TL.blank ? 'belum ada lagu · seret file audio dari PC ke sini (atau Pilih file di panel Audio)' : 'demo (belum ada lagu) · seret file audio dari PC ke sini', LBL + 8, ra.y + ra.h / 2 + 3); }
  else if (openStems.length){ c.fillStyle = '#9a9ba6'; c.fillText('campuran semua stem · klik ▾ di kiri untuk lipat', Math.max(LBL, tx(0)) + 6, ra.y + 15); }
  else { const ks = activeSlots().filter(k => TR[k]), f = ks.length && TR[ks[0]];
    if (f){ const nm = '🎵 ' + ks.map(k => (k === 'mix' ? '' : SLOTS[k] + ': ') + TR[k].file.replace(/^(drums|guitar|bass|keys|vocal)_/, '')).join('  ·  ');
    c.font = 'bold 11px system-ui'; const tw = c.measureText(nm).width, x = Math.max(LBL, tx(0)) + 6;
    c.fillStyle = 'rgba(14,15,19,.75)'; c.fillRect(x - 3, ra.y + 4, tw + 6, 15); c.fillStyle = '#e8eaf5'; c.fillText(nm, x, ra.y + 15); c.font = '10px system-ui'; } }
  // one lane per stem file: its own waveform, named after the file
  for (const r of openStems){ const tr = TR[r.slot], an = tr.an, x0 = tx(0), x1 = tx(an.duration);
    c.fillStyle = r.col; c.globalAlpha = 0.18; rr(c, x0 + 1, r.y + 2, x1 - x0 - 2, r.h - 4, 4); c.fill(); c.globalAlpha = 1;
    const wv = an.wave || [], per = an.duration / Math.max(1, wv.length), i0 = Math.max(0, Math.floor(V.t0 / per)), i1 = Math.min(wv.length, Math.ceil(t1 / per)), st = Math.max(1, Math.floor((i1 - i0) / Wc));
    c.fillStyle = r.col; c.globalAlpha = 0.75;
    for (let i = i0; i < i1; i += st){ const h = Math.max(1, wv[i] * (r.h - 8)); c.fillRect(tx(i * per), r.y + r.h / 2 - h / 2, Math.max(1, per * V.pps * st - 0.5), h); }
    c.globalAlpha = 1;
    const nm = tr.file.replace(/^(drums|guitar|bass|keys|vocal)_/, ''); c.font = 'bold 10.5px system-ui';
    const tw = c.measureText(nm).width, x = Math.max(LBL, x0) + 6;
    c.fillStyle = 'rgba(14,15,19,.75)'; c.fillRect(x - 3, r.y + 4, tw + 6, 14); c.fillStyle = '#e8eaf5'; c.fillText(nm, x, r.y + 15); c.font = '10px system-ui';
  }
  // empty project: tell the user where to start
  if (TL.blank && !PARTS.some(p => TL.parts[p].length) && !TL.parts.drums.length && !drop){
    c.fillStyle = '#6b6c76'; c.font = '12px system-ui';
    c.fillText('Timeline kosong · seret kartu dari panel Band ke sini (kapan dia main) atau ke layar panggung (di mana dia berdiri)', LBL + 12, R('guitar').y + 16);
    c.font = '10px system-ui';
  }
  // RIKU's single hits (only while the lane is open). Hits outside his clips are dimmed: he doesn't play them.
  // A clip without hits of its own plays a basic groove on the beat, shown as faint marks.
  const rd = R('hits'), sh = rd.h / 4;
  if (rd.h) TL.parts.drums.forEach(g => { const x0 = tx(g[0]), x1 = tx(g[1]); if (x1 < LBL || x0 > Wc) return;
    c.fillStyle = 'rgba(255,122,26,.08)'; c.fillRect(x0, rd.y, x1 - x0, rd.h - 1);
    if (!clipHasHits(g)){ const e8 = 60 / TL.bpm / 2; c.fillStyle = 'rgba(255,255,255,.13)';
      if (e8 * V.pps > 3) for (let i = 0; g[0] + i * e8 < g[1]; i++){ const st = i % 8, x = tx(g[0] + i * e8);
        c.fillRect(x, rd.y + 2 * sh + 3, 1, sh - 6); if (st === 0 || st === 4) c.fillRect(x, rd.y + 3, 1, sh - 6); if (st === 2 || st === 6) c.fillRect(x, rd.y + sh + 3, 1, sh - 6); }
      if (x1 - x0 > 110){ c.fillStyle = '#8b8c96'; c.fillText('pola otomatis · klik untuk isi manual', Math.max(x0, LBL) + 6, rd.y + rd.h - 6); } }
  });
  if (rd.h) rd.sub.forEach((k, si) => {
    const arr = TL.drums[k], yy = rd.y + si * sh + 2; c.fillStyle = rd.col[k];
    for (let i = Math.max(0, lb(arr, V.t0 - 1)); i < arr.length && arr[i] < t1; i++){
      const x = tx(arr[i]);
      c.globalAlpha = inRegion(TL.parts.drums, arr[i] + 1e-4) ? 1 : 0.25;
      if (sel.kind === 'drum' && sel.key === k && sel.i === i){ c.fillStyle = '#fff'; c.fillRect(x - 2, yy - 1, 5, sh - 2); c.fillStyle = rd.col[k]; }
      else c.fillRect(x - 1, yy, k === 'crash' ? 3 : 2, sh - 4);
      c.globalAlpha = 1;
    }
  });
  // playing regions
  for (const p of REG_ROWS){
    const r = R(p);
    regsOf(p).forEach((g, i) => {
      const x0 = tx(g[0]), x1 = tx(g[1]); if (x1 < LBL || x0 > Wc) return;
      c.fillStyle = r.col; c.globalAlpha = 0.82; rr(c, x0, r.y + 4, Math.max(3, x1 - x0), r.h - 8, 4); c.fill(); c.globalAlpha = 1;
      if (sel.kind === 'region' && sel.part === p && sel.i === i){ c.strokeStyle = '#fff'; c.lineWidth = 2; rr(c, x0, r.y + 4, Math.max(3, x1 - x0), r.h - 8, 4); c.stroke(); c.lineWidth = 1; }
      const lab = regLabel(p, g) + (g[3] ? ' 📍' : '');
      if (lab && x1 - x0 > 26){ c.save(); c.beginPath(); c.rect(x0 + 3, r.y, x1 - x0 - 6, r.h); c.clip();
        c.fillStyle = 'rgba(14,15,19,.8)'; c.fillText(lab, Math.max(x0, LBL) + 6, r.y + r.h / 2 + 3); c.restore(); }
    });
    if (p === 'vocal' && TL.env.vocal && V.pps > 4){
      const e = TL.env.vocal, dt = TL.env_dt; c.strokeStyle = 'rgba(14,15,19,.55)'; c.beginPath();
      for (let i = Math.max(0, Math.floor(V.t0 / dt)); i < e.length && i * dt < t1; i += Math.max(1, Math.floor(1 / (V.pps * dt)))){
        const x = tx(i * dt), y = r.y + r.h - 5 - e[i] * (r.h - 10); i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  if (drag && drag.mode === 'newRegion'){ const r = R(drag.part), a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
    c.fillStyle = r.col; c.globalAlpha = 0.45; rr(c, tx(a), r.y + 4, Math.max(2, tx(b) - tx(a)), r.h - 8, 4); c.fill(); c.globalAlpha = 1; }
  // ghost of a band card being dragged in from the left panel
  if (drop){ const r = R(drop.row), x0 = tx(drop.t), x1 = tx(drop.t + dropLen()), col = drop.col || (typeof r.col === 'string' ? r.col : '#ff7a1a');
    c.fillStyle = col; c.globalAlpha = 0.35; rr(c, x0, r.y + 3, x1 - x0, r.h - 6, 4); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = col; c.setLineDash([4, 3]); rr(c, x0, r.y + 3, x1 - x0, r.h - 6, 4); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#fff'; c.fillText(`${drop.label || MEMBERS.find(m => m.id === drop.who).name} · ${fmtTime(drop.t)}`, x0 + 6, r.y + Math.min(r.h / 2 + 3, 15)); }
  // camera clips
  const rc = R('camera');
  TL.camera.forEach((q, i) => {
    const e = i + 1 < TL.camera.length ? TL.camera[i + 1].t : TL.dur, x0 = tx(q.t), x1 = tx(e);
    if (x1 < LBL || x0 > Wc) return;
    const dflt = i === 0 || q.base, src = q.base ? TL.camera[0] : q;
    if (src.base){   // default deleted: this part holds the shot before it
      c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x0 + 1, rc.y + 4, Math.max(1, x1 - x0 - 2), rc.h - 8);
      if (x1 - x0 > 140){ c.fillStyle = '#5c5f70'; c.fillText('kosong · tahan shot sebelumnya', Math.max(x0, LBL) + 5, rc.y + rc.h / 2 + 3); }
      return;
    }
    c.fillStyle = SHOT_COL[src.shot] || '#666'; c.globalAlpha = dflt ? 0.42 : 1; c.fillRect(x0 + 1, rc.y + 4, Math.max(1, x1 - x0 - 2), rc.h - 8); c.globalAlpha = 1;
    if (sel.kind === 'cam' && (sel.i === i || (sel.i === 0 && q.base))){ c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, rc.y + 4, Math.max(1, x1 - x0 - 2), rc.h - 8); c.lineWidth = 1; }
    if (x1 - x0 > 54){ const s = SHOTS.find(z => z.id === src.shot); c.fillStyle = dflt ? '#c9cbe0' : '#0e0f13';
      c.fillText((dflt ? 'default · ' : '') + (s && s.target ? MEMBERS.find(m => m.id === src.target).name + ' · ' : '') + (s ? s.label : src.shot) + (src.off ? ' ✥' : '') + (src.move ? ' ↝' : '') + (src.keys ? ' ◆' : ''), Math.max(x0, LBL) + 5, rc.y + rc.h / 2 + 3); }
  });
  // camera move keyframes: the chosen nudge as a curve per clip, ◆ = keyframe
  const rk = R('camkeys'), pieces = camPieces(); let anyKeys = false;
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(LBL, ckY(rk, 0), Wc - LBL, 1);
  for (const p of pieces){ const q = TL.camera[p.i], x0 = Math.max(LBL, tx(p.t0)), x1 = Math.min(Wc, tx(p.t1)); if (x1 < LBL || x0 > Wc) continue;
    const isSel = sel.kind === 'cam' && sel.i === p.i; if (q.keys) anyKeys = true;
    c.fillStyle = isSel ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.025)'; c.fillRect(x0 + 1, rk.y + 2, Math.max(1, x1 - x0 - 2), rk.h - 4);
    c.strokeStyle = CK_COL[ckParam]; c.globalAlpha = isSel ? 1 : 0.45; c.lineWidth = 1.5; c.beginPath();
    for (let x = x0, first = true; x <= x1 + 2; x += 3, first = false){ const xx = Math.min(x, x1), o = camOffOf(q, xt(xx)) || [0, 0, 0, 0], y = ckY(rk, o[ckParam] || 0); first ? c.moveTo(xx, y) : c.lineTo(xx, y); }
    c.stroke(); c.globalAlpha = 1; c.lineWidth = 1;
    (q.keys || []).forEach((k, j) => { const at = (q.t || 0) + k[0]; if (at < p.t0 - 1e-3 || at > p.t1 + 1e-3) return;
      const x = tx(at), y = ckY(rk, k[1 + ckParam]), on = isSel && sel.k === j;
      c.fillStyle = on ? '#fff' : CK_COL[ckParam]; c.beginPath(); c.moveTo(x, y - 5); c.lineTo(x + 5, y); c.lineTo(x, y + 5); c.lineTo(x - 5, y); c.closePath(); c.fill();
      if (on){ c.strokeStyle = CK_COL[ckParam]; c.stroke(); } });
  }
  if (!anyKeys){ c.fillStyle = '#5c5f70'; c.fillText('klik di sini = keyframe gerak kamera ◆ · tarik naik-turun = nilai, kiri-kanan = waktu', LBL + 8, rk.y + 12); }
  // light colours
  const rl = R('lights');
  TL.lights.forEach((q, i) => {
    const e = i + 1 < TL.lights.length ? TL.lights[i + 1].t : TL.dur, x0 = tx(q.t), x1 = tx(e);
    if (x1 < LBL || x0 > Wc) return;
    const dflt = i === 0 || q.base, src = q.base ? TL.lights[0] : q;
    if (src.base){   // no light clip here: the panel colour is used
      c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(x0 + 1, rl.y + 3, Math.max(1, x1 - x0 - 2), rl.h - 6);
      if (x1 - x0 > 120){ c.fillStyle = '#5c5f70'; c.fillText('kosong · warna dari panel', Math.max(x0, LBL) + 5, rl.y + rl.h / 2 + 3); }
      return;
    }
    const g = c.createLinearGradient(x0, 0, x1, 0), pal = PALETTES[src.pal] || PALETTES[0];
    pal.forEach((col, j) => g.addColorStop(j / (pal.length - 1), col));
    c.fillStyle = g; c.globalAlpha = dflt ? 0.4 : 0.9; c.fillRect(x0 + 1, rl.y + 3, Math.max(1, x1 - x0 - 2), rl.h - 6); c.globalAlpha = 1;
    if (sel.kind === 'light' && sel.i === i){ c.strokeStyle = '#fff'; c.lineWidth = 2; c.strokeRect(x0 + 1, rl.y + 3, Math.max(1, x1 - x0 - 2), rl.h - 6); c.lineWidth = 1; }
  });
  // crowd energy curve
  const rcw = R('crowd'), K = TL.crowd;
  c.strokeStyle = rcw.col; c.lineWidth = 1.5; c.beginPath();
  c.moveTo(LBL, crowdY(rcw, crowdAt(xt(LBL))));
  for (const [t, v] of K){ const x = tx(t); if (x > LBL && x < Wc) c.lineTo(x, crowdY(rcw, v)); }
  c.lineTo(Wc, crowdY(rcw, crowdAt(xt(Wc)))); c.stroke(); c.lineWidth = 1;
  c.fillStyle = 'rgba(61,214,255,.12)'; c.fill();
  K.forEach(([t, v], i) => { const x = tx(t); if (x < LBL - 5 || x > Wc + 5) return;
    c.fillStyle = sel.kind === 'crowd' && sel.i === i ? '#fff' : rcw.col; c.beginPath(); c.arc(x, crowdY(rcw, v), 4, 0, 7); c.fill(); });
  // effects
  const rf = R('fx');
  TL.fx.confetti.forEach((t, i) => {
    const x = tx(t); if (x < LBL - 8 || x > Wc + 8) return;
    c.fillStyle = sel.kind === 'fx' && sel.i === i ? '#fff' : rf.col;
    c.beginPath(); c.moveTo(x, rf.y + 3); c.lineTo(x + 6, rf.y + rf.h / 2); c.lineTo(x, rf.y + rf.h - 3); c.lineTo(x - 6, rf.y + rf.h / 2); c.fill();
  });
  // magnet guide: shows what the dragged edge is stuck to
  if (guide !== null){ const gx = Math.round(tx(guide)) + 0.5; c.strokeStyle = '#ffd23f'; c.setLineDash([5, 4]); c.beginPath(); c.moveTo(gx, ROWS[1].y); c.lineTo(gx, TL_H); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(gx - 4, ROWS[1].y); c.lineTo(gx + 4, ROWS[1].y); c.lineTo(gx, ROWS[1].y + 5); c.fill(); }
  // playhead
  const px = tx(S.t); c.fillStyle = '#fff'; c.fillRect(px, 0, 1.5, TL_H);
  c.beginPath(); c.moveTo(px - 5, 0); c.lineTo(px + 6, 0); c.lineTo(px + 0.5, 8); c.fill();
  c.restore();
  // labels + who is playing right now
  c.fillStyle = '#16171c'; c.fillRect(0, 0, LBL, H); c.fillStyle = '#2a2b33'; c.fillRect(LBL - 1, 0, 1, H);
  c.font = '11px system-ui';
  c.fillStyle = '#e6e6ea'; c.fillText(`${fmtTime(S.t)} / ${fmtTime(TL.dur)}`, 10, 15);
  for (const r of ROWS){
    if (!r.label || !r.h) continue;
    const on = r.who ? partActive(r.id, S.t) : false;
    c.fillStyle = on ? '#e6e6ea' : '#8b8c96';
    if (r.slot){ c.fillStyle = r.col; c.beginPath(); c.arc(24, r.y + r.h / 2, 3, 0, 7); c.fill(); c.fillStyle = '#c3c4cc'; c.fillText(r.label, 32, r.y + r.h / 2 + 4); continue; }
    if (r.id === 'hits'){ c.font = '10px system-ui'; c.fillText(r.label, 10, r.y + 12); c.font = '11px system-ui'; }
    else c.fillText(r.label, 18, r.y + r.h / 2 + 4);
    if (r.who){ c.fillStyle = on ? r.col : '#3a3b45'; c.beginPath(); c.arc(9, r.y + r.h / 2, 3.5, 0, 7); c.fill(); }
    if (r.id === 'strobe' || r.id === 'smoke'){ const on2 = inRegion(TL.fx[r.id], S.t); c.fillStyle = on2 ? r.col : '#3a3b45'; c.beginPath(); c.arc(9, r.y + r.h / 2, 3, 0, 7); c.fill(); }
    if (r.sub){ c.font = '9.5px system-ui'; r.subLabel.forEach((s, i) => { c.fillStyle = r.col[r.sub[i]]; c.fillText(s, LBL - 40, r.y + i * (r.h / 4) + r.h / 8 + 3.5); }); c.font = '11px system-ui'; }
  }
  // scrollbar
  const vis = areaW() / V.pps;
  if (vis < TL.dur){ const sx = LBL + V.t0 / TL.dur * areaW(), sw = Math.max(24, vis / TL.dur * areaW());
    c.fillStyle = '#24252c'; c.fillRect(LBL, H - 7, areaW(), 7); c.fillStyle = '#50515c'; rr(c, sx, H - 6, sw, 5, 2.5); c.fill(); }
}

// ---------------------------------------------------------------- editing
function pos(e){ const r = tl.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
tl.addEventListener('contextmenu', e => e.preventDefault());
tl.addEventListener('pointerdown', e => {
  if (!TL) return;
  const [x, y] = pos(e), right = e.button === 2 || e.altKey, tol = 6 / V.pps;
  if (y > tl.clientHeight - 9 && x > LBL){ drag = { mode:'scroll', x0:x, t00:V.t0 }; tl.setPointerCapture(e.pointerId); return; }
  if (x < LBL){ const r0 = rowAt(y); if (r0 && r0.id === 'audio' && R('audio').label.startsWith('▾') || r0 && r0.id === 'audio' && R('audio').label.startsWith('▸')){ audioOpen = !audioOpen; } return; }
  const row = rowAt(y); if (!row) return;
  const t = xt(x);
  const grab = () => tl.setPointerCapture(e.pointerId);
  if (row.id === 'ruler' || row.id === 'audio' || row.slot){ drag = { mode:'seek' }; seek(clampT(t)); grab(); return; }

  if (row.id === 'hits' || row.id === 'fx'){
    const key = row.id === 'fx' ? 'confetti' : row.sub[Math.min(3, Math.floor((y - row.y) / (row.h / 4)))];
    const arr = row.id === 'fx' ? TL.fx.confetti : TL.drums[key], kind = row.id === 'fx' ? 'fx' : 'drum';
    const i = nearest(arr, t, tol);
    if (i >= 0){
      if (right){ pushUndo(); arr.splice(i, 1); sel = { kind:null }; return; }
      pushUndo(); sel = { kind, key, i }; drag = { mode:'moveHit', arr, kind, key }; grab(); return;
    }
    if (right) return;
    pushUndo(); const nt = snapT(t), j = lb(arr, nt); arr.splice(j, 0, nt);
    sel = { kind, key, i:j }; drag = { mode:'moveHit', arr, kind, key }; grab(); return;
  }

  if (REG_ROWS.includes(row.id)){
    const p = row.id, regs = regsOf(p);
    for (let i = 0; i < regs.length; i++){
      const g = regs[i];
      const nearA = Math.abs(t - g[0]) < tol, nearB = Math.abs(t - g[1]) < tol;
      if (!right && (nearA || nearB)){ pushUndo(); sel = { kind:'region', part:p, i }; drag = { mode:'edge', part:p, i, side: nearB ? 1 : 0 }; grab(); return; }
      if (t > g[0] && t < g[1]){
        if (right){ pushUndo(); regs.splice(i, 1); sel = { kind:null }; return; }
        pushUndo(); sel = { kind:'region', part:p, i }; drag = { mode:'moveRegion', part:p, i, off:t - g[0], len:g[1] - g[0] }; grab(); return;
      }
    }
    if (right) return;
    pushUndo(); const a = snapT(t); drag = { mode:'newRegion', part:p, a, b:a }; grab(); return;
  }

  if (row.id === 'camkeys'){
    const pc = camPieces().find(p => t >= p.t0 && t < p.t1);
    if (!pc){ flashHint('Belum ada kamera di sini. Seret kartu dari "Shot kamera" dulu'); return; }
    const q = TL.camera[pc.i], hit = (q.keys || []).findIndex(k => Math.abs(tx((q.t || 0) + k[0]) - x) < 7);
    if (S.camMode !== 'auto') document.querySelector('#camMode [data-cm="auto"]').click();
    if (right){ if (hit >= 0){ pushUndo(); const keep = q.keys[hit].slice(1); q.keys.splice(hit, 1); if (!q.keys.length){ delete q.keys; if (keep.some(v => v)) q.off = keep; } }
      sel = { kind:'cam', i:pc.i }; updateCamSel(); refreshCamPanel(); return; }
    pushUndo();
    let k = hit >= 0 ? q.keys[hit] : null;
    if (!k){ const o = camOffOf(q, t) || [0, 0, 0, 0];
      k = [+Math.max(0, snapT(t) - (q.t || 0)).toFixed(3), ...o.map((v, j) => clampCk(j, v || 0))]; k[1 + ckParam] = clampCk(ckParam, ckV(row, y));
      if (!q.keys){ q.keys = []; delete q.off; } q.keys.push(k); q.keys.sort((a, b) => a[0] - b[0]); }
    sel = { kind:'cam', i:pc.i, k:q.keys.indexOf(k) }; updateCamSel(); seek((q.t || 0) + k[0]);
    drag = { mode:'camKey', i:pc.i, k, row, t0:pc.t0, t1:pc.t1, y0:y, v0:k[1 + ckParam], moved:false }; grab(); return;
  }
  if (row.id === 'lights' || row.id === 'camera'){
    const rid = row.id, L = CLIPS[rid](), kind = rid === 'camera' ? 'cam' : 'light';
    if (rid === 'camera' && S.camMode !== 'auto') document.querySelector('#camMode [data-cm="auto"]').click();
    const bi = L.findIndex((q, j) => j > 0 && Math.abs(q.t - t) < tol);
    let i = L.length - 1; while (i > 0 && L[i].t > t) i--;
    if (right){ if (i > 0 && !L[i].base){ pushUndo(); removeClip(rid, i); } else if (!L[0].base){ pushUndo(); removeDefault(rid); } sel = { kind:null }; updateCamSel(); return; }
    // an edge: stretch the clip (the default fills whatever is left)
    if (bi > 0){ pushUndo(); sel = { kind, i:L[bi].base ? bi - 1 : bi }; updateCamSel(); drag = { mode:'clipEdge', row:rid, i:bi }; grab(); return; }
    // a dropped clip: slide it
    if (i > 0 && !L[i].base){ sel = { kind, i }; updateCamSel(); pushUndo(); drag = clipMoveDrag(rid, i, t); grab(); return; }
    // the default underneath
    if (L[0].base){ sel = { kind:null }; updateCamSel(); flashHint(rid === 'camera' ? 'Kosong: kamera menahan shot sebelumnya. Seret kartu dari "Shot kamera" di panel kiri' : 'Belum ada lampu di sini. Seret warna dari "Lampu" di panel kiri'); }
    else if (rid === 'camera'){ sel = { kind, i:0 }; updateCamSel(); flashHint('Kamera default (jalan di bawah semua klip). Delete / klik kanan = hapus default'); }
    else { sel = { kind, i:0 }; updateCamSel(); }
    return;
  }
  if (row.id === 'crowd'){
    const K = TL.crowd, hit = K.findIndex(([kt, kv]) => Math.abs(tx(kt) - x) < 7 && Math.abs(crowdY(row, kv) - y) < 7);
    if (hit >= 0){
      if (right){ if (K.length > 1){ pushUndo(); K.splice(hit, 1); } sel = { kind:null }; return; }
      pushUndo(); sel = { kind:'crowd', i:hit }; drag = { mode:'crowdKey', row }; grab(); return;
    }
    if (right) return;
    pushUndo(); const nt = snapT(t), v = +crowdV(row, y).toFixed(2), j = lb(K.map(k => k[0]), nt);
    K.splice(j, 0, [nt, v]); sel = { kind:'crowd', i:j }; drag = { mode:'crowdKey', row }; grab(); return;
  }
});
// ---------------------------------------------------------------- band cards dropped onto the timeline
// each player lands on its own row; the drop point (snapped to the beat) is where the part starts
const ROW_OF = id => { const m = MEMBERS.find(q => q.id === id); return m && m.inst === 'drums' ? 'drums' : PART_OF[id]; };
const dropLen = () => 60 / TL.bpm * 4 * 4;          // 4 bars
const dropMag = {};
function dropAt(e){ const [x] = pos(e), raw = Math.max(0, Math.min(TL.dur - 0.5, xt(Math.max(LBL, x))));
  const d = stick([raw, raw + dropLen()], null, dropMag, e.shiftKey); return d !== null ? clampT(raw + d) : snapT(raw); }
function tlDropEnd(){ drop = null; guide = null; dropMag.mag = null; tl.classList.remove('dropping'); }
tl.addEventListener('dragover', e => {
  const who = window.dragMember, clip = window.dragClip; if (!TL || (!clip && (!who || !ROW_OF(who)))) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  drop = clip ? { row:clip.row, t:dropAt(e), label:clip.label, col:clip.col } : { who, row:ROW_OF(who), t:dropAt(e) };
  tl.classList.add('dropping');
});
tl.addEventListener('dragleave', tlDropEnd);
tl.addEventListener('drop', e => {
  e.preventDefault();
  if (window.dragClip){
    const clip = window.dragClip; tlDropEnd(); if (!TL) return;
    const a = dropAt(e), b = Math.min(TL.dur, a + dropLen());
    pushUndo();
    const data = clip.row === 'camera' ? { shot:clip.shot, target:shotTgt.value || camTargetAt(a) } : { pal:clip.pal };
    const i = insertClip(clip.row, a, +b.toFixed(3), data);
    if (clip.row === 'camera' && SHOTS.find(s => s.id === clip.shot).target){ const m = MEMBERS.find(q => q.id === data.target);
      if (!m.onStage) flashHint(`${m.name} belum di panggung, jadi shot ini nyorot tempat kosong. Seret ${m.name} dari Band ke panggung / timeline dulu`); }
    if (clip.row === 'camera'){ if (S.camMode !== 'auto') document.querySelector('#camMode [data-cm="auto"]').click(); sel = { kind:'cam', i }; }
    else sel = { kind:'light', i };
    updateCamSel(); seek(a); return;
  }
  const who = e.dataTransfer.getData('text/nekostage-member') || window.dragMember, row = ROW_OF(who);
  tlDropEnd(); if (!TL || !row) return;
  const a = dropAt(e), b = Math.min(TL.dur, a + dropLen());
  pushUndo();
  // a player who gets a part also walks on stage (at the spot they had, or their usual one)
  if (!MEMBERS.find(m => m.id === who).onStage) setOnStage(who, true);
  placeSel = who; refreshPlace();
  regsOf(row).push([a, +b.toFixed(3)]); normParts(row);
  { const L = regsOf(row); let i = L.findIndex(g => Math.abs(g[0] - a) < 1e-3); if (i < 0) i = L.findIndex(g => g[0] <= a + 1e-6 && g[1] > a); sel = { kind:'region', part:row, i }; }
  updateCamSel(); seek(a);
  // pick where this part is played: the position panel switches to this clip
  const ps = document.getElementById('placeSec'); if (ps){ openFold(ps); ps.scrollIntoView({ block:'nearest', behavior:'smooth' }); ps.classList.remove('flash'); void ps.offsetWidth; ps.classList.add('flash'); }
});

// ---------------------------------------------------------------- renaming clips (double-click)
let nameBox = null;
function renameRegion(p, i){
  const g = regsOf(p)[i]; if (!g) return;
  const r = R(p), box = tl.getBoundingClientRect(), x0 = Math.max(LBL, tx(g[0])), x1 = Math.min(tl.clientWidth - 4, Math.max(x0 + 120, tx(g[1])));
  if (nameBox) nameBox.remove();
  const inp = nameBox = document.createElement('input');
  inp.className = 'tlName'; inp.value = regLabel(p, g); inp.maxLength = 40; inp.spellcheck = false;
  Object.assign(inp.style, { left:(box.left + x0) + 'px', top:(box.top + r.y + 2) + 'px', width:(x1 - x0) + 'px', height:(r.h - 4) + 'px' });
  document.body.appendChild(inp); inp.focus(); inp.select();
  let done = false;
  const finish = ok => { if (done) return; done = true;
    if (ok){ const v = inp.value.trim(), cur = regsOf(p)[i];
      if (cur && v !== (cur[2] || '')){ pushUndo(); if (v && v !== regLabel(p, [cur[0], cur[1]])) cur[2] = v; else if (cur[3]) cur[2] = ''; else cur.length = 2; } }
    inp.remove(); if (nameBox === inp) nameBox = null; };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
}
function tlSelectNone(){ sel = { kind:null }; updateCamSel(); }

// double-click a region: rename it · double-click a camera / light clip: cut it in two at that point
// cut a clip in two at time t: camera / light clips (new keyframe) or a player's region
function cutAt(rowId, t){
  if (!TL) return false;
  const nt = snapT(t);
  if (CLIPS[rowId]){
    const L = CLIPS[rowId](); let i = L.length - 1; while (i > 0 && L[i].t > nt) i--;
    if (L[i].base) return false;
    const end = i + 1 < L.length ? L[i + 1].t : TL.dur;
    if (!(nt > L[i].t + 0.25 && nt < end - 0.25)) return false;
    pushUndo(); const nq = JSON.parse(JSON.stringify({ ...L[i], t:nt })); if (nq.keys){ const d = nt - L[i].t; nq.keys.forEach(k => k[0] = +(k[0] - d).toFixed(3)); }
    L.splice(i + 1, 0, nq);
    sel = { kind: rowId === 'camera' ? 'cam' : 'light', i:i + 1 }; updateCamSel(); return true;
  }
  if (REG_ROWS.includes(rowId)){
    const regs = regsOf(rowId), i = regs.findIndex(g => nt > g[0] + 0.25 && nt < g[1] - 0.25); if (i < 0) return false;
    pushUndo(); const g = regs[i], b = JSON.parse(JSON.stringify(g)); g[1] = nt; b[0] = nt; regs.splice(i + 1, 0, b);
    sel = { kind:'region', part:rowId, i:i + 1 }; return true;
  }
  return false;
}
// the row a cut at the playhead goes to: the picked clip's row, otherwise the camera
function cutRow(){ return sel.kind === 'cam' ? 'camera' : sel.kind === 'light' ? 'lights' : sel.kind === 'region' ? sel.part : 'camera'; }
function cutPlayhead(){ if (!cutAt(cutRow(), S.t)) flashHint('Taruh playhead di tengah klip yang mau dipotong'); }
function flashHint(msg){ const h = document.querySelector('#tlBar .hint'); if (!h) return; h.dataset.txt = h.dataset.txt || h.textContent;
  h.textContent = msg; h.classList.add('warn'); clearTimeout(flashHint.t); flashHint.t = setTimeout(() => { h.textContent = h.dataset.txt; h.classList.remove('warn'); }, 2500); }
tl.addEventListener('dblclick', e => {
  if (!TL) return;
  const [x, y] = pos(e), row = rowAt(y); if (!row || x < LBL) return;
  if (REG_ROWS.includes(row.id)){
    const t = xt(x), i = regsOf(row.id).findIndex(g => t >= g[0] && t <= g[1]);
    if (i >= 0){ const now = JSON.stringify(TL); while (undoStack.length && undoStack[undoStack.length - 1] === now) undoStack.pop();   // drop the no-op undo steps the two clicks made
      // RIKU's clip: open the lane with his single hits to set them by hand (or check what MIDI put in)
      if (row.id === 'drums'){ setHitsOpen(true); drumClip = i; sel = { kind:'region', part:'drums', i }; }
      else renameRegion(row.id, i); }
    return;
  }
  if (!CLIPS[row.id]) return;
  const now = JSON.stringify(TL); while (undoStack.length && undoStack[undoStack.length - 1] === now) undoStack.pop();
  cutAt(row.id, xt(x));
});
tl.addEventListener('pointermove', e => {
  const [x, y] = pos(e);
  if (!drag){ hoverCursor(x, y); return; }
  const t = xt(x), sh = e.shiftKey;
  // one time point: magnet first, otherwise the beat grid
  const one = (raw, skip) => { const d = stick([raw], skip, drag, sh); return d !== null ? clampT(raw + d) : snapT(raw); };
  switch (drag.mode){
    case 'seek': seek(clampT(t)); break;
    case 'scroll': V.t0 = drag.t00 + (x - drag.x0) / areaW() * TL.dur; clampView(); break;
    case 'moveHit': {
      const arr = drag.arr, nt = one(t, { row:'drums' }); arr.splice(sel.i, 1); const j = lb(arr, nt); arr.splice(j, 0, nt); sel.i = j; break;
    }
    case 'edge': {
      const regs = regsOf(drag.part), g = regs[drag.i], nt = one(t, { part:drag.part, i:drag.i });
      const prevEnd = drag.i > 0 ? regs[drag.i - 1][1] : 0, nextStart = drag.i + 1 < regs.length ? regs[drag.i + 1][0] : TL.dur;
      if (drag.side === 0) g[0] = Math.min(g[1] - 0.1, Math.max(prevEnd, nt)); else g[1] = Math.max(g[0] + 0.1, Math.min(nextStart, nt));
      break;
    }
    case 'moveRegion': {
      const regs = regsOf(drag.part), prevEnd = drag.i > 0 ? regs[drag.i - 1][1] : 0, nextStart = drag.i + 1 < regs.length ? regs[drag.i + 1][0] : TL.dur;
      const s0 = t - drag.off, d = stick([s0, s0 + drag.len], { part:drag.part, i:drag.i }, drag, sh);   // start or end may stick
      const s = Math.min(nextStart - drag.len, Math.max(prevEnd, d !== null ? s0 + d : snapT(s0)));
      const extra = regs[drag.i].slice(2);   // name, own stage spot
      regs[drag.i] = [+s.toFixed(3), +(s + drag.len).toFixed(3), ...extra]; break;
    }
    case 'newRegion': drag.b = one(t); break;
    case 'clipEdge': {
      // an empty stretch (base) may shrink to nothing so clips can touch; a real clip keeps at least 0.25 s
      const L = CLIPS[drag.row](), pv = L[drag.i - 1], me = L[drag.i];
      const lo = drag.i - 1 === 0 ? 0 : pv.t + (pv.base ? 0 : 0.25), hi = (drag.i + 1 < L.length ? L[drag.i + 1].t : TL.dur) - (me.base ? 0 : 0.25);
      L[drag.i].t = Math.min(hi, Math.max(lo, one(t, { row:drag.row, i:drag.i }))); break;
    }
    case 'crowdKey': {
      const K = TL.crowd, k = K[sel.i], lo = sel.i > 0 ? K[sel.i - 1][0] + 0.05 : 0, hi = sel.i + 1 < K.length ? K[sel.i + 1][0] - 0.05 : TL.dur;
      k[0] = sel.i === 0 && K.length > 1 && k[0] === 0 ? 0 : Math.min(hi, Math.max(lo, snapT(t)));
      k[1] = +crowdV(drag.row, y).toFixed(2); break;
    }
    case 'camKey': {   // a move keyframe: left-right = when, up-down = value of the shown curve
      const q = TL.camera[drag.i], k = drag.k; if (!q || !q.keys) break;
      const at = Math.min(drag.t1, Math.max(drag.t0, one(t, null)));
      k[0] = +(at - (q.t || 0)).toFixed(3);
      if (Math.abs(y - drag.y0) > 2 || drag.moved){ drag.moved = true; k[1 + ckParam] = clampCk(ckParam, ckV(drag.row, y)); }
      q.keys.sort((a, b) => a[0] - b[0]); sel.k = q.keys.indexOf(k); if (!S.playing) seek(at); refreshCamPanel(); break;
    }
    case 'clipMove': {
      // the whole clip slides: its start and the next clip's start move together (length stays)
      // an empty stretch before / after gives way, so the clip can sit tight against its neighbours
      // (sliding over the clip before trims that clip's end)
      const L = CLIPS[drag.row](), i = drag.i, len = drag.len, nx = i + 1 < L.length, pv = L[i - 1], nb = nx ? L[i + 1] : null;
      if (drag.baseT0 != null) pv.t = drag.baseT0;
      const lo = i - 1 === 0 ? 0 : pv.base ? (i - 2 <= 0 ? 0 : L[i - 2].t + 0.25) : pv.t + 0.25;
      const hi = nx ? (i + 2 < L.length ? L[i + 2].t - (nb.base ? 0 : 0.25) : TL.dur - (nb.base ? 0 : 0.25)) - len : TL.dur - 0.25;
      const s0 = t - drag.off, d = stick(nx ? [s0, s0 + len] : [s0], { row:drag.row, i, i2:i + 1 }, drag, sh);
      const s = Math.min(hi, Math.max(lo, d !== null ? s0 + d : snapT(s0)));
      L[i].t = +s.toFixed(3); if (nx) L[i + 1].t = +(s + len).toFixed(3);
      if (drag.baseT0 != null) pv.t = Math.min(drag.baseT0, L[i].t);
      if (moved !== null) moved = true; break;
    }
    case 'camEdge': {
      const cams = TL.camera, lo = cams[drag.i - 1].t + 0.25, hi = (drag.i + 1 < cams.length ? cams[drag.i + 1].t : TL.dur) - 0.25;
      cams[drag.i].t = Math.min(hi, Math.max(lo, one(t, { row:'camera', i:drag.i }))); break;
    }
  }
});
tl.addEventListener('pointerup', () => {
  if (!drag) return;
  if (drag.mode === 'newRegion'){
    const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b);
    if (b - a >= 0.1){ regsOf(drag.part).push([a, b]); normParts(drag.part); sel = { kind:'region', part:drag.part, i:regsOf(drag.part).findIndex(g => g[0] <= a + 1e-6 && g[1] >= b - 1e-6) }; }
    else undoStack.pop();
  }
  if (drag.mode === 'edge' || drag.mode === 'moveRegion'){ normParts(drag.part); }
  if (drag.mode === 'clipMove' && !moved) undoStack.pop();
  if (drag.mode === 'clipMove' || drag.mode === 'clipEdge'){ const L = CLIPS[drag.row](), q = L[drag.i]; normClips(L); if (sel.kind === 'cam' || sel.kind === 'light'){ const j = L.indexOf(q); if (j >= 0 && !q.base) sel.i = j; else if (sel.i >= L.length) tlSelectNone(); } }
  moved = null; drag = null; guide = null;
});
// drag that slides a camera / light clip by its body
let moved = null;
function clipMoveDrag(row, i, t){ const L = CLIPS[row](), end = i + 1 < L.length ? L[i + 1].t : TL.dur; moved = false;
  return { mode:'clipMove', row, i, off:t - L[i].t, len:end - L[i].t, baseT0:i - 1 > 0 && L[i - 1].base ? L[i - 1].t : null }; }
function hoverCursor(x, y){
  if (!TL || x < LBL){ tl.style.cursor = 'default'; return; }
  const row = rowAt(y), t = xt(x), tol = 6 / V.pps;
  let cur = 'pointer';
  if (!row || row.id === 'ruler' || row.id === 'audio' || row.slot) cur = 'col-resize';
  else if (REG_ROWS.includes(row.id) && regsOf(row.id).some(g => Math.abs(t - g[0]) < tol || Math.abs(t - g[1]) < tol)) cur = 'ew-resize';
  else if (CLIPS[row.id] && CLIPS[row.id]().some((q, j) => j > 0 && Math.abs(q.t - t) < tol)) cur = 'ew-resize';
  else if (CLIPS[row.id]){ const L = CLIPS[row.id](); let i = L.length - 1; while (i > 0 && L[i].t > t) i--; cur = i > 0 ? 'grab' : 'pointer'; }
  else if (row.id === 'camkeys') cur = 'crosshair';
  else if (row.id === 'crowd') cur = TL.crowd.some(([kt, kv]) => Math.abs(tx(kt) - x) < 7 && Math.abs(crowdY(row, kv) - y) < 7) ? 'move' : 'crosshair';
  else if (REG_ROWS.includes(row.id)) cur = regsOf(row.id).some(g => t > g[0] && t < g[1]) ? 'grab' : 'crosshair';
  tl.style.cursor = cur;
}
tl.addEventListener('wheel', e => {
  if (!TL) return; e.preventDefault();
  const [x] = pos(e);
  if (e.ctrlKey || e.metaKey) zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, Math.max(LBL, x));
  else { V.t0 += (e.deltaX || e.deltaY) / V.pps * 0.8; clampView(); }
}, { passive:false });
addEventListener('keydown', e => {
  if (['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'){ e.preventDefault(); undo(); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 's'){ e.preventDefault(); cutPlayhead(); return; }
  if ((e.key === 'Delete' || e.key === 'Backspace') && sel.kind){
    e.preventDefault(); pushUndo();
    if (sel.kind === 'cam' && sel.k != null && TL.camera[sel.i] && TL.camera[sel.i].keys){ const q = TL.camera[sel.i], keep = q.keys[sel.k].slice(1);
      q.keys.splice(sel.k, 1); if (!q.keys.length){ delete q.keys; if (keep.some(v => v)) q.off = keep; } }
    else if (sel.kind === 'drum') TL.drums[sel.key].splice(sel.i, 1);
    else if (sel.kind === 'fx') TL.fx.confetti.splice(sel.i, 1);
    else if (sel.kind === 'region') regsOf(sel.part).splice(sel.i, 1);
    else if (sel.kind === 'light' && sel.i > 0) removeClip('lights', sel.i);
    else if (sel.kind === 'crowd' && TL.crowd.length > 1) TL.crowd.splice(sel.i, 1);
    else if (sel.kind === 'cam' && sel.i > 0) removeClip('camera', sel.i);
    else if (sel.kind === 'cam' && sel.i === 0) removeDefault('camera');
    else if (sel.kind === 'light' && sel.i === 0) removeDefault('lights');
    sel = { kind:null }; updateCamSel();
  }
});

// ---------------------------------------------------------------- toolbar
const tlShot = document.getElementById('tlShot'), tlTarget = document.getElementById('tlTarget');
tlShot.innerHTML = SHOTS.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
tlTarget.innerHTML = MEMBERS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
const tlTrans = document.getElementById('tlTrans'), tlPal = document.getElementById('tlPal');
tlPal.innerHTML = PALETTES.map((p, i) => `<option value="${i}">Warna ${i + 1}</option>`).join('');
function updateCamSel(){
  const box = document.getElementById('tlCam'), lb2 = document.getElementById('tlLight');
  lb2.hidden = !(sel.kind === 'light' && TL.lights[sel.i]);
  if (!lb2.hidden) tlPal.value = TL.lights[sel.i].pal;
  if (sel.kind !== 'cam' || !TL.camera[sel.i]){ box.hidden = true; return; }
  const q = TL.camera[sel.i]; box.hidden = false; tlShot.value = q.shot; tlTarget.value = q.target; tlTrans.value = q.trans || '';
  tlTarget.disabled = !SHOTS.find(s => s.id === q.shot).target;
}
tlShot.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); TL.camera[sel.i].shot = tlShot.value; updateCamSel(); refreshCamPanel(); } };
tlTarget.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); TL.camera[sel.i].target = tlTarget.value; refreshCamPanel(); } };
tlTrans.onchange = () => { if (sel.kind === 'cam'){ pushUndo(); if (tlTrans.value) TL.camera[sel.i].trans = tlTrans.value; else delete TL.camera[sel.i].trans; } };
tlPal.onchange = () => { if (sel.kind === 'light'){ pushUndo(); TL.lights[sel.i].pal = +tlPal.value; } };
// RIKU's hits lane tools (shown while the lane is open)
let drumClip = -1;
const drumClipNow = () => { if (sel.kind === 'region' && sel.part === 'drums') drumClip = sel.i; return TL.parts.drums[drumClip] || null; };
function fillGroove(g){
  const bl = 60 / TL.bpm, add = (k, t) => { t = +t.toFixed(3); const arr = TL.drums[k], j = lb(arr, t); if (Math.abs((arr[j] ?? -9) - t) > 0.01) arr.splice(j, 0, t); };
  for (let i = 0; g[0] + i * bl / 2 < g[1] - 1e-3; i++){ const t = g[0] + i * bl / 2, st = i % 8;
    add('hat', t); if (st === 0 || st === 4) add('kick', t); if (st === 2 || st === 6) add('snare', t); }
  add('crash', g[0]);
}
document.getElementById('tlDrumFill').onclick = () => { const g = drumClipNow(); if (!g) return alert('Pilih klip RIKU dulu.'); pushUndo(); fillGroove(g); };
document.getElementById('tlDrumClear').onclick = () => { const g = drumClipNow(); if (!g) return alert('Pilih klip RIKU dulu.'); pushUndo();
  for (const k of ['kick','snare','hat','crash']) TL.drums[k] = TL.drums[k].filter(t => t < g[0] - 1e-3 || t >= g[1]); };
document.getElementById('tlDrumName').onclick = () => { const g = drumClipNow(); if (g) renameRegion('drums', drumClip); };
document.getElementById('tlDrumClose').onclick = () => setHitsOpen(false);
document.getElementById('tlDetect').onclick = () => autoDetect(false);
document.getElementById('tlSnap').onchange = e => snap = e.target.checked;
document.getElementById('tlMagnet').onchange = e => magnet = e.target.checked;
document.getElementById('tlZoomIn').onclick = () => zoom(1.5);
document.getElementById('tlZoomOut').onclick = () => zoom(1 / 1.5);
document.getElementById('tlFit').onclick = tlFit;
document.getElementById('tlUndo').onclick = undo;
document.getElementById('tlCut').onclick = cutPlayhead;
document.getElementById('tlCamAuto').onclick = () => { if (!TL) return; pushUndo(); autoCamera(TL); sel = { kind:null }; updateCamSel(); };
setTimeout(tlFit, 50);

// ---------------------------------------------------------------- camera / light clips on top of the default
// keyframe lists: [0] is the default that runs under everything; {t, base:true} means "back to the default"
function normClips(L){
  L.sort((a, b) => a.t - b.t);   // stable: the default stays first
  for (let i = L.length - 1; i >= 1; i--){
    if (L[i].t >= TL.dur - 0.05) L.splice(i, 1);
    else if (L[i].base && (i === 1 || L[i - 1].base)) L.splice(i, 1);   // nothing to go back from
    else if (L[i].base && i + 1 < L.length && L[i + 1].t - L[i].t < 1e-3) L.splice(i, 1);   // empty stretch closed up
  }
  return L;
}
// delete the default under everything (camera: gaps then hold the shot before; lights: the panel colour)
function removeDefault(row){ const L = CLIPS[row](); L[0] = { t:0, base:true }; normClips(L); }
// remove a dropped clip: the default shows through again (caller pushes the undo step)
function removeClip(row, i){ const L = CLIPS[row](); if (i <= 0 || !L[i]) return; L[i] = { t:L[i].t, base:true }; normClips(L); }
// put a clip over [a, b): whatever was there is covered, what ran on after b carries on
function insertClip(row, a, b, data){
  const L = CLIPS[row]();
  let j = L.length - 1; while (j > 0 && L[j].t > b + 1e-6) j--;
  const after = L[j], hasEnd = L.some((q, k) => k > 0 && Math.abs(q.t - b) < 1e-3);
  for (let k = L.length - 1; k >= 1; k--) if (L[k].t >= a - 1e-6 && L[k].t < b - 1e-3) L.splice(k, 1);
  const nq = Object.assign({ t:+a.toFixed(3) }, data); L.push(nq);
  if (!hasEnd && b < TL.dur - 0.05) L.push(j === 0 || after.base ? { t:b, base:true } : Object.assign(JSON.parse(JSON.stringify(after)), { t:b }));
  normClips(L); return L.indexOf(nq);
}
// who a dropped shot aims at: whoever plays there (singer first), otherwise NEKO
function camTargetAt(t){
  const order = ['neko', 'kai', 'mira', 'sora', 'riku'].map(id => MEMBERS.find(q => q.id === id)).filter(Boolean);
  return (order.find(m => m.onStage && shownAt(m, t + 0.01) && memberActive(m, t + 0.01))
       || order.find(m => m.onStage && shownAt(m, t + 0.01)) || order.find(m => m.onStage) || order[0]).id;
}
// cards in the left panel ("Shot kamera", "Lampu") dragged onto the timeline
const shotTgt = document.getElementById('shotTgt');
MEMBERS.forEach(m => { const o = document.createElement('option'); o.value = m.id; o.textContent = m.name; shotTgt.appendChild(o); });
function clipCard(box, cls, label, bg, clip){
  const d = document.createElement('div'); d.className = 'clipCard ' + cls; d.textContent = label; d.style.background = bg; d.draggable = true;
  d.title = 'Seret ke timeline';
  d.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', label); e.dataTransfer.effectAllowed = 'copy'; d.classList.add('dragging'); window.dragClip = clip; });
  d.addEventListener('dragend', () => { d.classList.remove('dragging'); window.dragClip = null; tlDropEnd(); });
  box.appendChild(d);
}
SHOTS.forEach(s => clipCard(document.getElementById('shotCards'), 'shot', s.label, SHOT_COL[s.id] || '#666',
  { row:'camera', shot:s.id, label:'🎥 ' + s.label, col:SHOT_COL[s.id] }));
PALETTES.forEach((p, i) => clipCard(document.getElementById('lightCards'), 'light', '', `linear-gradient(90deg,${p.join(',')})`,
  { row:'lights', pal:i, label:'💡 Lampu ' + (i + 1), col:p[0] }));

// ---------------------------------------------------------------- camera move keyframes lane (↳ under Kamera)
// pieces of the camera row: [{ i: clip that plays (base pieces belong to the default), t0, t1 }]
function camPieces(){
  const L = TL.camera, out = [];
  L.forEach((q, k) => { const own = q.base ? 0 : k; if (L[own].base) return; out.push({ i:own, t0:q.t, t1:k + 1 < L.length ? L[k + 1].t : TL.dur }); });
  return out;
}
const ckY = (row, v) => { const [lo, hi] = CK_RANGE[ckParam]; return row.y + row.h - 5 - (v - lo) / (hi - lo) * (row.h - 10); };
const ckV = (row, y) => { const [lo, hi] = CK_RANGE[ckParam]; return lo + (row.y + row.h - 5 - y) / (row.h - 10) * (hi - lo); };
