// Live Track 1 evidence on Pharos Atlantic Testnet.
// Roles: A = sponsored user (pack wallet A), B = second user (pack wallet B),
// C = sponsor/owner (pack wallet C, contract deployer).
// Prints ONLY public info (addresses, tx hashes, state). Never print keys.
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

  note(`contract: ${DEPLOY.address} (${EXPLORER}/address/${DEPLOY.address})`);
  note(`A (user): ${userA.address} | B: ${userBAddr} | C (sponsor): ${sponsor.address}`);
  await snapshot("start");

  // Step 0: explicit cap set for A (0.01 PHRS/day) by the sponsor owner.
  let tx = await c.setDailyCap(userA.address, ethers.parseEther("0.01"));
  let rc = await tx.wait();
  note(`[step 0] setDailyCap(A, 0.01 PHRS) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);

  // Step 1: Track 1 tx #1 — authorize A 0.005 PHRS -> PASS
  tx = await c.authorize(userA.address, ethers.parseEther("0.005"));
  rc = await tx.wait();
  note(`[step 1] authorize(A, 0.005) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);
  await snapshot("after T1 tx#1");

  // Step 2: boundary B — authorize B 0.005 PHRS -> PASS (concurrent sponsored tx)
  tx = await c.authorize(userBAddr, ethers.parseEther("0.005"));
  rc = await tx.wait();
  note(`[step 2] authorize(B, 0.005) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);
  await snapshot("after B tx (boundary B)");

  // Step 3: Track 1 tx #2 — authorize A 0.005 PHRS -> PASS (A now at cap 0.01)
  tx = await c.authorize(userA.address, ethers.parseEther("0.005"));
  rc = await tx.wait();
  note(`[step 3] authorize(A, 0.005) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);
  const snap3 = await snapshot("after T1 tx#2 (A at cap)");

  // Step 4: Track 1 tx #3 — authorize A 0.005 PHRS -> MUST REVERT (DailyCapExceeded)
  // Explicit gasLimit: ethers refuses to broadcast a tx whose gas estimation
  // reverts, so we bypass estimation to get the rejection ON-CHAIN (status 0).
  tx = await c.authorize(userA.address, ethers.parseEther("0.005"), { gasLimit: 200000 });
  rc = await tx.wait();
  note(`[step 4] authorize(A, 0.005) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 4: third tx did NOT revert — cap enforcement failed");
  // confirm the revert reason off-chain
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
  rc = await tx.wait();
  note(`[step 5] A revoke() tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} ${EXPLORER}/tx/${tx.hash}`);

  // Step 6: sponsored tx after revocation -> MUST REVERT (SponsorRevoked)
  // Explicit gasLimit again to bypass estimation and land the rejection on-chain.
  tx = await c.authorize(userA.address, ethers.parseEther("0.005"), { gasLimit: 200000 });
  rc = await tx.wait();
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
    contract: DEPLOY.address,
    explorerContract: `${EXPLORER}/address/${DEPLOY.address}`,
    steps: log,
    finalSnapshot: snap6,
    completedAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "evidence-track1.json"), JSON.stringify(out, null, 2));
  note("saved deployments/evidence-track1.json");
  note("TRACK 1 LIVE EVIDENCE COMPLETE: 2x0.005 passed, 3rd rejected, revoke enforced.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
