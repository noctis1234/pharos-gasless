// Top up the Track 2 router's sponsor pool from pack wallet A.
// Run: node scripts/run-atlantic.mjs topup-router-track2.js A
// Sends 0.005 PHRS to the router so it holds 0.01 PHRS total (0.005 funded
// at deploy by B + 0.005 here) — enough for the two 0.005 PHRS sponsored
// swaps in the evidence. Prints ONLY public info. Never print the key.
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const DEPLOY = require("../deployments/atlantic-track2.json");

async function main() {
  const [sender] = await ethers.getSigners();
  const routerAddr = DEPLOY.router.address;
  const amount = ethers.parseEther("0.005");
  console.log("sender (pack wallet A):", sender.address);
  console.log("router:", routerAddr);
  console.log("router balance before:", ethers.formatEther(await ethers.provider.getBalance(routerAddr)), "PHRS");
  const tx = await sender.sendTransaction({ to: routerAddr, value: amount });
  const rc = await tx.wait();
  console.log("top-up tx:", tx.hash, "block:", rc.blockNumber, "status:", rc.status);
  console.log("router balance after:", ethers.formatEther(await ethers.provider.getBalance(routerAddr)), "PHRS");
  console.log("router sponsorFunds:", ethers.formatEther(await (await ethers.getContractAt("GaslessSwapRouter", routerAddr)).sponsorFunds()), "PHRS");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
