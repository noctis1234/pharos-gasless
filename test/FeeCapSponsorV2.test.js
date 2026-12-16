const { expect } = require("chai");
const { ethers } = require("hardhat");

const PROS = (n) => ethers.parseEther(n);
const GWEI = (n) => ethers.parseUnits(n, "gwei");

// Build a PaymentContext like the Atlantic node does for a 0x53 tx.
function ctx(sender, { gasLimit = 100_000n, maxFeePerGas = GWEI("10"), nonce = 0n } = {}) {
  return {
    chainId: 688689n,
    sender,
    nonce,
    gasLimit,
    maxFeePerGas,
    maxPriorityFeePerGas: 0n,
    calls: [{ to: sender, value: 0n, data: "0x" }],
    payerData: "0x",
  };
}

async function deploy() {
  const [owner, alice, bob] = await ethers.getSigners();
  const Registry = await ethers.getContractFactory("MockSponsorRegistry");
  const registry = await Registry.deploy();
  await registry.waitForDeployment();
  const FeeCap = await ethers.getContractFactory("FeeCapSponsorV2");
  const c = await FeeCap.deploy(await registry.getAddress());
  await c.waitForDeployment();
  return { c, registry, owner, alice, bob };
}

describe("FeeCapSponsorV2 — Track 1 compliant ISponsor (willPay)", function () {
  it("exposes willPay selector 0x1e0cf379 and ERC-165 answers", async function () {
    const { c } = await deploy();
    const sel = ethers.id(
      "willPay((uint256,address,uint64,uint64,uint256,uint256,(address,uint256,bytes)[],bytes))"
    ).slice(0, 10);
    expect(sel).to.equal("0x1e0cf379");
    expect(await c.supportsInterface("0x01ffc9a7")).to.equal(true);
    expect(await c.supportsInterface("0x1e0cf379")).to.equal(true);
    expect(await c.supportsInterface("0xffffffff")).to.equal(false);
  });

  it("declines senders with no allowance, approves within the cap", async function () {
    const { c, alice } = await deploy();
    // no allowance yet
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    // worst case 100k gas * 10 gwei = 0.001 PROS <= 0.01 cap
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(true);
  });

  it("reserves worst case per epoch: 10 x 0.001 pass, 11th declined", async function () {
    const { c, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    for (let i = 0; i < 10; i++) {
      expect(await c.connect(alice).willPay.staticCall(ctx(alice.address, { nonce: BigInt(i) })))
        .to.equal(true);
      await c.connect(alice).willPay(ctx(alice.address, { nonce: BigInt(i) }));
    }
    const a = await c.allowances(alice.address);
    expect(a.spentThisEpoch).to.equal(PROS("0.01"));
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address, { nonce: 10n })))
      .to.equal(false);
  });

  it("declines a single tx whose worst case exceeds the cap", async function () {
    const { c, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    // 2M gas * 10 gwei = 0.02 PROS > 0.01 cap
    expect(
      await c.connect(alice).willPay.staticCall(ctx(alice.address, { gasLimit: 2_000_000n }))
    ).to.equal(false);
  });

  it("revocation declines immediately; re-authorizing restores", async function () {
    const { c, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    await c.connect(alice).revoke();
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(true);
  });

  it("authorization expires after validUntilEpoch (time-lock)", async function () {
    const { c, owner, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 1); // current epoch is 1
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(true);
    await c.connect(owner).advanceEpoch(); // epoch 2 > validUntil 1
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
  });

  it("epoch advance resets spent for still-valid authorizations", async function () {
    const { c, owner, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.001"), 10);
    await c.connect(alice).willPay(ctx(alice.address)); // spends full 0.001
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
    await c.connect(owner).advanceEpoch();
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(true);
  });

  it("re-setting allowance mid-epoch does not reset spent", async function () {
    const { c, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.001"), 10);
    await c.connect(alice).willPay(ctx(alice.address));
    await c.connect(alice).setAllowance(PROS("0.001"), 10); // same cap again
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
  });

  it("declines when ctx.sender != msg.sender (spoofed context)", async function () {
    const { c, alice, bob } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    // bob calls willPay describing alice
    expect(await c.connect(bob).willPay.staticCall(ctx(alice.address))).to.equal(false);
  });

  it("per-sender accounting is independent (no shared slot)", async function () {
    const { c, alice, bob } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.001"), 10);
    await c.connect(bob).setAllowance(PROS("0.001"), 10);
    await c.connect(alice).willPay(ctx(alice.address));
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
    expect(await c.connect(bob).willPay.staticCall(ctx(bob.address))).to.equal(true);
  });

  it("sponsoring switch declines everything when off", async function () {
    const { c, owner, alice } = await deploy();
    await c.connect(alice).setAllowance(PROS("0.01"), 10);
    await c.connect(owner).setSponsoring(false);
    expect(await c.connect(alice).willPay.staticCall(ctx(alice.address))).to.equal(false);
  });

  describe("SponsorRegistry wrappers", function () {
    it("setMaxGasPrice forwards to the registry for this contract", async function () {
      const { c, registry, owner } = await deploy();
      await c.connect(owner).setMaxGasPrice(GWEI("10"));
      expect(await registry.maxGasPriceOf(await c.getAddress())).to.equal(GWEI("10"));
    });

    it("lockFunds locks into the registry vault; withdraw exits fully", async function () {
      const { c, registry, owner } = await deploy();
      await c.connect(owner).lockFunds({ value: PROS("5") });
      expect(await registry.lockedBalanceOf(await c.getAddress())).to.equal(PROS("5"));
      await c.connect(owner).withdraw();
      expect(await registry.lockedBalanceOf(await c.getAddress())).to.equal(0n);
      const [amount] = await registry.withdrawalOf(await c.getAddress());
      expect(amount).to.equal(PROS("5"));
    });

    it("claim reverts when nothing is withdrawing", async function () {
      const { c, owner } = await deploy();
      await expect(c.connect(owner).claim()).to.be.revertedWith("nothing to claim");
    });

    it("wrappers and controls are owner-only", async function () {
      const { c, alice } = await deploy();
      await expect(c.connect(alice).setMaxGasPrice(GWEI("10"))).to.be.revertedWith("not owner");
      await expect(c.connect(alice).withdraw()).to.be.revertedWith("not owner");
      await expect(c.connect(alice).claim()).to.be.revertedWith("not owner");
      await expect(c.connect(alice).advanceEpoch()).to.be.revertedWith("not owner");
      await expect(c.connect(alice).setSponsoring(false)).to.be.revertedWith("not owner");
    });
  });
});
