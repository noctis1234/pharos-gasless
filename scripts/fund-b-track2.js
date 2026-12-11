// One-off: fund pack wallet B from pack wallet A for the Track 2 evidence.
// B (deployer/sponsor) was depleted by deployment costs (0.000712 PHRS left)
// and the evidence needs B to front two 0.001 PHRS swap values + gas.
// Run: node scripts/run-atlantic.mjs fund-b-track2.js A
// Prints ONLY public info. Never print the key.
const { ethers } = require("hardhat");

const B = "0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD";
const AMOUNT = ethers.parseEther("0.004");

async function main() {
  const [sender] = await ethers.getSigners();
  console.log("sender (pack wallet A):", sender.address);
  console.log("sender balance before:", ethers.formatEther(await ethers.provider.getBalance(sender.address)), "PHRS");
  console.log("B balance before:", ethers.formatEther(await ethers.provider.getBalance(B)), "PHRS");
  const tx = await sender.sendTransaction({ to: B, value: AMOUNT });
  const rc = await tx.wait();
  console.log("fund tx:", tx.hash, "block:", rc.blockNumber, "status:", rc.status);
  console.log("sender balance after:", ethers.formatEther(await ethers.provider.getBalance(sender.address)), "PHRS");
  console.log("B balance after:", ethers.formatEther(await ethers.provider.getBalance(B)), "PHRS");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
