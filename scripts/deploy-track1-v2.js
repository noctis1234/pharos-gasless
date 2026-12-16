// Deploy FeeCapSponsorV2 (compliant ISponsor) to Atlantic + live willPay
// preview evidence. Deployer/owner = pack wallet C. Prints ONLY public info.
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

const RPC = "https://atlantic.dplabs-internal.com";
const REGISTRY = "0x6971878d08a820dcd2ac83a879752788ade4f6c5";
const ENV = "/home/hatch/workspace/goals/pharos-build-gasless-developer-challenge/hidden_files/cohort_53.env";
const WARMUP = "/home/hatch/workspace/goals/pharos-build-gasless-developer-challenge/hidden_files/warmup-wallet.md";

function loadKeys() {
  const env = {};
  for (const line of fs.readFileSync(ENV, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.+)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  const warm = fs.readFileSync(WARMUP, "utf8").match(/0x[0-9a-fA-F]{64}/);
  return { A: env.PRIVATE_KEY_A, B: env.PRIVATE_KEY_B, C: env.PRIVATE_KEY_C, warmup: warm[0] };
}

const WILLPAY_ABI = [
  "function willPay((uint256 chainId, address sender, uint64 nonce, uint64 gasLimit, uint256 maxFeePerGas, uint256 maxPriorityFeePerGas, (address to, uint256 value, bytes data)[] calls, bytes payerData) ctx) returns (bool)",
  "function setAllowance(uint256 capPerEpoch, uint64 validUntilEpoch)",
  "function revoke()",
  "function setMaxGasPrice(uint256)",
  "function currentEpoch() view returns (uint64)",
  "function allowances(address) view returns (uint256,uint256,uint64,uint64,bool)",
  "function supportsInterface(bytes4) view returns (bool)",
];

function ctx(sender, gasLimit, nonce) {
  return {
    chainId: 688689n, sender, nonce: BigInt(nonce), gasLimit: BigInt(gasLimit),
    maxFeePerGas: ethers.parseUnits("10", "gwei"), maxPriorityFeePerGas: 0n,
    calls: [{ to: sender, value: 0n, data: "0x" }], payerData: "0x",
  };
}

async function main() {
  const keys = loadKeys();
  const provider = new ethers.JsonRpcProvider(RPC);
  const C = new ethers.Wallet(keys.C, provider);
  const B = new ethers.Wallet(keys.B, provider);
  const warm = new ethers.Wallet(keys.warmup, provider);
  console.log("deployer C:", C.address, ethers.formatEther(await provider.getBalance(C.address)), "PROS");

  const artifact = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "artifacts/contracts/FeeCapSponsorV2.sol/FeeCapSponsorV2.json"), "utf8"));
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, C);
  const c = await factory.deploy(REGISTRY);
  await c.waitForDeployment();
  const addr = await c.getAddress();
  const deployTx = c.deploymentTransaction();
  const receipt = await deployTx.wait();
  console.log("FeeCapSponsorV2 deployed:", addr);
  console.log("deploy tx:", deployTx.hash, "block:", receipt.blockNumber, "gasUsed:", receipt.gasUsed.toString());
  const code = await provider.getCode(addr);
  console.log("runtime size bytes:", (code.length - 2) / 2);

  const sponsor = new ethers.Contract(addr, WILLPAY_ABI, provider);
  console.log("supportsInterface ISponsor:", await sponsor.supportsInterface("0x1e0cf379"),
              "ERC165:", await sponsor.supportsInterface("0x01ffc9a7"),
              "0xffffffff:", await sponsor.supportsInterface("0xffffffff"));

  // Set 10 gwei cap in SponsorRegistry via wrapper (Code's tier).
  const capTx = await sponsor.connect(C).setMaxGasPrice(ethers.parseUnits("10", "gwei"));
  await capTx.wait();
  const registry = new ethers.Contract(REGISTRY,
    ["function maxGasPriceOf(address) view returns (uint256)",
     "function lockedBalanceOf(address) view returns (uint256)"], provider);
  console.log("setMaxGasPrice tx:", capTx.hash,
              "registry maxGasPriceOf:", ethers.formatUnits(await registry.maxGasPriceOf(addr), "gwei"), "gwei",
              "locked:", ethers.formatEther(await registry.lockedBalanceOf(addr)), "PROS");

  // B authorizes: 0.01 PROS per epoch, valid through epoch 8.
  const epoch = await sponsor.currentEpoch();
  const allowTx = await sponsor.connect(B).setAllowance(ethers.parseEther("0.01"), epoch + 7n);
  await allowTx.wait();
  console.log("B setAllowance tx:", allowTx.hash, "epoch:", epoch.toString());

  const preview = async (wallet, gasLimit, label) => {
    const nonce = await provider.getTransactionCount(wallet.address);
    const ok = await sponsor.connect(wallet).willPay.staticCall(ctx(wallet.address, gasLimit, nonce));
    console.log(`preview ${label}: willPay=${ok} (gasLimit=${gasLimit}, worst=${ethers.formatEther(BigInt(gasLimit) * ethers.parseUnits("10", "gwei"))} PROS)`);
    return ok;
  };
  await preview(B, 100_000, "B within cap 0.01");
  await preview(B, 2_000_000, "B over cap (worst 0.02 > 0.01)");

  // Warmup: authorize then revoke -> decline.
  const wAllow = await sponsor.connect(warm).setAllowance(ethers.parseEther("0.01"), epoch + 7n);
  await wAllow.wait();
  await preview(warm, 100_000, "warmup authorized");
  const wRevoke = await sponsor.connect(warm).revoke();
  await wRevoke.wait();
  console.log("warmup revoke tx:", wRevoke.hash);
  await preview(warm, 100_000, "warmup after revoke");

  const out = {
    network: "Pharos Atlantic Testnet", chainId: 688689, track: 1,
    contract: "FeeCapSponsorV2", address: addr, deployTxHash: deployTx.hash,
    deployBlock: receipt.blockNumber, deployer: C.address,
    registry: REGISTRY, maxGasPriceGwei: "10",
    runtimeSizeBytes: (code.length - 2) / 2,
    deployedAtUTC: new Date().toISOString(),
    explorer: `https://atlantic.pharosscan.xyz/address/${addr}`,
    evidence: {
      bSetAllowanceTx: allowTx.hash, warmupRevokeTx: wRevoke.hash, setMaxGasPriceTx: capTx.hash,
    },
  };
  fs.writeFileSync(path.join(__dirname, "..", "deployments", "atlantic-track1-v2.json"),
    JSON.stringify(out, null, 2));
  console.log("saved deployments/atlantic-track1-v2.json");
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
