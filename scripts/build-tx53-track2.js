// Build (but DO NOT SEND) the real native 0x53 sponsored transaction for
// Track 2's swap, using the shared lib/tx53.cjs sender.
// Run: node scripts/run-atlantic.mjs build-tx53-track2.js B
// Sender = pack wallet B, payer = the GaslessSwapRouter contract (which
// authorizes via willPay). The script:
//   1. builds the sponsoredSwap calldata for B's 0.001 PHRS swap,
//   2. signs the 0x53 tx as B and prints the raw tx + both digests,
//   3. runs the router's preflight() on the derived PaymentContext,
//   4. checks the SponsorRegistry vault (locked balance vs the water level),
//   5. STOPS: it never broadcasts the tx (no eth_sendRawTransaction call
//      exists in this file). A live 0x53 send is blocked by the water level
//      (20 PHRS locked at P=1 gwei; 40 PHRS at P=2 gwei) — see
//      track2/EVIDENCE.md §6. Once the vault is funded to the water level,
//      the printed raw tx can be broadcast with eth_sendRawTransaction.
// Prints ONLY public info (addresses, digests, raw tx). Never print the key.
const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");
const tx53 = require("../lib/tx53.cjs");

const DEPLOY = require("../deployments/atlantic-track2.json");
const SWAP_IN = ethers.parseEther("0.001");
const FEE = ethers.parseEther("0.005");
const MAX_FEE = 2000000000n; // 2 gwei — must be <= the vault max gas price
const GAS_LIMIT = 500000n;

async function main() {
  const provider = ethers.provider;
  const sender = (await ethers.getSigners())[0]; // pack wallet B
  const router = await ethers.getContractAt("GaslessSwapRouter", DEPLOY.router.address, sender);
  const senderKey = process.env.DEPLOYER_PRIVATE_KEY;
  if (!senderKey) throw new Error("DEPLOYER_PRIVATE_KEY is not set (run via run-atlantic.mjs)");

  const [quotedOut] = await router.estimateSwap(SWAP_IN);
  console.log("sender (B):", sender.address);
  console.log("payer (router):", DEPLOY.router.address);
  console.log("estimateSwap(0.001 PHRS):", Number(quotedOut) / 1e6, "pUSD");
  console.log("nonce:", await provider.getTransactionCount(sender.address));

  const data = router.interface.encodeFunctionData("sponsoredSwap", [
    sender.address,
    quotedOut,
    FEE,
  ]);
  const tx = {
    chainId: 688689n,
    nonce: BigInt(await provider.getTransactionCount(sender.address)),
    maxPriorityFeePerGas: 0n,
    maxFeePerGas: MAX_FEE,
    gasLimit: GAS_LIMIT,
    to: DEPLOY.router.address,
    value: SWAP_IN,
    data,
    accessList: [],
    payer: DEPLOY.router.address,
    payerData: "0x", // contract payer: authorization is willPay, not a signature
  };
  const signed = tx53.signSponsoredTx(tx, senderKey);
  console.log("senderDigest:", tx53.senderDigest(tx));
  console.log("recovered sender:", signed.sender);
  console.log("raw 0x53 tx:", signed.raw);
  console.log("tx hash:", signed.hash);

  // The exact context the node will pass to willPay.
  const ctx = tx53.paymentContext(signed, signed.sender);
  const [reason, reservation] = await router.preflight(ctx);
  const reasons = ["None", "SenderMismatch", "WrongChain", "NotSingleCall", "TargetNotAllowed", "SelectorNotAllowed", "UserMismatch", "FeeExceedsQuota", "MaxFeeTooHigh", "InsufficientLockedFunds", "SwapWouldFail", "ZeroSwapInput"];
  console.log("preflight decision:", reasons[Number(reason)], "| reservation:", ethers.formatEther(reservation), "PHRS");

  const locked = await router.lockedBalance();
  const maxGasPrice = await router.vaultMaxGasPrice();
  const water = tx53.waterLevel(MAX_FEE);
  console.log("registry lockedBalance:", ethers.formatEther(locked), "PHRS");
  console.log("vault maxGasPrice:", Number(maxGasPrice) / 1e9, "gwei");
  console.log("water level at P=2 gwei:", ethers.formatEther(water), "PHRS");
  console.log("water level MET:", locked >= water && locked > 0n ? "YES" : "NO — live 0x53 send BLOCKED (see track2/EVIDENCE.md §6)");
  console.log("BROADCAST: NOT SENT — this script builds only. Broadcast with eth_sendRawTransaction once the vault meets the water level.");

  const out = {
    network: "Pharos Atlantic Testnet",
    chainId: 688689,
    track: 2,
    mode: "native-0x53 (built, NOT broadcast)",
    sender: sender.address,
    payer: DEPLOY.router.address,
    router: DEPLOY.router.address,
    senderDigest: tx53.senderDigest(tx),
    rawTx: signed.raw,
    txHash: signed.hash,
    preflight: { reason: reasons[Number(reason)], reservationPHRS: ethers.formatEther(reservation) },
    vault: {
      lockedPHRS: ethers.formatEther(locked),
      maxGasPriceGwei: Number(maxGasPrice) / 1e9,
      waterLevelPHRS: ethers.formatEther(water),
      waterLevelMet: locked >= water && locked > 0n,
    },
    builtAtUTC: new Date().toISOString(),
  };
  const dir = path.join(__dirname, "..", "deployments");
  fs.writeFileSync(path.join(dir, "tx53-track2.json"), JSON.stringify(out, null, 2));
  console.log("saved deployments/tx53-track2.json");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
