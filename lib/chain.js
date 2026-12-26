// READ-ONLY ApeChain reads (public RPC, no keys): which Alien on Ape tokens a wallet holds.
// The AoA contract implements ERC721Enumerable (supportsInterface 0x780e9d63 = true, checked 2026-10-29),
// so we use balanceOf + tokenOfOwnerByIndex, batched through Multicall3. Cached server-side for 2 min.
import { createPublicClient, http, parseAbi, getAddress } from 'viem';
import { CHAIN_ID } from './config.js';
import { HttpError } from './http.js';
import * as store from './store.js';
export const AOA_CONTRACT = '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6';
const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11';
const ABI = parseAbi(['function balanceOf(address) view returns (uint256)', 'function tokenOfOwnerByIndex(address,uint256) view returns (uint256)']);
let client = null;
const rpc = () => (client ||= createPublicClient({ transport: http(process.env.AOA_RPC_URL || 'https://rpc.apechain.com', { timeout: 8000, retryCount: 1 }) }));
export const WALLET_TTL_S = 120;
export async function walletTokens(address) {
  const a = getAddress(address), k = `wallet:${CHAIN_ID}:${a}`;
  const hit = await store.get(k); if (hit) return { ...hit, cached: true };
  try {
    const n = Number(await rpc().readContract({ address: AOA_CONTRACT, abi: ABI, functionName: 'balanceOf', args: [a] }));
    if (!Number.isFinite(n) || n < 0 || n > 3333) throw new Error('bad balance');
    const ids = [];
    for (let i = 0; i < n; i += 300) {
      const r = await rpc().multicall({ multicallAddress: MULTICALL3, allowFailure: false,
        contracts: Array.from({ length: Math.min(300, n - i) }, (_, j) => ({ address: AOA_CONTRACT, abi: ABI, functionName: 'tokenOfOwnerByIndex', args: [a, BigInt(i + j)] })) });
      for (const x of r) { const id = Number(x); if (id >= 1 && id <= 3333) ids.push(id); }
    }
    const out = { address: a, chainId: CHAIN_ID, contract: AOA_CONTRACT, balance: n, ids: [...new Set(ids)].sort((x, y) => x - y), at: new Date().toISOString() };
    await store.put(k, out, WALLET_TTL_S); return { ...out, cached: false };
  } catch (e) { if (e.status) throw e; console.error('[editor] rpc', e && e.shortMessage || e && e.message); throw new HttpError(502, 'ApeChain RPC read failed. Try again.'); }
}
