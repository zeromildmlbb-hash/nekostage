/* Pose editor: drag the elbow (orange) and hand (blue) of a band member's arms with the mouse.
   Changes are offsets on top of the automatic animation, saved with the project and as the default (assets/custom/pose.json). */
'use strict';
(() => {
  const view = document.getElementById('view');
  const btn = document.createElement('button'); btn.id = 'btnPose'; btn.className = 'wide'; btn.textContent = '✋ Edit pose tangan';
  document.getElementById('btnImport').before(btn);
  const bar = document.createElement('div'); bar.id = 'poseBar'; bar.hidden = true;
  bar.innerHTML = `<b>EDIT POSE</b> <span id="poseWho"></span> · seret titik <i class="pe-e"></i> siku dan <i class="pe-h"></i> tangan
    <button id="pePlay">▶ Tes gerak</button><button id="peReset">Reset personel ini</button><button id="peDone" class="on">Selesai</button>`;
  view.appendChild(bar);
  const layer = document.createElement('div'); layer.id = 'poseLayer'; layer.hidden = true; view.appendChild(layer);
  const handles = [];
  for (const side of ['L', 'R']) for (const kind of ['e', 'h']){
    const d = document.createElement('div'); d.className = 'pe-dot pe-' + kind; d.title = (kind === 'e' ? 'Siku ' : 'Tangan ') + (side === 'L' ? 'kiri layar' : 'kanan layar');
    layer.appendChild(d); handles.push({ d, side, kind });
  }
  let on = false, drag = null;
  const who = () => MEMBERS.find(m => m.id === S.target) || MEMBERS[0];
  function open(){
    on = true; if (S.playing) togglePlay(false);
    document.querySelector('#camMode [data-cm="manual"]').click();
    S.shot = 'mcu'; layer.hidden = bar.hidden = false; btn.classList.add('on');
  }
  function close(){ on = false; layer.hidden = bar.hidden = true; btn.classList.remove('on'); save(); }
  btn.onclick = () => on ? close() : open();
  document.getElementById('peDone').onclick = close;
  document.getElementById('pePlay').onclick = () => togglePlay();
  document.getElementById('peReset').onclick = () => { delete POSE[who().id]; save(); };
  // keep the camera on whoever is picked in the band list while editing
  document.getElementById('bandList').addEventListener('click', () => { if (on){ S.shot = 'mcu'; } });

  const V = new THREE.Vector3();
  function toScreen(obj){
    obj.getWorldPosition(V); V.project(camera);
    const r = view.getBoundingClientRect();
    return [(V.x + 1) / 2 * r.width, (1 - V.y) / 2 * r.height, V.z < 1];
  }
  // how many screen pixels one unit of the member's own x / y covers at this point
  function pxPerUnit(obj, r){
    const p0 = obj.getWorldPosition(new THREE.Vector3()), g = r.g;
    const ax = new THREE.Vector3(1, 0, 0).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
    const pr = v => { const q = v.clone().project(camera), b = view.getBoundingClientRect(); return [(q.x + 1) / 2 * b.width, (1 - q.y) / 2 * b.height]; };
    const a = pr(p0), bx = pr(p0.clone().add(ax.multiplyScalar(0.1))), by = pr(p0.clone().add(new THREE.Vector3(0, 0.1, 0)));
    return [Math.hypot(bx[0] - a[0], bx[1] - a[1]) / 0.1 * Math.sign(bx[0] - a[0] || 1), (a[1] - by[1]) / 0.1];
  }
  function update(){
    requestAnimationFrame(update);
    if (!on) return;
    const m = who(), r = rigs[m.id]; if (!r) return;
    document.getElementById('poseWho').textContent = m.name;
    for (const H of handles){
      const arm = H.side === 'L' ? r.armL : r.armR, U = arm.userData, obj = H.kind === 'e' ? U.el : U.hand;
      const [x, y, vis] = toScreen(obj);
      H.d.style.left = x + 'px'; H.d.style.top = y + 'px'; H.d.hidden = !vis || !arm.visible;
    }
  }
  requestAnimationFrame(update);
  for (const H of handles){
    H.d.addEventListener('pointerdown', e => {
      e.preventDefault(); H.d.setPointerCapture(e.pointerId);
      const m = who(), r = rigs[m.id], arm = H.side === 'L' ? r.armL : r.armR, obj = H.kind === 'e' ? arm.userData.el : arm.userData.hand;
      const P = (POSE[m.id] = POSE[m.id] || {}), A = (P[H.side] = P[H.side] || {}), cur = A[H.kind] || [0, 0];
      drag = { H, id:m.id, x0:e.clientX, y0:e.clientY, start:cur.slice(), ppu:pxPerUnit(obj, r) };
    });
    H.d.addEventListener('pointermove', e => {
      if (!drag || drag.H !== H) return;
      const [px, py] = drag.ppu, A = POSE[drag.id][H.side];
      A[H.kind] = [drag.start[0] + (e.clientX - drag.x0) / px, drag.start[1] - (e.clientY - drag.y0) / py];
      if (!S.playing) step(S.t, 0.001, false);
    });
    H.d.addEventListener('pointerup', () => { if (drag && drag.H === H){ drag = null; save(); } });
  }
  // default pose adjustments: engine file first, then this browser
  let saveT = 0;
  function save(){
    try { localStorage.setItem('nekostage_pose', JSON.stringify(POSE)); } catch (e) {}
    clearTimeout(saveT);
    saveT = setTimeout(() => { if (S.server) fetch('api/asset?path=custom/pose.json', { method:'POST', body:JSON.stringify(POSE) }).catch(() => {}); }, 400);
  }
  function load(p){ if (p && typeof p === 'object'){ for (const k in POSE) delete POSE[k]; Object.assign(POSE, p); } }
  try { load(JSON.parse(localStorage.getItem('nekostage_pose') || 'null')); } catch (e) {}
  fetch('assets/custom/pose.json').then(r => r.ok ? r.json() : null).then(j => { if (j && !Object.keys(POSE).length) load(j); }).catch(() => {});
})();
