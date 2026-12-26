// Desktop / extension wallet discovery. Several wallets (MetaMask, Phantom, Rabby, Coinbase, Brave) can share one browser, and the
// single window.ethereum may then be any of them (or a wrapper). EIP-6963 lets every extension announce itself with a name + rdns, so MetaMask can be picked on purpose.
const announced = []; // [{ info:{uuid,name,rdns,icon}, provider }]
let onChange = null;
export function setInjectedListener(fn) { onChange = fn; }
if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', (e) => {
    const d = e && e.detail; if (!d || !d.provider || !d.info) return;
    if (!announced.some((a) => a.provider === d.provider || (a.info.uuid && a.info.uuid === d.info.uuid))) { announced.push({ info: d.info, provider: d.provider }); onChange?.(); }
  });
}
export function requestProviders() { try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch { /* ignore */ } }
if (typeof window !== 'undefined') { requestProviders(); window.addEventListener('load', requestProviders); }

const isMetaMaskInfo = (i) => !!i && (i.rdns === 'io.metamask' || i.rdns === 'io.metamask.flask' || /metamask/i.test(String(i.name || '')));
const isMetaMaskProvider = (p) => !!p && p.isMetaMask && !p.isBraveWallet && !p.isRabby && !p.isPhantom && !p.isCoinbaseWallet;
const list = () => { const e = window.ethereum; return e && Array.isArray(e.providers) ? e.providers.filter(Boolean) : []; };

// -> { provider, name } or null when nothing is injected
export function pickInjected() {
  const mm6963 = announced.find((a) => isMetaMaskInfo(a.info));
  if (mm6963) return { provider: mm6963.provider, name: 'MetaMask' };
  const mmList = list().find(isMetaMaskProvider);
  if (mmList) return { provider: mmList, name: 'MetaMask' };
  const e = window.ethereum;
  if (e && isMetaMaskProvider(e)) return { provider: e, name: 'MetaMask' };
  if (announced.length) return { provider: announced[0].provider, name: String(announced[0].info.name || 'Browser wallet') };
  if (e) return { provider: e, name: e.isCoinbaseWallet ? 'Coinbase Wallet' : e.isRabby ? 'Rabby' : e.isPhantom ? 'Phantom' : e.isBraveWallet ? 'Brave Wallet' : 'Browser wallet' };
  return null;
}

// Used right before connecting: ask extensions to announce again, give late announcers a moment, then pick.
export async function detectInjected(waitMs = 200) {
  requestProviders();
  if (!pickInjected() || !announced.length) await new Promise((r) => setTimeout(r, waitMs));
  return pickInjected();
}
