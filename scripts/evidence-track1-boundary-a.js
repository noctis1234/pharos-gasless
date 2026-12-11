// Live Boundary A for Track 1 (FeeCapSponsor) — run 2026-12-10.
// Design (read the contract first; this is the closest valid live variant):
// - Notion §5: quota 0.1 PHRS, two 0.05 PHRS txs pass, third rejected.
// - On THIS deployment the literal variant is impossible: sponsorSpent is
//   already 0.015 from the Dec 9 evidence, leaving 0.085 headroom, which
//   cannot fit two 0.05s (0.10). A is also revoked, so B is the test account.
// - Variant used: per-tx amount 0.04 PHRS. Two authorize(B, 0.04) pass
//   (sponsorSpent 0.015 -> 0.055 -> 0.095), third authorize from a FRESH
//   account (warmup wallet, cap also lifted so the only binding check is
//   the quota) reverts with SponsorQuotaExceeded (0.095 + 0.04 > 0.1).
//   Structure identical to the spec: two pass, third rejected, quota 0.1.
// - Daily caps are lifted to 1 PHRS for B and warmup (owner action, same as
//   the local test) because a 0.04 call exceeds the 0.01 default daily cap.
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
const FUND = "0.09"; // contract 0.01 -> 0.1 PHRS

async function main() {
  const provider = ethers.provider;
  const sponsor = new ethers.Wallet(process.env.PRIVATE_KEY_C, provider);
  const c = await ethers.getContractAt("FeeCapSponsor", DEPLOY.address, sponsor);

  const log = [];
  const note = (s) => { console.log(s); log.push(s); };
  // ethers v6 tx.wait() THROWS on a reverted receipt, so poll for the
  // receipt directly — a status-0 receipt IS the rejection evidence.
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
  note(`B: ${B_ADDR} | warmup: ${WARMUP_ADDR} | C (sponsor): ${sponsor.address}`);
  note(`[design] quota 0.1, already spent 0.015 (Dec 9) -> headroom 0.085; per-tx 0.04: two pass (0.095), third reverts (quota)`);
  const startSnap = await snapshot("start");

  // Step 0: fund the contract 0.01 -> 0.1 PHRS (C sends 0.09).
  let tx = await sponsor.sendTransaction({ to: DEPLOY.address, value: ethers.parseEther(FUND) });
  let rc = await waitReceipt(tx);
  note(`[step 0] fund contract +${FUND} PHRS tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 0: funding tx reverted — STOP");
  const balAfterFund = await c.sponsorBalance();
  note(`[step 0] contract balance now ${ethers.formatEther(balAfterFund)} PHRS`);
  if (balAfterFund !== ethers.parseEther("0.1")) throw new Error("step 0: contract balance is not 0.1 PHRS — STOP");

  // Step 1: lift B's daily cap to 1 PHRS (owner action, same as local test).
  tx = await c.setDailyCap(B_ADDR, ethers.parseEther("1"));
  rc = await waitReceipt(tx);
  note(`[step 1] setDailyCap(B, 1 PHRS) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 1: setDailyCap(B) reverted — STOP");
  if ((await c.capOf(B_ADDR)) !== ethers.parseEther("1")) throw new Error("step 1: B cap is not 1 PHRS — STOP");

  // Step 2: lift warmup's daily cap to 1 PHRS (so the step-5 rejection can
  // only be the quota check, not the daily cap).
  tx = await c.setDailyCap(WARMUP_ADDR, ethers.parseEther("1"));
  rc = await waitReceipt(tx);
  note(`[step 2] setDailyCap(warmup, 1 PHRS) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 2: setDailyCap(warmup) reverted — STOP");
  if ((await c.capOf(WARMUP_ADDR)) !== ethers.parseEther("1")) throw new Error("step 2: warmup cap is not 1 PHRS — STOP");

  // Step 3: authorize(B, 0.04) #1 -> PASS (sponsorSpent 0.015 -> 0.055).
  await c.authorize.staticCall(B_ADDR, ethers.parseEther(AMOUNT));
  note(`[step 3] staticCall authorize(B, ${AMOUNT}) succeeded (pre-flight)`);
  tx = await c.authorize(B_ADDR, ethers.parseEther(AMOUNT));
  rc = await waitReceipt(tx);
  note(`[step 3] authorize(B, ${AMOUNT}) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 3: first 0.04 authorize reverted unexpectedly — STOP");
  await snapshot("after boundary-A tx #1 (PASS)");

  // Step 4: authorize(B, 0.04) #2 -> PASS (sponsorSpent 0.055 -> 0.095).
  await c.authorize.staticCall(B_ADDR, ethers.parseEther(AMOUNT));
  note(`[step 4] staticCall authorize(B, ${AMOUNT}) succeeded (pre-flight)`);
  tx = await c.authorize(B_ADDR, ethers.parseEther(AMOUNT));
  rc = await waitReceipt(tx);
  note(`[step 4] authorize(B, ${AMOUNT}) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 4: second 0.04 authorize reverted unexpectedly — STOP");
  await snapshot("after boundary-A tx #2 (PASS, sponsorSpent 0.095)");

  // Step 5: authorize(warmup, 0.04) -> MUST REVERT (SponsorQuotaExceeded).
  // Warmup is fresh (0 spent today, cap 1 PHRS, not revoked) and the
  // contract holds 0.1 PHRS >= 0.04, so the quota is the only binding check.
  try {
    await c.authorize.staticCall(WARMUP_ADDR, ethers.parseEther(AMOUNT));
    throw new Error("step 5: staticCall unexpectedly succeeded — quota NOT enforced");
  } catch (e) {
    if (String(e).includes("quota NOT enforced")) throw e;
    note(`[step 5] staticCall revert reason: ${String(e).slice(0, 300)}`);
    if (!String(e).includes("SponsorQuotaExceeded")) throw new Error(`step 5: unexpected revert reason (expected SponsorQuotaExceeded) — STOP: ${String(e).slice(0, 300)}`);
  }
  // Explicit gasLimit bypasses ethers' gas estimation (which refuses to
  // broadcast a tx it knows will revert) so the rejection lands ON-CHAIN.
  tx = await c.authorize(WARMUP_ADDR, ethers.parseEther(AMOUNT), { gasLimit: 200000 });
  rc = await waitReceipt(tx);
  note(`[step 5] authorize(warmup, ${AMOUNT}) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${gasLine(rc)} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 5: third tx did NOT revert — quota enforcement failed");
  const finalSnap = await snapshot("after boundary-A tx #3 (REJECTED, quota)");
  const cBal = await provider.getBalance(sponsor.address);
  note(`[final] C balance: ${ethers.formatEther(cBal)} PHRS`);

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 1,
    part: "boundary-A",
    contract: DEPLOY.address,
    explorerContract: `${EXPLORER}/address/${DEPLOY.address}`,
    design: "Quota 0.1 PHRS; sponsorSpent already 0.015 from Dec 9 evidence (headroom 0.085), so per-tx amount 0.04 PHRS instead of the spec's 0.05: two 0.04 pass (0.015->0.055->0.095), third 0.04 reverts SponsorQuotaExceeded. Daily caps lifted to 1 PHRS for B and warmup (owner action, same as local test) because 0.04 exceeds the 0.01 default daily cap. A is revoked on this deployment and was not used.",
    steps: log,
    finalSnapshot: finalSnap,
    startSnapshot: startSnap,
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
