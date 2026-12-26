// READ-ONLY check against public ApeChain RPC: the AoA contract is ERC721Enumerable and our reader matches balanceOf.
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { createPublicClient, http, parseAbi } from 'viem';
const online = !process.env.OFFLINE;
test('ApeChain: AoA supports ERC721Enumerable; walletTokens(keymaster) == balanceOf', { skip: !online, timeout: 30000 }, async () => {
  const c = createPublicClient({ transport: http('https://rpc.apechain.com') });
  const abi = parseAbi(['function supportsInterface(bytes4) view returns (bool)', 'function balanceOf(address) view returns (uint256)']);
  const A = '0xf32af230cb32db30e81dcc8fc88b88dbe989cae6', KM = '0xf563fac20FE0f85E573fEFEe0013d5a2062A41d3';
  assert.equal(await c.getChainId(), 33139);
  assert.equal(await c.readContract({ address: A, abi, functionName: 'supportsInterface', args: ['0x780e9d63'] }), true);
  const { walletTokens } = await import('../lib/chain.js'); const w = await walletTokens(KM);
  assert.equal(w.ids.length, Number(await c.readContract({ address: A, abi, functionName: 'balanceOf', args: [KM] })));
  assert.ok(w.ids.every((i) => i >= 1 && i <= 3333));
});
