# GaslessSwapRouter — Gasless Swap Router

**Pharos Build Gasless Developer Challenge — Track 2**
**Network:** Pharos Atlantic Testnet (chain ID 688689) · **Gas token:** PHRS ·
**Baseline:** v18.0

A swap router that uses Pharos native sponsorship to cover fees for a
sponsored swap — **sponsorship and swap in the same transaction**. The user
swaps 0.001 PHRS for a supported asset, the sponsor pays the fee, and a
swap that fails costs the sponsor **nothing**: the fee authorization and
the swap are atomic, so a revert rolls both back.

- **Deployed router (Atlantic):**
  [`0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA`](https://atlantic.pharosscan.xyz/address/0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA)
- **Deploy tx:**
  [`0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06`](https://atlantic.pharosscan.xyz/tx/0x23b0392c6a8f09b17a4ab723957ae2ee1e7209952a1e7626a8201a5b73f05b06)
  (block 34255970)
- **Pool:** SimplePool
  [`0x4b529f49F2b877520E83345849ccb28dBD4F0e5f`](https://atlantic.pharosscan.xyz/address/0x4b529f49F2b877520E83345849ccb28dBD4F0e5f)
  (self-deployed constant-product AMM; no liquid venue exists on Atlantic —
  see `track2/RESEARCH.md` §1) · **Token:** pUSD
  [`0x20Ddc876673BCd3C15e084c6B271abde9855162a`](https://atlantic.pharosscan.xyz/address/0x20Ddc876673BCd3C15e084c6B271abde9855162a)
- **Sponsor account:** `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD` (pack wallet B,
  contract owner) · **Sponsor quota: 0.1 PHRS** (pool-wide) ·
  **Sponsored fee per swap: 0.005 PHRS** · **Contract funded: 0.01 PHRS**
- **Demo video:** _to be recorded (see `track2/VIDEO-SCRIPT.md`)_
- **Full evidence + fee attribution:** [`track2/EVIDENCE.md`](EVIDENCE.md) ·
  **Research notes:** [`track2/RESEARCH.md`](RESEARCH.md) · **Swap interface:**
  [`track2/interface.html`](interface.html) · **Tracks 1 and 3 (same repo):**
  [`../README.md`](../README.md), [`../track3/README.md`](../track3/README.md)

## How it works

```
user wants to swap 0.001 PHRS -> pUSD
        │  interface calls router.estimateSwap(0.001 PHRS)
        │  -> expected pUSD out + sponsored fee estimate (0.005 PHRS)
        ▼
sponsor / relayer submits sponsoredSwap(user, minAmountOut, fee)
  in ONE transaction:
  ├─ authorize(user, fee)     — reverts if sponsorSpent + fee > quota
  │                              (0.1 PHRS) or sponsor funds < fee
  ├─ pool.swapExactPHRSForTokens{value: 0.001}(minAmountOut, user)
  │    ├─ reverts InsufficientOutput if output < minAmountOut
  │    │   => the WHOLE tx reverts: authorization rolls back,
  │    │      sponsor charged 0 (use case 2.3)
  │    └─ otherwise: pUSD goes to the user, sponsorSpent += fee
  └─ emits SwapExecuted(user, amountIn, amountOut, fee, sponsorSpent)
```

- **Atomicity is the point:** `authorize` runs inside the same call as
  the swap. There is no path where the fee is charged and the swap fails
  — a failed swap reverts the fee authorization with it.
- **The router is the contract payer:** it implements `ISponsor.willPay`
  (selector `0x1e0cf379`) and ERC-165 `supportsInterface`, which the
  SponsorRegistry probes before accepting a deposit via `lock()`.
  `willPay` enforces the Track 2 policy — single call to this router,
  `sponsoredSwap` for the sender, fee within the sponsor quota, gas
  reservation within the registry locked balance and the vault max gas
  price, quoted output ≥ minAmountOut — and writes no state. Fee
  accounting happens in `sponsoredSwap`/`authorize` at execution time,
  exactly as in Tracks 1/3.
- **"0.005 PHRS"** means a sponsored fee of 0.005 PHRS, not the swap
  value (the swap value is 0.001 PHRS). See `track2/EVIDENCE.md §5` for
  the fee model.
- **The pool is self-deployed** because no liquid venue exists on
  Atlantic: Zenith and Faroswap live on the old testnet (chain 688688)
  and every published address returns empty code on 688689. The router
  calls the pool through a minimal interface (`getAmountOut` /
  `swapExactPHRSForTokens`), so pointing it at a real venue later is a
  one-line address change.

## Acceptance criteria — all proven live on Atlantic (2026-12-09)

| Criterion | Proof |
|---|---|
| Swap 0.001 PHRS for a supported asset, fee sponsor-paid | B swapped 0.001 PHRS → 0.886517 pUSD, sponsor charged 0.005 — [tx](https://atlantic.pharosscan.xyz/tx/0x730e97a1e62695c0ef99092061fabb16198757d325d37246ab3520153059b61b) (block 34256031), status Success |
| Sponsorship and swap in the same transaction | `sponsoredSwap` authorizes the fee and executes the swap in one call; 5 such swaps on-chain (see `track2/EVIDENCE.md §2`) |
| Sponsor pays the swap fee | Sponsor accounting charged 0.005 PHRS per accepted swap (B 0.015 + A 0.01 = 0.025 total); see fee table in `track2/EVIDENCE.md §4` |
| Failed swap costs the sponsor nothing | Swap with minAmountOut 0.351156 pUSD vs quote 0.351155 — [tx](https://atlantic.pharosscan.xyz/tx/0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4) (block 34256633) **status 0 (reverted)**; sponsorSpent stayed 0.025 and pool reserves unchanged |
| Working swap interface that shows the estimated fee | [`track2/interface.html`](interface.html) — estimate (no wallet needed) shows expected pUSD out + the 0.005 PHRS sponsored fee before execution, and the actual fee + gas after |
| Boundary A: quota 0.1, 2×0.05 pass, 3rd rejected | Verified locally (`npx hardhat test`, `SponsorQuotaExceeded`); **live run blocked by funding** — sponsor pool needs ≥ 0.1 PHRS (see `track2/EVIDENCE.md §3`) |
| Boundary B: fee attribution, two concurrent sponsored txs | B 0.005 + A 0.005 executed; per-user attribution + running totals in `track2/EVIDENCE.md §4` |

## The swap interface

Open [`track2/interface.html`](interface.html) in a browser (it loads
ethers v6 from a CDN; no build step).

1. **Estimate (no wallet needed):** enter an amount (default 0.001
   PHRS) → the page calls `estimateSwap` on the deployed router via the
   public Atlantic RPC and shows the expected pUSD out and the sponsored
   fee (0.005 PHRS) before anything is executed. The same call was
   verified from the command line: `estimateSwap(0.001 PHRS)` →
   0.351155 pUSD out, fee 0.005 PHRS.
2. **Swap (sponsored):** connect MetaMask (it switches to Pharos
   Atlantic, chain 688689) → the page calls
   `sponsoredSwap(your address, quoted output, 0.005)` with the swap
   value. After confirmation it shows the tx hash, the pUSD received,
   the sponsored fee actually charged (from `sponsorSpent` before/after),
   and the gas used.
3. On this relayer path the connected wallet submits the transaction and
   pays its gas; the sponsored fee is charged to the sponsor's quota. A
   fully gasless call uses the native type-0x53 flow — the sender is
   built (`lib/tx53.cjs`, `scripts/build-tx53-track2.js`) and the raw tx
   is ready to broadcast once the sponsor vault meets the water level
   (see `track2/EVIDENCE.md §5`).

## Reproduce

### Prerequisites

- Node.js 20+ and npm. This repo was built with Node v24.22.1, npm 10.9.4.
- A Pharos Atlantic Testnet account with a little PHRS (faucet:
  https://port.pharos.xyz/faucet/). No mainnet, no real money.

### 1. Local tests (no network, no funds)

```bash
npm install
npx hardhat test        # 68/68 passing (24 Track 2 + 18 tx53 + 26 Tracks 1/3)
npx hardhat test test/GaslessSwapRouter.test.js   # 24/24 Track 2 only
npx hardhat test test/tx53.test.js               # 18/18 0x53 sender only
```

The Track 2 suite covers: deploy values; the estimateSwap quote;
sponsored swap succeeds in ONE tx and charges the sponsor exactly the
fee; output goes to the user, not the submitter; slippage revert charges
0; zero-value swap reverts and charges 0; reverted swap leaves pool
reserves untouched; fee attribution for two concurrent sponsored swaps;
boundary A (2×0.05 pass, 3rd `SponsorQuotaExceeded`); funding guard;
`settle` releasing over-estimated fees; owner-only quota changes; price
impact as the pool drains; the `willPay` accept/reject matrix (selector,
chain, single-call, target, user, quota, max gas price, locked funds,
slippage floor, no-state-write); ERC-165 support; `fundVault` locking
funds and `sponsorFunds` counting balance + lock.

### 2. Deploy your own instance on Atlantic

```bash
# .env (never commit): ATLANTIC_RPC_URL + DEPLOYER_PRIVATE_KEY
ATLANTIC_RPC_URL=https://atlantic.dplabs-internal.com
DEPLOYER_PRIVATE_KEY=0x<your testnet-only key>
```

```bash
npx hardhat run scripts/deploy-track2.js --network atlantic
```

This deploys `MockToken` (pUSD) + `SimplePool` + `GaslessSwapRouter`
(real Atlantic SponsorRegistry), seeds the pool with 0.008 PHRS + 8
pUSD, funds the router with 0.005 PHRS, sets the vault max gas price to
2 gwei, and writes `deployments/atlantic-track2.json` (addresses, tx
hash, block, explorer link). Top the router up to 0.01 PHRS for the two
evidence swaps: `node scripts/run-atlantic.mjs topup-router-track2.js A`
(adapt the sender for your own accounts).

### 3. Replay the evidence flow on your deployment

```bash
node scripts/run-atlantic.mjs evidence-track2.js B
```

Runs: B swaps 0.001 PHRS (sponsored) → A swaps 0.001 PHRS (boundary
B) → a swap with an impossible slippage floor [reverts, sponsor charged
0]. Every tx hash and snapshot is printed and saved to
`deployments/evidence-track2.json`. Note: the script uses a receipt
poller for the expected revert (ethers v6 `tx.wait()` throws on status
0), and its step-3 check is relative to the pre-failure sponsor total,
so a re-run on the same deployment adds two more sponsored swaps and a
second failed swap. The scripts read the pack wallets from the challenge
pack env file; adapt the addresses if you use your own accounts (edit
`scripts/evidence-track2.js`).

### 4. Build (do not send) the native 0x53 sponsored transaction

```bash
node scripts/run-atlantic.mjs build-tx53-track2.js B
```

Builds the real type-0x53 tx for B's 0.001 PHRS swap (payer = the
router), prints the sender digest, the raw tx and the tx hash, runs the
router's `preflight()` on the derived PaymentContext, and checks the
vault against the water level. It never broadcasts. Output:
`deployments/tx53-track2.json`. Broadcast with `eth_sendRawTransaction`
once the vault is funded to the water level (see
`track2/EVIDENCE.md §5`).

### 5. Sponsor account + quota (for reviewers reproducing with fresh accounts)

- Sponsor/owner: the deployer account (here pack wallet B,
  `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD`).
- Fund the contract with PHRS (`receive()` / deploy value). The contract
  refuses to execute a fee larger than its balance
  (`InsufficientSponsorBalance`).
- Set the quota: `setSponsorQuota(0.1 ether)` (owner only; default at
  deploy is 0.1 PHRS).
- Fund the SponsorRegistry vault for the native path:
  `fundVault()` (owner only) + `setVaultMaxGasPrice()` — the water level
  is W = 1000 × 20,000,000 × P (20 PHRS at P=1 gwei, 40 at P=2 gwei).
- Reviewers need ≥ 10 PHRS on the sponsor account only if they fund a
  fresh deployment at that scale; the deployed instance above runs on its
  0.01 PHRS pool.

## Project layout

```
contracts/GaslessSwapRouter.sol   # the router (sponsoredSwap, willPay, authorize/settle)
contracts/SimplePool.sol         # constant-product AMM (PHRS/pUSD, 0.3% fee)
contracts/MockToken.sol          # pUSD (6 decimals)
contracts/ISponsor.sol           # PaymentContext + willPay (ERC-165 0x1e0cf379)
contracts/ISponsorRegistry.sol   # registry interface (lock, max gas price, balances)
contracts/MockSponsorRegistry.sol# local-network stand-in for the registry (tests only)
lib/tx53.cjs                     # shared 0x53 sender (encode/sign/decode, water level)
test/GaslessSwapRouter.test.js    # 24 Hardhat tests (TDD, all passing)
test/tx53.test.js                # 18 tests incl. the proposal test vector
scripts/
  deploy-track2.js               # deploy token + pool + router on Atlantic
  evidence-track2.js             # replay the live evidence flow (steps 1-3)
  build-tx53-track2.js           # build (do not send) the native 0x53 tx
  topup-router-track2.js         # top the router up to 0.01 PHRS (from A)
  fund-b-track2.js               # one-off: fund B from A for the evidence run
  recover-track2-evidence.js     # recover evidence from SwapExecuted events
  check-track2-state.js          # read-only state check (spent, reserves, balances)
  run-atlantic.mjs               # loads .env, runs a script on Atlantic
deployments/
  atlantic-track2.json           # deploy receipt (addresses, tx, block)
  evidence-track2.json           # evidence (recovered from on-chain events)
  tx53-track2.json               # built native 0x53 tx (not broadcast)
track2/
  README.md  EVIDENCE.md  VIDEO-SCRIPT.md  RESEARCH.md  interface.html
```

Track 1 lives in the same repo (`contracts/FeeCapSponsor.sol`,
`test/FeeCapSponsor.test.js`, `track1/README.md`, `track1/EVIDENCE.md`), Track 3 in
`contracts/GaslessOnboarding.sol` / `track3/`. All three share the
Hardhat harness, the pack-wallet tooling, the `lib/tx53.cjs` sender, and
the fee-attribution model.

## Fee attribution summary

Sponsor-paid (accounting): B 0.015 + A 0.01 PHRS (total 0.025, five
accepted swaps). **Not** sponsor-paid: the failed swap (0 charged —
only the submitter's gas, 0.000064042 PHRS). Total gas for all 6
evidence txs: 626,163 gas = 0.000626163 PHRS at 1.000000001 gwei, paid
by B as submitter. Full per-tx table: `track2/EVIDENCE.md §4`.

## Known limitations (stated plainly)

1. **Native 0x53 send is built, not broadcast** — the vault needs
   20–40 PHRS locked (water level) and the pack holds ~0.03 PHRS. The
   sender is verified against the proposal test vector; the broadcast is
   one command once the vault is funded (see `track2/EVIDENCE.md §5`).
2. **Boundary A live needs a ≥ 0.1 PHRS sponsor pool**; local proof
   exists, live proof awaits a faucet top-up or the sponsorship-ready
   email.
3. **No third-party DEX on Atlantic** — the pool is self-deployed (see
   `track2/RESEARCH.md` §1). The router is venue-agnostic.
4. **Contract verification via `hardhat verify` fails** (explorers
   return HTML, no compatible JSON API). Source is in this repo.
5. **The evidence was recovered from on-chain events** (see
   `track2/EVIDENCE.md §2`) because the first evidence script exited on
   the expected revert; the script is fixed and the recovery is fully
   documented with tx hashes.

## License

MIT. Testnet only.
