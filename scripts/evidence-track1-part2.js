// Live Track 1 evidence, part 2 (resumes from on-chain state after part 1).
// State at resume: A spentToday=0.01 (at cap), B spentToday=0.005,
// sponsorSpent=0.015, A not revoked. Steps 0-3 already on-chain; see
// deployments/evidence-track1.json (part 1) for their tx hashes.
// Prints ONLY public info. Never print keys.
// Keys come from the environment (.env at the repo root, never committed).
require("dotenv").config();
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOY = require("../deployments/atlantic-track1.json");
const EXPLORER = "https://atlantic.pharosscan.xyz";

async function main() {
  const provider = ethers.provider;
  const sponsor = new ethers.Wallet(process.env.PRIVATE_KEY_C, provider);
  const userA = new ethers.Wallet(process.env.PRIVATE_KEY_A, provider);
  const userBAddr = "0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD";
  const c = await ethers.getContractAt("FeeCapSponsor", DEPLOY.address, sponsor);

  const log = [];
  const note = (s) => {
    console.log(s);
    log.push(s);
  };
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
    const a = await c.spentTodayOf(userA.address);
    const b = await c.spentTodayOf(userBAddr);
    const total = await c.sponsorSpent();
    const revoked = await c.revoked(userA.address);
    note(
      `[snapshot ${label}] A spentToday=${ethers.formatEther(a)} PHRS, B spentToday=${ethers.formatEther(b)} PHRS, sponsorSpent=${ethers.formatEther(total)} PHRS, A revoked=${revoked}`
    );
    return { a: ethers.formatEther(a), b: ethers.formatEther(b), sponsorSpent: ethers.formatEther(total), aRevoked: revoked };
  }

  note(`contract: ${DEPLOY.address}`);
  await snapshot("resume (after part 1)");

  // Step 4: Track 1 tx #3 — authorize A 0.005 PHRS -> MUST REVERT (DailyCapExceeded)
  // Explicit gasLimit bypasses ethers' gas estimation (which refuses to
  // broadcast a tx it knows will revert) so the rejection lands ON-CHAIN.
  let tx = await c.authorize(userA.address, ethers.parseEther("0.005"), { gasLimit: 200000 });
  let rc = await waitReceipt(tx);
  note(`[step 4] authorize(A, 0.005) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 4: third tx did NOT revert — cap enforcement failed");
  try {
    await c.authorize.staticCall(userA.address, ethers.parseEther("0.005"));
    throw new Error("step 4: staticCall unexpectedly succeeded");
  } catch (e) {
    note(`[step 4] staticCall revert reason: ${String(e).slice(0, 200)}`);
  }
  await snapshot("after T1 tx#3 (rejected)");

  // Step 5: A revokes the sponsor (use case 1.2)
  const cAsA = c.connect(userA);
  tx = await cAsA.revoke();
  rc = await waitReceipt(tx);
  note(`[step 5] A revoke() tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);

  // Step 6: sponsored tx after revocation -> MUST REVERT (SponsorRevoked)
  tx = await c.authorize(userA.address, ethers.parseEther("0.005"), { gasLimit: 200000 });
  rc = await waitReceipt(tx);
  note(`[step 6] authorize(A, 0.005) after revoke tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 6: post-revoke tx did NOT revert — revocation failed");
  try {
    await c.authorize.staticCall(userA.address, ethers.parseEther("0.005"));
    throw new Error("step 6: staticCall unexpectedly succeeded");
  } catch (e) {
    note(`[step 6] staticCall revert reason: ${String(e).slice(0, 200)}`);
  }
  const snap6 = await snapshot("final");

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 1,
    part: 2,
    contract: DEPLOY.address,
    explorerContract: `${EXPLORER}/address/${DEPLOY.address}`,
    steps: log,
    finalSnapshot: snap6,
    completedAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "evidence-track1-part2.json"), JSON.stringify(out, null, 2));
  note("saved deployments/evidence-track1-part2.json");
  note("TRACK 1 LIVE EVIDENCE COMPLETE: 2x0.005 passed, 3rd rejected, revoke enforced.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
