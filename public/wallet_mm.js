// AoA Avatar Editor — MetaMask SDK (@metamask/sdk 0.34.0, vendored bundle in vendor/metamask-sdk/) for phones and browsers with NO injected wallet.
// Connects straight to the MetaMask mobile app through MetaMask's own relay (metamask-sdk.api.cx.metamask.io): no Reown project, no wallet picker.
// Used ONLY to read the address and for personal_sign (SIWE login + every save signature). Never used when an injected wallet exists (injected.js picks MetaMask there).
//
// Phone Chrome only lets a page open an app link (metamask://) inside a live tap (~5 s of user activation). The SDK used to set
// location.href itself AFTER downloading/initialising/connecting, so the tap was used up and Chrome silently dropped the link.
// Now: (1) the SDK is pre-loaded + initialised on page load, (2) every link the SDK wants to open goes through openLink(): it is opened
// at once while the tap is still live, and ALWAYS also shown as a big "OPEN METAMASK" button (a real tap opens it), (3) coming back to
// Chrome from the app re-checks the session so the sign-in finishes without a second tap on CONNECT.
const SDK_BUNDLE = '/vendor/metamask-sdk/metamask-sdk.bundle.js';
let sdk = null, provider = null, loading = null;
// Pre-made connect link (phones): the SDK connect request is started on page load and its metamask://connect?… link is captured instead of opened,
// so the CONNECT button can be a real <a href> - Android Chrome / iOS Safari always open an app link from a direct tap on a link.
let pending = null, pendingHref = null, capture = false, hrefListener = null, linkTapped = false;
export function onConnectLink(fn) { hrefListener = fn; }
export const connectLink = () => (pending && pendingHref ? pendingHref : null);
export const markLinkTap = () => { linkTapped = true; };
const ua = () => navigator.userAgent || '';
// Android with or without the "Mobile" token, AND Chrome's "desktop site" mode (default on big unfolded foldables/tablets), which sends a
// Linux desktop UA with no "Android" at all - spotted by touch + coarse pointer (or UA-CH platform). Desktop Linux/ChromeOS mice don't match.
const coarse = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
export const isAndroid = () => /Android/i.test(ua()) || (() => { try { return navigator.userAgentData && navigator.userAgentData.platform === 'Android'; } catch { return false; } })()
  || (/Linux|X11/i.test(ua()) && !/CrOS/i.test(ua()) && navigator.maxTouchPoints > 0 && (coarse() || window.innerWidth <= 1024));
export const isIOS = () => /iPhone|iPad|iPod/i.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isMobile = () => isAndroid() || isIOS();
// Phone browser in "desktop site" mode (desktop UA on a touch phone/foldable): the MetaMask SDK reads the UA, thinks it is a computer and waits on a
// QR-code flow instead of opening the app, so there CONNECT opens this editor inside the MetaMask app's browser instead (injected wallet, one tap).
export const desktopSiteMode = () => isMobile() && !/Android|iPhone|iPad|iPod/i.test(ua());
export const metaMaskBrowserUrl = () => 'https://metamask.app.link/dapp/' + location.host + location.pathname.replace(/\/+$/, '');
const metaMaskOpenUrl = () => (isAndroid() ? 'metamask://' : 'https://metamask.app.link');

// ---- opening the app: inside a live tap, plus a visible tap button ----
const tapLive = () => { try { return navigator.userActivation ? navigator.userActivation.isActive : true; } catch { return true; } };
const isAppLink = (h) => /^(metamask:|https:\/\/metamask\.app\.link\/)/i.test(String(h || ''));
let bar = null, barStep = 1;
function removeBar() { if (bar) { bar.remove(); bar = null; } }
function showBar(href, step) {
  if (!isMobile()) return;
  const text = step === 2 ? 'Step 2 of 2 · Open MetaMask and approve the signature, then come back here.' : 'Step 1 of 2 · Open MetaMask and approve the connection, then come back here.';
  if (!bar) { bar = document.createElement('div'); bar.className = 'wcbar'; bar.setAttribute('role', 'status'); document.body.append(bar); }
  bar.innerHTML = '<span></span><div class="wcbtns"><a class="btn pri" rel="noopener"></a><a class="btn ghost" rel="noopener"></a></div>';
  bar.firstChild.textContent = text; const a = bar.querySelector('.btn.pri'); a.href = href; a.textContent = 'OPEN METAMASK';
  const b = bar.querySelector('.btn.ghost'); b.href = metaMaskBrowserUrl(); b.textContent = 'OPEN EDITOR IN METAMASK';
}
export function openLink(href) {
  const h = String(href || '');
  if (!isAppLink(h)) return;
  if (capture) { capture = false; pendingHref = h; try { hrefListener && hrefListener(); } catch { /* ignore */ } return; }
  showBar(h, barStep);
  if (tapLive()) { try { location.href = h; } catch { /* the OPEN METAMASK button is the fallback */ } }
}

export async function loadSdk() {
  if (provider) return provider;
  loading ||= import(SDK_BUNDLE).then(async (m) => {
    const SDK = m.default && (m.default.MetaMaskSDK || m.default.default || m.default);
    sdk = new SDK({
      dappMetadata: { name: 'AoA Avatar Editor', url: location.origin, iconUrl: location.origin + '/brand/ufo.svg' },
      injectProvider: false, shouldShimWeb3: false, extensionOnly: false,
      checkInstallationImmediately: false, checkInstallationOnAllCalls: false,
      enableAnalytics: false, useDeeplink: true, headless: false,
      openDeeplink: (href) => openLink(href),
    });
    if (sdk.init) await sdk.init();
    provider = sdk.getProvider();
    return provider;
  }).catch((e) => { loading = null; throw e; });
  return loading;
}
// Phone page load: have the SDK ready so the first tap on CONNECT reaches metamask:// in the same tap.
export function prewarm() {
  if (!isMobile()) return;
  if (desktopSiteMode()) return;
  loadSdk().then(async () => { if ((await accounts())[0]) return; startPending(); }).catch(() => {});
}
function startPending() {
  if (pending) return;
  capture = true; pendingHref = null;
  const p = pending = sdk.connect().then((x) => (x && x[0]) || null);
  p.catch(() => { if (pending === p) { pending = null; pendingHref = null; capture = false; try { hrefListener && hrefListener(); } catch { /* ignore */ } } });
}

// eth_accounts through the SDK can wait forever while a connect request is open, so it is capped (an unanswered check = no account yet)
const accounts = async (ms = 1200) => { try { const a = await Promise.race([provider.request({ method: 'eth_accounts' }), new Promise((r) => setTimeout(() => r([]), ms))]); return Array.isArray(a) ? a : []; } catch { return []; } };
const cached = () => { try { return (provider && (provider.selectedAddress || (provider.getSelectedAddress && provider.getSelectedAddress()))) || null; } catch { return null; } };

// Connect: on a phone this opens the MetaMask app (metamask://connect?...) to approve; resolves with the account.
// If Chrome was in the background while the app answered (socket asleep), the cached session is read when the page is visible again.
export async function mmConnect() {
  barStep = 1;
  // never leave the phone on "CHECK YOUR WALLET…" with nothing to tap: if the SDK has no link within 1.5 s, show the bar anyway
  const wd = setTimeout(() => { if (!bar) showBar(pendingHref || metaMaskOpenUrl(), 1); }, 1500);
  try { await loadSdk(); } catch (e) { clearTimeout(wd); removeBar(); throw e; }
  const have = pending ? cached() ? [cached()] : [] : await accounts();
  if (have[0]) { clearTimeout(wd); removeBar(); return have[0]; }
  let stop = () => {};
  const back = new Promise((res) => {
    const tick = () => { const a = cached(); if (a) res(a); };
    const iv = setInterval(tick, 700);
    const vis = () => { if (document.visibilityState === 'visible') setTimeout(tick, 300); };
    document.addEventListener('visibilitychange', vis);
    stop = () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  });
  const tapped = linkTapped; linkTapped = false;
  try {
    let conn;
    if (pending) { // connect request made on page load
      conn = pending; capture = false; // link not captured yet: when it arrives openLink() opens it inside this tap + shows OPEN METAMASK
      if (pendingHref) { showBar(pendingHref, 1); if (!tapped && tapLive()) { try { location.href = pendingHref; } catch { /* button fallback */ } } } // tapped: the <a href> already opened MetaMask
    } else conn = sdk.connect().then((x) => (x && x[0]) || null);
    const a = await Promise.race([conn, back]);
    if (!a) throw new Error('MetaMask returned no account');
    return a;
  } finally { clearTimeout(wd); stop(); removeBar(); }
}

// Account of the active SDK session (restored after a reload) or a fresh connect.
export async function mmAccount() {
  await loadSdk();
  for (let i = 0; i < 8; i++) { const a = await accounts(); if (a[0]) return a[0]; await new Promise((r) => setTimeout(r, 250)); }
  return mmConnect();
}

// personal_sign through the SAME MetaMask SDK provider. hexMsg = 0x-hex of the UTF-8 message.
export async function mmSign(hexMsg, address) {
  const p = await loadSdk();
  barStep = 2;
  if (isMobile()) showBar(metaMaskOpenUrl(), 2); // visible at once; the SDK swaps in its own request link when it has one
  try { return await p.request({ method: 'personal_sign', params: [hexMsg, address] }); }
  finally { removeBar(); barStep = 1; }
}
