// Deploy GaslessOnboarding (Track 3) to Pharos Atlantic Testnet.
// Deployer/sponsor = pack wallet C (DEPLOYER_PRIVATE_KEY env).
// Prints ONLY public info (addresses, tx hashes). Never print the key.
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  const before = await ethers.provider.getBalance(deployer.address);
  console.log("deployer (sponsor C):", deployer.address);
  console.log("deployer balance before:", ethers.formatEther(before), "PHRS");

  const Onboarding = await ethers.getContractFactory("GaslessOnboarding");
  const c = await Onboarding.deploy(ethers.parseEther("0.1"), {
    value: ethers.parseEther("0.005"),
  });
  await c.waitForDeployment();
  const addr = await c.getAddress();
  const deployTx = c.deploymentTransaction();
  const receipt = await deployTx.wait();
  const after = await ethers.provider.getBalance(deployer.address);

  console.log("GaslessOnboarding deployed at:", addr);
  console.log("deploy tx:", deployTx.hash, "block:", receipt.blockNumber);
  console.log("gas used:", receipt.gasUsed.toString());
  console.log("deployer balance after:", ethers.formatEther(after), "PHRS");
  console.log("contract balance:", ethers.formatEther(await ethers.provider.getBalance(addr)), "PHRS");
  console.log("sponsorQuota:", ethers.formatEther(await c.sponsorQuota()), "PHRS");

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 3,
    contract: "GaslessOnboarding",
    address: addr,
    deployTxHash: deployTx.hash,
    deployBlock: receipt.blockNumber,
    deployer: deployer.address,
    deployerRole: "sponsor (pack wallet C)",
    fundedWithPHRS: "0.005",
    sponsorQuotaPHRS: "0.1",
    feePerActionPHRS: "0.005",
    deployedAtUTC: new Date().toISOString(),
    explorer: `https://atlantic.pharosscan.xyz/address/${addr}`,
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "atlantic-track3.json"), JSON.stringify(out, null, 2));
  console.log("saved deployments/atlantic-track3.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
