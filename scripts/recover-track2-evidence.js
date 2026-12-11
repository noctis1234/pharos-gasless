// Recover the Track 2 live evidence from on-chain events (read-only).
// The evidence script's step 3 reverted exactly as designed, but ethers v6
// tx.wait() throws on status 0, so the script died before writing its JSON.
// This recovers every SwapExecuted event + the failed tx receipt instead of
// re-running swaps (funds are nearly exhausted; re-running would only muddy
// the evidence). Prints ONLY public info.
const { ethers } = require("hardhat");
const DEPLOY = require("../deployments/atlantic-track2.json");

async function main() {
  const provider = ethers.provider;
  const router = await ethers.getContractAt("GaslessSwapRouter", DEPLOY.router.address);
  const pool = await ethers.getContractAt("SimplePool", DEPLOY.pool.address);
  const token = await ethers.getContractAt("MockToken", DEPLOY.token.address);

  const filter = router.filters.SwapExecuted();
  const events = await router.queryFilter(filter, DEPLOY.router.deployBlock, "latest");
  console.log(`SwapExecuted events: ${events.length}`);
  for (const e of events) {
    const rc = await provider.getTransactionReceipt(e.transactionHash);
    const cost = rc.gasUsed * (rc.gasPrice ?? 1000000000n);
    console.log(
      `swap #${events.indexOf(e) + 1}: tx=${e.transactionHash} block=${e.blockNumber} ` +
        `status=${rc.status} user=${e.args.user} in=${ethers.formatEther(e.args.amountIn)} ` +
        `out=${Number(e.args.amountOut) / 1e6} pUSD fee=${ethers.formatEther(e.args.fee)} ` +
        `sponsorSpent=${ethers.formatEther(e.args.sponsorSpent)} gas=${rc.gasUsed} ` +
        `gasCost=${ethers.formatEther(cost)} PHRS`
    );
  }
  console.log("sponsorSpent now:", ethers.formatEther(await router.sponsorSpent()), "PHRS");
  console.log("router balance now:", ethers.formatEther(await provider.getBalance(DEPLOY.router.address)), "PHRS");
  console.log("pool reserves now:", ethers.formatEther(await pool.reservePHRS()), "PHRS /",
    Number(await pool.reserveToken()) / 1e6, "pUSD");
  const A = "0x22e5bB417f3294CaD520079D9bDa703D36D20ea6";
  const B = "0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD";
  console.log("B pUSD:", Number(await token.balanceOf(B)) / 1e6, "| A pUSD:", Number(await token.balanceOf(A)) / 1e6);
  // The failed swap tx from this session (step 3): reverted as designed.
  const failed = "0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4";
  const frc = await provider.getTransactionReceipt(failed);
  console.log(`failed swap tx: ${failed} block=${frc.blockNumber} status=${frc.status} gas=${frc.gasUsed} cost=${ethers.formatEther(frc.gasUsed * (frc.gasPrice ?? 1000000000n))} PHRS`);
}

main().catch((e) => { console.error(e); process.exit(1); });
