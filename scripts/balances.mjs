import { JsonRpcProvider, formatEther } from 'ethers';
const p = new JsonRpcProvider('https://atlantic.dplabs-internal.com', 688689);
const addrs = {
  'A (user)': '0x22e5bB417f3294CaD520079D9bDa703D36D20ea6',
  'B (control)': '0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD',
  'C (sponsor)': '0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF',
  'warmup (own)': '0x89b64d664546111BC3593b13eBCB34924a1483ee',
};
console.log('chain:', await p.getNetwork().then(n => n.chainId), 'block:', await p.getBlockNumber());
for (const [name, a] of Object.entries(addrs)) {
  const [bal, nonce, code] = await Promise.all([p.getBalance(a), p.getTransactionCount(a), p.getCode(a)]);
  console.log(`${name} ${a}: balance=${formatEther(bal)} PHRS nonce=${nonce} code=${code === '0x' ? 'EOA' : 'contract'}`);
}
process.exit(0);
