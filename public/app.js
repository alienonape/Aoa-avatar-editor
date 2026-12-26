// AoA Avatar Editor v1 — client. All authority is on the server: this file only renders, asks the wallet to sign
// the exact text the server prepared, and posts the signature back. No AWS keys, no admin list, no MML building here.
import { Viewer, Playground } from './viewer.js';
import { wirePlayControls } from './play-controls.js';
import { COLS, KEYMASTER, SHORT, glbUrl, unkThumb, unkName, isMini, aoaImg, isFullFaceFile } from './catalog.js';
import { mmConnect, mmAccount, mmSign, metaMaskBrowserUrl, prewarm as prewarmMm, isMobile, connectLink, onConnectLink, markLinkTap, desktopSiteMode } from './wallet_mm.js';
import { pickInjected, detectInjected, setInjectedListener } from './injected.js';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  lock: P('<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'), unlock: P('<rect x="5" y="11" width="14" height="10" rx="1"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
  check: P('<path d="M4 12.5l5 5L20 6.5"/>'), back: P('<path d="M15 5l-7 7 7 7"/>'), hist: P('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>'),
  split: P('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M12 4v16"/>'), play: P('<path d="M7 5l12 7-12 7z"/>'), stop: P('<rect x="6" y="6" width="12" height="12"/>'),
  wallet: P('<rect x="3" y="6" width="18" height="13" rx="1"/><path d="M16 12h5M3 9h14"/>'), shield: P('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>'),
  search: P('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'), spin: P('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/>'), info: P('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  skin: P('<circle cx="12" cy="8" r="4.5"/><path d="M4 21c1-4.5 4.5-7 8-7s7 2.5 8 7"/>'), chains: P('<circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/>'),
  eyes: P('<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/>'), headwear: P('<path d="M4 16c0-5 3.5-9 8-9s8 4 8 9z"/><path d="M2 16h20"/>'), tattoochest: P('<path d="M12 3l6 9-6 9-6-9z"/><path d="M6 12l6 3 6-3"/>'), tattooface: P('<circle cx="12" cy="12" r="8"/><path d="M8.5 10.5h.01M15.5 10.5h.01"/><path d="M9 15c1.5 1.4 4.5 1.4 6 0"/>'), coat: P('<path d="M8 3l-5 4 2 5 3-1v10h8V11l3 1 2-5-5-4-4 3z"/><path d="M12 6v15"/>'), tattoobody: P('<circle cx="12" cy="5" r="2.5"/><path d="M8 21v-6l-2.5-4.5L8 8.5h8l2.5 2L16 15v6"/><path d="M12 9v6"/>'),
  x: P('<path d="M6 6l12 12M18 6L6 18"/>'), undo: P('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'), warn: P('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'),
  mini: P('<path d="M12 5c-3.6 0-5.6 2.6-5.6 5.8 0 3.7 2.9 7.9 5.6 8.7 2.7-.8 5.6-5 5.6-8.7C17.6 7.6 15.6 5 12 5z"/><path d="M9 11.6c.9.2 1.6.6 2.1 1.3M15 11.6c-.9.2-1.6.6-2.1 1.3"/><path d="M4 21h16"/>'),
  unk: P('<path d="M12 3c-4.5 0-7 3.2-7 7.2 0 4.6 3.6 9.8 7 10.8 3.4-1 7-6.2 7-10.8C19 6.2 16.5 3 12 3z"/><path d="M8 11.5c1.2.2 2.2.8 2.8 1.8M16 11.5c-1.2.2-2.2.8-2.8 1.8"/>'),
  reset: P('<path d="M3 12a9 9 0 1 0 2.6-6.4"/><path d="M3 4v5h5"/><circle cx="12" cy="12" r="2"/>'), restore: P('<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  layers: P('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
  logout: P('<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h10"/>'),
};
const sz = (svg, n) => svg.replace('<svg', `<svg width="${n}" height="${n}"`);
const S = { screen: 'boot', col: 'aoa', sess: null, tok: null, draft: null, slot: null, cmp: false, play: false, modal: null, prep: null, result: null,
  hist: null, page: 0, unkIds: null, err: null, busy: false, loadingTok: false,
  pickTab: 'mine', wallet: null, walletErr: null, tiles: {}, tilesReq: new Set(), unkPick: null };
const col = () => COLS[S.col];

// ---------- API ----------
async function api(path, body) {
  const opt = { credentials: 'same-origin', headers: {} };
  if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; if (S.sess && S.sess.csrf) opt.headers['X-AOA-CSRF'] = S.sess.csrf; opt.body = JSON.stringify(body); }
  const r = await fetch('/api/' + path, opt); let j = {}; try { j = await r.json(); } catch {}
  if (r.status === 401 && path !== 'login' && path !== 'nonce') { S.sess = null; S.screen = 'login'; S.modal = null; S.err = j.error || 'Session ended. Sign in again.'; render(); }
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status });
  touch(); return j;
}
// ---------- wallet ----------
// Injected wallet (extension / wallet-app browser) first; with none (phone Chrome/Safari) everything goes through the MetaMask SDK (wallet_mm.js), straight to the MetaMask app.
// EIP-6963 + window.ethereum.providers discovery, MetaMask preferred (injected.js). The SAME provider object is used for eth_requestAccounts and every personal_sign.
const eth = () => (pickInjected() || {}).provider || null;
setInjectedListener(() => { if (S.screen === 'login') render(); });
onConnectLink(() => { if (S.screen === 'login' && !S.busy) render(); }); // phone: the pre-made MetaMask connect link is ready -> CONNECT becomes a real <a href> tap
async function account() {
  if (!eth()) return mmAccount();
  const a = await eth().request({ method: 'eth_requestAccounts' }); if (!a || !a[0]) throw new Error('Wallet returned no account');
  return a[0];
}
// One personal_sign path for login and every save: the detected injected provider (MetaMask preferred), or the same active MetaMask SDK session.
const personalSign = (hexMsg, a) => (eth() ? eth().request({ method: 'personal_sign', params: [hexMsg, a] }) : mmSign(hexMsg, a));
const hex = (s) => '0x' + [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function sign(message) {
  const a = await account();
  if (a.toLowerCase() !== KEYMASTER.toLowerCase()) throw new Error(`Connected wallet ${a.slice(0, 6)}…${a.slice(-4)} is not the keymaster. Switch to ${SHORT}.`);
  return personalSign(hex(message), a);
}
// ---------- session timer ----------
let idleAt = 0;
function touch() { if (S.sess) idleAt = Math.min(Date.now() + 15 * 60e3, S.sess.expiresAt || Infinity); }
setInterval(() => { const el = $('.tm'); if (!el || !S.sess) return; const ms = idleAt - Date.now();
  if (ms <= 0) { S.sess = null; S.screen = 'login'; S.err = 'Session timed out (15 min idle / 2 h max).'; render(); return; }
  el.textContent = `${Math.floor(ms / 60e3)}:${String(Math.floor(ms / 1e3) % 60).padStart(2, '0')}`; }, 1000);

// ---------- top bar ----------
const top = () => `<header class="top"><div class="brand"><img src="brand/ufo.svg" alt="AoA"><div class="t">AoA <b>STUDIO</b><span class="x"> · EDITOR</span></div></div><div class="sp"></div>
 ${!S.sess ? '<span class="tag acc">ADMIN</span>' : `<div class="chip" title="${KEYMASTER}"><span class="dot"></span><div><div class="a">${SHORT}</div><div class="r">KEYMASTER · <span class="tm">15:00</span></div></div></div>
 <button class="ib" data-a="logout" aria-label="Sign out" title="Sign out">${I.logout}</button>`}</header>`;
// review rows for the body slot: 'Alien (x + white+gold, …)' -> 'Alien · x', '@unk/name' / 'Unknown name' -> 'Unknown · name'
const shortBody = (v) => { v = String(v || ''); const m = /^Alien \((.+?)(?: \+ .*)?\)$/.exec(v); if (m) return 'Alien · ' + m[1].replace(/\+/g, ' '); const u = v.replace(/^@unk\/|^Unknown /, ''); return u !== v ? (isMini(u) ? unkName(u) : 'Unknown · ' + unkName(u)) : v; };
const errBox = () => (S.err ? `<div class="err" role="alert">${esc(S.err)}</div>` : '');
// ---------- login ----------
function login() {
  return `<main class="login"><div class="lcard"><img class="ufo" src="brand/ufo.svg" alt=""><h1 class="h1" style="text-align:center">AVATAR EDITOR</h1>
   <div class="lbl" style="text-align:center;margin:8px 0 18px">Alien on Ape · The Unknowns</div>
   <p class="note" style="margin-bottom:14px">${I.info}<span>Sign-In with Ethereum (EIP-4361) on ApeChain (33139). Your wallet signs a one-time message — no transaction, no gas.</span></p>
   ${!pickInjected() && desktopSiteMode() ? `<a class="btn pri big w100" data-a="mmapplink" href="${esc(metaMaskBrowserUrl())}" rel="noopener">${I.wallet} CONNECT &amp; SIGN</a><div class="walletless">This browser is in <b>desktop site</b> mode, where MetaMask can't be called from Chrome. <b>CONNECT &amp; SIGN</b> opens this editor inside the <b>MetaMask</b> app (one tap), where Connect &amp; Sign works directly. Or turn off <b>Desktop site</b> in Chrome's ⋮ menu.</div>` : !pickInjected() && isMobile() && connectLink() && !S.busy ? `<a class="btn pri big w100" data-a="mmlink" href="${esc(connectLink())}">${I.wallet} CONNECT &amp; SIGN</a>` : `<button class="btn pri big w100" data-a="login" ${S.busy ? 'disabled' : ''}>${I.wallet} ${S.busy ? 'CHECK YOUR WALLET…' : 'CONNECT &amp; SIGN'}</button>`}
   ${!pickInjected() && desktopSiteMode() ? '' : pickInjected() ? `<div class="walletless wcdetected">Browser wallet detected: <b>${esc(pickInjected().name)}</b>. <b>CONNECT &amp; SIGN</b> opens it.</div>` : isMobile() ? `<a class="btn ghost w100 mmapp" href="${esc(metaMaskBrowserUrl())}" rel="noopener">${I.wallet} OPEN IN METAMASK APP</a><div class="walletless">No wallet in this browser. <b>CONNECT &amp; SIGN</b> opens the <b>MetaMask</b> app to approve, then come back here. Or tap <b>OPEN IN METAMASK APP</b> to open this editor inside MetaMask's own browser (one tap, always works).</div>` : `<div class="walletless">No browser wallet detected. <b>CONNECT &amp; SIGN</b> opens the <b>MetaMask</b> app directly — approve there, then return here.<a class="mmbrowser" href="${esc(metaMaskBrowserUrl())}" rel="noopener">OPEN IN METAMASK BROWSER</a></div>`}
   <p class="note" style="margin-top:14px">${I.shield}<span>Only the keymaster wallet <b>${SHORT}</b> is allowed. Session: 15 min idle, 2 h max. Every save is signed again.</span></p>
   ${S.busy ? '<button class="btn ghost w100" style="margin-top:10px" data-a="cancellogin">CANCEL</button>' : ''}
   ${S.err ? `<div class="err" role="alert" style="margin:12px 0 0">${esc(S.err)}</div>` : ''}</div></main>`;
}
// ---------- pick ----------
const seg = () => `<div class="seg" role="tablist">${Object.values(COLS).map((c) => `<button class="${S.col === c.key ? 'on' : ''}" data-col="${c.key}">${c.name}${c.test ? ' <span class="tag test">TEST</span>' : ''}</button>`).join('')}</div>`;
const PAGE = 24;
function pick() {
  const c = col();
  let grid;
  if (S.col === 'aoa') {
    const w = S.wallet, n = w ? w.ids.length : null;
    const sub = `<div class="subseg" role="tablist"><button class="${S.pickTab === 'mine' ? 'on' : ''}" data-ptab="mine">${I.wallet} MY WALLET${n != null ? ` <b>${n}</b>` : ''}</button><button class="${S.pickTab === 'all' ? 'on' : ''}" data-ptab="all">ALL 1–3333</button></div>`;
    if (S.pickTab === 'mine') {
      const tiles = w ? Object.fromEntries((w.tiles || []).map((x) => [x.id, x])) : {}, loaded = w ? w.ids.filter((id) => tiles[id] && tiles[id].unknown) : [];
      grid = sub + (S.walletErr ? `<div class="err">${esc(S.walletErr)} <button class="btn ghost" data-a="wallet" style="height:44px;margin-left:8px">RETRY</button></div>`
        : !w ? '<div class="unkhint" style="border-color:var(--line);color:var(--mut)">Reading your Alien on Ape tokens on ApeChain…</div>'
        : !n ? `<div class="unkhint" style="border-color:var(--line);color:var(--mut)">This wallet holds no Alien on Ape tokens. Use <b>ALL 1–3333</b> or type a number.</div>`
        : `<div class="wmeta"><span>${esc(SHORT)} holds <b>${n}</b> Alien on Ape · ApeChain</span><button class="btn ghost" data-a="wallet" aria-label="Refresh wallet">${sz(I.spin, 16)} REFRESH</button></div>
           ${loaded.length ? `<div class="unkon"><div class="lbl" style="color:var(--leg)">${sz(I.unk, 14)} UNKNOWN LOADED ON ${loaded.length} TOKEN${loaded.length > 1 ? 'S' : ''} · TAP TO RESTORE</div><div class="chips">${loaded.map((id) => `<button class="tchip" data-tok="${id}">#${id} · ${esc(unkName(tiles[id].unknown))}</button>`).join('')}</div></div>` : ''}
           <div class="grid">${w.ids.map((id) => tileCard(id, tiles[id])).join('')}</div>`);
    } else {
      const from = S.page * PAGE + 1, ids = Array.from({ length: Math.min(PAGE, 3333 - from + 1) }, (_, i) => from + i);
      grid = sub + `<div class="grid">${ids.map((id) => tileCard(id, S.tiles[id])).join('')}</div>
       <div class="pager"><button class="btn ghost" data-a="prev" ${S.page ? '' : 'disabled'}>PREV</button><span>${from}–${ids[ids.length - 1]} / 3333</span><button class="btn ghost" data-a="next" ${from + PAGE > 3333 ? 'disabled' : ''}>NEXT</button></div>`;
    }
  } else {
    const ids = S.unkIds;
    grid = ids == null ? '<div class="unkhint" style="border-color:var(--line);color:var(--mut)">Loading unknowns_test/Mml/ …</div>'
      : !ids.length ? `<div class="unkhint"><b>unknowns_test/Mml/</b> is empty — the test upload has not happened yet. Test tokens appear here as soon as the files exist in S3.</div>`
      : `<div class="grid">${ids.map((id) => { const one = /1of1/.test(id); return `<button class="card ${one ? 'lock' : 't-rare'}" data-tok="${esc(id)}">${one ? `<span class="badge">${I.lock} 1/1</span>` : ''}<img src="${unkThumb(id)}" alt="" loading="lazy"><span class="cap"><span class="nm">${esc(unkName(id))}</span><span class="sub">${one ? 'Custom body' : 'Regular'}</span></span></button>`; }).join('')}</div>`;
  }
  return `<div class="scr"><div class="scroll"><div class="pickwrap">${seg()}
   <div class="pickhead"><div style="flex:1;min-width:0"><div class="lbl">${c.test ? 'Test collection · unknowns_test/' : 'Collection · live Mml/'}</div><h1 class="h1">PICK A TOKEN</h1></div>${c.test ? '<span class="tag test">TEST TARGET</span>' : `<button class="btn campbtn" data-a="campaigns" aria-label="Campaigns: bulk edits">${I.layers} CAMPAIGNS</button>`}</div>
   <form class="goto" data-f="goto"><label class="search" style="flex:1;margin:0">${I.search}<input class="inp" id="gotoId" name="id" placeholder="${esc(c.idHint)}" ${S.col === 'aoa' ? 'inputmode="numeric" pattern="[0-9]*"' : 'autocapitalize="none" spellcheck="false"'} autocomplete="off" aria-label="Token number"></label><button class="btn pri" type="submit">OPEN</button></form>
   ${errBox()}${grid}</div></div></div>`;
}
// tile thumbnails: the live MML's skin (thumbs/skin_*.png), the Unknown body if one is loaded, or a 1/1 marker. Read-only.
function tileCard(id, x) {
  const skinT = x && x.skin && COLS.aoa.traits.skin.find((t) => t.name === x.skin);
  const img = x && x.unknown ? unkThumb(x.unknown) : skinT ? skinT.thumb : x && x.oneOfOne && String(id) === '2513' ? 'thumbs/full_aoa_2513.png' : null;
  const cls = x && x.unknown ? 't-leg unkld' : x && x.oneOfOne ? 'lock' : skinT ? 't-' + skinT.tier : 't-rare';
  const badge = x && x.unknown ? (isMini(x.unknown) ? `<span class="badge ub">${I.mini} MINI</span>` : `<span class="badge ub">${I.unk} UNKNOWN</span>`) : x && x.oneOfOne ? `<span class="badge">${I.lock} 1/1</span>` : '';
  const sub = x && x.unknown ? esc(unkName(x.unknown)) : x && x.oneOfOne ? '1/1 · ' + esc(x.skin) : x && x.skin ? esc(x.skin) : 'Alien on Ape';
  return `<button class="card ${cls}" data-tok="${id}">${badge}<span class="phw"><span class="ph">${img ? `<img src="${img}" alt="" loading="lazy">` : ''}<span class="num">#${id}</span></span></span><span class="cap"><span class="nm">#${id}</span><span class="sub">${sub}</span></span></button>`;
}
async function loadWallet(force) {
  if (S.walletBusy) return; S.walletBusy = true; S.walletErr = null; if (force) S.wallet = null; render();
  try { S.wallet = await api('wallet'); for (const t of S.wallet.tiles || []) S.tiles[t.id] = t; } catch (e) { S.walletErr = e.message; }
  S.walletBusy = false; if (S.screen === 'pick') render();
}
async function loadTiles() {
  if (S.screen !== 'pick' || S.col !== 'aoa' || S.pickTab !== 'all') return;
  const from = S.page * PAGE + 1, ids = Array.from({ length: Math.min(PAGE, 3333 - from + 1) }, (_, i) => from + i).filter((id) => !S.tiles[id] && !S.tilesReq.has(id));
  if (!ids.length) return; ids.forEach((id) => S.tilesReq.add(id));
  try { const r = await api('tiles?ids=' + ids.join(',')); for (const t of r.tiles) S.tiles[t.id] = t; } catch {} finally { ids.forEach((id) => S.tilesReq.delete(id)); }
  if (S.screen === 'pick' && S.pickTab === 'all') render();
}
// ---------- editor ----------
const tdef = (slot, name) => (col().traits[slot] || []).find((t) => t.name === name);
const altList = () => ((S.tok && S.tok.options && S.tok.options.unknowns) || []);
const unkList = () => altList().filter((u) => !isMini(u.name));
const miniList = () => altList().filter((u) => isMini(u.name));
const isAltSlot = (s) => s === 'unknown' || s === 'mini';
const pickList = () => (S.slot === 'mini' ? miniList() : unkList());
function options(slot) {
  if (S.col === 'aoa' && slot === 'unknown') return unkList();
  if (S.col === 'aoa' && slot === 'mini') return miniList();
  if (S.col === 'aoa') return col().traits[slot] || [];
  return ((S.tok.options && S.tok.options.body) || []).map((f) => ({ slot, name: f, label: unkName(f), tier: /1of1|custombody/.test(f) ? 'leg' : 'rare', thumb: unkThumb(f), test: true }));
}
const changes = () => (!S.tok || !S.tok.slots ? [] : Object.keys(S.draft || {}).filter((k) => S.draft[k] !== S.tok.slots[k]).map((k) => [k, S.tok.slots[k], S.draft[k]]));
const lbl = (slot, v) => { if (v == null) return slot === 'chains' ? 'Naked' : slot === 'headwear' ? 'No hat' : slot === 'tattoochest' ? 'No chest tattoo' : slot === 'tattooface' || slot === 'tattoofullface' ? 'No face tattoo' : slot === 'tattoobody' ? 'No body tattoo' : slot === 'coat' ? 'No coat' : 'none'; if (String(v).startsWith('@unk/')) return isMini(String(v).slice(5)) ? unkName(String(v).slice(5)) : 'Unknown ' + unkName(String(v).slice(5)); if (/^Unknown mini_alien_/.test(String(v))) return unkName(String(v).slice(8)); return S.col === 'unk' ? unkName(v) : v; };
// FACE LAYERS: FACE INK holds two independent layers — single face tats (ink face <logo> <finish>) and whole-face tats (ink_face_*).
// Picking one layer never removes the other; tapping an active card removes only that card's layer; "No face tattoo" clears both.
const faceLayers = (sl) => { const f = sl ? sl.tattooface ?? null : null, legacy = f != null && isFullFaceFile(f); return { single: legacy ? null : f, full: (sl && sl.tattoofullface) || (legacy ? f : null) }; };
function facePick(v) {
  const d = S.draft, L = faceLayers(d);
  let { single, full } = L;
  if (v == null) { single = null; full = null; }
  else if (isFullFaceFile(v)) full = full === v ? null : v;
  else single = single === v ? null : v;
  if (single) { d.tattooface = single; d.tattoofullface = full; }
  else if (full) { if (d.tattooface != null && isFullFaceFile(d.tattooface) && d.tattooface === full && !d.tattoofullface) { /* legacy whole-face line: leave as loaded */ } else { d.tattooface = full; d.tattoofullface = null; } }
  else { d.tattooface = null; d.tattoofullface = null; }
}
const slotsFor = () => (S.col === 'aoa' && S.tok && S.tok.unknown ? [['unknown', 'UNKNOWN'], ['mini', 'MINIS']] : S.col === 'aoa' ? [...col().slots, ['unknown', 'UNKNOWN'], ['mini', 'MINIS']] : col().slots);
function unkCard(u) {
  const t = S.tok, on = S.unkPick === u.name, cur = t.unknown === u.name, lockd = u.oneOfOne && !t.unk1of1Unlocked;
  return `<button class="card ${u.oneOfOne ? 't-leg' : 't-rare'} ${on ? 'on' : ''} ${cur ? 'orig cur' : ''}" data-unk="${esc(u.name)}" aria-pressed="${on}">${on ? `<span class="ck">${I.check}</span>` : ''}${u.oneOfOne ? `<span class="badge ${lockd ? 'lk' : ''}">${lockd ? I.lock : I.unlock} 1/1</span>` : ''}
   <img src="${unkThumb(u.name)}" alt="" loading="lazy"><span class="cap"><span class="nm">${esc(unkName(u.name))}</span><span class="sub">${cur ? 'ON THIS TOKEN' : u.oneOfOne ? (lockd ? '1/1 · locked' : '1/1 · unlocked') : 'Regular'}</span></span></button>`;
}
function miniPanel() {
  const t = S.tok, list = miniList(), onMini = t.unknown && isMini(t.unknown);
  const banner = onMini ? `<div class="unkbanner"><div class="h2">${sz(I.mini, 22)} MINI LOADED</div><p><b>#${esc(t.id)}</b> is wearing <b>${esc(unkName(t.unknown))}</b> in live <code>Mml/${esc(t.id)}.mml</code>. Restore puts the original alien back byte for byte from the backup made before the first Mini or Unknown was loaded.</p>
     <button class="btn red w100 restorebtn" data-a="restore" ${S.busy ? 'disabled' : ''}>${sz(I.restore, 24)} RESTORE ORIGINAL ALIEN</button><button class="btn ghost w100" style="margin-top:8px" data-a="hist">${I.hist} HISTORY &amp; BACKUPS</button></div>`
    : `<div class="unkhint"><b>LOAD A MINI</b> — put a Mini Alien body on <b>#${esc(t.id)}</b> so you can try it in Otherside. Tap one to preview it in 3D, then <b>LOAD</b> (wallet signs). The alien's traits are removed from the MML while the Mini is on; the original is backed up first and <b>RESTORE ORIGINAL ALIEN</b> appears right here.</div>`;
  return `${banner}<div class="lbl" style="margin:4px 12px 8px">${onMini ? 'Swap to another Mini' : 'Minis · Mini Alien bodies'} · ${list.length} from unknowns_test/Glb/</div>
    ${list.length ? `<div class="tgrid">${list.map(unkCard).join('')}</div>` : '<div class="unkhint">No Minis found in unknowns_test/Glb/.</div>'}`;
}
function unknownPanel() {
  const t = S.tok, list = unkList();
  const banner = t.unknown ? `<div class="unkbanner"><div class="h2">${sz(I.unk, 22)} UNKNOWN LOADED</div><p><b>#${esc(t.id)}</b> is wearing <b>${esc(unkName(t.unknown))}</b> in live <code>Mml/${esc(t.id)}.mml</code>. Restore puts the original alien back byte for byte from the backup made before the first Unknown was loaded.</p>
     <button class="btn red w100 restorebtn" data-a="restore" ${S.busy ? 'disabled' : ''}>${sz(I.restore, 24)} RESTORE ORIGINAL ALIEN</button><button class="btn ghost w100" style="margin-top:8px" data-a="hist">${I.hist} HISTORY &amp; BACKUPS</button></div>`
    : `<div class="unkhint"><b>LOAD AN UNKNOWN</b> — put an Unknowns test body on <b>#${esc(t.id)}</b> so you can try it in Otherside. Tap one to preview it in 3D, then <b>LOAD</b> (wallet signs). The alien's traits are removed from the MML while the Unknown is on; the original is backed up first and <b>RESTORE ORIGINAL ALIEN</b> appears right here.</div>`;
  return `${banner}<div class="lbl" style="margin:4px 12px 8px">${t.unknown ? 'Swap to another Unknown' : 'The Unknowns · test bodies'} · ${list.length} from unknowns_test/Glb/</div>
    ${list.length ? `<div class="tgrid">${list.map(unkCard).join('')}</div>` : '<div class="unkhint">No bodies found in unknowns_test/Glb/.</div>'}`;
}
function traitCard(tr, slot) {
  let on = S.draft[slot] === tr.name, orig = S.tok.slots[slot] === tr.name;
  if (slot === 'tattooface' && S.col === 'aoa') { const L = faceLayers(S.draft), O = faceLayers(S.tok.slots); const pick = (X) => (tr.name == null ? !X.single && !X.full : tr.name === X.single || tr.name === X.full); on = pick(L); orig = pick(O); }
  const sub = tr.sub ? tr.sub : tr.test ? 'Test part' : `${tr.count.toLocaleString()} · ${({ common: 'COMMON', rare: 'RARE', epic: 'EPIC', leg: 'LEGENDARY' })[tr.tier]}`;
  return `<button class="card t-${tr.tier} ${on ? 'on' : ''} ${orig ? 'orig' : ''}" data-trait="${esc(slot)}" data-v="${esc(tr.name ?? '')}" aria-pressed="${on}">${on ? `<span class="ck">${I.check}</span>` : ''}
   <img src="${tr.thumb}" alt="" loading="lazy"><span class="cap"><span class="nm">${esc(tr.label || tr.name)}</span><span class="sub">${sub}</span></span></button>`;
}
function editor() {
  const c = col(), t = S.tok;
  const head = `<div class="tokbar"><button class="ib" data-a="pick" aria-label="Back">${I.back}</button>
     <div class="ti"><div class="lbl">${c.name}${c.test ? ' · TEST' : ''}</div><div class="h2">${t ? (S.col === 'aoa' ? '#' + esc(t.id) : esc(unkName(t.id))) : '…'}</div></div>
     ${t && t.oneOfOne ? `<span class="tag" style="color:var(--leg)">1/1</span>` : ''}${t && t.unknown ? `<button class="ib warnib" data-a="restore" aria-label="Restore original alien" title="Restore original alien">${I.restore}</button>` : ''}<button class="ib" data-a="hist" aria-label="History" ${t ? '' : 'disabled'}>${I.hist}</button></div>`;
  if (!t) return `<div class="ed"><div class="lcol">${head}<div class="view" id="view"><span class="vload">LOADING…</span></div></div><section class="panel">${errBox()}</section></div>`;
  const ch = changes(), lk = t.locked;
  const vt = `<div class="vtools"><button class="tg ${S.cmp ? 'on' : ''}" data-a="cmp" ${t.oneOfOne && !ch.length && !S.unkPick ? 'disabled style="opacity:.4"' : ''}>${I.split} BEFORE / AFTER</button><button class="tg play ${S.play ? 'on' : ''}" data-a="play">${S.play ? I.stop : I.play} TEST MODE</button><span class="vsp"></span><button class="tg" data-a="resetview" aria-label="Reset view">${I.reset} RESET VIEW</button>${S.play ? `<div class="pgbadge">${I.warn}<span>TEST MODE · animations are VIEWER-ONLY — never saved to GLB/MML (ODK rule)</span></div>` : ''}</div>`;
  const pg = S.play ? `<div class="joy" id="joy"><span class="ar" style="left:57px;top:4px">▲</span><span class="ar" style="left:57px;bottom:4px">▼</span><span class="ar" style="left:6px;top:54px">◀</span><span class="ar" style="right:6px;top:54px">▶</span><span class="k" id="knob"></span></div>
     <button class="jump" data-a="jump">JUMP<small>TAP ×2</small></button>
     <div class="keys"><span class="kc">W</span><span class="kc">A</span><span class="kc">S</span><span class="kc">D</span> / <span class="kc">↑</span><span class="kc">↓</span><span class="kc">←</span><span class="kc">→</span> MOVE <span class="kc" style="min-width:64px">SPACE</span> JUMP ×2</div>`
    : S.cmp ? `<span class="ba l">BEFORE · LIVE</span><span class="ba r">AFTER · DRAFT</span><span class="split"></span>` : `<span class="vhint">${sz(I.spin, 14)} DRAG ORBIT · PINCH/SCROLL ZOOM · 2-FINGER/RIGHT-DRAG PAN</span>`;
  let panel;
  if (!t.editable) panel = `<div class="scroll"><div class="err">This MML is not in the standard editable format (${esc(t.parseError)}). It is shown read-only and cannot be saved from the editor.</div></div>`;
  else if (lk) panel = `<div class="scroll">${errBox()}<div class="lockcard"><div class="h2">${sz(I.lock, 22)} 1/1 · LOCKED</div>
     <p>${S.col === 'unk' ? `${esc(unkName(t.id))} is a one-of-one custom body.` : `#${esc(t.id)} is a one-of-one (custom body <b>${esc(t.slots.skin)}</b>).`} One-of-ones are locked by default so a trait swap can never overwrite them. Unlock applies to this token only and re-locks after the next save or 15 min.</p>
     <button class="btn gold w100" style="height:56px" data-a="unlock" ${S.busy ? 'disabled' : ''}>${I.unlock} ${S.busy ? 'CHECK YOUR WALLET…' : 'UNLOCK THIS 1/1 · WALLET SIGNS'}</button></div>
     <div class="unkhint" style="border-color:var(--line);color:var(--mut)">Test mode still works while locked — tap <b>TEST MODE</b> to run and jump.</div></div>`;
  else panel = `<div class="tabs" role="tablist">${slotsFor().map(([s, l]) => `<button class="${S.slot === s ? 'on' : ''}" data-slot="${s}">${l}${ch.find((x) => x[0] === s || (s === 'tattooface' && x[0] === 'tattoofullface')) ? '<i></i>' : ''}</button>`).join('')}</div>
     <div class="phead"><div class="lbl">${c.name} · slot${t.oneOfOne ? ' · <span style="color:var(--acc)">1/1 UNLOCKED</span>' : ''}</div><div class="h2">${(slotsFor().find((x) => x[0] === S.slot) || [, ''])[1]} <span class="mut" style="font-size:14px">· ${options(S.slot).length} options</span></div></div>
     <div class="scroll">${errBox()}${S.slot === 'unknown' ? unknownPanel() : S.slot === 'mini' ? miniPanel() : `${S.col === 'unk' ? `<div class="unkhint">Bodies come from <b>unknowns_test/Glb/</b>. Writes go only to <b>unknowns_test/Mml/</b>.</div>` : ''}${S.col === 'aoa' && (S.slot === 'tattoochest' || S.slot === 'tattooface' || S.slot === 'tattoobody') ? '<div class="unkhint"><b>' + (S.slot === 'tattoochest' ? 'CHEST INK' : S.slot === 'tattooface' ? 'FACE INK' : 'BODY INK') + '</b> — ABDUCTION INK. ' + (S.slot === 'tattoobody' ? 'Full-body tattoo bodysuits. Chest, Face and Body are three separate options: wear one, two or all three. They stack on the Alien and never replace another slot.' : (S.slot === 'tattooface' ? 'Chest, Face and Body are three separate options: pick one, two or all three, or mix logos and finishes. They stack on the Alien and never replace another slot. In FACE INK, a single face tat and a whole-face tat can be worn together: picking one keeps the other. Tap an active tattoo again to remove just that one; <b>No face tattoo</b> removes both.' : 'Chest, Face and Body are three separate options: pick one, two or all three, or mix logos and finishes. They stack on the Alien and never replace another slot.')) + '</div>' : ''}
     <div class="tgrid">${options(S.slot).map((tr) => traitCard(tr, S.slot)).join('')}</div>`}</div>`;
  const rst = resetBtn(t, lk);
  const up = isAltSlot(S.slot) && S.unkPick ? pickList().find((u) => u.name === S.unkPick) : null, mn = S.slot === 'mini', upLocked = up && up.oneOfOne && !t.unk1of1Unlocked;
  const save = isAltSlot(S.slot) && !lk ? `<div class="savebar"><div class="chg"><b>${up ? 'PREVIEWING' : t.unknown ? (isMini(t.unknown) ? 'MINI ON' : 'UNKNOWN ON') : mn ? 'LOAD A MINI' : 'LOAD AN UNKNOWN'}</b><span>${up ? esc(unkName(up.name)) + (upLocked ? ' · 1/1 locked' : ' → live Mml/' + esc(t.id) + '.mml') : t.unknown ? esc(unkName(t.unknown)) + ' · tap another to swap' : mn ? 'Tap a Mini to preview it' : 'Tap an Unknown to preview it'}</span></div>
     ${rst}${upLocked ? `<button class="btn gold big" data-a="unlockunk" ${S.busy ? 'disabled' : ''}>${I.unlock} UNLOCK 1/1</button>` : `<button class="btn pri big" data-a="loadunk" ${up && up.name !== t.unknown && !S.busy ? '' : 'disabled'}>LOAD</button>`}</div>`
   : `<div class="savebar"><div class="chg"><b>${ch.length ? `${ch.length} CHANGE${ch.length > 1 ? 'S' : ''}` : 'NO CHANGES'}</b><span>${ch.length ? ch.map(([s, , n]) => `${esc(s)}: ${esc(lbl(s, n))}`).join(' · ') : lk ? 'Locked 1/1 — unlock to edit' : 'Tap a trait to swap it'}</span></div>
     ${rst}<button class="btn pri big" data-a="review" ${ch.length && !S.busy ? '' : 'disabled'}>SAVE</button></div>`;
  const save2 = t.editable ? save : rst ? `<div class="savebar"><div class="chg"><b>READ-ONLY</b><span>Not in the editable format</span></div>${rst}</div>` : '';
  const rail = `<nav class="rail">${slotsFor().map(([s, l]) => `<button class="${S.slot === s ? 'on' : ''}" data-slot="${s}">${I[s] || I.skin}${l}</button>`).join('')}<div class="sp"></div><button data-a="hist">${I.hist}HISTORY</button></nav>`;
  return `<div class="ed ${S.play ? 'playing' : ''}"><div class="lcol">${head}<div class="view" id="view">${vt}${pg}</div></div><section class="panel">${panel}${save2}</section>${rail}</div>`;
}
// RESET TO ORIGINAL (destructive): restores admin-backups/originals/<key>. Hidden for an Unknowns test file with no original; disabled when already original.
function resetBtn(t, lk) {
  const o = t.original || {}; if (lk || (S.col === 'unk' && o.state === 'missing')) return '';
  return `<button class="btn rst" data-a="reset" ${S.busy || o.atOriginal ? 'disabled' : ''} aria-label="${o.atOriginal ? 'Already the original' : 'Reset to original'}" title="${o.atOriginal ? 'Already the original' : 'Reset to original'}">${sz(I.reset, 22)}<span>RESET<small>${o.atOriginal ? 'IS ORIGINAL' : 'TO ORIGINAL'}</small></span></button>`;
}
// ---------- history ----------
function historyView() {
  const t = S.tok, h = S.hist;
  const rows = h == null ? '<div class="unkhint" style="border-color:var(--line);color:var(--mut)">Loading backups…</div>'
    : !h.items.length ? `<div class="unkhint" style="border-color:var(--line);color:var(--mut)">No backups yet for this token. The first save will create one in <b>${esc(h.prefix)}</b>.</div>`
    : h.items.map((x, i) => { const when = (/(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)Z/.exec(x.key) || []); const d = when[1] ? new Date(`${when[1]}:${when[2]}:${when[3]}Z`) : null;
      return `<div class="hv"><div class="vn">${h.items.length - i}</div><div class="w"><b>Backup before save</b><span>${d ? d.toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'medium', timeStyle: 'short' }) + ' PT' : ''}</span><code>${esc(x.key)}</code></div>
      <button class="btn" data-a="revert" data-k="${esc(x.key)}">${sz(I.undo, 16)} REVERT</button></div>`; }).join('');
  return `<div class="scr"><div class="tokbar"><button class="ib" data-a="back" aria-label="Back">${I.back}</button><div class="ti"><div class="lbl">${col().name} · ${S.col === 'aoa' ? '#' + esc(t.id) : esc(unkName(t.id))}</div><div class="h2">HISTORY &amp; BACKUPS</div></div></div>
   <div class="scroll">${errBox()}<div class="unkhint" style="border-color:var(--line);color:var(--mut)">Every save copies the previous MML to <b>admin-backups/</b> first. Revert = review + wallet signature (it is backed up too).</div>
   <div class="hist">${rows}</div></div></div>`;
}
// ---------- modals ----------
function diffRows(p) {
  return p.summary.map((x) => { const a = tdef(x.slot, x.from), b = tdef(x.slot, x.to), th = (d, v) => (d ? d.thumb : S.col === 'unk' ? unkThumb(v) : /^(@unk\/|Unknown )/.test(String(v)) ? unkThumb(String(v).replace(/^@unk\/|^Unknown /, '')) : /^Alien \(([^ )+]+)/.test(String(v)) ? ((tdef('skin', /^Alien \((.+?)(?: \+ .*)?\)$/.exec(v)[1]) || {}).thumb || 'thumbs/full_aoa_2513.png') : 'thumbs/full_aoa_2513.png');
       return `<div class="diffrow${x.slot === 'body' ? ' wrap' : ''}"><span class="s">${esc(x.slot.toUpperCase())}</span><span class="o"><img src="${th(a, x.from)}" style="--c:var(--${a ? a.tier : 'leg'})" alt=""><span>${esc(x.slot === 'body' ? shortBody(x.from) : lbl(x.slot, x.from))}</span></span><span class="arr">→</span><span class="n"><img src="${th(b, x.to)}" style="--c:var(--${b ? b.tier : 'leg'})" alt=""><span>${esc(x.slot === 'body' ? shortBody(x.to) : lbl(x.slot, x.to))}</span></span></div>`; }).join('');
}
const blockedNote = (p) => (p.blocked === 'WRITE_KEY_PENDING' ? '<div class="blk"><b>SAVING IS NOT ENABLED YET.</b> The restricted S3 key for the editor has not been added. You can review the change, but nothing can be written.</div>'
      : p.blocked === 'LIVE_WRITES_OFF' ? '<div class="blk"><b>LIVE AoA WRITES ARE OFF</b> until the Unknowns test collection save/undo test passes. Nothing will be written to Mml/.</div>'
      : p.blocked === 'UNDO_UNAVAILABLE' ? '<div class="blk"><b>UNDO IS NOT AVAILABLE YET</b>, so saving is paused. The editor key can write backups but cannot read them back from <code>admin-backups/</code>, so RESTORE / UNDO would fail. Nothing will be written until that read permission is added.</div>' : '');
const short = (s) => esc(s).replace(/https:\/\/alienonape\.s3\.us-east-2\.amazonaws\.com\//g, '…/');
function modal() {
  const c = col(), t = S.tok, p = S.prep;
  if (S.modal === 'review' && p) {
    const live = p.target === 'LIVE';
    const blocked = blockedNote(p);
    const pMini = p.op === 'unknown' && /^Unknown mini_alien_/.test(((p.summary || [])[0] || {}).to || '');
    const uinfo = pMini ? `<div class="blk" style="border-style:solid"><b>MINI ON A LIVE ALIEN.</b> Otherside will load this Mini Alien body for #${esc(p.id)}. Traits are dropped from the MML while it is on. The current MML is backed up first; <b>RESTORE ORIGINAL ALIEN</b> puts it back byte for byte.</div>`
      : p.op === 'unknown' ? `<div class="blk" style="border-style:solid"><b>UNKNOWN ON A LIVE ALIEN.</b> Otherside will load this Unknowns test body for #${esc(p.id)}. Traits are dropped from the MML while it is on. The current MML is backed up first; <b>RESTORE ORIGINAL ALIEN</b> puts it back byte for byte.</div>`
      : p.op === 'restore' ? `<div class="blk" style="border-style:solid;border-color:#39d98a88;background:#0a2316;color:#bff5d6"><b style="color:var(--own)">RESTORE FROM</b> <code>${esc(p.restoreFrom || '')}</code></div>` : '';
    return `<div class="scrim"><div class="sheet" role="dialog" aria-label="Review"><div class="grab"></div><div class="hd"><h2 class="h2" style="flex:1">${({ revert: 'REVIEW REVERT', restore: 'RESTORE ORIGINAL', unknown: pMini ? 'LOAD MINI' : 'LOAD UNKNOWN' })[p.op] || 'REVIEW &amp; SIGN'}</h2><button class="ib" data-a="close" aria-label="Close">${I.x}</button></div>
     <div class="tgt ${live ? 'live' : 'test'}">${live ? '● LIVE' : '● TEST TARGET'} <code>${esc(p.key)}</code></div>${blocked}${uinfo}${errBox()}
     ${diffRows(p)}
     <div class="lbl" style="margin-top:12px">MML diff</div><div class="code">${p.diff.map(([k, l]) => `<span class="${k === '+' ? 'p' : k === '-' ? 'm' : 'c'}">${k === ' ' ? '' : k + ' '}${short(l)}</span>`).join('')}</div>
     <ul class="checks"><li>${I.check}<span>Built on the server from the allowlist (no raw HTML) · re-validated before write</span></li>
      <li>${I.check}<span>No animations in output — viewer-only (ODK rule)</span></li>
      <li>${I.check}<span>Backup first → <code>${esc(p.backupPrefix)}…</code></span></li>
      <li>${I.check}<span>Conditional write (If-Match ETag) · <code>Cache-Control: no-cache</code> · <code>Content-Type: text/html</code></span></li>
      <li class="off">${I.info}<span>Marketplace metadata sync: <b>OFF</b> (not built in v1)</span></li></ul>
     <div class="row"><button class="btn ghost" data-a="close">CANCEL</button><button class="btn pri big" style="flex:2" data-a="sign" ${p.blocked || S.busy ? 'disabled' : ''}>${I.wallet} ${S.busy ? 'CHECK YOUR WALLET…' : 'SIGN &amp; SAVE'}</button></div></div></div>`;
  }
  if (S.modal === 'reset' && t && S.screen === 'editor') {
    const rp = p && p.op === 'original' && p.id === t.id ? p : null, name = S.col === 'aoa' ? '#' + esc(t.id) : esc(unkName(t.id)), live = c.target === 'LIVE';
    const status = S.rstLoad ? `<div class="rstwait">${sz(I.spin, 16)} Checking the saved original…</div>` : '';
    return `<div class="scrim"><div class="sheet rstsheet" role="alertdialog" aria-modal="true" aria-labelledby="rsth" aria-describedby="rstq"><div class="grab"></div>
     <div class="hd"><h2 class="h2" id="rsth" style="flex:1">RESET TO ORIGINAL</h2><button class="ib" data-a="close" aria-label="Close">${I.x}</button></div>
     <div class="rstq"><div class="ic">${sz(I.reset, 30)}</div><p id="rstq">Reset <b>${name}</b> to original? This replaces the current look.</p></div>
     <div class="tgt ${live ? 'live' : 'test'}">${live ? '● LIVE' : '● TEST TARGET'} <code>${esc(t.key)}</code></div>
     ${status}${errBox()}${rp ? blockedNote(rp) + diffRows(rp) : ''}
     <ul class="checks"><li>${I.check}<span>Original = the minted MML, kept in <code style="white-space:nowrap">admin-backups/originals/</code></span></li>
      <li>${I.check}<span>Current look is backed up first → <code>${esc(rp ? rp.backupPrefix : 'admin-backups/')}…</code> · undo any time</span></li>
      <li>${I.check}<span>One wallet signature · conditional write (If-Match ETag)</span></li></ul>
     <div class="row"><button class="btn ghost" data-a="close">CANCEL</button><button class="btn red big" style="flex:2" data-a="sign" ${rp && !rp.blocked && !S.busy ? '' : 'disabled'}>${sz(I.reset, 24)} ${S.busy && !S.rstLoad ? 'CHECK YOUR WALLET…' : 'RESET'}</button></div></div></div>`;
  }
  if (S.modal === 'success' && S.result) {
    const r = S.result, live = c.target === 'LIVE';
    return `<div class="scrim"><div class="sheet"><div class="grab"></div><div class="wallet"><div class="ok">${I.check}</div><h2 class="h1">${({ revert: 'REVERTED', restore: 'RESTORED', unknown: /^Unknown mini_alien_/.test(((r.summary || [])[0] || {}).to || '') ? 'MINI LOADED' : 'UNKNOWN LOADED', original: 'RESET TO ORIGINAL' })[r.op] || 'SAVED'}</h2>
     <div class="lbl">${S.col === 'aoa' ? '#' + esc(t.id) : esc(unkName(t.id))} · ${live ? 'LIVE' : 'TEST TARGET'}</div>
     <dl class="kv"><dt>Changed</dt><dd>${(r.summary || []).map((x) => `${esc(x.slot)}: ${esc(lbl(x.slot, x.from))} → <b style="color:var(--accHi)">${esc(lbl(x.slot, x.to))}</b>`).join('<br>') || (r.op === 'original' ? 'back to the original' : 'restored backup')}</dd>
      <dt>File</dt><dd><code>${esc(r.key)}</code></dd><dt>Backup</dt><dd><code>${esc(r.backupKey)}</code></dd>${r.versionId ? `<dt>Version</dt><dd><code>${esc(r.versionId)}</code></dd>` : ''}
      <dt>Otherside</dt><dd>Picks it up on the next avatar load. Old copies may linger a few minutes.</dd></dl>
     ${errBox()}<button class="btn red big undo" data-a="undo" ${S.busy ? 'disabled' : ''}>${sz(I.undo, 28)} ${r.op === 'unknown' && /^Alien/.test(((r.summary || [])[0] || {}).from || '') ? 'UNDO · RESTORE ALIEN' : 'UNDO'}</button>
     <div class="row" style="width:100%"><button class="btn ghost" data-a="hist">HISTORY</button><button class="btn" data-a="close">KEEP EDITING</button></div></div></div></div>`;
  }
  return '';
}
// ---------- campaigns (bulk edits, keymaster only) ----------
const CSLOTS = [['skin', 'Skin'], ['chains', 'Chain'], ['eyes', 'Eyes'], ['headwear', 'Headwear'], ['tattoochest', 'Chest Ink'], ['tattooface', 'Face Ink'], ['tattoobody', 'Body Ink'], ['coat', 'Coat']];
const cvals = (slot) => COLS.aoa.traits[slot].map((t) => [t.name ?? '', t.label || t.name, t.tier]);
const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
const selBox = (k, cur, list, aria) => `<label class="csel"><select data-cp="${k}" aria-label="${esc(aria)}">${list.map(([v, l]) => opt(v, l, cur)).join('')}</select></label>`;
const valLabel = (slot, v) => lbl(slot, v === '' ? null : v);
const TIERS = [['whale', 'Whale'], ['mid', 'Mid'], ['single', 'Single'], ['wallets', 'By wallet address']];
const ptTime = (iso) => (iso ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' PT' : '');
function cpDefaults() {
  return { by: 'trait', slot: 'chains', value: 'Gold', tier: 'whale', whale: 10, mid: 3, wallets: '', tokens: '', andOn: false, andSlot: 'eyes', andValue: 'normal',
    op: 'set', aslot: 'chains', avalue: 'GOchain', from: 'Gold', to: 'GOchain' };
}
function cpSel() {
  const c = S.cp, tiers = { whale: +c.whale, mid: +c.mid }, and = c.andOn ? { slot: c.andSlot, value: c.andValue } : undefined;
  if (c.by === 'trait') return { by: 'trait', slot: c.slot, value: c.value, and };
  if (c.by === 'tier') return c.tier === 'wallets' ? { by: 'wallets', wallets: c.wallets, tiers, and } : { by: 'tier', tier: c.tier, tiers, and };
  if (c.by === 'tokens') return { by: 'tokens', tokens: c.tokens, and };
  return { by: 'all', and };
}
const cpAction = () => { const c = S.cp; return c.op === 'original' ? { op: 'original' } : c.op === 'swap' ? { op: 'swap', slot: c.aslot, from: c.from, to: c.to } : { op: 'set', slot: c.aslot, value: c.avalue }; };
const tierHint = () => { const w = +S.cp.whale, m = +S.cp.mid; return { whale: `${w}+ tokens`, mid: `${m}–${w - 1} tokens`, single: `1–${m - 1} token${m - 1 > 1 ? 's' : ''}`, wallets: 'paste up to 500' }; };
function cpForm() {
  const c = S.cp, h = tierHint();
  let ctl = '';
  if (c.by === 'trait') ctl = `<div class="crow2">${selBox('slot', c.slot, CSLOTS, 'Trait slot')}${selBox('value', c.value, cvals(c.slot), 'Trait value')}</div>`;
  else if (c.by === 'tier') ctl = `${selBox('tier', c.tier, TIERS.map(([v, l]) => [v, v === 'wallets' ? l : `${l} · ${h[v]}`]), 'Holder tier')}
     <div class="thr"><label><span>WHALE ≥</span><input class="inp" data-cpi="whale" inputmode="numeric" value="${esc(c.whale)}" aria-label="Whale threshold"></label><label><span>MID ≥</span><input class="inp" data-cpi="mid" inputmode="numeric" value="${esc(c.mid)}" aria-label="Mid threshold"></label><span class="thn">Single = below Mid</span></div>
     ${c.tier === 'wallets' ? `<textarea class="inp cta" data-cpi="wallets" rows="4" placeholder="Paste wallet addresses (0x…), any separator" aria-label="Wallet addresses">${esc(c.wallets)}</textarea>` : ''}
     <p class="note">${I.info}<span>Owners read live from ApeChain · AoA contract <code>0xf32a…cae6</code> at preview time (one block for all 3,333).</span></p>`;
  else if (c.by === 'tokens') ctl = `<textarea class="inp cta" data-cpi="tokens" rows="3" placeholder="1-100, 628, 700–705" aria-label="Token ids">${esc(c.tokens)}</textarea>`;
  else ctl = `<p class="note">${I.info}<span>All 3,333 Alien on Ape tokens. 1/1s are always skipped.</span></p>`;
  const and = c.by === 'trait' ? '' : c.andOn ? `<div class="andf"><div class="lbl">AND TRAIT</div><div class="crow2">${selBox('andSlot', c.andSlot, CSLOTS, 'Filter slot')}${selBox('andValue', c.andValue, cvals(c.andSlot), 'Filter value')}</div><button class="ib sm" data-a="cand" aria-label="Remove trait filter">${I.x}</button></div>`
    : `<button class="btn ghost addf" data-a="cand">+ ADD TRAIT FILTER</button>`;
  const actl = c.op === 'original' ? `<p class="note warnn">${I.reset}<span>Each token goes back to its minted MML from <code>admin-backups/originals/</code>. Tokens with no saved original are skipped.</span></p>`
    : c.op === 'swap' ? `${selBox('aslot', c.aslot, CSLOTS, 'Slot')}<div class="swap">${selBox('from', c.from, cvals(c.aslot), 'From')}<span class="arr">→</span>${selBox('to', c.to, cvals(c.aslot), 'To')}</div><p class="note">${I.info}<span>Only tokens wearing <b>${esc(valLabel(c.aslot, c.from))}</b> change.</span></p>`
    : `<div class="crow2">${selBox('aslot', c.aslot, CSLOTS, 'Slot')}${selBox('avalue', c.avalue, cvals(c.aslot), 'Value')}</div>`;
  const ix = S.cprev && S.cprev.indexAt;
  return `<section class="ccard"><div class="chd"><span class="cn">1</span><span class="lbl">Select by</span></div>
     ${selBox('by', c.by, [['trait', 'Trait'], ['tier', 'Holder tier'], ['tokens', 'Token list'], ['all', 'All']], 'Select by')}
     <div class="cctl">${ctl}${and}</div></section>
   <section class="ccard"><div class="chd"><span class="cn">2</span><span class="lbl">Action</span></div>
     ${selBox('op', c.op, [['set', 'Set a trait'], ['swap', 'Swap trait A → B'], ['original', 'Reset to original']], 'Action')}<div class="cctl">${actl}</div></section>
   <div class="snapl"><span>${ix ? `Trait data · live MML snapshot ${esc(ptTime(ix))}` : 'Trait data · live MML snapshot (cached 10 min)'}</span><label class="fr"><input type="checkbox" data-cpc="fresh" ${S.cpFresh ? 'checked' : ''}> refresh</label></div>
   ${errBox()}<button class="btn pri big w100" data-a="cprev" ${S.busy ? 'disabled' : ''}>${S.busy ? `${sz(I.spin, 22)} READING 3,333 MMLs…` : `${I.search} PREVIEW`}</button>`;
}
const chTxt = (ch) => ch.map(([s, a, b]) => `${s}: ${lbl(s, a)} → ${lbl(s, b)}`).join(' · ');
const SKIPN = { oneofone: 'Locked 1/1s', custom: 'Custom bodies (Unknown loaded)', noOriginal: 'No saved original', already: 'Already in that state', notEditable: 'Not in the editable format', notWearing: 'Not wearing that trait', changedSince: 'Changed since the campaign' };
function cpPreview() {
  const p = S.cprev, red = p.action.op === 'original' || p.action.op === 'undo', all = S.cpAll ? p.rows : p.rows.slice(0, 40);
  const sk = Object.entries(SKIPN).map(([k, l]) => { const v = p.skipped[k], n = Array.isArray(v) ? v.length : v || 0; if (!n) return '';
    return `<div class="skr"><div class="skh"><b>${n}</b><span>${l}</span></div>${Array.isArray(v) ? `<div class="ids">${v.slice(0, 60).map((id) => `#${id}`).join(' ')}${v.length > 60 ? ` +${v.length - 60}` : ''}</div>` : k === 'oneofone' ? '<div class="ids mut">ids not shown</div>' : ''}</div>`; }).join('');
  const s = S.csample, sm = p.samples || [];
  return `<section class="ccard sum ${red ? 'redc' : ''}"><div class="big">${p.count.toLocaleString()}</div><div><div class="h2">TOKEN${p.count === 1 ? '' : 'S'} WILL CHANGE</div><div class="lbl">of ${p.selected.toLocaleString()} selected · LIVE Mml/</div></div></section>
   <dl class="kv ckv"><dt>Action</dt><dd><b>${esc(p.action.op === 'original' ? 'Reset to original' : p.action.op === 'undo' ? 'Undo campaign ' + p.action.of : p.action.op === 'swap' ? `Swap ${p.action.slot}: ${lbl(p.action.slot, p.action.from)} → ${lbl(p.action.slot, p.action.to)}` : `Set ${p.action.slot} → ${lbl(p.action.slot, p.action.value)}`)}</b></dd>
     <dt>Selection</dt><dd>${esc(p.selText.replace(/ · ApeChain block.*$/, ''))}</dd>
     ${p.snap ? `<dt>Holders</dt><dd>ApeChain block <b>${p.snap.block.toLocaleString()}</b> · ${esc(ptTime(p.snap.blockTime))}${p.snap.cached ? ' · cached' : ''}</dd>` : ''}
     ${p.tierSummary ? `<dt>Tiers</dt><dd>${['whale', 'mid', 'single'].map((t) => `${t[0].toUpperCase() + t.slice(1)} ${p.tierSummary[t].wallets} wallets / ${p.tierSummary[t].tokens}`).join(' · ')}</dd>` : ''}
     <dt>Trait data</dt><dd>${esc(ptTime(p.indexAt))} · ETags rechecked at write</dd></dl>
   ${blockedNote(p)}
   ${sm.length ? `<div class="lbl" style="margin:14px 0 6px">3D samples · after</div><div class="samples">${sm.map((x) => `<button class="tchip ${s && s.id === x.id ? 'on' : ''}" data-csm="${x.id}">#${x.id}</button>`).join('')}</div><div class="view cview" id="cview"></div>` : ''}
   <div class="lbl" style="margin:14px 0 6px">Changes · ${p.count.toLocaleString()}</div>
   <div class="clist">${all.map((r) => `<div class="cl"><b>#${r.id}</b><span>${esc(chTxt(r.ch)) || (p.action.op === 'original' ? 'back to original' : 'restore backup')}</span></div>`).join('')}
     ${p.rows.length > all.length ? `<button class="btn ghost w100" data-a="callrows">SHOW ALL ${p.rows.length.toLocaleString()}</button>` : ''}</div>
   ${sk ? `<div class="lbl" style="margin:14px 0 6px">Skipped</div><div class="skip">${sk}</div>` : ''}
   <ul class="checks"><li>${I.check}<span>ONE wallet signature over the summary + SHA-256 of the exact change list</span></li>
    <li>${I.check}<span>Per token: backup first → <code>admin-backups/Mml/&lt;id&gt;/</code>, then If-Match write; changed-since-preview = skipped</span></li>
    <li>${I.check}<span>Runs in chunks of 50 · resume-safe · record <code>admin-backups/campaigns/${esc(p.cid)}.json</code></span></li>
    <li class="off">${I.info}<span>Marketplace metadata sync: <b>OFF</b></span></li></ul>`;
}
function cpRun() {
  const r = S.crun, pct = r.chunks ? Math.round((100 * r.chunksDone) / r.chunks) : 0, c = r.counts || {};
  if (!r.done) return `<section class="ccard run"><div class="h2">${r.paused ? 'PAUSED' : 'RUNNING'} · ${esc(r.cid)}</div><div class="bar"><i style="width:${pct}%"></i></div>
    <div class="lbl">${r.chunksDone} / ${r.chunks} chunks · ${pct}% · ${r.total.toLocaleString()} tokens</div>
    <div class="cnts"><span><b>${(c.written || 0) + (c.already || 0)}</b> written</span><span><b>${c.changed || 0}</b> changed · skipped</span><span><b>${c.error || 0}</b> errors</span></div>
    <p class="note">${I.info}<span>If this page closes, reopen <b>CAMPAIGNS</b> and tap <b>RESUME</b>. Finished chunks are never written twice.</span></p>
    ${errBox()}${r.paused ? `<button class="btn pri big w100" data-a="cresume">RESUME</button>` : ''}</section>`;
  return `<section class="ccard done"><div class="ok">${I.check}</div><h2 class="h1">${r.action && r.action.op === 'undo' ? 'CAMPAIGN UNDONE' : 'CAMPAIGN DONE'}</h2><div class="lbl">${esc(r.cid)} · LIVE</div>
    <dl class="kv"><dt>Written</dt><dd><b style="color:var(--accHi)">${((c.written || 0) + (c.already || 0)).toLocaleString()}</b> of ${r.total.toLocaleString()}</dd>
     <dt>Skipped</dt><dd>${c.changed || 0} changed since preview${r.changed && r.changed.length ? ` (${r.changed.slice(0, 30).map((x) => '#' + x).join(' ')})` : ''}${c.oneofone ? ` · ${c.oneofone} 1/1` : ''}${c.error ? ` · ${c.error} errors` : ''}</dd>
     <dt>Record</dt><dd><code>admin-backups/campaigns/${esc(r.cid)}.json</code></dd><dt>Otherside</dt><dd>Picks changes up on the next avatar load.</dd></dl>
    ${errBox()}${r.action && r.action.op !== 'undo' ? `<button class="btn red big undo w100" data-a="cundo" ${S.busy ? 'disabled' : ''}>${sz(I.undo, 28)} UNDO CAMPAIGN</button>` : ''}
    <button class="btn ghost w100" style="margin-top:8px" data-a="cnew">NEW CAMPAIGN</button></section>`;
}
function campaignView() {
  const resume = !S.crun && !S.cprev && S.cpResume;
  const body = S.crun ? cpRun() : S.cprev ? cpPreview() : (resume ? `<div class="resume">${I.warn}<span>Campaign <b>${esc(S.cpResume.cid)}</b> stopped at ${S.cpResume.chunksDone}/${S.cpResume.chunks} chunks.</span><button class="btn pri" data-a="cresume">RESUME</button></div>` : '') + cpForm();
  const bar = S.cprev && !S.crun ? `<div class="savebar"><button class="btn ghost" data-a="cback">BACK</button><button class="btn ${S.cprev.action.op === 'original' || S.cprev.action.op === 'undo' ? 'red' : 'pri'} big" style="flex:1" data-a="csign" ${S.cprev.nonce && !S.busy ? '' : 'disabled'}>${I.wallet} ${S.busy ? 'CHECK YOUR WALLET…' : S.cprev.count ? `SIGN & RUN · ${S.cprev.count.toLocaleString()}` : 'NOTHING TO CHANGE'}</button></div>` : '';
  return `<div class="scr camp"><div class="tokbar"><button class="ib" data-a="pick" aria-label="Back">${I.back}</button><div class="ti"><div class="lbl">Alien on Ape · bulk edit</div><div class="h2">CAMPAIGNS</div></div><span class="tag live">LIVE</span></div>
   <div class="scroll"><div class="cwrap">${body}</div></div>${bar}</div>`;
}
async function cpPreviewGo(body) {
  S.busy = true; S.err = null; render();
  try { S.cprev = await api('campaign', body || { step: 'preview', sel: cpSel(), action: cpAction(), fresh: !!S.cpFresh }); S.cpAll = false; S.csample = (S.cprev.samples || [])[0] || null; S.cpFresh = false; }
  catch (e) { S.err = e.message; }
  S.busy = false; render(); const sc = $('.camp .scroll'); if (sc) sc.scrollTop = 0;
}
async function cpLoop(cid) {
  S.crun.paused = false; S.err = null; render();
  try {
    while (!S.crun.done) {
      const r = await api('campaign', { step: 'run', cid }); S.crun = { ...S.crun, ...r };
      localStorage.setItem('aoa_campaign', JSON.stringify({ cid, chunksDone: r.chunksDone, chunks: r.chunks, done: r.done })); render();
    }
    localStorage.removeItem('aoa_campaign'); S.cpResume = null;
  } catch (e) { S.crun.paused = true; S.err = e.message; }
  render();
}
async function cpSign() {
  const p = S.cprev; if (!p || !p.message) return; S.busy = true; S.err = null; render();
  try {
    const signature = await sign(p.message), st = await api('campaign', { step: 'start', nonce: p.nonce, signature });
    S.busy = false; S.crun = { cid: st.cid, total: st.total, chunks: st.chunks, chunksDone: 0, counts: {}, action: p.action, done: false };
    localStorage.setItem('aoa_campaign', JSON.stringify({ cid: st.cid, chunksDone: 0, chunks: st.chunks, done: false })); S.wallet = null; S.tiles = {};
    return cpLoop(st.cid);
  } catch (e) { fail(e); }
}
async function cpResumeGo() {
  const cid = S.crun ? S.crun.cid : S.cpResume && S.cpResume.cid; if (!cid) return;
  try { const st = await api('campaign', { step: 'status', cid }); S.crun = { ...st, paused: false }; S.cprev = null; return cpLoop(cid); } catch (e) { S.err = e.message; render(); }
}
function openCampaigns() {
  S.screen = 'campaign'; S.err = null; S.modal = null; S.play = false; if (!S.cp) S.cp = cpDefaults(); S.cprev = null; S.crun = null; lastUrls = '';
  try { const r = JSON.parse(localStorage.getItem('aoa_campaign') || 'null'); S.cpResume = r && !r.done && /^[a-f0-9]{8}$/.test(r.cid) ? r : null; } catch { S.cpResume = null; }
  history.replaceState(null, '', '#campaigns'); render();
}
document.addEventListener('change', (e) => {
  const el = e.target; if (!S.cp) return;
  if (el.dataset.cp) {
    const k = el.dataset.cp; S.cp[k] = el.value;
    const first = (slot) => (COLS.aoa.traits[slot][0].name ?? '');
    if (k === 'slot') S.cp.value = first(el.value); if (k === 'andSlot') S.cp.andValue = first(el.value);
    if (k === 'aslot') { const v = cvals(el.value); S.cp.avalue = v[0][0]; S.cp.from = v[0][0]; S.cp.to = (v[1] || v[0])[0]; }
    render();
  } else if (el.dataset.cpc === 'fresh') S.cpFresh = el.checked;
});
document.addEventListener('input', (e) => { const el = e.target; if (S.cp && el.dataset.cpi) S.cp[el.dataset.cpi] = el.value; });
// ---------- render + viewer ----------
const cv = document.createElement('canvas'); let V = null, PG = null, lastUrls = '', lastBefore = '';
function render() {
  const body = S.screen === 'boot' ? '<main class="login"><span class="lbl">LOADING…</span></main>' : S.screen === 'login' ? login() : S.screen === 'pick' ? pick() : S.screen === 'history' ? historyView() : S.screen === 'campaign' ? campaignView() : editor();
  $('#app').innerHTML = top() + body + (S.modal ? modal() : '');
  for (const im of document.querySelectorAll('img[data-img]')) { im.addEventListener('error', () => im.remove(), { once: true }); im.loading = 'lazy'; im.src = im.dataset.img; }
  const ch = $('#cview');
  if (ch && S.csample) { ch.prepend(cv); if (!V) { V = new Viewer(cv); PG = new Playground(V); if (location.hostname === '127.0.0.1') window.__aoa = { V, PG }; } const z = S.csample.after, u = [glbUrl('aoa', z.skin), ...['chains', 'eyes', 'headwear', 'tattoochest', 'tattooface', 'tattoofullface', 'tattoobody', 'coat'].filter((k) => z[k]).map((k) => glbUrl('aoa', z[k], k))].join(','); if (u !== lastUrls) { lastUrls = u; V.set(u.split(',')).catch((e2) => console.warn(e2)); } }
  const host = $('#view');
  if (host && S.tok) { host.prepend(cv); if (!V) { V = new Viewer(cv); PG = new Playground(V); if (location.hostname === '127.0.0.1') window.__aoa = { V, PG }; } syncViewer().catch((e) => { console.warn(e); }); }
  wireJoy(); const tm = $('.tm'); if (tm) tm.textContent = '15:00';
  const on = $('.panel .card.on'); if (on) { const sc = on.closest('.tgrid'), sv = on.closest('.scroll'); if (sc && sc.scrollWidth > sc.clientWidth) sc.scrollLeft = Math.max(0, on.offsetLeft - (sc.clientWidth - on.offsetWidth) / 2); else if (sv) { const r = on.getBoundingClientRect(), q = sv.getBoundingClientRect(); if (r.top < q.top || r.bottom > q.bottom) sv.scrollTop += r.top < q.top ? r.top - q.top : r.bottom - q.bottom; } } // never scrollIntoView: it can scroll the clipped page sideways
  if (S.screen === 'pick' && S.col === 'aoa') { if (S.pickTab === 'mine' && !S.wallet && !S.walletErr && !S.walletBusy) loadWallet(); else if (S.pickTab === 'all') loadTiles(); }
}
function urlsFor(slots, base) {
  if (!slots) return [];
  if (S.col === 'aoa' && !base && S.unkPick) return [glbUrl('unk', S.unkPick)];
  if (S.col === 'aoa' && String(slots.skin || '').startsWith('@unk/')) return [glbUrl('unk', slots.skin.slice(5))];
  const c = col(), u = [glbUrl(S.col, slots[c.slots[0][0]])];
  for (const [s] of c.slots.slice(1)) if (slots[s]) u.push(glbUrl(S.col, slots[s], s));
  if (S.col === 'aoa' && slots.tattoofullface) u.push(glbUrl('aoa', slots.tattoofullface, 'tattoofullface'));
  for (const x of S.tok.extra || []) u.push(glbUrl(S.col, x));
  return u;
}
async function syncViewer() {
  const t = S.tok, urls = urlsFor(S.draft || t.slots), pu = urls.join(','), wantPlay = S.play;
  if (PG.on && (!wantPlay || pu !== lastUrls)) await PG.enable(false);
  if (pu !== lastUrls) { lastUrls = pu; await V.set(urls); }
  if (wantPlay && !PG.on) await PG.enable(true);
  const cmp = S.cmp && !wantPlay; if (cmp) { const b = urlsFor(t.slots, true).join(','); if (b !== lastBefore) { lastBefore = b; await V.set(urlsFor(t.slots, true), 'before'); } }
  if (V.compare !== cmp) V.setCompare(cmp);
  document.title = 'AoA Studio · Avatar Editor';
}
function wireJoy() { if (PG) wirePlayControls(PG); }
let toastT;
function toast(m) { let el = $('.toast'); if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.append(el); } el.textContent = m; clearTimeout(toastT); toastT = setTimeout(() => el.remove(), 2600); }
const fail = (e) => { S.busy = false; S.err = e && e.code === 4001 ? 'Signature cancelled in the wallet. Nothing was written.' : (e && e.message) || String(e); render(); };

// ---------- actions ----------
async function openToken(id) {
  S.err = null; S.screen = 'editor'; S.tok = null; S.draft = null; S.unkPick = null; S.cmp = false; S.play = false; S.modal = null; S.hist = null; lastUrls = ''; lastBefore = '';
  history.replaceState(null, '', `#${S.col}/${encodeURIComponent(id)}`); render();
  try {
    const t = await api(`token?c=${S.col}&id=${encodeURIComponent(id)}`);
    S.tok = t; S.draft = t.slots ? { ...t.slots } : null; S.slot = col().slots[0][0];
    if (S.col === 'aoa' && t.slots && t.slots.skin && !col().traits.skin.find((x) => x.name === t.slots.skin)) S.slot = 'eyes';
    if (S.col === 'aoa' && (t.unknown || S.wantUnk)) S.slot = t.unknown && isMini(t.unknown) ? 'mini' : 'unknown'; S.wantUnk = false;
  } catch (e) { S.err = e.message; S.screen = 'pick'; }
  render();
}
async function loadUnk() { S.unkIds = null; render(); try { S.unkIds = (await api('list?c=unk')).ids; } catch (e) { S.unkIds = []; S.err = e.message; } render(); }
async function doLogin() {
  S.busy = true; S.err = null; render();
  try {
    const found = await detectInjected(); // re-ask extensions (EIP-6963) right before connecting
    const a = found ? await account() : await mmConnect(); // no injected wallet: MetaMask SDK opens the MetaMask app directly
    const n = await api('nonce', { address: a });
    const sig = await personalSign(hex(n.message), a);
    const r = await api('login', { nonce: n.nonce, signature: sig });
    S.sess = await api('session'); S.busy = false; S.screen = 'pick'; touch(); route();
  } catch (e) { fail(e); }
}
async function prepare(body) {
  S.busy = true; S.err = null; render();
  try { S.prep = await api('prepare', body); S.modal = 'review'; S.busy = false; render(); } catch (e) { fail(e); }
}
async function openReset() {
  S.modal = 'reset'; S.prep = null; S.err = null; S.busy = true; S.rstLoad = true; render();
  try { S.prep = await api('prepare', { op: 'original', c: S.col, id: S.tok.id }); } catch (e) { S.err = e.message; }
  S.busy = false; S.rstLoad = false; if (S.modal === 'reset') render();
}
async function signAndCommit() {
  const p = S.prep; if (!p || !p.message) return; S.busy = true; S.err = null; render();
  try {
    const signature = await sign(p.message);
    const r = await api('commit', { nonce: p.nonce, signature });
    S.result = r; S.busy = false; S.modal = 'success'; S.unkPick = null; if (S.col === 'aoa') { delete S.tiles[S.tok.id]; S.wallet = null; }
    const t = await api(`token?c=${S.col}&id=${encodeURIComponent(S.tok.id)}`); S.tok = t; S.draft = t.slots ? { ...t.slots } : null; lastUrls = '';
    if (S.col === 'aoa') S.slot = t.unknown ? (isMini(t.unknown) ? 'mini' : 'unknown') : isAltSlot(S.slot) && r.op !== 'unknown' ? 'skin' : S.slot;
    render();
  } catch (e) { fail(e); }
}
async function unlock(scope) {
  S.busy = true; S.err = null; render();
  try {
    const p = await api('prepare', { op: 'unlock', c: S.col, id: S.tok.id, ...(scope ? { scope } : {}) });
    const signature = await sign(p.message); await api('commit', { nonce: p.nonce, signature });
    S.tok = await api(`token?c=${S.col}&id=${encodeURIComponent(S.tok.id)}`); S.draft = { ...S.tok.slots }; S.busy = false; toast(scope ? '1/1 UNKNOWNS UNLOCKED · this token only · 15 min' : '1/1 UNLOCKED · this token only · 15 min'); render();
  } catch (e) { fail(e); }
}
async function openHistory() {
  S.modal = null; S.screen = 'history'; S.play = false; S.hist = null; S.err = null; render();
  try { S.hist = await api(`history?c=${S.col}&id=${encodeURIComponent(S.tok.id)}`); } catch (e) { S.err = e.message; S.hist = { items: [], prefix: '' }; } render();
}
document.addEventListener('submit', (e) => {
  const f = e.target.closest('form[data-f="goto"]'); if (!f) return; e.preventDefault();
  const v = String(new FormData(f).get('id') || '').trim().replace(/^#/, '');
  if (S.col === 'aoa' ? !/^\d{1,4}$/.test(v) || +v < 1 || +v > 3333 : !/^[a-z0-9_]{1,64}$/.test(v.toLowerCase())) { S.err = S.col === 'aoa' ? 'Enter a token number from 1 to 3333.' : 'Enter a test token id (letters, digits, _).'; render(); return; }
  openToken(S.col === 'aoa' ? String(+v) : v.toLowerCase());
});
document.addEventListener('click', (e) => {
  const ml = e.target.closest('a[data-a=mmlink]'); // real <a href=metamask://connect…> tap: the browser opens MetaMask itself; start the sign-in right after (not before: re-rendering would detach the link)
  if (ml) { if (S.busy) { e.preventDefault(); return; } markLinkTap(); setTimeout(doLogin, 0); return; }
  const b = e.target.closest('button'); if (!b || b.disabled || (b.type === 'submit' && b.form)) return; const a = b.dataset.a;
  if (b.dataset.col) { S.col = b.dataset.col; S.err = null; S.page = 0; history.replaceState(null, '', `#${S.col}`); if (S.col === 'unk') return loadUnk(); }
  else if (b.dataset.tok) return openToken(b.dataset.tok);
  else if (b.dataset.ptab) { S.pickTab = b.dataset.ptab; S.err = null; }
  else if (b.dataset.unk) { S.unkPick = S.unkPick === b.dataset.unk || S.tok.unknown === b.dataset.unk ? null : b.dataset.unk; S.err = null; }
  else if (b.dataset.slot) { const prevSlot = S.slot; S.slot = b.dataset.slot; if (!isAltSlot(S.slot) || S.slot !== prevSlot) S.unkPick = null; }
  else if (a === 'wallet') return loadWallet(true);
  else if (a === 'resetview') { if (V) V.resetView(); return; }
  else if (a === 'loadunk') return prepare({ op: 'unknown', c: 'aoa', id: S.tok.id, body: S.unkPick });
  else if (a === 'reset') return openReset();
  else if (a === 'restore') return prepare({ op: 'restore', c: 'aoa', id: S.tok.id });
  else if (a === 'unlockunk') return unlock('unk1of1');
  else if (b.dataset.trait) { const s = b.dataset.trait, v = b.dataset.v; if (s === 'tattooface' && S.col === 'aoa') facePick(v === '' ? null : v); else S.draft[s] = v === '' ? null : v; }
  else if (a === 'login') return doLogin();
  else if (a === 'cancellogin') { S.busy = false; S.err = null; document.querySelector('.wcbar')?.remove(); }
  else if (a === 'logout') { api('logout', {}).catch(() => {}); S.sess = null; S.screen = 'login'; S.tok = null; }
  else if (a === 'prev') S.page = Math.max(0, S.page - 1); else if (a === 'next') S.page = Math.min(Math.floor(3332 / PAGE), S.page + 1);
  else if (a === 'pick') { S.screen = 'pick'; S.play = false; lastUrls = ''; S.err = null; history.replaceState(null, '', `#${S.col}`); if (S.col === 'unk' && !S.unkIds) return loadUnk(); }
  else if (a === 'cmp') S.cmp = !S.cmp; else if (a === 'play') S.play = !S.play; else if (a === 'jump') { return; }
  else if (a === 'review') return prepare({ op: 'save', c: S.col, id: S.tok.id, changes: Object.fromEntries(changes().map(([s, , n]) => [s, n])) });
  else if (a === 'close') { S.modal = null; S.err = null; S.rstLoad = false; }
  else if (a === 'sign') return signAndCommit();
  else if (a === 'undo') return prepare({ op: 'revert', c: S.col, id: S.tok.id, backupKey: S.result.backupKey });
  else if (a === 'hist') return openHistory();
  else if (a === 'back') { S.screen = 'editor'; S.err = null; }
  else if (a === 'revert') return prepare({ op: 'revert', c: S.col, id: S.tok.id, backupKey: b.dataset.k }).then(() => { if (S.prep) S.screen = 'editor'; render(); });
  else if (a === 'unlock') return unlock();
  else if (a === 'campaigns') return openCampaigns();
  else if (a === 'cprev') return cpPreviewGo();
  else if (a === 'cand') S.cp.andOn = !S.cp.andOn;
  else if (a === 'callrows') S.cpAll = true;
  else if (a === 'cback') { S.cprev = null; S.err = null; lastUrls = ''; }
  else if (a === 'csign') return cpSign();
  else if (a === 'cresume') return cpResumeGo();
  else if (a === 'cundo') { const cid = S.crun.cid; S.crun = null; return cpPreviewGo({ step: 'preview', action: { op: 'undo', of: cid } }); }
  else if (a === 'cnew') { S.crun = null; S.cprev = null; S.cpResume = null; lastUrls = ''; }
  else if (b.dataset.csm) { S.csample = (S.cprev.samples || []).find((x) => String(x.id) === b.dataset.csm) || null; }
  else return;
  render();
});
function route() {
  if (location.hash === '#campaigns') return openCampaigns();
  const m = /^#(aoa|unk)(?:\/([A-Za-z0-9_]{1,64}))?$/.exec(location.hash);
  if (m) S.col = m[1];
  if (m && m[2]) return openToken(m[2]);
  S.screen = 'pick'; render(); if (S.col === 'unk') loadUnk();
}
(async () => {
  try { const s = await api('session'); if (s.signedIn) { S.sess = s; touch(); return route(); } } catch {}
  S.screen = 'login'; render();
  if (isMobile()) detectInjected(600).then((f) => { if (!f) prewarmMm(); }).catch(() => {}); // phone, no injected wallet: get the MetaMask SDK ready before the tap
})();
window.addEventListener('hashchange', () => { if (S.sess && !S.busy && !(S.crun && !S.crun.done && !S.crun.paused) && !(S.tok && changes().length && !confirm('Discard unsaved changes?'))) route(); });
