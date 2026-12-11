// Pharos native sponsored transactions (EIP-2718 type 0x53): encoding, both
// signing digests, signing and decoding. Shared by Tracks 1, 2 and 3.
//
// Follows the official Sponsored Transactions proposal
// (PharosNetwork/pharos-proposal, proposals/sponsored_transaction.md) and is
// cross-checked against the reference implementation
// (TriplePlayLabs/pharos-gasless, cli/lib/tx53.ts) and the proposal's own
// test vector (chain 1337) — see test/tx53.test.js.
//
//   Signed payload = 14 RLP fields in order:
//     chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, gasLimit,
//     to, value, data, accessList, payer, payerData, yParity, r, s
//   Raw tx = 0x53 || RLP([...14 fields...]).
//   Sender digest = keccak256(0x53 || RLP([chainId, nonce, tip, maxFee,
//     gasLimit, to, value, data, accessList, payer, payerData])) — 11 fields.
//   EOA payer digest = keccak256(0x53 || 0x00 || RLP([chainId, sender,
//     nonce, tip, maxFee, gasLimit])) — note the 0x00
//     PAYER_AUTHORIZATION_MAGIC byte after 0x53. payerData for an EOA payer
//     is 65 bytes r || s || yParity.
//
//   UNRESOLVED DISCREPANCY (2026-12-11): the Step 2 starter kit's agent
//   skill (code-tsao/pharos-sponsored-tx-challenge-starter-kit,
//   skills/pharos-sponsored-tx/SKILL.md) documents a 9-field EOA payer
//   digest that also includes to/value/data. This module implements the
//   6-field formula from the official proposal
//   (PharosNetwork/pharos-proposal, proposals/sponsored_transaction.md),
//   and the proposal's own test vector passes with it (see
//   test/tx53.test.js). No EOA-payer 0x53 transaction has been broadcast
//   from this repo — do not broadcast one until the digest is re-verified
//   against a known-good EOA payer. The live Step 2 evidence in
//   step2-evidence/ used the contract-payer path (ChallengeSponsor as
//   payer), which does not depend on this digest.
//   Contract payer: the node calls willPay(PaymentContext); see
//     contracts/ISponsor.sol. willPay selector / ERC-165 id 0x1e0cf379.
//
// Rules enforced here (spec §"Transaction validity"): uint64 bounds for
// chainId/nonce/fees/gasLimit; maxFeePerGas >= maxPriorityFeePerGas;
// payer != zero address; low-s signatures (EIP-2); exactly 14 fields on
// decode. The sender must be an EOA (empty code or delegation code); a
// brand-new sender account needs 0.001 PHRS first (activation).
//
// Uses ethers v6 (already a project dependency). No private key is ever
// printed by this module.
"use strict";

const { ethers } = require("ethers");

const TX_TYPE = 0x53;
const TX_TYPE_HEX = "0x53";
const PAYER_AUTHORIZATION_MAGIC = "0x00";
const SECP256K1_N = BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141");
const UINT64_MAX = 2n ** 64n - 1n;

// Atlantic SponsorRegistry (code confirmed on-chain 2026-12-09).
const SPONSOR_REGISTRY = "0x6971878D08a820dCd2ac83a879752788aDE4F6C5";
// Atlantic chain parameters for the water level W = min(M * G * P, 2^256-1).
const ATLANTIC_CHAIN_ID = 688689;
const ATLANTIC_MAX_TXS_PER_BLOCK = 1000;
const ATLANTIC_MAX_GAS_PER_TX = 20_000_000;

/** Canonical RLP scalar: minimal big-endian bytes, zero is the empty string. */
function rlpInt(value) {
  const v = BigInt(value);
  if (v < 0n) throw new Error(`cannot RLP-encode a negative integer: ${v}`);
  if (v === 0n) return "0x";
  return ethers.toBeHex(v);
}

function rlpAccessList(list) {
  return (list || []).map((e) => [
    ethers.getAddress(e.address).toLowerCase(),
    (e.storageKeys || []).map((k) => k),
  ]);
}

function assertFields(tx) {
  for (const [name, v] of [
    ["chainId", tx.chainId],
    ["nonce", tx.nonce],
    ["maxPriorityFeePerGas", tx.maxPriorityFeePerGas],
    ["maxFeePerGas", tx.maxFeePerGas],
    ["gasLimit", tx.gasLimit],
  ]) {
    const b = BigInt(v);
    if (b < 0n || b > UINT64_MAX) throw new Error(`${name} must fit an unsigned 64-bit integer`);
  }
  if (BigInt(tx.maxFeePerGas) < BigInt(tx.maxPriorityFeePerGas)) {
    throw new Error("maxFeePerGas must be >= maxPriorityFeePerGas");
  }
  if (BigInt(tx.payer) === 0n) throw new Error("payer must not be the zero address");
  if (BigInt(tx.value) < 0n) throw new Error("value must not be negative");
}

function unsignedList(tx) {
  return [
    rlpInt(tx.chainId),
    rlpInt(tx.nonce),
    rlpInt(tx.maxPriorityFeePerGas),
    rlpInt(tx.maxFeePerGas),
    rlpInt(tx.gasLimit),
    tx.to === null || tx.to === undefined ? "0x" : ethers.getAddress(tx.to).toLowerCase(),
    rlpInt(tx.value),
    tx.data,
    rlpAccessList(tx.accessList),
    ethers.getAddress(tx.payer).toLowerCase(),
    tx.payerData,
  ];
}

/** keccak256(0x53 || rlp([chain_id … payer, payer_data])): what the sender signs. */
function senderDigest(tx) {
  assertFields(tx);
  return ethers.keccak256(ethers.concat([TX_TYPE_HEX, ethers.encodeRlp(unsignedList(tx))]));
}

/** keccak256(0x53 || 0x00 || rlp([chain_id, sender, nonce, tip, max_fee, gas_limit])): what an EOA payer signs. */
function payerDigest(tx, sender) {
  const list = [
    rlpInt(tx.chainId),
    ethers.getAddress(sender).toLowerCase(),
    rlpInt(tx.nonce),
    rlpInt(tx.maxPriorityFeePerGas),
    rlpInt(tx.maxFeePerGas),
    rlpInt(tx.gasLimit),
  ];
  return ethers.keccak256(
    ethers.concat([TX_TYPE_HEX, PAYER_AUTHORIZATION_MAGIC, ethers.encodeRlp(list)])
  );
}

function assertLowS(sig) {
  const r = BigInt(sig.r);
  const s = BigInt(sig.s);
  if (r === 0n || r >= SECP256K1_N) throw new Error("signature r out of range");
  if (s === 0n || s > SECP256K1_N / 2n) throw new Error("signature s must be in the lower half (EIP-2)");
}

/** Serializes fields plus the sender signature into the 0x53 envelope. */
function serializeSponsoredTx(tx, sig) {
  assertFields(tx);
  assertLowS(sig);
  const yParity = BigInt(sig.yParity);
  if (yParity !== 0n && yParity !== 1n) throw new Error("y_parity must be 0 or 1");
  const list = [...unsignedList(tx), rlpInt(yParity), rlpInt(sig.r), rlpInt(sig.s)];
  return ethers.hexlify(ethers.concat([TX_TYPE_HEX, ethers.encodeRlp(list)]));
}

/** Signs a 0x53 transaction as the sender. A contract payer authorizes on-chain via willPay. */
function signSponsoredTx(tx, senderPrivateKey) {
  const digest = senderDigest(tx);
  const key = new ethers.SigningKey(senderPrivateKey);
  const sig = key.sign(digest);
  // ethers signs canonically low-s; enforce it explicitly (spec requires it).
  assertLowS(sig);
  const signature = {
    yParity: sig.yParity === 1 ? 1 : 0,
    r: BigInt(sig.r),
    s: BigInt(sig.s),
  };
  const raw = serializeSponsoredTx(tx, signature);
  const sender = ethers.recoverAddress(digest, sig);
  return { ...tx, signature, sender, raw, hash: ethers.keccak256(raw) };
}

/** Builds the 65-byte EOA payer authorization r || s || y_parity (y_parity as 0x00 / 0x01). */
function signAsEoaPayer(tx, sender, payerPrivateKey) {
  const key = new ethers.SigningKey(payerPrivateKey);
  const sig = key.sign(payerDigest(tx, sender));
  assertLowS(sig);
  const r = ethers.zeroPadValue(sig.r, 32);
  const s = ethers.zeroPadValue(sig.s, 32);
  const y = sig.yParity === 1 ? "0x01" : "0x00";
  return ethers.hexlify(ethers.concat([r, s, y]));
}

function asHex(item, name) {
  if (typeof item !== "string") throw new Error(`field ${name} must be a byte string`);
  return item;
}

function asInt(item, name) {
  const hex = asHex(item, name);
  if (hex.length > 4 && hex.startsWith("0x00")) {
    throw new Error(`field ${name} has a leading zero byte`);
  }
  return hex === "0x" ? 0n : BigInt(hex);
}

function asAddress(item, name) {
  const hex = asHex(item, name);
  if (hex.length !== 42) throw new Error(`field ${name} must be 20 bytes`);
  return ethers.getAddress(hex);
}

/** Decodes a 0x53 envelope and recovers the sender. Rejects anything but exactly 14 fields. */
function decodeSponsoredTx(raw) {
  const rawHex = typeof raw === "string" ? raw : ethers.hexlify(raw);
  if (!rawHex.toLowerCase().startsWith("0x53")) throw new Error("not a 0x53 transaction");
  const fields = ethers.decodeRlp("0x" + rawHex.slice(4));
  if (!Array.isArray(fields) || fields.length !== 14) {
    throw new Error(
      `expected 14 RLP fields, got ${Array.isArray(fields) ? fields.length : "a byte string"}`
    );
  }
  const accessRaw = fields[8];
  if (!Array.isArray(accessRaw)) throw new Error("access_list must be a list");
  const toHex = asHex(fields[5], "to");
  const tx = {
    chainId: asInt(fields[0], "chain_id"),
    nonce: asInt(fields[1], "nonce"),
    maxPriorityFeePerGas: asInt(fields[2], "max_priority_fee_per_gas"),
    maxFeePerGas: asInt(fields[3], "max_fee_per_gas"),
    gasLimit: asInt(fields[4], "gas_limit"),
    to: toHex === "0x" ? null : asAddress(toHex, "to"),
    value: asInt(fields[6], "value"),
    data: asHex(fields[7], "data"),
    accessList: accessRaw.map((entry) => {
      if (!Array.isArray(entry) || entry.length !== 2 || !Array.isArray(entry[1])) {
        throw new Error("malformed access_list entry");
      }
      return {
        address: asAddress(entry[0], "access_list.address"),
        storageKeys: entry[1].map((k) => asHex(k, "access_list.storage_key")),
      };
    }),
    payer: asAddress(fields[9], "payer"),
    payerData: asHex(fields[10], "payer_data"),
  };
  const yParity = asInt(fields[11], "y_parity");
  if (yParity !== 0n && yParity !== 1n) throw new Error("y_parity must be 0 or 1");
  const signature = {
    yParity: yParity === 1n ? 1 : 0,
    r: asInt(fields[12], "r"),
    s: asInt(fields[13], "s"),
  };
  assertLowS(signature);
  const sender = ethers.recoverAddress(senderDigest(tx), {
    r: ethers.zeroPadValue(ethers.toBeHex(signature.r), 32),
    s: ethers.zeroPadValue(ethers.toBeHex(signature.s), 32),
    yParity: signature.yParity,
  });
  return { ...tx, signature, sender, raw: rawHex, hash: ethers.keccak256(rawHex) };
}

/** Recovers the EOA payer from a 65-byte r || s || y_parity authorization. */
function recoverEoaPayer(tx, sender) {
  const data = tx.payerData;
  if (data.length !== 2 + 65 * 2) throw new Error("EOA payer_data must be exactly 65 bytes");
  const yByte = data.slice(130, 132);
  if (yByte !== "00" && yByte !== "01") throw new Error("payer y_parity must be 0x00 or 0x01");
  const r = BigInt("0x" + data.slice(2, 66));
  const s = BigInt("0x" + data.slice(66, 130));
  assertLowS({ yParity: 0, r, s });
  return ethers.recoverAddress(payerDigest(tx, sender), {
    r: ethers.zeroPadValue(ethers.toBeHex(r), 32),
    s: ethers.zeroPadValue(ethers.toBeHex(s), 32),
    yParity: yByte === "01" ? 1 : 0,
  });
}

/**
 * Water level W = min(M * G * P, 2^256-1) for a vault max gas price P (wei).
 * On Atlantic M=1000, G=20,000,000. At P=1 gwei, W = 20 PHRS.
 * A vault must have withdraw_pending_amount = 0 AND lock_balance >= W.
 */
function waterLevel(maxGasPriceWei) {
  const p = BigInt(maxGasPriceWei);
  const w = BigInt(ATLANTIC_MAX_TXS_PER_BLOCK) * BigInt(ATLANTIC_MAX_GAS_PER_TX) * p;
  const max = 2n ** 256n - 1n;
  return w > max ? max : w;
}

/**
 * Builds the PaymentContext the node passes to willPay, from a 0x53 tx's
 * fields and the recovered sender. `calls` has exactly one element: the
 * tx's destination, value and data.
 */
function paymentContext(tx, sender) {
  return {
    chainId: BigInt(tx.chainId),
    sender: ethers.getAddress(sender),
    nonce: BigInt(tx.nonce),
    gasLimit: BigInt(tx.gasLimit),
    maxFeePerGas: BigInt(tx.maxFeePerGas),
    maxPriorityFeePerGas: BigInt(tx.maxPriorityFeePerGas),
    calls: [
      {
        to: tx.to === null ? ethers.ZeroAddress : ethers.getAddress(tx.to),
        value: BigInt(tx.value),
        data: tx.data,
      },
    ],
    payerData: tx.payerData,
  };
}

module.exports = {
  TX_TYPE,
  TX_TYPE_HEX,
  PAYER_AUTHORIZATION_MAGIC,
  SPONSOR_REGISTRY,
  ATLANTIC_CHAIN_ID,
  ATLANTIC_MAX_TXS_PER_BLOCK,
  ATLANTIC_MAX_GAS_PER_TX,
  rlpInt,
  assertFields,
  senderDigest,
  payerDigest,
  serializeSponsoredTx,
  signSponsoredTx,
  signAsEoaPayer,
  decodeSponsoredTx,
  recoverEoaPayer,
  waterLevel,
  paymentContext,
};
