const { expect } = require("chai");
const { ethers } = require("hardhat");

const PHRS = (n) => ethers.parseEther(n);
const ACTION_ONBOARD = ethers.keccak256(ethers.toUtf8Bytes("gasless-onboard-v1"));
const PROFILE_HASH = ethers.keccak256(ethers.toUtf8Bytes("Hoang Nguyen"));

const ACTION_TYPES = {
  SignedAction: [
    { name: "user", type: "address" },
    { name: "actionId", type: "bytes32" },
    { name: "data", type: "bytes32" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
    { name: "fee", type: "uint256" },
  ],
};

async function deploy(quota = "0.1", fund = "1") {
  const [owner, alice, bob] = await ethers.getSigners();
  const Onboarding = await ethers.getContractFactory("GaslessOnboarding");
  const c = await Onboarding.deploy(PHRS(quota), { value: PHRS(fund) });
  await c.waitForDeployment();
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  return { c, owner, alice, bob, chainId };
}

async function signAction(wallet, contractAddr, chainId, fields) {
  const domain = {
    name: "GaslessOnboarding",
    version: "1",
    chainId,
    verifyingContract: contractAddr,
  };
  return wallet.signTypedData(domain, ACTION_TYPES, fields);
}

async function chainNow() {
  return (await ethers.provider.getBlock("latest")).timestamp;
}

async function actionFields(user, overrides = {}) {
  return {
    user,
    actionId: ACTION_ONBOARD,
    data: PROFILE_HASH,
    nonce: 0,
    // deadlines are relative to CHAIN time (not wall clock): the Track 1
    // suite advances Hardhat time by a day in its daily-reset test.
    deadline: (await chainNow()) + 3600,
    fee: PHRS("0.005"),
    ...overrides,
  };
}

describe("GaslessOnboarding — Track 3: Gasless Onboarding + Replay Protection", function () {
  it("deploys with sponsor quota 0.1 PHRS and zero sponsor spend", async function () {
    const { c } = await deploy();
    expect(await c.sponsorQuota()).to.equal(PHRS("0.1"));
    expect(await c.sponsorSpent()).to.equal(0);
    expect(await c.sponsorBalance()).to.equal(PHRS("1"));
  });

  describe("use case 3.1 + 3.2: first-use gasless action, sponsor pays", function () {
    it("executes a new user's signed one-time action and charges the sponsor", async function () {
      const { c, chainId } = await deploy();
      const addr = await c.getAddress();
      // a fresh wallet stands in for the new user (shared Hardhat signers
      // may already have sent txs in the Track 1 suite)
      const user = ethers.Wallet.createRandom();
      const fields = await actionFields(user.address);
      const sig = await signAction(user, addr, chainId, fields);

      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      )
        .to.emit(c, "Onboarded")
        .withArgs(user.address, ACTION_ONBOARD, PROFILE_HASH)
        .and.to.emit(c, "SponsoredAction")
        .withArgs(user.address, ACTION_ONBOARD, 0, PHRS("0.005"), PHRS("0.005"));

      expect(await c.onboarded(user.address)).to.equal(true);
      expect(await c.nonces(user.address)).to.equal(1);
      expect(await c.sponsorSpent()).to.equal(PHRS("0.005"));
      expect(await c.profileHashOf(user.address)).to.equal(PROFILE_HASH);
      // the user never sent a transaction: their on-chain nonce is still 0
      expect(await ethers.provider.getTransactionCount(user.address)).to.equal(0);
    });

    it("the signer can be a fresh wallet that has never sent a tx (EOA, nonce 0)", async function () {
      const { c, chainId } = await deploy();
      const fresh = ethers.Wallet.createRandom();
      const addr = await c.getAddress();
      expect(await ethers.provider.getTransactionCount(fresh.address)).to.equal(0);
      const fields = await actionFields(fresh.address);
      const sig = await signAction(fresh, addr, chainId, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.not.be.reverted;
      expect(await c.onboarded(fresh.address)).to.equal(true);
      expect(await ethers.provider.getTransactionCount(fresh.address)).to.equal(0);
    });
  });

  describe("use case 3.3: replay protection", function () {
    it("rejects the exact same signed action when replayed", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      const sig = await signAction(alice, addr, chainId, fields);
      const args = [fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig];

      await c.executeSignedAction(...args);
      expect(await c.sponsorSpent()).to.equal(PHRS("0.005"));

      await expect(c.executeSignedAction(...args))
        .to.be.revertedWithCustomError(c, "NonceAlreadyUsed")
        .withArgs(alice.address, 0);
      // sponsor was NOT charged for the replayed action
      expect(await c.sponsorSpent()).to.equal(PHRS("0.005"));
      expect(await c.nonces(alice.address)).to.equal(1);
    });

    it("a second action with a fresh nonce succeeds (one-time per signature, not per user)", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const f1 = await actionFields(alice.address, { nonce: 0 });
      const s1 = await signAction(alice, addr, chainId, f1);
      await c.executeSignedAction(f1.user, f1.actionId, f1.data, f1.nonce, f1.deadline, f1.fee, s1);

      const f2 = await actionFields(alice.address, { nonce: 1, data: ethers.keccak256(ethers.toUtf8Bytes("second")) });
      const s2 = await signAction(alice, addr, chainId, f2);
      await expect(
        c.executeSignedAction(f2.user, f2.actionId, f2.data, f2.nonce, f2.deadline, f2.fee, s2)
      ).to.not.be.reverted;
      expect(await c.nonces(alice.address)).to.equal(2);
      expect(await c.sponsorSpent()).to.equal(PHRS("0.01"));
    });

    it("skipping a nonce is rejected (nonces are sequential)", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address, { nonce: 1 });
      const sig = await signAction(alice, addr, chainId, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "NonceAlreadyUsed");
    });
  });

  describe("signature validity", function () {
    it("rejects a signature forged by a different account", async function () {
      const { c, alice, bob, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      // bob signs an action that claims to be from alice
      const sig = await signAction(bob, addr, chainId, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "InvalidSignature");
    });

    it("rejects a signature when the action data is tampered with after signing", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      const sig = await signAction(alice, addr, chainId, fields);
      const tampered = ethers.keccak256(ethers.toUtf8Bytes("tampered"));
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, tampered, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "InvalidSignature");
    });

    it("rejects an expired signed action", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address, {
        deadline: (await chainNow()) - 10,
      });
      const sig = await signAction(alice, addr, chainId, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "ActionExpired");
    });

    it("rejects a signature made for a different chain (wrong domain)", async function () {
      const { c, alice } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      // sign against chainId 1; the contract runs on 31337 in tests
      const sig = await signAction(alice, addr, 1, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "InvalidSignature");
    });

    it("rejects a malleable (high-s) signature", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      const sig = await signAction(alice, addr, chainId, fields);
      // flip s to n - s (the malleable twin) and toggle v
      const r = sig.slice(0, 66);
      const s = BigInt("0x" + sig.slice(66, 130));
      const v = parseInt(sig.slice(130, 132), 16);
      const n = BigInt("0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141");
      const sMalleable = (n - s).toString(16).padStart(64, "0");
      const vMalleable = v === 27 ? 28 : 27;
      const malleableSig = r + sMalleable + vMalleable.toString(16).padStart(2, "0");
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, malleableSig
        )
      ).to.be.revertedWithCustomError(c, "InvalidSignature");
    });
  });

  describe("boundary check A: sponsor quota 0.1 PHRS (local)", function () {
    it("two 0.05 PHRS sponsored actions pass, the third is rejected by the quota", async function () {
      const { c, alice, bob, chainId } = await deploy();
      const addr = await c.getAddress();
      const mk = async (wallet, nonce) => {
        const f = await actionFields(wallet.address, { nonce, fee: PHRS("0.05") });
        const s = await signAction(wallet, addr, chainId, f);
        return { f, s };
      };
      const a1 = await mk(alice, 0);
      await c.executeSignedAction(a1.f.user, a1.f.actionId, a1.f.data, a1.f.nonce, a1.f.deadline, a1.f.fee, a1.s);
      const b1 = await mk(bob, 0);
      await c.executeSignedAction(b1.f.user, b1.f.actionId, b1.f.data, b1.f.nonce, b1.f.deadline, b1.f.fee, b1.s);
      expect(await c.sponsorSpent()).to.equal(PHRS("0.1"));
      const a2 = await mk(alice, 1);
      await expect(
        c.executeSignedAction(a2.f.user, a2.f.actionId, a2.f.data, a2.f.nonce, a2.f.deadline, a2.f.fee, a2.s)
      )
        .to.be.revertedWithCustomError(c, "SponsorQuotaExceeded")
        .withArgs(PHRS("0.1"), PHRS("0.05"), PHRS("0.1"));
    });
  });

  describe("fee attribution (boundary check B)", function () {
    it("attributes each sponsored action to its user with running totals", async function () {
      const { c, alice, bob, chainId } = await deploy();
      const addr = await c.getAddress();
      const fa = await actionFields(alice.address, { nonce: 0 });
      const sa = await signAction(alice, addr, chainId, fa);
      await expect(
        c.executeSignedAction(fa.user, fa.actionId, fa.data, fa.nonce, fa.deadline, fa.fee, sa)
      )
        .to.emit(c, "SponsoredAction")
        .withArgs(alice.address, ACTION_ONBOARD, 0, PHRS("0.005"), PHRS("0.005"));
      const fb = await actionFields(bob.address, { nonce: 0 });
      const sb = await signAction(bob, addr, chainId, fb);
      await expect(
        c.executeSignedAction(fb.user, fb.actionId, fb.data, fb.nonce, fb.deadline, fb.fee, sb)
      )
        .to.emit(c, "SponsoredAction")
        .withArgs(bob.address, ACTION_ONBOARD, 0, PHRS("0.005"), PHRS("0.01"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.01"));
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.005"));
      expect(await c.spentTodayOf(bob.address)).to.equal(PHRS("0.005"));
    });
  });

  describe("sponsor funding guard + settle", function () {
    it("refuses to execute when the contract holds less than the fee", async function () {
      const { c, alice, chainId } = await deploy("0.1", "0.001");
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      const sig = await signAction(alice, addr, chainId, fields);
      await expect(
        c.executeSignedAction(
          fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
        )
      ).to.be.revertedWithCustomError(c, "InsufficientSponsorBalance");
    });

    it("settle releases the over-estimated part back to the sponsor quota", async function () {
      const { c, alice, chainId } = await deploy();
      const addr = await c.getAddress();
      const fields = await actionFields(alice.address);
      const sig = await signAction(alice, addr, chainId, fields);
      await c.executeSignedAction(
        fields.user, fields.actionId, fields.data, fields.nonce, fields.deadline, fields.fee, sig
      );
      await c.settle(alice.address, PHRS("0.005"), PHRS("0.003"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.003"));
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.003"));
    });
  });

  describe("domain separator", function () {
    it("matches the EIP-712 domain the signers use", async function () {
      const { c, chainId } = await deploy();
      const addr = await c.getAddress();
      const expected = ethers.TypedDataEncoder.hashDomain({
        name: "GaslessOnboarding",
        version: "1",
        chainId,
        verifyingContract: addr,
      });
      expect(await c.domainSeparator()).to.equal(expected);
    });
  });
});
