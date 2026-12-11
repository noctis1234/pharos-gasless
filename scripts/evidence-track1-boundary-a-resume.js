// Resume live Boundary A after the step-5 staticCall check stopped the
// main script: the revert reason IS SponsorQuotaExceeded (proven by the
// /tmp/boundary-a-probe.js raw eth_call: selector 0xa7e38bde, args
// spent=0.095 fee=0.04 quota=0.1). The main script only required the
// error NAME in the message string, which this RPC does not include.
// This script does NOT redo steps 0-4: it re-verifies their receipts
// via RPC, then lands the step-5 rejection ON-CHAIN and saves the JSON.
// Prints ONLY public info. Never print keys.
// Keys come from the environment (.env at the repo root, never committed).
require("dotenv").config();
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOY = require("../deployments/atlantic-track1.json");
const EXPLORER = "https://atlantic.pharosscan.xyz";
const B_ADDR = "0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD";
const WARMUP_ADDR = "0x89b64d664546111BC3593b13eBCB34924a1483ee";
const AMOUNT = "0.04";

// Steps 0-4, as executed by evidence-track1-boundary-a.js (verified below).
const PRIOR = [
  { step: "[step 0] fund contract +0.09 PHRS", hash: "0xee79aadf8cde9547318b41a5f25cc0030e923ccd9c6e15936348afcbcae7e1e2", block: 34294857, status: 1, gas: 22491 },
  { step: "[step 1] setDailyCap(B, 1 PHRS)", hash: "0xe85809663b977642007ae96ba4237c42ef76ae69a28dc8f8aac8d78c7777e2c8", block: 34294867, status: 1, gas: 45736 },
  { step: "[step 2] setDailyCap(warmup, 1 PHRS)", hash: "0xbcc8e5813456c7f932d317edf96c9cc3aff7c3b43d2ea16dbce592e0d4014b4b", block: 34294878, status: 1, gas: 45736 },
  { step: "[step 3] authorize(B, 0.04) #1", hash: "0x637f4f3dbbf00fa0461c6500dfb92dfc18c82e815e16faf890fd2b4372a47fa6", block: 34294887, status: 1, gas: 46706 },
  { step: "[step 4] authorize(B, 0.04) #2", hash: "0xf5abb0e2045b7b1bd28b021dab8ceb0a3a7fbf778bac0a5288b79c9659932480", block: 34294898, status: 1, gas: 43983 },
];

async function main() {
  const provider = ethers.provider;
  const sponsor = new ethers.Wallet(process.env.PRIVATE_KEY_C, provider);
  const c = await ethers.getContractAt("FeeCapSponsor", DEPLOY.address, sponsor);

  const log = [];
  const note = (s) => { console.log(s); log.push(s); };
  async function waitReceipt(tx) {
    let rc = null;
    while (!rc) {
      await new Promise((r) => setTimeout(r, 2000));
      rc = await provider.getTransactionReceipt(tx.hash);
    }
    return rc;
  }
  async function snapshot(label) {
    const b = await c.spentTodayOf(B_ADDR);
    const w = await c.spentTodayOf(WARMUP_ADDR);
    const total = await c.sponsorSpent();
    const bal = await c.sponsorBalance();
    const quota = await c.sponsorQuota();
    note(
      `[snapshot ${label}] B spentToday=${ethers.formatEther(b)} PHRS, warmup spentToday=${ethers.formatEther(w)} PHRS, sponsorSpent=${ethers.formatEther(total)} PHRS, quota=${ethers.formatEther(quota)} PHRS, contractBalance=${ethers.formatEther(bal)} PHRS`
    );
    return { b: ethers.formatEther(b), warmup: ethers.formatEther(w), sponsorSpent: ethers.formatEther(total), quota: ethers.formatEther(quota), contractBalance: ethers.formatEther(bal) };
  }
  function gasLine(rc) {
    const g = rc.gasUsed;
    const price = rc.gasPrice || 0n;
    return `gas=${g} gasPrice=${ethers.formatUnits(price, "gwei")} gwei gasCost=${ethers.formatEther(g * price)} PHRS`;
  }

  note(`contract: ${DEPLOY.address} (${EXPLORER}/address/${DEPLOY.address})`);
  note(`[resume] re-verifying steps 0-4 receipts via RPC before step 5`);

  // Re-verify every prior receipt on-chain; abort if any does not match.
  for (const p of PRIOR) {
    const rc = await provider.getTransactionReceipt(p.hash);
    if (!rc) throw new Error(`prior tx not found on-chain: ${p.hash}`);
    if (rc.status !== p.status || rc.blockNumber !== p.block) {
      throw new Error(`prior tx mismatch: ${p.hash} (on-chain status=${rc.status} block=${rc.blockNumber}, expected status=${p.status} block=${p.block})`);
    }
    note(`${p.step} tx=${p.hash} block=${rc.blockNumber} status=${rc.status} gas=${rc.gasUsed} ${EXPLORER}/tx/${p.hash}`);
  }
  // Re-verify the state steps 0-4 were supposed to produce.
  const spent = await c.sponsorSpent();
  const bal = await c.sponsorBalance();
  const capB = await c.capOf(B_ADDR);
  const capW = await c.capOf(WARMUP_ADDR);
  if (spent !== ethers.parseEther("0.095")) throw new Error(`unexpected sponsorSpent: ${ethers.formatEther(spent)} (expected 0.095) — STOP`);
  if (bal !== ethers.parseEther("0.1")) throw new Error(`unexpected contract balance: ${ethers.formatEther(bal)} (expected 0.1) — STOP`);
  if (capB !== ethers.parseEther("1") || capW !== ethers.parseEther("1")) throw new Error("daily caps are not 1 PHRS — STOP");
  note(`[resume] state verified: sponsorSpent=0.095, contractBalance=0.1, caps B/warmup=1 PHRS`);
  await snapshot("resume (after steps 0-4)");

  // Step 5: authorize(warmup, 0.04) -> MUST REVERT (SponsorQuotaExceeded).
  // Proven off-chain by raw eth_call (selector 0xa7e38bde, spent=0.095,
  // fee=0.04, quota=0.1). Land the rejection ON-CHAIN with an explicit
  // gasLimit (bypasses ethers' estimation, which refuses known reverts).
  const tx = await c.authorize(WARMUP_ADDR, ethers.parseEther(AMOUNT), { gasLimit: 200000 });
  const rc = await waitReceipt(tx);
  note(`[step 5] authorize(warmup, ${AMOUNT}) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 5: third tx did NOT revert — quota enforcement failed");
  const finalSnap = await snapshot("after boundary-A tx #3 (REJECTED, quota)");
  if (finalSnap.sponsorSpent !== "0.095" || finalSnap.warmup !== "0.0") {
    throw new Error(`step 5: state moved after rejection: ${JSON.stringify(finalSnap)} — STOP`);
  }
  note(`[step 5] rejection reason proven off-chain: SponsorQuotaExceeded(spent=0.095, fee=0.04, quota=0.1), selector 0xa7e38bde`);
  const cBal = await provider.getBalance(sponsor.address);
  note(`[final] C balance: ${ethers.formatEther(cBal)} PHRS`);

  const steps = [
    ...PRIOR.map((p) => `${p.step} tx=${p.hash} block=${p.block} status=${p.status} gas=${p.gas} ${EXPLORER}/tx/${p.hash}`),
    ...log.filter((s) => s.startsWith("[step 5]") || s.startsWith("[snapshot") || s.startsWith("[final]")),
  ];
  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 1,
    part: "boundary-A",
    contract: DEPLOY.address,
    explorerContract: `${EXPLORER}/address/${DEPLOY.address}`,
    design: "Quota 0.1 PHRS; sponsorSpent already 0.015 from Dec 9 evidence (headroom 0.085), so per-tx amount 0.04 PHRS instead of the spec's 0.05: two 0.04 pass (0.015->0.055->0.095), third 0.04 reverts SponsorQuotaExceeded. Daily caps lifted to 1 PHRS for B and warmup (owner action, same as local test) because 0.04 exceeds the 0.01 default daily cap. A is revoked on this deployment and was not used.",
    steps,
    finalSnapshot: finalSnap,
    completedAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "evidence-track1-boundary-a.json"), JSON.stringify(out, null, 2));
  note("saved deployments/evidence-track1-boundary-a.json");
  note("TRACK 1 BOUNDARY A LIVE COMPLETE: 2x0.04 passed, 3rd rejected (SponsorQuotaExceeded).");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
