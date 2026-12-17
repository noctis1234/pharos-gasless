// Live proof for FeeCapSponsorV2 after Code locked 205 PROS (Dec 17):
// 1) verify registry locked balance + cap, B allowance state
// 2) within-cap sponsored tx: B -> A 0-value, payer = V2, reserve 0.001 PROS
// 3) over-cap sponsored tx: warmup sets tiny allowance, reserve exceeds it,
//    expect decline (status 0, sender pays own gas)
// Prints ONLY public info. Keys read from local env files, never printed.
const { ethers } = require("ethers");
const fs = require("fs");
const { signSponsoredTx } = require("../lib/tx53.cjs");

const RPC = "https://atlantic.dplabs-internal.com";
const V2 = "0x982adaBfF71d766D45B0493c29F312777B44e12e";
const REGISTRY = "0x6971878d08a820dcd2ac83a879752788ade4f6c5";
const ENV = "/home/hatch/workspace/goals/pharos-build-gasless-developer-challenge/hidden_files/cohort_53.env";
const WARMUP_ENV = "/home/hatch/workspace/goals/pharos-build-gasless-developer-challenge/hidden_files/warmup-wallet.md";

const V2_ABI = [
  "function allowances(address) view returns (uint256 capPerEpoch, uint256 spentThisEpoch, uint64 epoch, uint64 validUntilEpoch, bool revoked)",
  "function currentEpoch() view returns (uint64)",
  "function sponsoring() view returns (bool)",
  "function setAllowance(uint256 capPerEpoch, uint64 validUntilEpoch)",
];
const REG_ABI = [
  "function lockedBalanceOf(address) view returns (uint256)",
  "function maxGasPriceOf(address) view returns (uint256)",
];

function loadKeys() {
  const env = {};
  for (const line of fs.readFileSync(ENV, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.+)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  const warm = fs.readFileSync(WARMUP_ENV, "utf8").match(/0x[0-9a-fA-F]{64}/);
  env.WARMUP_KEY = warm ? warm[0] : null;
  return env;
}

async function sendSponsored(provider, wallet, key, to, gasLimit) {
  const nonce = await provider.getTransactionCount(wallet.address, "pending");
  const tx = {
    chainId: 688689, nonce,
    maxPriorityFeePerGas: 0n,
    maxFeePerGas: ethers.parseUnits("10", "gwei"),
    gasLimit: BigInt(gasLimit),
    to, value: 0n, data: "0x", accessList: [],
    payer: V2, payerData: "0x",
  };
  const signed = signSponsoredTx(tx, key);
  const hash = await provider.send("eth_sendRawTransaction", [signed.raw]);
  let receipt = null;
  for (let i = 0; i < 60 && !receipt; i++) {
    receipt = await provider.getTransactionReceipt(hash);
    if (!receipt) await new Promise((r) => setTimeout(r, 2000));
  }
  return { hash, receipt };
}

async function main() {
  const keys = loadKeys();
  const provider = new ethers.JsonRpcProvider(RPC);
  const A = new ethers.Wallet(keys.PRIVATE_KEY_A, provider);
  const B = new ethers.Wallet(keys.PRIVATE_KEY_B, provider);
  const warmup = new ethers.Wallet(keys.WARMUP_KEY, provider);
  const v2 = new ethers.Contract(V2, V2_ABI, provider);
  const reg = new ethers.Contract(REGISTRY, REG_ABI, provider);
  const fmt = (x) => ethers.formatEther(x);

  const out = { at: new Date().toISOString() };
  out.lockedBefore = fmt(await reg.lockedBalanceOf(V2));
  out.maxGasPriceGwei = ethers.formatUnits(await reg.maxGasPriceOf(V2), "gwei");
  out.sponsoring = await v2.sponsoring();
  out.currentEpoch = Number(await v2.currentEpoch());
  const bAllow = await v2.allowances(B.address);
  out.bAllowance = {
    capPerEpoch: fmt(bAllow[0]), spentThisEpoch: fmt(bAllow[1]),
    epoch: Number(bAllow[2]), validUntilEpoch: Number(bAllow[3]), revoked: bAllow[4],
  };
  out.bBalanceBefore = fmt(await provider.getBalance(B.address));
  console.log(JSON.stringify(out, null, 2));

  // 2) within-cap: reserve 100000 * 10gwei = 0.001 PROS <= B cap 0.01
  const r1 = await sendSponsored(provider, B, keys.PRIVATE_KEY_B, A.address, 100000);
  out.withinCap = {
    hash: r1.hash, status: r1.receipt?.status, block: r1.receipt?.blockNumber,
    gasUsed: r1.receipt?.gasUsed?.toString(),
  };
  out.bBalanceAfterWithin = fmt(await provider.getBalance(B.address));
  out.lockedAfterWithin = fmt(await reg.lockedBalanceOf(V2));
  const bAllow2 = await v2.allowances(B.address);
  out.bSpentAfterWithin = fmt(bAllow2[1]);
  console.log("withinCap", JSON.stringify(out.withinCap),
    "B delta", fmt(BigInt(await provider.getBalance(B.address)) - ethers.parseEther(out.bBalanceBefore)));

  // 3) over-cap: warmup allowance 0.0005 PROS, reserve 0.001 -> decline
  const v2w = v2.connect(warmup);
  const setTx = await v2w.setAllowance(ethers.parseEther("0.0005"), 100);
  await setTx.wait();
  out.warmupSetAllowanceTx = setTx.hash;
  out.warmupBalanceBefore = fmt(await provider.getBalance(warmup.address));
  const r2 = await sendSponsored(provider, warmup, keys.WARMUP_KEY, A.address, 100000);
  out.overCap = {
    hash: r2.hash, status: r2.receipt?.status, block: r2.receipt?.blockNumber,
    gasUsed: r2.receipt?.gasUsed?.toString(),
  };
  out.warmupBalanceAfter = fmt(await provider.getBalance(warmup.address));
  out.lockedAfterOver = fmt(await reg.lockedBalanceOf(V2));
  console.log("overCap", JSON.stringify(out.overCap));

  fs.writeFileSync("deployments/evidence-track1-v2-live.json", JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e.message); process.exit(1); });
