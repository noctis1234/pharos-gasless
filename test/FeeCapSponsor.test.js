const { expect } = require("chai");
const { ethers } = require("hardhat");

const PHRS = (n) => ethers.parseEther(n);
const DAY = 24 * 60 * 60;

async function deploy(cap = "0.01", quota = "0.1", fund = "1") {
  const [owner, alice, bob] = await ethers.getSigners();
  const FeeCap = await ethers.getContractFactory("FeeCapSponsor");
  const c = await FeeCap.deploy(PHRS(cap), PHRS(quota), { value: PHRS(fund) });
  await c.waitForDeployment();
  return { c, owner, alice, bob };
}

describe("FeeCapSponsor — Track 1: EIP-7702-Style Time-Locked Fee Caps", function () {
  it("deploys with the default daily cap 0.01 PHRS and sponsor quota 0.1 PHRS", async function () {
    const { c } = await deploy();
    expect(await c.defaultDailyCap()).to.equal(PHRS("0.01"));
    expect(await c.sponsorQuota()).to.equal(PHRS("0.1"));
    expect(await c.sponsorBalance()).to.equal(PHRS("1"));
  });

  describe("Track 1 evidence: 2 x 0.005 PHRS pass, 3rd 0.005 PHRS rejected", function () {
    it("authorizes two 0.005 PHRS fees, then rejects the third (cap 0.01)", async function () {
      const { c, alice } = await deploy();
      await expect(c.authorize(alice.address, PHRS("0.005")))
        .to.emit(c, "Authorized")
        .withArgs(alice.address, PHRS("0.005"), PHRS("0.005"), PHRS("0.005"));
      await c.authorize(alice.address, PHRS("0.005"));
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.01"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.01"));
      await expect(c.authorize(alice.address, PHRS("0.005")))
        .to.be.revertedWithCustomError(c, "DailyCapExceeded")
        .withArgs(alice.address, PHRS("0.01"), PHRS("0.005"), PHRS("0.01"));
      // cap was never exceeded
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.01"));
    });

    it("a rejected 3rd tx does not move any accounting", async function () {
      const { c, alice } = await deploy();
      await c.authorize(alice.address, PHRS("0.005"));
      await c.authorize(alice.address, PHRS("0.005"));
      const spentBefore = await c.sponsorSpent();
      await expect(c.authorize(alice.address, PHRS("0.005"))).to.be.reverted;
      expect(await c.sponsorSpent()).to.equal(spentBefore);
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.01"));
    });
  });

  describe("revocation (use case 1.2)", function () {
    it("after the account revokes, a sponsored tx is rejected", async function () {
      const { c, alice } = await deploy();
      await c.authorize(alice.address, PHRS("0.005"));
      await c.connect(alice).revoke();
      expect(await c.revoked(alice.address)).to.equal(true);
      await expect(c.authorize(alice.address, PHRS("0.005")))
        .to.be.revertedWithCustomError(c, "SponsorRevoked")
        .withArgs(alice.address);
    });

    it("revoking one account does not affect other accounts", async function () {
      const { c, alice, bob } = await deploy();
      await c.connect(alice).revoke();
      await expect(c.authorize(bob.address, PHRS("0.005"))).to.not.be.reverted;
    });
  });

  describe("daily reset (time-locked)", function () {
    it("the daily allowance resets on the next UTC day", async function () {
      const { c, alice } = await deploy();
      await c.authorize(alice.address, PHRS("0.005"));
      await c.authorize(alice.address, PHRS("0.005"));
      await expect(c.authorize(alice.address, PHRS("0.005"))).to.be.reverted;
      await ethers.provider.send("evm_increaseTime", [DAY + 1]);
      await ethers.provider.send("evm_mine", []);
      expect(await c.spentTodayOf(alice.address)).to.equal(0);
      await expect(c.authorize(alice.address, PHRS("0.005"))).to.not.be.reverted;
    });
  });

  describe("boundary check A: sponsor quota 0.1 PHRS", function () {
    it("two 0.05 PHRS fees pass, the third is rejected by the sponsor quota", async function () {
      const { c, alice } = await deploy();
      // boundary A exercises the sponsor-level quota, so lift Alice's daily
      // cap well above it (1 PHRS) to make the quota the binding constraint
      await c.setDailyCap(alice.address, PHRS("1"));
      await c.authorize(alice.address, PHRS("0.05"));
      await c.authorize(alice.address, PHRS("0.05"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.1"));
      await expect(c.authorize(alice.address, PHRS("0.05")))
        .to.be.revertedWithCustomError(c, "SponsorQuotaExceeded")
        .withArgs(PHRS("0.1"), PHRS("0.05"), PHRS("0.1"));
    });
  });

  describe("fee attribution (boundary check B)", function () {
    it("emits an Authorized event per sponsored tx with account, fee and running totals", async function () {
      const { c, alice, bob } = await deploy();
      await expect(c.authorize(alice.address, PHRS("0.005")))
        .to.emit(c, "Authorized")
        .withArgs(alice.address, PHRS("0.005"), PHRS("0.005"), PHRS("0.005"));
      await expect(c.authorize(bob.address, PHRS("0.005")))
        .to.emit(c, "Authorized")
        .withArgs(bob.address, PHRS("0.005"), PHRS("0.005"), PHRS("0.01"));
      // attribution view: per-account spend + sponsor total
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.005"));
      expect(await c.spentTodayOf(bob.address)).to.equal(PHRS("0.005"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.01"));
    });
  });

  describe("settle: books reflect the fee actually charged", function () {
    it("releases the over-estimated part back to the daily allowance and quota", async function () {
      const { c, alice } = await deploy();
      await c.authorize(alice.address, PHRS("0.005"));
      await c.settle(alice.address, PHRS("0.005"), PHRS("0.003"));
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.003"));
      expect(await c.sponsorSpent()).to.equal(PHRS("0.003"));
      // the released 0.002 is spendable again today (cap 0.01, spent 0.003)
      await c.authorize(alice.address, PHRS("0.007"));
      expect(await c.spentTodayOf(alice.address)).to.equal(PHRS("0.01"));
    });
  });

  describe("sponsor funding guard", function () {
    it("refuses to authorize when the contract holds less than the fee", async function () {
      const { c, alice } = await deploy("0.01", "0.1", "0.001");
      await expect(c.authorize(alice.address, PHRS("0.005")))
        .to.be.revertedWithCustomError(c, "InsufficientSponsorBalance");
    });
  });
});
