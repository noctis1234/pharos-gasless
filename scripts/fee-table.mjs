import { JsonRpcProvider, formatEther } from 'ethers';
import fs from 'fs';
const p = new JsonRpcProvider('https://atlantic.dplabs-internal.com', 688689);
const txs = [
  ['deploy', '0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2'],
  ['setDailyCap(A,0.01)', '0xa5f0a738c9d7b6b95a90882909961970c3961cdd23ee74f074f5ba30a6399c1d'],
  ['authorize(A,0.005) #1', '0x9dcafc8be5ee37d3ba79b0840df8c512d22eab050fdfd8710fdc40538459a2f0'],
  ['authorize(B,0.005)', '0x2684a8f40a89402868f27222404e519ca5bc1f218c308242d194ba26a03272b3'],
  ['authorize(A,0.005) #2', '0xca1cd174cbd39356194dd8a900d05c74d93639708476ebba5c0b0b4121fbcc86'],
  ['authorize(A,0.005) #3 REJECTED', '0x5b50929f35d988dea96f022bb737bfc64bfd7414c5f2453b1dd034798f3e492a'],
  ['authorize(A,0.005) #3 REJECTED (retry)', '0xbe9ab8f46290972c75d5877b565a34e95f1f13cd684361d0982d08d914649257'],
  ['A revoke()', '0x5b15bdb2e7d85ce62c17db4b911b3242aeb612f830a8e1fcbf38e53495cb805c'],
  ['authorize(A,0.005) post-revoke REJECTED', '0x9afa60b83d70123354ce926fafbde785bf6c221335f5349c959f25011bf76f8f'],
];
let totalGas = 0n, totalCost = 0n;
for (const [label, h] of txs) {
  const rc = await p.getTransactionReceipt(h);
  if (!rc) { console.log(label, h, 'NO RECEIPT'); continue; }
  const cost = rc.gasUsed * rc.gasPrice;
  totalGas += rc.gasUsed; totalCost += cost;
  console.log(`${label} | block ${rc.blockNumber} | status ${rc.status} | gas ${rc.gasUsed} @ ${rc.gasPrice} wei | cost ${formatEther(cost)} PHRS`);
}
console.log('TOTAL gas:', totalGas.toString(), '| TOTAL cost:', formatEther(totalCost), 'PHRS');
// final balances
for (const [n, a] of [['A','0x22e5bB417f3294CaD520079D9bDa703D36D20ea6'],['B','0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD'],['C','0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF'],['contract','0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6'],['warmup','0x89b64d664546111BC3593b13eBCB34924a1483ee']]) {
  console.log(n, a, 'balance:', formatEther(await p.getBalance(a)), 'PHRS');
}
process.exit(0);
