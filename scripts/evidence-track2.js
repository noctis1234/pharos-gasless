// Live Track 2 evidence on Pharos Atlantic Testnet (relayer path).
// Roles: B = sponsored user + sponsor/owner (pack wallet B, contract
// deployer, submits every evidence tx); A = second user (pack wallet A,
// boundary-B counterpart). The sponsor fronts the 0.001 PHRS swap value
// as the relayer submits; the pUSD output goes to the named user. In the
// native 0x53 flow the user's own tx carries the value instead — see
// scripts/build-tx53-track2.js, which builds that exact tx.
// Prints ONLY public info (addresses, tx hashes, state). Never print keys.
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOY = require("../deployments/atlantic-track2.json");
const EXPLORER = "https://atlantic.pharosscan.xyz";
const SWAP_IN = ethers.parseEther("0.001");
const FEE = ethers.parseEther("0.005");

async function main() {
  const provider = ethers.provider;
  const sponsor = (await ethers.getSigners())[0]; // pack wallet B (deployer)
  const userA = "0x22e5bB417f3294CaD520079D9bDa703D36D20ea6";
  const router = await ethers.getContractAt("GaslessSwapRouter", DEPLOY.router.address, sponsor);
  const pool = await ethers.getContractAt("SimplePool", DEPLOY.pool.address, sponsor);
  const token = await ethers.getContractAt("MockToken", DEPLOY.token.address, sponsor);

  const log = [];
  const note = (s) => {
    console.log(s);
    log.push(s);
  };
  async function snapshot(label) {
    const rP = await pool.reservePHRS();
    const rT = await pool.reserveToken();
    const bP = await token.balanceOf(sponsor.address);
    const aP = await token.balanceOf(userA);
    const spent = await router.sponsorSpent();
    const bal = await provider.getBalance(DEPLOY.router.address);
    note(
      `[snapshot ${label}] pool=${ethers.formatEther(rP)} PHRS / ${Number(rT) / 1e6} pUSD, ` +
        `B pUSD=${Number(bP) / 1e6}, A pUSD=${Number(aP) / 1e6}, ` +
        `sponsorSpent=${ethers.formatEther(spent)} PHRS, routerBalance=${ethers.formatEther(bal)} PHRS`
    );
    return {
      poolPHRS: ethers.formatEther(rP),
      poolPUSD: Number(rT) / 1e6,
      bPUSD: Number(bP) / 1e6,
      aPUSD: Number(aP) / 1e6,
      sponsorSpent: ethers.formatEther(spent),
      routerBalance: ethers.formatEther(bal),
    };
  }
  async function gasCost(rc) {
    const price = rc.gasPrice ?? 1000000000n;
    return { gasUsed: rc.gasUsed.toString(), gasPriceGwei: Number(price) / 1e9, costPHRS: ethers.formatEther(rc.gasUsed * price) };
  }

  note(`router: ${DEPLOY.router.address} (${EXPLORER}/address/${DEPLOY.router.address})`);
  note(`pool: ${DEPLOY.pool.address} | token (pUSD): ${DEPLOY.token.address}`);
  note(`B (user + sponsor): ${sponsor.address} | A (second user): ${userA}`);
  const snap0 = await snapshot("start");

  // Step 1: use case 2.1 + 2.2 — B swaps 0.001 PHRS, sponsored, in ONE tx.
  const [out1] = await router.estimateSwap(SWAP_IN);
  note(`[step 1] estimateSwap(0.001 PHRS) = ${Number(out1) / 1e6} pUSD, fee 0.005 PHRS`);
  let tx = await router.sponsoredSwap(sponsor.address, out1, FEE, { value: SWAP_IN });
  let rc = await tx.wait();
  const g1 = await gasCost(rc);
  note(`[step 1] sponsoredSwap(B, 0.001 PHRS) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${g1.gasUsed} (${g1.costPHRS} PHRS) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 1: sponsored swap did not succeed");
  const snap1 = await snapshot("after B swap (2.1+2.2)");

  // Step 2: boundary B — second concurrent sponsored swap for A.
  const [out2] = await router.estimateSwap(SWAP_IN);
  tx = await router.sponsoredSwap(userA, out2, FEE, { value: SWAP_IN });
  rc = await tx.wait();
  const g2 = await gasCost(rc);
  note(`[step 2] sponsoredSwap(A, 0.001 PHRS) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} gas=${g2.gasUsed} (${g2.costPHRS} PHRS) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 1) throw new Error("step 2: second sponsored swap did not succeed");
  const snap2 = await snapshot("after A swap (boundary B)");

  // Step 3: use case 2.3 — a swap that MUST FAIL (slippage floor above output).
  // Explicit gasLimit: ethers refuses to broadcast a tx whose gas estimation
  // reverts, so we bypass estimation to get the rejection ON-CHAIN (status 0).
  // Do NOT use tx.wait() here: ethers v6 throws on status 0, and this tx is
  // SUPPOSED to revert. Poll for the receipt instead.
  const [out3] = await router.estimateSwap(SWAP_IN);
  const impossibleMin = out3 + 1n;
  const spentBeforeFail = await router.sponsorSpent();
  tx = await router.sponsoredSwap(sponsor.address, impossibleMin, FEE, {
    value: SWAP_IN,
    gasLimit: 500000,
  });
  rc = null;
  for (let i = 0; i < 60 && !rc; i++) {
    rc = await provider.getTransactionReceipt(tx.hash);
    if (!rc) await new Promise((r) => setTimeout(r, 1000));
  }
  if (!rc) throw new Error("step 3: no receipt after 60s");
  const g3 = await gasCost(rc);
  note(`[step 3] sponsoredSwap(B, minOut=${Number(impossibleMin) / 1e6} pUSD, impossible) tx=${tx.hash} block=${rc.blockNumber} status=${rc.status} (0 = reverted as required) gas=${g3.gasUsed} (${g3.costPHRS} PHRS) ${EXPLORER}/tx/${tx.hash}`);
  if (rc.status !== 0) throw new Error("step 3: failed swap did NOT revert — atomicity broken");
  // Confirm the revert reason off-chain and that the sponsor was NOT charged.
  try {
    await router.sponsoredSwap.staticCall(sponsor.address, impossibleMin, FEE, { value: SWAP_IN });
    throw new Error("step 3: staticCall unexpectedly succeeded");
  } catch (e) {
    note(`[step 3] staticCall revert reason: ${String(e).slice(0, 200)}`);
  }
  const snap3 = await snapshot("after failed swap (2.3, sponsor charged 0)");
  if (snap3.sponsorSpent !== ethers.formatEther(spentBeforeFail)) throw new Error(`step 3: sponsorSpent moved after failed swap: ${snap3.sponsorSpent} (was ${ethers.formatEther(spentBeforeFail)})`);
  if (snap3.poolPHRS !== snap2.poolPHRS || snap3.poolPUSD !== snap2.poolPUSD) {
    throw new Error("step 3: pool reserves moved after failed swap");
  }

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 2,
    router: DEPLOY.router.address,
    pool: DEPLOY.pool.address,
    token: DEPLOY.token.address,
    explorerRouter: `${EXPLORER}/address/${DEPLOY.router.address}`,
    steps: log,
    snapshots: { start: snap0, afterBSwap: snap1, afterASwap: snap2, afterFailedSwap: snap3 },
    gasCosts: { step1: g1, step2: g2, step3: g3 },
    completedAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "evidence-track2.json"), JSON.stringify(out, null, 2));
  note("saved deployments/evidence-track2.json");
  note("TRACK 2 LIVE EVIDENCE COMPLETE: B swap sponsored, A swap sponsored, failed swap reverted with sponsor charged 0.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
