// Live Track 3 evidence on Pharos Atlantic Testnet.
// Roles: sponsor/relayer = pack wallet C (contract owner, submits all txs),
// new user = warmup wallet 0x89b6... (never sent a tx, signs off-chain only),
// second user = pack wallet A (boundary B counterpart, signs off-chain).
// Prints ONLY public info (addresses, tx hashes, state). Never print keys.
// Keys come from the environment (.env at the repo root, never committed).
require("dotenv").config();
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOY = require("../deployments/atlantic-track3.json");
const EXPLORER = "https://atlantic.pharosscan.xyz";

const ACTION_ONBOARD = ethers.keccak256(ethers.toUtf8Bytes("gasless-onboard-v1"));
const ACTION_TYPES = {
  SignedAction: [
    { name: "user", type: "address" },
    { name: "actionId", type: "bytes32" },
    { name: "data", type: "bytes32" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "fee", type: "uint256" },
  ],
};

// Warmup (new-user) key comes from the environment, like the pack keys:
// set WARMUP_PRIVATE_KEY in .env (testnet-only; never commit .env).
function loadWarmupKey() {
  const k = process.env.WARMUP_PRIVATE_KEY;
  if (!k) throw new Error("WARMUP_PRIVATE_KEY is not set in .env");
  return k;
}

async function main() {
  const provider = ethers.provider;
  const sponsor = new ethers.Wallet(process.env.PRIVATE_KEY_C, provider);
  const userA = new ethers.Wallet(process.env.PRIVATE_KEY_A, provider);
  const warmup = new ethers.Wallet(loadWarmupKey(), provider);
  const c = await ethers.getContractAt("GaslessOnboarding", DEPLOY.address, sponsor);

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
    const wOnboarded = await c.onboarded(warmup.address);
    const wNonce = await c.nonces(warmup.address);
    const wTxCount = await provider.getTransactionCount(warmup.address);
    const aOnboarded = await c.onboarded(userA.address);
    const aNonce = await c.nonces(userA.address);
    const total = await c.sponsorSpent();
    note(
      `[snapshot ${label}] warmup onboarded=${wOnboarded} nonce=${wNonce} onchainTxCount=${wTxCount} | A onboarded=${aOnboarded} nonce=${aNonce} | sponsorSpent=${ethers.formatEther(total)} PHRS`
    );
    return {
      warmupOnboarded: wOnboarded,
      warmupNonce: wNonce.toString(),
      warmupOnchainTxCount: wTxCount,
      aOnboarded,
      aNonce: aNonce.toString(),
      sponsorSpent: ethers.formatEther(total),
    };
  }

  async function signAction(wallet, fields) {
    const domain = {
      name: "GaslessOnboarding",
      version: "1",
      chainId: 688689,
      verifyingContract: DEPLOY.address,
    };
    return wallet.signTypedData(domain, ACTION_TYPES, fields);
  }

  note(`contract: ${DEPLOY.address} (${EXPLORER}/address/${DEPLOY.address})`);
  note(`sponsor/relayer C: ${sponsor.address} | new user (warmup): ${warmup.address} | A: ${userA.address}`);
  const start = await snapshot("start");
  if (start.warmupOnchainTxCount !== 0) throw new Error("warmup wallet already sent a tx — not a new user");

  const latest = await provider.getBlock("latest");
  const deadline = latest.timestamp + 3600;

  // Step 1 (use cases 3.1 + 3.2): warmup user signs a one-time onboarding
  // action; the sponsor submits it. The user never sends a transaction.
  const f1 = {
    user: warmup.address,
    actionId: ACTION_ONBOARD,
    data: ethers.keccak256(ethers.toUtf8Bytes("Hoang Nguyen")),
    nonce: 0,
    deadline,
    fee: ethers.parseEther("0.005"),
  };
  const sig1 = await signAction(warmup, f1);
  let tx = await c.executeSignedAction(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, sig1);
  let rc = await waitReceipt(tx);
  note(`[step 1] executeSignedAction(warmup, onboard, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${rc.gasUsed} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 1: first-use action did NOT execute");
  const snap1 = await snapshot("after first-use action");
  if (snap1.warmupOnchainTxCount !== 0) throw new Error("step 1: user sent a tx — gasless claim broken");

  // Step 2 (boundary B): a second user (A) completes a concurrent sponsored
  // action — two sponsored txs, fee attribution per user.
  const f2 = {
    user: userA.address,
    actionId: ACTION_ONBOARD,
    data: ethers.keccak256(ethers.toUtf8Bytes("second user")),
    nonce: 0,
    deadline,
    fee: ethers.parseEther("0.005"),
  };
  const sig2 = await signAction(userA, f2);
  tx = await c.executeSignedAction(f2.user, f2.actionId, f2.data, f2.nonce, f2.deadline, f2.fee, sig2);
  rc = await waitReceipt(tx);
  note(`[step 2] executeSignedAction(A, onboard, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${rc.gasUsed} ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 2: second user's action did NOT execute");
  await snapshot("after boundary B (2 sponsored actions)");

  // Step 3 (use case 3.3): replay the EXACT same signed action from step 1.
  // Explicit gasLimit: ethers refuses to broadcast a tx whose gas estimation
  // reverts, so we bypass estimation to get the rejection ON-CHAIN (status 0).
  tx = await c.executeSignedAction(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, sig1, {
    gasLimit: 300000,
  });
  rc = await waitReceipt(tx);
  note(`[step 3] REPLAY executeSignedAction(warmup, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 3: replayed action did NOT revert — replay protection failed");
  try {
    await c.executeSignedAction.staticCall(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, sig1);
    throw new Error("step 3: staticCall unexpectedly succeeded");
  } catch (e) {
    note(`[step 3] staticCall revert reason: ${String(e).slice(0, 200)}`);
  }
  const snap3 = await snapshot("after replay (rejected)");

  // Step 4: replay A's action too — the second user is equally protected.
  tx = await c.executeSignedAction(f2.user, f2.actionId, f2.data, f2.nonce, f2.deadline, f2.fee, sig2, {
    gasLimit: 300000,
  });
  rc = await waitReceipt(tx);
  note(`[step 4] REPLAY executeSignedAction(A, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 4: replayed action did NOT revert");
  const snap4 = await snapshot("final");

  if (snap4.sponsorSpent !== "0.01") throw new Error(`final sponsorSpent ${snap4.sponsorSpent} != 0.01 — replays were charged`);

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 3,
    contract: DEPLOY.address,
    explorerContract: `${EXPLORER}/address/${DEPLOY.address}`,
    steps: log,
    finalSnapshot: snap4,
    completedAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "evidence-track3.json"), JSON.stringify(out, null, 2));
  note("saved deployments/evidence-track3.json");
  note("TRACK 3 LIVE EVIDENCE COMPLETE: first-use gasless action passed, 2 sponsored actions attributed, 2 replays rejected, sponsor charged only 0.01 PHRS.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
