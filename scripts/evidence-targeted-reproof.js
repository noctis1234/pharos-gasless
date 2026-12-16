// Live re-proof through TargetedSponsor after allowlisting (Dec 16):
// Track 2 sponsored swap + Track 3 sponsored onboarding + replay rejection.
// Payer = TargetedSponsor (contract payer); senders pay no gas.
// Prints ONLY public info. Keys read from local env files, never printed.
const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");
const { signSponsoredTx } = require("../lib/tx53.cjs");

const RPC = "https://atlantic.dplabs-internal.com";
const TARGETED = "0x78e4F60a08118F57b63f063bAC296cC38a4adA66";
const ROUTER = "0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA";
const ONBOARDING = "0xD93Db5BB7A42673843d677DEEA9eF56167B114ce";
const PUSD = "0x20Ddc876673BCd3C15e084c6B271abde9855162a";
const ENV = "/home/hatch/workspace/goals/pharos-build-gasless-developer-challenge/hidden_files/cohort_53.env";

function loadKeys() {
  const env = {};
  for (const line of fs.readFileSync(ENV, "utf8").split("\n")) {
    const m = line.match(/^([A-Z_]+)=(.+)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

async function sendSponsored(provider, senderWallet, senderKey, to, data, value, gasLimit) {
  const nonce = await provider.getTransactionCount(senderWallet.address, "pending");
  const tx = {
    chainId: 688689, nonce,
    maxPriorityFeePerGas: 0n,
    maxFeePerGas: ethers.parseUnits("10", "gwei"),
    gasLimit: BigInt(gasLimit),
    to, value, data, accessList: [],
    payer: TARGETED, payerData: "0x",
  };
  const signed = signSponsoredTx(tx, senderKey);
  const hash = await provider.send("eth_sendRawTransaction", [signed.raw]);
  let receipt = null;
  for (let i = 0; i < 60 && !receipt; i++) {
    receipt = await provider.getTransactionReceipt(hash);
    if (!receipt) await new Promise((r) => setTimeout(r, 2000));
  }
  return { hash, receipt };
}

async function main() {
  const keys = loadKeys();
  const provider = new ethers.JsonRpcProvider(RPC);
  const A = new ethers.Wallet(keys.PRIVATE_KEY_A, provider);
  const B = new ethers.Wallet(keys.PRIVATE_KEY_B, provider);
  const results = { dateUTC: new Date().toISOString(), payer: TARGETED };

  // ---- Track 2: B swaps 0.001 PROS, TargetedSponsor pays gas ----
  const routerIface = new ethers.Interface([
    "function sponsoredSwap(address user, uint256 minAmountOut, uint256 fee) payable returns (uint256)",
  ]);
  const pusd = new ethers.Contract(PUSD, ["function balanceOf(address) view returns (uint256)"], provider);
  const bBefore = await provider.getBalance(B.address);
  const pusdBefore = await pusd.balanceOf(B.address);
  const swapData = routerIface.encodeFunctionData("sponsoredSwap",
    [B.address, 0n, ethers.parseEther("0.005")]);
  const swap = await sendSponsored(provider, B, keys.PRIVATE_KEY_B,
    ROUTER, swapData, ethers.parseEther("0.001"), 300_000);
  const bAfter = await provider.getBalance(B.address);
  const pusdAfter = await pusd.balanceOf(B.address);
  console.log("Track2 sponsored swap tx:", swap.hash, "block:", swap.receipt.blockNumber,
              "status:", swap.receipt.status, "gasUsed:", swap.receipt.gasUsed.toString());
  console.log("  B PROS delta:", ethers.formatEther(bAfter - bBefore),
              "(value -0.001, gas 0 expected)");
  console.log("  B pUSD delta:", ethers.formatEther(pusdAfter - pusdBefore));
  results.track2 = { tx: swap.hash, block: swap.receipt.blockNumber, status: swap.receipt.status,
    gasUsed: swap.receipt.gasUsed.toString(),
    senderProsDelta: ethers.formatEther(bAfter - bBefore),
    senderPusdDelta: ethers.formatEther(pusdAfter - pusdBefore) };

  // ---- Track 3: fresh user signs action, A submits via TargetedSponsor ----
  const fresh = ethers.Wallet.createRandom();
  const actionId = ethers.id("create-profile");
  const data = ethers.id("profile:hoang-nguyen-track3-reproof");
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const fee = ethers.parseEther("0.005");
  const domain = { name: "GaslessOnboarding", version: "1", chainId: 688689, verifyingContract: ONBOARDING };
  const types = { SignedAction: [
    { name: "user", type: "address" }, { name: "actionId", type: "bytes32" },
    { name: "data", type: "bytes32" }, { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" }, { name: "fee", type: "uint256" } ] };
  const value = { user: fresh.address, actionId, data, nonce: 0n, deadline, fee };
  const signature = await fresh.signTypedData(domain, types, value);

  const obIface = new ethers.Interface([
    "function executeSignedAction(address user, bytes32 actionId, bytes32 data, uint256 nonce, uint256 deadline, uint256 fee, bytes signature)",
    "function onboarded(address) view returns (bool)",
    "function nonces(address) view returns (uint256)",
  ]);
  const callData = obIface.encodeFunctionData("executeSignedAction",
    [fresh.address, actionId, data, 0n, deadline, fee, signature]);

  const aBefore = await provider.getBalance(A.address);
  const onboard = await sendSponsored(provider, A, keys.PRIVATE_KEY_A,
    ONBOARDING, callData, 0n, 300_000);
  const aAfter = await provider.getBalance(A.address);
  const ob = new ethers.Contract(ONBOARDING, obIface, provider);
  console.log("Track3 sponsored onboarding tx:", onboard.hash, "block:", onboard.receipt.blockNumber,
              "status:", onboard.receipt.status, "gasUsed:", onboard.receipt.gasUsed.toString());
  console.log("  fresh user:", fresh.address, "onboarded:", await ob.onboarded(fresh.address),
              "nonce now:", (await ob.nonces(fresh.address)).toString(),
              "fresh user balance:", ethers.formatEther(await provider.getBalance(fresh.address)),
              "txCount:", await provider.getTransactionCount(fresh.address));
  console.log("  relayer A PROS delta:", ethers.formatEther(aAfter - aBefore), "(0 expected)");
  results.track3 = { tx: onboard.hash, block: onboard.receipt.blockNumber, status: onboard.receipt.status,
    gasUsed: onboard.receipt.gasUsed.toString(), freshUser: fresh.address,
    relayerProsDelta: ethers.formatEther(aAfter - aBefore) };

  // ---- Replay: same signed action again -> must revert ----
  const replay = await sendSponsored(provider, A, keys.PRIVATE_KEY_A,
    ONBOARDING, callData, 0n, 300_000);
  console.log("Track3 replay tx:", replay.hash, "block:", replay.receipt.blockNumber,
              "status:", replay.receipt.status, "(0 = rejected as expected)");
  results.track3Replay = { tx: replay.hash, block: replay.receipt.blockNumber, status: replay.receipt.status };

  fs.writeFileSync(path.join(__dirname, "..", "deployments", "evidence-targeted-sponsor-reproof.json"),
    JSON.stringify(results, null, 2));
  console.log("saved deployments/evidence-targeted-sponsor-reproof.json");
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
