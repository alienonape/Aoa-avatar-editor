// READ-ONLY holder snapshot for campaign selection by holder tier / pasted wallets (used by lib/campaign.js preview only).
// Ownership is read live from ApeChain (chain 33139) for the Alien on Ape contract 0xf32af230…cae6 (NEVER the old 0x8A72a656… contract):
// ownerOf(1..3333) batched through Multicall3, all pinned to ONE block so the snapshot is consistent. Cached 2 min.
import { createPublicClient, http, parseAbi, getAddress } from 'viem';
import { CHAIN_ID } from './config.js';
import { HttpError } from './http.js';
import { AOA_CONTRACT } from './chain.js';
import * as store from './store.js';
const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11', SUPPLY = 3333, BATCH = 500;
const ABI = parseAbi(['function ownerOf(uint256) view returns (address)']);
export const HOLDERS_TTL_S = 120;
export const DEFAULT_TIERS = { whale: 10, mid: 3 }; // Whale >= 10 tokens, Mid 3..9, Single 1..2 (editable)
let client = null;
const rpc = () => (client ||= createPublicClient({ transport: http(process.env.AOA_RPC_URL || 'https://rpc.apechain.com', { timeout: 15000, retryCount: 1 }) }));
if (AOA_CONTRACT.toLowerCase() !== '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6') throw new Error('wrong AoA contract');

// -> { chainId, contract, block, blockTime, at, owners: { [tokenId]: address }, missing: [ids whose ownerOf reverted] }
export async function holderSnapshot({ client: c = null, fresh = false } = {}) {
  const k = `holders:${CHAIN_ID}:${AOA_CONTRACT}`;
  if (!fresh && !c) { const hit = await store.get(k); if (hit) return { ...hit, cached: true }; }
  const cl = c || rpc();
  try {
    const block = await cl.getBlock({ blockTag: 'latest' }), bn = block.number;
    const owners = {}, missing = [];
    for (let i = 1; i <= SUPPLY; i += BATCH) {
      const ids = Array.from({ length: Math.min(BATCH, SUPPLY - i + 1) }, (_, j) => i + j);
      const r = await cl.multicall({ multicallAddress: MULTICALL3, allowFailure: true, blockNumber: bn,
        contracts: ids.map((id) => ({ address: AOA_CONTRACT, abi: ABI, functionName: 'ownerOf', args: [BigInt(id)] })) });
      r.forEach((x, j) => { if (x.status === 'success') owners[ids[j]] = getAddress(x.result); else missing.push(ids[j]); });
    }
    const out = { chainId: CHAIN_ID, contract: AOA_CONTRACT, block: Number(bn), blockTime: new Date(Number(block.timestamp) * 1000).toISOString(), at: new Date().toISOString(), owners, missing };
    if (!c) await store.put(k, out, HOLDERS_TTL_S);
    return { ...out, cached: false };
  } catch (e) { if (e.status) throw e; console.error('[editor] holders rpc', e && (e.shortMessage || e.message)); throw new HttpError(502, 'ApeChain RPC read failed. Try again.'); }
}
export function normTiers(t = {}) {
  const whale = Math.trunc(+t.whale || DEFAULT_TIERS.whale), mid = Math.trunc(+t.mid || DEFAULT_TIERS.mid);
  if (!(mid >= 2 && whale > mid && whale <= 3333)) throw new HttpError(400, 'Tier thresholds must satisfy 2 <= Mid < Whale');
  return { whale, mid };
}
export const tierOf = (count, t) => (count >= t.whale ? 'whale' : count >= t.mid ? 'mid' : 'single');
// Wallet -> token ids, plus per-tier summary.
export function holdersByWallet(snap, tiers) {
  const t = normTiers(tiers), w = new Map();
  for (const [id, a] of Object.entries(snap.owners)) { if (!w.has(a)) w.set(a, []); w.get(a).push(+id); }
  const summary = { whale: { wallets: 0, tokens: 0 }, mid: { wallets: 0, tokens: 0 }, single: { wallets: 0, tokens: 0 } };
  for (const ids of w.values()) { const s = summary[tierOf(ids.length, t)]; s.wallets++; s.tokens += ids.length; }
  return { tiers: t, wallets: w, summary };
}
export function parseWalletList(text) {
  const found = String(text || '').match(/0x[0-9a-fA-F]{40}/g) || [];
  if (found.length > 500) throw new HttpError(400, 'Paste at most 500 wallets');
  return [...new Set(found.map((a) => getAddress(a.toLowerCase())))];
}
// "1-100, 628, 700–705" -> sorted unique ids in 1..3333 (ranges allowed; at most 3333 ids)
export function parseTokenList(text) {
  const out = new Set();
  for (const m of String(text || '').matchAll(/(\d+)\s*(?:[-–—]|\.\.)\s*(\d+)|(\d+)/g)) {
    if (m[3]) { const n = +m[3]; if (n >= 1 && n <= SUPPLY) out.add(n); continue; }
    const a = +m[1], b = +m[2];
    // a range must be exact: a typo like "6281-12" (two lists glued together) must not silently select thousands of tokens
    if (a < 1 || b > SUPPLY || a > b) throw new HttpError(400, `bad range "${m[0]}" (use low-high within 1-${SUPPLY})`);
    for (let n = a; n <= b; n++) out.add(n);
  }
  return [...out].sort((a, b) => a - b);
}
// sel: { by: 'all' | 'trait' | 'tier' | 'wallets' | 'tokens', slot, value, tier, tiers, wallets, tokens, and: { slot, value } }
// slotsOf(id) -> { skin, eyes, ... } (trait filter source, injected). Trait filters combine (AND) with any holder selection.
export function selectTokens(sel, { snap, slotsOf }) {
  let ids;
  const all = () => Array.from({ length: SUPPLY }, (_, i) => i + 1);
  if (sel.by === 'all' || sel.by === 'trait') ids = all();
  else if (sel.by === 'tokens') ids = parseTokenList(sel.tokens);
  else if (sel.by === 'tier' || sel.by === 'wallets') {
    if (!snap) throw new HttpError(400, 'holder snapshot required');
    const { wallets, tiers } = holdersByWallet(snap, sel.tiers);
    const want = sel.by === 'wallets' ? new Set(parseWalletList(sel.wallets)) : null;
    if (sel.by === 'tier' && !['whale', 'mid', 'single'].includes(sel.tier)) throw new HttpError(400, 'bad tier');
    ids = [];
    for (const [a, list] of wallets) if (want ? want.has(a) : tierOf(list.length, tiers) === sel.tier) ids.push(...list);
    ids.sort((a, b) => a - b);
  } else throw new HttpError(400, 'bad selection');
  const traits = [sel.by === 'trait' ? { slot: sel.slot, value: sel.value } : null, sel.and && sel.and.slot ? sel.and : null].filter(Boolean);
  for (const f of traits) {
    if (!/^[a-z]{1,16}$/.test(String(f.slot))) throw new HttpError(400, 'bad trait slot');
    ids = ids.filter((id) => { const s = slotsOf(id); return s && (s[f.slot] ?? null) === (f.value === '' ? null : f.value); });
  }
  return ids;
}
