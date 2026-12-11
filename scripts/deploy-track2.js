// Deploy Track 2 (Gasless Swap Router) to Pharos Atlantic Testnet.
// Deployer/sponsor = pack wallet B (DEPLOYER_PRIVATE_KEY env, selected with
// `node scripts/run-atlantic.mjs deploy-track2.js B`).
// Deploys MockToken (pUSD) + SimplePool + GaslessSwapRouter (real Atlantic
// SponsorRegistry), seeds the pool with 0.008 PHRS + 8 pUSD, and funds the
// router with 0.005 PHRS. Pack wallet A tops the router up separately
// (scripts/topup-router-track2.js) so it holds 0.01 PHRS for the two
// 0.005 PHRS sponsored swaps in the evidence.
// Prints ONLY public info (addresses, tx hashes). Never print the key.
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

const REGISTRY = "0x6971878D08a820dCd2ac83a879752788aDE4F6C5"; // Atlantic SponsorRegistry
const SEED_PHRS = ethers.parseEther("0.008");
const SEED_PUSD = 8_000_000n; // 8 pUSD (6 decimals) => ~1 PHRS = 1000 pUSD

async function main() {
  const [deployer] = await ethers.getSigners();
  const before = await ethers.provider.getBalance(deployer.address);
  console.log("deployer (sponsor B):", deployer.address);
  console.log("deployer balance before:", ethers.formatEther(before), "PHRS");

  const Token = await ethers.getContractFactory("MockToken");
  const token = await Token.deploy();
  await token.waitForDeployment();
  const tokenAddr = await token.getAddress();
  console.log("MockToken (pUSD) deployed at:", tokenAddr, "tx:", token.deploymentTransaction().hash);

  const Pool = await ethers.getContractFactory("SimplePool");
  const pool = await Pool.deploy(tokenAddr);
  await pool.waitForDeployment();
  const poolAddr = await pool.getAddress();
  console.log("SimplePool deployed at:", poolAddr, "tx:", pool.deploymentTransaction().hash);

  const Router = await ethers.getContractFactory("GaslessSwapRouter");
  const router = await Router.deploy(poolAddr, REGISTRY, ethers.parseEther("0.1"), {
    value: ethers.parseEther("0.005"),
  });
  await router.waitForDeployment();
  const routerAddr = await router.getAddress();
  const deployTx = router.deploymentTransaction();
  const receipt = await deployTx.wait();
  console.log("GaslessSwapRouter deployed at:", routerAddr);
  console.log("deploy tx:", deployTx.hash, "block:", receipt.blockNumber, "gas:", receipt.gasUsed.toString());

  // Seed the pool: approve pUSD, add PHRS + pUSD liquidity.
  await (await token.approve(poolAddr, SEED_PUSD)).wait();
  const seedTx = await pool.addLiquidity(SEED_PUSD, { value: SEED_PHRS });
  const seedReceipt = await seedTx.wait();
  console.log("pool seeded: 0.008 PHRS + 8 pUSD, tx:", seedTx.hash, "block:", seedReceipt.blockNumber);

  console.log("router sponsorQuota:", ethers.formatEther(await router.sponsorQuota()), "PHRS");
  console.log("router balance:", ethers.formatEther(await ethers.provider.getBalance(routerAddr)), "PHRS");
  console.log("router lockedBalance (registry):", ethers.formatEther(await router.lockedBalance()), "PHRS");
  console.log("router supportsInterface(0x1e0cf379):", await router.supportsInterface("0x1e0cf379"));
  // Configure the vault's max gas price (2 gwei) so the router is ready for
  // native sponsorship except for the water level (20 PHRS locked, see
  // track2/EVIDENCE.md §6). No funds are locked: locking a few hundredths of
  // a PHRS would strand them without meeting the water level.
  const maxGasTx = await router.setVaultMaxGasPrice(2000000000n);
  await maxGasTx.wait();
  console.log("vault max gas price set to 2 gwei, tx:", maxGasTx.hash);
  console.log("router vaultMaxGasPrice:", ethers.formatEther(await router.vaultMaxGasPrice()), "PHRS (2 gwei)");
  console.log("pool reserves:", ethers.formatEther(await pool.reservePHRS()), "PHRS /",
    Number(await pool.reserveToken()) / 1e6, "pUSD");
  const [quotedOut] = await router.estimateSwap(ethers.parseEther("0.001"));
  console.log("estimateSwap(0.001 PHRS):", Number(quotedOut) / 1e6, "pUSD out, fee 0.005 PHRS");
  const after = await ethers.provider.getBalance(deployer.address);
  console.log("deployer balance after:", ethers.formatEther(after), "PHRS");

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 2,
    token: { name: "Pharos Test Dollar", symbol: "pUSD", decimals: 6, address: tokenAddr },
    pool: { contract: "SimplePool", address: poolAddr, seedPHRS: "0.008", seedPUSD: "8" },
    router: {
      contract: "GaslessSwapRouter",
      address: routerAddr,
      deployTxHash: deployTx.hash,
      deployBlock: receipt.blockNumber,
      registry: REGISTRY,
      sponsorQuotaPHRS: "0.1",
      fundedWithPHRS: "0.005",
      feePerSwapPHRS: "0.005",
      swapInputPHRS: "0.001",
    },
    deployer: deployer.address,
    deployerRole: "sponsor / owner (pack wallet B)",
    deployedAtUTC: new Date().toISOString(),
    explorer: `https://atlantic.pharosscan.xyz/address/${routerAddr}`,
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "atlantic-track2.json"), JSON.stringify(out, null, 2));
  console.log("saved deployments/atlantic-track2.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
