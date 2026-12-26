// TEST MODE joystick + jump: track each pointer by pointerId so a finger on
// the stick and a finger on JUMP (including a double-tap flip) work at once.
// On mobile, a document `click` often never fires for a second simultaneous
// touch, so JUMP is triggered on pointerdown instead.
export function wirePlayControls(PG, root = document) {
  const $ = (s) => root.querySelector(s);
  const j = $('#joy'); if (!j || j.dataset.wired) return; j.dataset.wired = '1';
  let joyId = null;
  const setKnob = (x, y) => { const k = $('#knob'); if (k) k.style.transform = `translate(${x * 34}px,${-y * 34}px)`; };
  const mv = (e) => { const r = j.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 40, y = -(e.clientY - r.top - r.height / 2) / 40; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } PG.input = { x, y }; setKnob(x, y); };
  const isJoy = (e) => joyId != null && e.pointerId === joyId;
  j.addEventListener('pointerdown', (e) => {
    if (joyId != null && e.pointerId !== joyId) return;
    e.preventDefault();
    joyId = e.pointerId;
    try { j.setPointerCapture(e.pointerId); } catch {}
    mv(e);
  });
  j.addEventListener('pointermove', (e) => { if (isJoy(e)) mv(e); });
  const end = (e) => {
    if (!isJoy(e)) return;
    joyId = null;
    PG.input = { x: 0, y: 0 };
    setKnob(0, 0);
  };
  j.addEventListener('pointerup', end);
  j.addEventListener('pointercancel', end);
  j.addEventListener('lostpointercapture', end);
  const jumpBtn = root.querySelector('.jump');
  if (!jumpBtn || jumpBtn.dataset.wired) return; jumpBtn.dataset.wired = '1';
  const seenJump = new Set();
  const onJump = (e) => {
    if (e.pointerId === joyId) return;
    if (seenJump.has(e.pointerId)) return;
    seenJump.add(e.pointerId);
    e.preventDefault();
    PG.jump();
  };
  const endJump = (e) => { seenJump.delete(e.pointerId); };
  jumpBtn.addEventListener('pointerdown', onJump);
  jumpBtn.addEventListener('pointerup', endJump);
  jumpBtn.addEventListener('pointercancel', endJump);
}
