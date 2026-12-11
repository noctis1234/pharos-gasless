// Read-only state check for the Track 2 deployment (no txs sent).
// Run: node scripts/run-atlantic.mjs check-track2-state.js B
const { ethers } = require("hardhat");
const DEPLOY = require("../deployments/atlantic-track2.json");

async function main() {
  const provider = ethers.provider;
  const router = await ethers.getContractAt("GaslessSwapRouter", DEPLOY.router.address);
  const pool = await ethers.getContractAt("SimplePool", DEPLOY.pool.address);
  const token = await ethers.getContractAt("MockToken", DEPLOY.token.address);
  const A = "0x22e5bB417f3294CaD520079D9bDa703D36D20ea6";
  const B = "0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD";
  console.log("router:", DEPLOY.router.address);
  console.log("sponsorSpent:", ethers.formatEther(await router.sponsorSpent()), "PHRS");
  console.log("sponsorQuota:", ethers.formatEther(await router.sponsorQuota()), "PHRS");
  console.log("routerBalance:", ethers.formatEther(await provider.getBalance(DEPLOY.router.address)), "PHRS");
  console.log("pool reserves:", ethers.formatEther(await pool.reservePHRS()), "PHRS /",
    Number(await pool.reserveToken()) / 1e6, "pUSD");
  console.log("B pUSD:", Number(await token.balanceOf(B)) / 1e6, "| A pUSD:", Number(await token.balanceOf(A)) / 1e6);
  console.log("B PHRS:", ethers.formatEther(await provider.getBalance(B)), "| A PHRS:",
    ethers.formatEther(await provider.getBalance(A)));
  console.log("B spentToday:", ethers.formatEther(await router.spentTodayOf(B)), "| A spentToday:",
    ethers.formatEther(await router.spentTodayOf(A)));
}

main().catch((e) => { console.error(e); process.exit(1); });
