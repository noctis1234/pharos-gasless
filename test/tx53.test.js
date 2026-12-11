const { expect } = require("chai");
const { ethers } = require("hardhat");
const tx53 = require("../lib/tx53.cjs");

// Official test vector from the Sponsored Transactions proposal
// (PharosNetwork/pharos-proposal, proposals/sponsored_transaction.md,
// "Test Cases" §6). It asserts encoding + EOA signature recovery only.
const VECTOR = {
  chainId: 1337n,
  nonce: 0n,
  maxPriorityFeePerGas: 1n,
  maxFeePerGas: 10n,
  gasLimit: 50000n,
  to: null,
  value: 0n,
  data: "0x6000",
  accessList: [],
  sender: "0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a",
  payer: "0x1563915e194d8cfba1943570603f7606a3115508",
  payerDigest: "0xa869aff4d1e5e7842591555af8f4d4ae957f4f16ce67846dae43ce4917401143",
  payerData:
    "0x8db884349cab407ff72e20e2210dce9c197fb20972669e5229c63b6797a9786813be0756a50d40116344bea784813e3edc06c12297b69c28bb517609c3da324f00",
  senderDigest: "0xbcdd6a47eb61aebd0bf0c10495715e0b79117e7574f9c29232a13c1dd469e761",
  raw: "0x53f8aa82053980010a82c3508080826000c0941563915e194d8cfba1943570603f7606a3115508b8418db884349cab407ff72e20e2210dce9c197fb20972669e5229c63b6797a9786813be0756a50d40116344bea784813e3edc06c12297b69c28bb517609c3da324f0001a095792930f25103b264d0214d94b1474761e60ac682fcf4fb872025f7fc0464d0a04ada0eb20f64b5be56c19f9c34fcf026079129a9393da5d5171ab398a1d441eb",
  hash: "0xc66e09ea428485b2dbf61a7c74b39acaf302aa8670b3dd7d4f212c06709607fe",
};

function vectorTx() {
  return {
    chainId: VECTOR.chainId,
    nonce: VECTOR.nonce,
    maxPriorityFeePerGas: VECTOR.maxPriorityFeePerGas,
    maxFeePerGas: VECTOR.maxFeePerGas,
    gasLimit: VECTOR.gasLimit,
    to: VECTOR.to,
    value: VECTOR.value,
    data: VECTOR.data,
    accessList: VECTOR.accessList,
    payer: VECTOR.payer,
    payerData: VECTOR.payerData,
  };
}

describe("tx53 — Pharos native sponsored transactions (type 0x53)", function () {
  describe("official proposal test vector (chain 1337)", function () {
    it("reproduces the published sender digest exactly", function () {
      expect(tx53.senderDigest(vectorTx())).to.equal(VECTOR.senderDigest);
    });

    it("reproduces the published payer digest exactly (0x00 magic byte)", function () {
      expect(tx53.payerDigest(vectorTx(), VECTOR.sender)).to.equal(VECTOR.payerDigest);
    });

    it("decodes the published signed tx: fields, sender, payer, hash, re-encode", async function () {
      const d = tx53.decodeSponsoredTx(VECTOR.raw);
      expect(d.chainId).to.equal(VECTOR.chainId);
      expect(d.nonce).to.equal(0n);
      expect(d.maxPriorityFeePerGas).to.equal(1n);
      expect(d.maxFeePerGas).to.equal(10n);
      expect(d.gasLimit).to.equal(50000n);
      expect(d.to).to.equal(null);
      expect(d.value).to.equal(0n);
      expect(d.data).to.equal("0x6000");
      expect(d.accessList).to.deep.equal([]);
      expect(d.payer.toLowerCase()).to.equal(VECTOR.payer.toLowerCase());
      expect(d.payerData.toLowerCase()).to.equal(VECTOR.payerData.toLowerCase());
      expect(d.sender.toLowerCase()).to.equal(VECTOR.sender.toLowerCase());
      expect(d.hash.toLowerCase()).to.equal(VECTOR.hash.toLowerCase());
      // Decoding and re-encoding produce the same signed transaction.
      expect(d.raw.toLowerCase()).to.equal(VECTOR.raw.toLowerCase());
      // The recovered payer from payer_data is the published payer.
      expect((await tx53.recoverEoaPayer(d, d.sender)).toLowerCase()).to.equal(
        VECTOR.payer.toLowerCase()
      );
    });

    it("the payer digest changes when a payer-bound field changes, but not when only to/value/data change", function () {
      const base = tx53.payerDigest(vectorTx(), VECTOR.sender);
      expect(tx53.payerDigest({ ...vectorTx(), nonce: 1n }, VECTOR.sender)).to.not.equal(base);
      expect(tx53.payerDigest({ ...vectorTx(), maxFeePerGas: 11n }, VECTOR.sender)).to.not.equal(
        base
      );
      expect(tx53.payerDigest({ ...vectorTx(), gasLimit: 60000n }, VECTOR.sender)).to.not.equal(
        base
      );
      // to / value / data are NOT payer-bound.
      expect(
        tx53.payerDigest({ ...vectorTx(), to: "0x0000000000000000000000000000000000000001", value: 5n, data: "0x1234" }, VECTOR.sender)
      ).to.equal(base);
      // ...but they DO change the sender digest.
      expect(
        tx53.senderDigest({ ...vectorTx(), to: "0x0000000000000000000000000000000000000001", value: 5n, data: "0x1234" })
      ).to.not.equal(VECTOR.senderDigest);
    });

    it("domain separation: a sender signature does not validate as a payer signature", function () {
      // The sender digest and the payer digest for the same tx differ
      // (different preimage: 0x53 vs 0x53 || 0x00 and different fields).
      expect(tx53.senderDigest(vectorTx())).to.not.equal(tx53.payerDigest(vectorTx(), VECTOR.sender));
    });
  });

  describe("round-trip with fresh wallets", function () {
    it("signs (EOA payer), serializes, decodes and recovers sender + payer", async function () {
      const senderWallet = ethers.Wallet.createRandom();
      const payerWallet = ethers.Wallet.createRandom();
      const routerAddr = ethers.Wallet.createRandom().address;
      const tx = {
        chainId: 688689n,
        nonce: 0n,
        maxPriorityFeePerGas: 1000000000n,
        maxFeePerGas: 1000000000n,
        gasLimit: 500000n,
        to: routerAddr,
        value: ethers.parseEther("0.001"),
        data: "0x12345678",
        accessList: [],
        payer: payerWallet.address,
        payerData: "0x",
      };
      tx.payerData = tx53.signAsEoaPayer(tx, senderWallet.address, payerWallet.privateKey);
      expect(tx.payerData.length).to.equal(2 + 65 * 2);
      const signed = tx53.signSponsoredTx(tx, senderWallet.privateKey);
      expect(signed.sender.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
      expect(signed.hash).to.equal(ethers.keccak256(signed.raw));

      const decoded = tx53.decodeSponsoredTx(signed.raw);
      expect(decoded.sender.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
      expect(decoded.payer.toLowerCase()).to.equal(payerWallet.address.toLowerCase());
      expect(decoded.value).to.equal(ethers.parseEther("0.001"));
      expect(decoded.to.toLowerCase()).to.equal(routerAddr.toLowerCase());
      expect((await tx53.recoverEoaPayer(decoded, decoded.sender)).toLowerCase()).to.equal(
        payerWallet.address.toLowerCase()
      );
      // Re-encoding the decoded tx reproduces the same raw bytes.
      const re = tx53.serializeSponsoredTx(decoded, decoded.signature);
      expect(re.toLowerCase()).to.equal(signed.raw.toLowerCase());
    });

    it("supports a contract payer (empty payerData) end to end", async function () {
      const senderWallet = ethers.Wallet.createRandom();
      const payerContract = ethers.Wallet.createRandom().address; // stands in for a deployed sponsor
      const tx = {
        chainId: 688689n,
        nonce: 3n,
        maxPriorityFeePerGas: 0n,
        maxFeePerGas: 2000000000n,
        gasLimit: 800000n,
        to: ethers.Wallet.createRandom().address,
        value: 0n,
        data: "0x",
        accessList: [],
        payer: payerContract,
        payerData: "0x",
      };
      const signed = tx53.signSponsoredTx(tx, senderWallet.privateKey);
      const decoded = tx53.decodeSponsoredTx(signed.raw);
      expect(decoded.payer.toLowerCase()).to.equal(payerContract.toLowerCase());
      expect(decoded.payerData).to.equal("0x");
      expect(decoded.sender.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
    });

    it("supports an access list and contract creation (to = null)", async function () {
      const senderWallet = ethers.Wallet.createRandom();
      const payerWallet = ethers.Wallet.createRandom();
      const tx = {
        chainId: 688689n,
        nonce: 0n,
        maxPriorityFeePerGas: 1n,
        maxFeePerGas: 2n,
        gasLimit: 100000n,
        to: null,
        value: 0n,
        data: "0x6000",
        accessList: [
          {
            address: ethers.Wallet.createRandom().address,
            storageKeys: ["0x" + "ab".repeat(32)],
          },
        ],
        payer: payerWallet.address,
        payerData: "0x",
      };
      tx.payerData = tx53.signAsEoaPayer(tx, senderWallet.address, payerWallet.privateKey);
      const signed = tx53.signSponsoredTx(tx, senderWallet.privateKey);
      const decoded = tx53.decodeSponsoredTx(signed.raw);
      expect(decoded.to).to.equal(null);
      expect(decoded.accessList.length).to.equal(1);
      expect(decoded.accessList[0].storageKeys).to.deep.equal(["0x" + "ab".repeat(32)]);
      expect(decoded.sender.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
    });
  });

  describe("validation", function () {
    it("rejects maxFeePerGas < maxPriorityFeePerGas", function () {
      expect(() => tx53.senderDigest({ ...vectorTx(), maxFeePerGas: 0n })).to.throw(
        "maxFeePerGas must be >= maxPriorityFeePerGas"
      );
    });

    it("rejects a zero payer", function () {
      expect(() =>
        tx53.senderDigest({ ...vectorTx(), payer: ethers.ZeroAddress })
      ).to.throw("payer must not be the zero address");
    });

    it("rejects fields above uint64", function () {
      expect(() => tx53.senderDigest({ ...vectorTx(), gasLimit: 2n ** 64n })).to.throw(
        "must fit an unsigned 64-bit integer"
      );
    });

    it("rejects a decode with the wrong type byte", function () {
      expect(() => tx53.decodeSponsoredTx("0x02" + VECTOR.raw.slice(4))).to.throw(
        "not a 0x53 transaction"
      );
    });

    it("rejects a decode with fewer than 14 fields", function () {
      // Strip the last two signature fields: re-encode 12 fields.
      const twelve = ethers.concat([
        "0x53",
        ethers.encodeRlp([
          "0x0539",
          "0x",
          "0x01",
          "0x0a",
          "0x82c350",
          "0x",
          "0x",
          "0x826000",
          [],
          VECTOR.payer.toLowerCase(),
          VECTOR.payerData,
          "0x01",
        ]),
      ]);
      expect(() => tx53.decodeSponsoredTx(twelve)).to.throw("expected 14 RLP fields");
    });

    it("rejects a high-s signature on serialize and on decode", function () {
      const senderWallet = ethers.Wallet.createRandom();
      const tx = { ...vectorTx(), chainId: 688689n, payer: senderWallet.address, payerData: "0x" };
      const signed = tx53.signSponsoredTx(tx, senderWallet.privateKey);
      const n = BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141");
      const highS = { ...signed.signature, s: n - signed.signature.s };
      expect(() => tx53.serializeSponsoredTx(tx, highS)).to.throw("lower half");
      // Craft a raw tx with the high-s twin: decode must reject it.
      const rawHighS = tx53.serializeSponsoredTx(tx, {
        ...signed.signature,
        s: signed.signature.s, // valid baseline for comparison below
      });
      expect(() => tx53.decodeSponsoredTx(rawHighS)).to.not.throw();
      const tampered = (() => {
        const fields = ethers.decodeRlp("0x" + signed.raw.slice(4));
        fields[13] = ethers.toBeHex(n - BigInt(fields[13]));
        return ethers.concat(["0x53", ethers.encodeRlp(fields)]);
      })();
      expect(() => tx53.decodeSponsoredTx(tampered)).to.throw("lower half");
    });

    it("rejects an EOA payer_data that is not exactly 65 bytes", async function () {
      const d = tx53.decodeSponsoredTx(VECTOR.raw);
      expect(() => tx53.recoverEoaPayer({ ...d, payerData: "0x1234" }, d.sender)).to.throw(
        "exactly 65 bytes"
      );
    });
  });

  describe("water level", function () {
    it("is 20 PHRS at P = 1 gwei on Atlantic (M=1000, G=20,000,000)", function () {
      expect(tx53.waterLevel(1000000000n)).to.equal(ethers.parseEther("20"));
    });

    it("is 0 at P = 0 and scales linearly with P", function () {
      expect(tx53.waterLevel(0n)).to.equal(0n);
      expect(tx53.waterLevel(2000000000n)).to.equal(ethers.parseEther("40"));
    });
  });

  describe("paymentContext helper", function () {
    it("builds the exact 8-field context willPay expects", async function () {
      const senderWallet = ethers.Wallet.createRandom();
      const tx = { ...vectorTx(), chainId: 688689n, to: senderWallet.address, payerData: "0x" };
      const signed = tx53.signSponsoredTx(tx, senderWallet.privateKey);
      const ctx = tx53.paymentContext(signed, signed.sender);
      expect(ctx.chainId).to.equal(688689n);
      expect(ctx.sender.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
      expect(ctx.calls.length).to.equal(1);
      expect(ctx.calls[0].to.toLowerCase()).to.equal(senderWallet.address.toLowerCase());
      expect(ctx.calls[0].value).to.equal(0n);
      expect(ctx.calls[0].data).to.equal("0x6000");
      expect(ctx.payerData).to.equal("0x");
    });
  });
});
