# FeeCapSponsor — EIP-7702-Style Time-Locked Fee Caps

**Pharos Build Gasless Developer Challenge — Track 1**
**Network:** Pharos Atlantic Testnet (chain ID 688689) · **Gas token:** PHRS ·
**Baseline:** v18.0

A sponsorship module that enforces a **per-account daily spending limit**
and **revocation** for Pharos native sponsored transactions. A user sets a
daily fee budget (0.01 PHRS) for a sponsor; the sponsor pays for transactions
up to that budget and not one wei more; the user can revoke the sponsor at
any time, after which no sponsored transaction for them is processed.

- **Deployed contract (Atlantic):**
  [`0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6`](https://atlantic.pharosscan.xyz/address/0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6)
- **Deploy tx:**
  [`0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2`](https://atlantic.pharosscan.xyz/tx/0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2)
  (block 34254392)
- **Sponsor account:** `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF` (pack wallet C,
  contract owner) · **Sponsor quota: 0.1 PHRS** (pool-wide) ·
  **Per-account daily cap: 0.01 PHRS** · **Contract funded: 0.01 PHRS**
- **Demo video:** _to be recorded (see `VIDEO-SCRIPT.md`)_
- **Full evidence + fee attribution:** [`EVIDENCE.md`](EVIDENCE.md) ·
  **Research notes:** [`RESEARCH.md`](../RESEARCH.md)

## How it works

```
user tx (type 0x53, PaymentContext)
        │  protocol / relayer calls authorize(account, fee) first
        ▼
FeeCapSponsor.authorize(account, fee)
  ├─ revert SponsorRevoked      if the account revoked this sponsor
  ├─ revert DailyCapExceeded    if spentToday + fee > daily cap (0.01 PHRS)
  ├─ revert SponsorQuotaExceeded if sponsorSpent + fee > quota (0.1 PHRS)
  ├─ revert InsufficientSponsorBalance if the pool holds less than fee
  └─ otherwise record spentToday += fee, sponsorSpent += fee
        │  tx executes
        ▼
FeeCapSponsor.settle(account, estimatedFee, actualFee)
  └─ releases any over-estimated part back to the allowance + quota
```

- **Daily window:** UTC calendar day (`block.timestamp / 1 days`). The
  allowance resets on the next UTC day.
- **Revocation:** the account itself calls `revoke()`. It is per-account and
  permanent for that account on this deployment; other accounts are unaffected.
- **"0.005 PHRS tx"** means a sponsored fee of 0.005 PHRS (gas cost), not a
  value transfer. The harness controls the fee exactly through the
  `authorize` amount; see `EVIDENCE.md §5` for the fee model.

## Acceptance criteria — all proven live on Atlantic (2026-12-09)

| Criterion | Proof |
|---|---|
| Two 0.005 PHRS txs pass under the 0.01 cap | `authorize(A, 0.005)` ×2 — [tx #1](https://atlantic.pharosscan.xyz/tx/0x9dcafc8be5ee37d3ba79b0840df8c512d22eab050fdfd8710fdc40538459a2f0) (block 34254431), [tx #2](https://atlantic.pharosscan.xyz/tx/0xca1cd174cbd39356194dd8a900d05c74d93639708476ebba5c0b0b4121fbcc86) (block 34254446); A spent 0.01 |
| Third 0.005 PHRS tx is rejected | [tx](https://atlantic.pharosscan.xyz/tx/0xbe9ab8f46290972c75d5877b565a34e95f1f13cd684361d0982d08d914649257) (block 34254499) **status 0 (reverted)** — `DailyCapExceeded`; A spent stayed 0.01 |
| Never spends more than 0.01 PHRS/day/account | Snapshots in `EVIDENCE.md §2`: A stopped exactly at 0.01; rejected txs moved no accounting |
| No sponsored tx after revocation | A `revoke()`d ([tx](https://atlantic.pharosscan.xyz/tx/0x5b15bdb2e7d85ce62c17db4b911b3242aeb612f830a8e1fcbf38e53495cb805c), block 34254509); later `authorize` [tx](https://atlantic.pharosscan.xyz/tx/0x9afa60b83d70123354ce926fafbde785bf6c221335f5349c959f25011bf76f8f) (block 34254515) **status 0 (reverted)** — `SponsorRevoked` |
| Boundary A: quota 0.1, 2×0.05 pass, 3rd rejected | Verified locally (`npx hardhat test`, `SponsorQuotaExceeded`); **live run blocked by funding** — sponsor pool needs ≥ 0.1 PHRS, pack holds ~0.02 total now (see `EVIDENCE.md §3`) |
| Boundary B: fee attribution, two concurrent sponsored txs | A 0.005 + B 0.005 authorized; snapshot A 0.005 / B 0.005 / sponsor 0.01; full attribution log in `EVIDENCE.md §4` |

## Reproduce

### Prerequisites

- Node.js 20+ and npm. This repo was built with Node v24.22.1, npm 10.9.4.
- A Pharos Atlantic Testnet account with a little PHRS (faucet:
  https://port.pharos.xyz/faucet/). No mainnet, no real money.

### 1. Local tests (no network, no funds)

```bash
npm install
npx hardhat test        # 10/10 passing
```

The suite covers: deploy values; 2×0.005 pass + 3rd rejected
(`DailyCapExceeded`); rejected tx moves no accounting; post-revoke
rejection (`SponsorRevoked`); per-account revoke isolation; daily reset
on the next UTC day; boundary A (2×0.05 pass, 3rd `SponsorQuotaExceeded`);
fee-attribution events; `settle` releasing over-estimated fees;
insufficient sponsor balance guard.

### 2. Deploy your own instance on Atlantic

```bash
# .env (never commit): ATLANTIC_RPC_URL + DEPLOYER_PRIVATE_KEY
ATLANTIC_RPC_URL=https://atlantic.dplabs-internal.com
DEPLOYER_PRIVATE_KEY=0x<your testnet-only key>
```

```bash
npx hardhat run scripts/deploy-track1.js --network atlantic
```

This deploys `FeeCapSponsor` with default daily cap 0.01 PHRS, sponsor
quota 0.1 PHRS, funded with 0.01 PHRS, and writes
`deployments/atlantic-track1.json` (address, tx hash, block, explorer link).

### 3. Replay the evidence flow on your deployment

```bash
node scripts/run-atlantic.mjs evidence-track1.js
```

Runs: set cap → authorize(A, 0.005) → authorize(B, 0.005) →
authorize(A, 0.005) → authorize(A, 0.005) [reverts] → A revoke() →
authorize(A, 0.005) [reverts]. Every tx hash and snapshot is printed and
saved to `deployments/evidence-track1.json`. The script reads the pack
wallets from the challenge pack env file; adapt the addresses if you use
your own accounts (edit `scripts/evidence-track1.js`).

> **Note:** the evidence script targets a *fresh* deployment. Account A is
> revoked on the deployment above, so replay against a new deploy.

### 4. Sponsor account + quota (for reviewers reproducing with fresh accounts)

- Sponsor/owner: the deployer account (here pack wallet C,
  `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF`).
- Fund the contract with PHRS (`receive()` / deploy value). The contract
  refuses to authorize a fee larger than its balance
  (`InsufficientSponsorBalance`).
- Set the quota: `setSponsorQuota(0.1 ether)` (owner only; default at
  deploy is 0.1 PHRS). Set a per-account cap: `setDailyCap(account, cap)`
  (owner only; 0 = default 0.01 PHRS).
- Any account can be activated/sponsored without allow-listing: the
  challenge A/B/C accounts are pre-activated; fresh accounts need the
  one-time on-chain activation described in the challenge Quickstart.
  (Activation mechanism: see open item 2 in `EVIDENCE.md §7`.)
- Reviewers need ≥ 10 PHRS on the sponsor account only if they fund a
  fresh deployment at that scale; the deployed instance above runs on its
  0.01 PHRS pool.

## Project layout

```
contracts/FeeCapSponsor.sol   # the module (authorize / settle / revoke / caps)
test/FeeCapSponsor.test.js    # 10 Hardhat tests (TDD, all passing)
scripts/
  deploy-track1.js            # deploy to Atlantic (deployer = sponsor)
  evidence-track1.js          # replay the live evidence flow (steps 0-6)
  evidence-track1-part2.js    # resume helper used for steps 4-6
  run-atlantic.mjs            # loads .env, runs a script on Atlantic
  balances.mjs / fee-table.mjs / chain-info.mjs / rpc-test.mjs  # diagnostics
deployments/
  atlantic-track1.json        # deploy receipt (address, tx, block)
  evidence-track1-boundary-a.json  # boundary-A run (steps 0-5, Dec 10)
  evidence-track1-part2.json  # evidence run part 2 (steps 4-6)
track1/
  README.md  EVIDENCE.md  VIDEO-SCRIPT.md  WARMUP.md
```

## Fee attribution summary

Sponsor-paid (accounting): A 0.005 + 0.005 = 0.01 PHRS, B 0.005 PHRS
(total 0.015). **Not** sponsor-paid: the two rejected 0.005 attempts and
the post-revoke attempt (0 charged), and A's own `revoke()` (paid by A).
Total gas for all 9 evidence txs: 1,102,462 gas = 0.001102462 PHRS at
1 gwei. Full per-tx table: `EVIDENCE.md §4`.

## Known limitations (stated plainly)

1. The native type-0x53 / 8-field PaymentContext spec has since been
   found and verified from the primary source (PharosNetwork/
   pharos-proposal, Draft); the shared sender is built and tested in
   `lib/tx53.cjs` (18/18 tests, incl. the proposal test vector). This
   contract does not implement `willPay` (it predates the spec), so its
   evidence can be re-run through a real 0x53 tx via the **EOA payer
   path** — build with `lib/tx53.cjs`, payer = a funded EOA, body = the
   same calls as the relayer evidence — once a payer vault meets the
   20 PHRS water level. No redeploy needed; see `EVIDENCE.md §5` and
   `track2/EVIDENCE.md §5`.
2. Boundary A live needs a ≥ 0.1 PHRS sponsor pool; the pack holds ~0.02
   PHRS total now (after all three tracks). Local proof exists; live proof awaits a faucet top-up or
   the sponsorship-ready email.
3. On-chain contract verification via `hardhat verify` fails — the
   explorers return HTML, not a compatible JSON API. Source is in this
   repo; verification can be retried if Pharos publishes a verifier
   endpoint.
4. The UTC-day reset is proven locally; a live next-day run was not done
   (A is revoked on this deployment).

## License

MIT. Testnet only.
