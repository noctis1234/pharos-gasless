import { JsonRpcProvider } from 'ethers';
const urls = [
  'https://atlantic.dplabs-internal.com',
  'https://rpc.evm.pharos.testnet.cosmostation.io',
  'https://rpc.swiftnodes.io/rpc/pharos-atlantic',
];
for (const u of urls) {
  try {
    const p = new JsonRpcProvider(u, 688689);
    const n = await Promise.race([p.getBlockNumber(), new Promise((_,rj)=>setTimeout(()=>rj(new Error('timeout 15s')),15000))]);
    console.log('OK', u, 'block', n);
  } catch (e) { console.log('FAIL', u, '-', String(e.message).slice(0,120)); }
}
