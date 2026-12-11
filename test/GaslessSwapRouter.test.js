const { expect } = require("chai");
const { ethers } = require("hardhat");

const PHRS = (n) => ethers.parseEther(n);
// pUSD has 6 decimals, like USDC.
const PUSD = (n) => BigInt(Math.round(n * 1e6));
const SWAP_IN = PHRS("0.001"); // use case 2.1: swap 0.001 PHRS
const SPONSORED_FEE = PHRS("0.005"); // sponsored fee charged per swap

// Pool seed: 0.02 PHRS + 20 pUSD => ~1 PHRS = 1000 pUSD.
const SEED_PHRS = PHRS("0.02");
const SEED_PUSD = PUSD(20);

async function deploy(quota = "0.1", routerFund = "1") {
  const [owner, alice, bob] = await ethers.getSigners();

  const Token = await ethers.getContractFactory("MockToken");
  const token = await Token.deploy();
  await token.waitForDeployment();

  const Pool = await ethers.getContractFactory("SimplePool");
  const pool = await Pool.deploy(await token.getAddress());
  await pool.waitForDeployment();

  // Test stand-in for the Atlantic SponsorRegistry (real address
  // 0x6971878D08a820dCd2ac83a879752788aDE4F6C5).
  const Registry = await ethers.getContractFactory("MockSponsorRegistry");
  const registry = await Registry.deploy();
  await registry.waitForDeployment();

  const Router = await ethers.getContractFactory("GaslessSwapRouter");
  const router = await Router.deploy(
    await pool.getAddress(),
    await registry.getAddress(),
    PHRS(quota),
    { value: PHRS(routerFund) }
  );
  await router.waitForDeployment();

  // Seed the pool: owner approves pUSD and adds PHRS + pUSD liquidity.
  await token.approve(await pool.getAddress(), SEED_PUSD);
  await pool.addLiquidity(SEED_PUSD, { value: SEED_PHRS });

  return { token, pool, registry, router, owner, alice, bob };
}

/** Builds a PaymentContext for a sponsoredSwap call, as the node derives it. */
async function swapContext(router, sender, { value, minOut, fee, gasLimit, maxFee }) {
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const data = router.interface.encodeFunctionData("sponsoredSwap", [sender, minOut, fee]);
  return {
    chainId,
    sender,
    nonce: 0,
    gasLimit: gasLimit ?? 500000n,
    maxFeePerGas: maxFee ?? 1000000000n,
    maxPriorityFeePerGas: 0n,
    calls: [{ to: await router.getAddress(), value, data }],
    payerData: "0x",
  };
}

describe("GaslessSwapRouter — Track 2: Gasless Swap Router", function () {
  it("deploys with sponsor quota 0.1 PHRS, zero sponsor spend, seeded pool", async function () {
    const { pool, router } = await deploy();
    expect(await router.sponsorQuota()).to.equal(PHRS("0.1"));
    expect(await router.sponsorSpent()).to.equal(0);
    expect(await router.sponsorBalance()).to.equal(PHRS("1"));
    expect(await pool.reservePHRS()).to.equal(SEED_PHRS);
    expect(await pool.reserveToken()).to.equal(SEED_PUSD);
  });

  describe("estimateSwap: the interface quote", function () {
    it("returns the expected output and the sponsored-fee estimate", async function () {
      const { pool, router } = await deploy();
      const [amountOut, fee] = await router.estimateSwap(SWAP_IN);
      // constant-product quote with 0.3% fee, computed independently
      const expected = (SWAP_IN * 997n * SEED_PUSD) / (SEED_PHRS * 1000n + SWAP_IN * 997n);
      expect(amountOut).to.equal(expected);
      expect(amountOut).to.be.gt(0);
      expect(fee).to.equal(SPONSORED_FEE);
      // the estimate matches the actual swap output exactly (same formula)
      expect(amountOut).to.equal(await pool.getAmountOut(SWAP_IN));
    });
  });

  describe("use cases 2.1 + 2.2: sponsored swap succeeds, sponsor pays", function () {
    it("sponsors a 0.001 PHRS swap for B in ONE tx and charges the sponsor exactly the fee", async function () {
      const { token, router, bob } = await deploy();
      const routerAddr = await router.getAddress();

      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const bobBefore = await token.balanceOf(bob.address);

      // One call = sponsorship + swap in the same transaction.
      const tx = await router.sponsoredSwap(bob.address, quotedOut, SPONSORED_FEE, {
        value: SWAP_IN,
      });
      const receipt = await tx.wait();
      expect(receipt.status).to.equal(1);

      expect(await token.balanceOf(bob.address)).to.equal(bobBefore + quotedOut);
      expect(await router.sponsorSpent()).to.equal(SPONSORED_FEE);
      expect(await router.spentTodayOf(bob.address)).to.equal(SPONSORED_FEE);

      // The single receipt proves swap + sponsorship happened together.
      await expect(tx)
        .to.emit(router, "SwapExecuted")
        .withArgs(bob.address, SWAP_IN, quotedOut, SPONSORED_FEE, SPONSORED_FEE);
    });

    it("the swap output goes to the user, not the submitter", async function () {
      const { token, router, owner, bob } = await deploy();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ownerBefore = await token.balanceOf(owner.address);
      await router.sponsoredSwap(bob.address, quotedOut, SPONSORED_FEE, { value: SWAP_IN });
      expect(await token.balanceOf(bob.address)).to.equal(quotedOut);
      expect(await token.balanceOf(owner.address)).to.equal(ownerBefore);
    });
  });

  describe("use case 2.3: a failed swap costs the sponsor NOTHING", function () {
    it("a swap that reverts on slippage charges the sponsor 0", async function () {
      const { pool, router, bob } = await deploy();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      // minAmountOut above the achievable output => the pool reverts.
      // NOTE: the custom error lives on the POOL (the revert propagates
      // through the router), so it is asserted against the pool contract.
      const impossibleMin = quotedOut + 1n;

      await expect(
        router.sponsoredSwap(bob.address, impossibleMin, SPONSORED_FEE, { value: SWAP_IN })
      ).to.be.revertedWithCustomError(pool, "InsufficientOutput");

      // Atomicity: the fee authorization rolled back with the swap.
      expect(await router.sponsorSpent()).to.equal(0);
      expect(await router.spentTodayOf(bob.address)).to.equal(0);
    });

    it("a zero-value swap reverts and charges the sponsor 0", async function () {
      const { router, bob } = await deploy();
      await expect(
        router.sponsoredSwap(bob.address, 0, SPONSORED_FEE, { value: 0 })
      ).to.be.revertedWithCustomError(router, "ZeroSwapInput");
      expect(await router.sponsorSpent()).to.equal(0);
    });

    it("a swap that reverts leaves pool reserves untouched", async function () {
      const { pool, router, bob } = await deploy();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      await expect(
        router.sponsoredSwap(bob.address, quotedOut + 1n, SPONSORED_FEE, { value: SWAP_IN })
      ).to.be.reverted;
      expect(await pool.reservePHRS()).to.equal(SEED_PHRS);
      expect(await pool.reserveToken()).to.equal(SEED_PUSD);
    });
  });

  describe("fee attribution (boundary check B)", function () {
    it("attributes two concurrent sponsored swaps to their users with running totals", async function () {
      const { router, alice, bob } = await deploy();
      // Re-quote before EACH swap: the first swap moves the pool price, so
      // a quote taken before it is stale for the second swap.
      const [outA] = await router.estimateSwap(SWAP_IN);

      await expect(router.sponsoredSwap(alice.address, outA, SPONSORED_FEE, { value: SWAP_IN }))
        .to.emit(router, "SwapExecuted")
        .withArgs(alice.address, SWAP_IN, outA, SPONSORED_FEE, SPONSORED_FEE);
      const [outB] = await router.estimateSwap(SWAP_IN);
      await expect(router.sponsoredSwap(bob.address, outB, SPONSORED_FEE, { value: SWAP_IN }))
        .to.emit(router, "SwapExecuted")
        .withArgs(bob.address, SWAP_IN, outB, SPONSORED_FEE, PHRS("0.01"));

      expect(await router.sponsorSpent()).to.equal(PHRS("0.01"));
      expect(await router.spentTodayOf(alice.address)).to.equal(SPONSORED_FEE);
      expect(await router.spentTodayOf(bob.address)).to.equal(SPONSORED_FEE);
    });
  });

  describe("boundary check A: sponsor quota 0.1 PHRS (local)", function () {
    it("two 0.05 PHRS sponsored swaps pass, the third is rejected by the quota", async function () {
      const { router, alice, bob } = await deploy();
      // Re-quote before each swap (see boundary-B note above).
      const [out1] = await router.estimateSwap(SWAP_IN);
      const bigFee = PHRS("0.05");

      await router.sponsoredSwap(alice.address, out1, bigFee, { value: SWAP_IN });
      const [out2] = await router.estimateSwap(SWAP_IN);
      await router.sponsoredSwap(bob.address, out2, bigFee, { value: SWAP_IN });
      expect(await router.sponsorSpent()).to.equal(PHRS("0.1"));

      const [out3] = await router.estimateSwap(SWAP_IN);
      await expect(
        router.sponsoredSwap(alice.address, out3, bigFee, { value: SWAP_IN })
      )
        .to.be.revertedWithCustomError(router, "SponsorQuotaExceeded")
        .withArgs(PHRS("0.1"), PHRS("0.05"), PHRS("0.1"));
      // the rejected swap did not move any tokens either
      expect(await router.sponsorSpent()).to.equal(PHRS("0.1"));
    });
  });

  describe("sponsor funding guard + settle", function () {
    it("refuses a swap when the router holds less than the fee", async function () {
      const { router, bob } = await deploy("0.1", "0.001");
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      await expect(
        router.sponsoredSwap(bob.address, quotedOut, SPONSORED_FEE, { value: SWAP_IN })
      ).to.be.revertedWithCustomError(router, "InsufficientSponsorBalance");
    });

    it("settle releases the over-estimated part back to the sponsor quota", async function () {
      const { router, bob } = await deploy();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      await router.sponsoredSwap(bob.address, quotedOut, SPONSORED_FEE, { value: SWAP_IN });
      await router.settle(bob.address, SPONSORED_FEE, PHRS("0.003"));
      expect(await router.sponsorSpent()).to.equal(PHRS("0.003"));
      expect(await router.spentTodayOf(bob.address)).to.equal(PHRS("0.003"));
    });

    it("only the owner can change the sponsor quota", async function () {
      const { router, alice } = await deploy();
      await expect(router.connect(alice).setSponsorQuota(PHRS("1"))).to.be.revertedWithCustomError(
        router,
        "NotOwner"
      );
    });
  });

  describe("pool math", function () {
    it("the output falls as the pool is drained (price impact is real)", async function () {
      const { pool, router, bob } = await deploy();
      const [firstOut] = await router.estimateSwap(SWAP_IN);
      await router.sponsoredSwap(bob.address, firstOut, SPONSORED_FEE, { value: SWAP_IN });
      const [secondOut] = await router.estimateSwap(SWAP_IN);
      expect(secondOut).to.be.lt(firstOut);
      expect(await pool.reservePHRS()).to.equal(SEED_PHRS + SWAP_IN);
      expect(await pool.reserveToken()).to.equal(SEED_PUSD - firstOut);
    });
  });

  describe("native 0x53: willPay / ERC-165 / vault (contract payer)", function () {
    async function deployFunded() {
      const d = await deploy();
      // The vault the node debits: lock 0.5 PHRS, max gas price 2 gwei.
      await d.router.setVaultMaxGasPrice(2000000000n);
      await d.router.fundVault({ value: PHRS("0.5") });
      return d;
    }

    it("reports the willPay selector 0x1e0cf379 and ERC-165 support for ISponsor", async function () {
      const { router } = await deploy();
      expect(router.interface.getFunction("willPay").selector).to.equal("0x1e0cf379");
      expect(await router.supportsInterface("0x01ffc9a7")).to.equal(true);
      expect(await router.supportsInterface("0x1e0cf379")).to.equal(true);
      expect(await router.supportsInterface("0xffffffff")).to.equal(false);
      expect(await router.supportsInterface("0x12345678")).to.equal(false);
    });

    it("fundVault locks funds in the registry; sponsorFunds counts balance + lock", async function () {
      const { router } = await deploy();
      expect(await router.lockedBalance()).to.equal(0);
      await router.setVaultMaxGasPrice(2000000000n);
      await router.fundVault({ value: PHRS("0.5") });
      expect(await router.lockedBalance()).to.equal(PHRS("0.5"));
      expect(await router.vaultMaxGasPrice()).to.equal(2000000000n);
      expect(await router.sponsorFunds()).to.equal(PHRS("1.5")); // 1.0 balance + 0.5 locked
    });

    it("willPay accepts a valid sponsoredSwap context from the sender", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
      });
      // The node calls willPay with the sender as caller.
      expect(await router.connect(bob).willPay.staticCall(ctx)).to.equal(true);
      const [reason, reservation] = await router.preflight(ctx);
      expect(reason).to.equal(0); // WillPayReason.None
      expect(reservation).to.equal(500000n * 1000000000n);
    });

    it("willPay rejects a call from anyone but the sender", async function () {
      const { router, alice, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
      });
      await expect(router.connect(alice).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(1); // SenderMismatch
    });

    it("willPay rejects a wrong chain, a non-single call, a wrong target and a wrong selector", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const good = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
      });

      const wrongChain = { ...good, chainId: 1 };
      await expect(router.connect(bob).willPay(wrongChain))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(2); // WrongChain

      const twoCalls = { ...good, calls: [good.calls[0], good.calls[0]] };
      await expect(router.connect(bob).willPay(twoCalls))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(3); // NotSingleCall

      const wrongTarget = {
        ...good,
        calls: [{ ...good.calls[0], to: bob.address }],
      };
      await expect(router.connect(bob).willPay(wrongTarget))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(4); // TargetNotAllowed

      const wrongSelector = {
        ...good,
        calls: [
          {
            ...good.calls[0],
            data: router.interface.encodeFunctionData("setSponsorQuota", [PHRS("1")]),
          },
        ],
      };
      await expect(router.connect(bob).willPay(wrongSelector))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(5); // SelectorNotAllowed
    });

    it("willPay rejects a swap for a different user than the sender", async function () {
      const { router, alice, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      // ctx.sender is bob (the caller), but the call data names alice.
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
      });
      ctx.calls[0].data = router.interface.encodeFunctionData("sponsoredSwap", [
        alice.address,
        quotedOut,
        SPONSORED_FEE,
      ]);
      await expect(router.connect(bob).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(6); // UserMismatch
    });

    it("willPay rejects a fee above the sponsor quota", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: PHRS("0.2"), // quota is 0.1
      });
      await expect(router.connect(bob).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(7); // FeeExceedsQuota
    });

    it("willPay rejects maxFeePerGas above the vault max gas price", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
        maxFee: 3000000000n, // vault max is 2 gwei
      });
      await expect(router.connect(bob).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(8); // MaxFeeTooHigh
    });

    it("willPay rejects a reservation above the locked balance", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      // Reservation = 1,000,000,000 gas x 1 gwei = 1 PHRS > 0.5 locked.
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
        gasLimit: 1000000000n,
      });
      await expect(router.connect(bob).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(9); // InsufficientLockedFunds
    });

    it("willPay rejects a swap whose output is below the slippage floor", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut + 1n,
        fee: SPONSORED_FEE,
      });
      await expect(router.connect(bob).willPay(ctx))
        .to.be.revertedWithCustomError(router, "WillPayDenied")
        .withArgs(10); // SwapWouldFail
    });

    it("willPay writes no state: sponsorSpent is unchanged after acceptance", async function () {
      const { router, bob } = await deployFunded();
      const [quotedOut] = await router.estimateSwap(SWAP_IN);
      const ctx = await swapContext(router, bob.address, {
        value: SWAP_IN,
        minOut: quotedOut,
        fee: SPONSORED_FEE,
      });
      await router.connect(bob).willPay(ctx);
      expect(await router.sponsorSpent()).to.equal(0);
      expect(await router.spentTodayOf(bob.address)).to.equal(0);
    });
  });
});
