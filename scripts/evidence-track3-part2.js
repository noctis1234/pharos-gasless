// Live Track 3 evidence, part 2 (resumes from on-chain state after part 1).
// State at resume: warmup onboarded (nonce 1), A onboarded (nonce 1),
// sponsorSpent=0.01 PHRS. Steps 1-2 already on-chain; their tx hashes are
// recovered here from the SponsoredAction events (part 1 threw on the first
// reverted receipt before saving — ethers v6 tx.wait() THROWS on status 0).
// Prints ONLY public info. Never print keys.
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

  note(`contract: ${DEPLOY.address} (${EXPLORER}/address/${DEPLOY.address})`);
  note(`sponsor/relayer C: ${sponsor.address} | new user (warmup): ${warmup.address} | A: ${userA.address}`);

  // Recover steps 1-2 (part 1) from the SponsoredAction events.
  const filter = c.filters.SponsoredAction;
  const events = await c.queryFilter(filter, DEPLOY.deployBlock, "latest");
  note(`[recover] found ${events.length} SponsoredAction events since deploy block ${DEPLOY.deployBlock}`);
  for (const ev of events) {
    const rc = await provider.getTransactionReceipt(ev.transactionHash);
    note(
      `[recover] SponsoredAction user=${ev.args.user} nonce=${ev.args.nonce} fee=${ethers.formatEther(ev.args.fee)} PHRS sponsorSpent=${ethers.formatEther(ev.args.sponsorSpent)} PHRS tx=${ev.transactionHash} block=${ev.blockNumber} status=${rc.status} gas=${rc.gasUsed} ${EXPLORER}/tx/${ev.transactionHash}`
    );
  }
  if (events.length !== 2) throw new Error(`expected 2 SponsoredAction events from part 1, found ${events.length}`);
  const step1Tx = events.find((e) => e.args.user.toLowerCase() === warmup.address.toLowerCase());
  const step2Tx = events.find((e) => e.args.user.toLowerCase() === userA.address.toLowerCase());
  if (!step1Tx || !step2Tx) throw new Error("could not match events to warmup/A users");
  note(`[step 1] executeSignedAction(warmup, onboard, nonce 0) tx=${step1Tx.transactionHash} block=${step1Tx.blockNumber} status=1 ${EXPLORER}/tx/${step1Tx.transactionHash}`);
  note(`[step 2] executeSignedAction(A, onboard, nonce 0) tx=${step2Tx.transactionHash} block=${step2Tx.blockNumber} status=1 (boundary B: second concurrent sponsored action) ${EXPLORER}/tx/${step2Tx.transactionHash}`);
  const snap0 = await snapshot("resume (after part 1)");
  if (snap0.warmupOnchainTxCount !== 0) throw new Error("warmup wallet sent a tx — gasless claim broken");
  if (snap0.sponsorSpent !== "0.01") throw new Error(`unexpected sponsorSpent at resume: ${snap0.sponsorSpent}`);

  const latest = await provider.getBlock("latest");
  const deadline = latest.timestamp + 3600;
  async function signAction(wallet, fields) {
    const domain = {
      name: "GaslessOnboarding",
      version: "1",
      chainId: 688689,
      verifyingContract: DEPLOY.address,
    };
    return wallet.signTypedData(domain, ACTION_TYPES, fields);
  }

  // Step 3 (use case 3.3): replay the warmup user's nonce-0 action. The
  // nonce check runs before signature verification, so a freshly signed
  // nonce-0 action replays exactly the same way as the original bytes.
  const f1 = {
    user: warmup.address,
    actionId: ACTION_ONBOARD,
    data: ethers.keccak256(ethers.toUtf8Bytes("Hoang Nguyen")),
    nonce: 0,
    deadline,
    fee: ethers.parseEther("0.005"),
  };
  const sig1 = await signAction(warmup, f1);
  let tx = await c.executeSignedAction(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, sig1, {
    gasLimit: 300000,
  });
  let rc = await waitReceipt(tx);
  note(`[step 3] REPLAY executeSignedAction(warmup, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${rc.gasUsed} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 3: replayed action did NOT revert — replay protection failed");
  try {
    await c.executeSignedAction.staticCall(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, sig1);
    throw new Error("step 3: staticCall unexpectedly succeeded");
  } catch (e) {
    note(`[step 3] staticCall revert reason: ${String(e).slice(0, 200)}`);
  }
  await snapshot("after replay (rejected)");

  // Step 4: replay A's nonce-0 action too.
  const f2 = {
    user: userA.address,
    actionId: ACTION_ONBOARD,
    data: ethers.keccak256(ethers.toUtf8Bytes("second user")),
    nonce: 0,
    deadline,
    fee: ethers.parseEther("0.005"),
  };
  const sig2 = await signAction(userA, f2);
  tx = await c.executeSignedAction(f2.user, f2.actionId, f2.data, f2.nonce, f2.deadline, f2.fee, sig2, {
    gasLimit: 300000,
  });
  rc = await waitReceipt(tx);
  note(`[step 4] REPLAY executeSignedAction(A, nonce 0) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${rc.gasUsed} (0 = reverted as required) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 4: replayed action did NOT revert");
  const snap4 = await snapshot("final");
  if (snap4.sponsorSpent !== "0.01") throw new Error(`final sponsorSpent ${snap4.sponsorSpent} != 0.01 — replays were charged`);

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 3,
    part: 2,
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
