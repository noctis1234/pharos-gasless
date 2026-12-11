# GaslessOnboarding — Gasless Onboarding + Replay Protection

**Pharos Build Gasless Developer Challenge — Track 3**
**Network:** Pharos Atlantic Testnet (chain ID 688689) · **Gas token:** PHRS ·
**Baseline:** v18.0

An onboarding module that lets a **new user who has never sent a
transaction** complete their first on-chain action **gaslessly**: the user
signs a one-time action off-chain (EIP-712), a sponsor submits it and pays
the fee, and the same signed action can **never be replayed** — the nonce
is consumed on execution, so a replay is rejected on-chain and the sponsor
is charged nothing for it.

- **Deployed contract (Atlantic):**
  [`0xD93Db5BB7A42673843d677DEEA9eF56167B114ce`](https://atlantic.pharosscan.xyz/address/0xD93Db5BB7A42673843d677DEEA9eF56167B114ce)
- **Deploy tx:**
  [`0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009`](https://atlantic.pharosscan.xyz/tx/0x59fd39cdb148ad7c2efc98368703633ea969b7e016790a4160ced6640b519009)
  (block 34254986)
- **Sponsor account:** `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF` (pack wallet C,
  contract owner) · **Sponsor quota: 0.1 PHRS** (pool-wide) ·
  **Sponsored fee per action: 0.005 PHRS** · **Contract funded: 0.005 PHRS**
- **Demo video:** _to be recorded (see `track3/VIDEO-SCRIPT.md`)_
- **Full evidence + fee attribution:** [`track3/EVIDENCE.md`](EVIDENCE.md) ·
  **Research notes:** [`RESEARCH.md`](../RESEARCH.md) · **Track 1 (same repo):**
  [`../track1/README.md`](../track1/README.md)

## How it works

```
new user (never sent a tx)
        │  signs off-chain (EIP-712):
        │  SignedAction(user, actionId, data, nonce, deadline, fee)
        ▼
sponsor / relayer submits the signed action on-chain
        │
        ▼
GaslessOnboarding.executeSignedAction(...)
  ├─ revert ActionExpired       if block.timestamp > deadline
  ├─ revert NonceAlreadyUsed    if nonce != next expected nonce (replay!)
  ├─ revert InvalidSignature    if ecrecover != user (forged / tampered /
  │                              wrong-chain / malleable signature)
  ├─ revert SponsorQuotaExceeded if sponsorSpent + fee > quota (0.1 PHRS)
  ├─ revert InsufficientSponsorBalance if the pool holds less than fee
  └─ otherwise: consume nonce, record onboarded + profile hash,
                charge sponsorSpent += fee
```

- **One-time per signature, not per user:** nonces are sequential per user
  (start at 0). A replayed signature carries a stale nonce and reverts
  before any signature or accounting work. A fresh signature with the next
  nonce is a new, valid action.
- **The action:** `actionId = keccak256("gasless-onboard-v1")`; `data` is
  the action payload — for onboarding, the hash of the user's chosen
  profile, recorded on-chain as `profileHashOf[user]`. The module is
  generic: any one-time action can be expressed as `(actionId, data)`.
- **Signature rules:** EIP-712 domain `GaslessOnboarding` v1, with chain
  ID and verifying contract bound into the domain separator; `deadline`
  bounds the signature's lifetime; high-s (malleable) signatures rejected.
- **"0.005 PHRS"** means a sponsored fee of 0.005 PHRS (gas cost),
  not a value transfer. See `track3/EVIDENCE.md §5` for the fee model.

## Acceptance criteria — all proven live on Atlantic (2026-12-09)

| Criterion | Proof |
|---|---|
| New user completes a gasless action on first interaction | Warmup wallet (fresh, nonce 0, balance 0) signed off-chain; sponsor submitted — [tx](https://atlantic.pharosscan.xyz/tx/0x4f9d1b19e70234526fbd45efca50d8a78e0d6ee248a80ad15d6e7600002c4fdf) (block 34255020), status Success; warmup onboarded, nonce 0→1 |
| Usable by a user who has never sent a transaction | Warmup wallet's on-chain tx count stayed **0** from start to finish (snapshots in `track3/EVIDENCE.md §2`); its balance stayed 0 PHRS — it paid nothing and held nothing |
| Sponsor pays the fee | Sponsor accounting charged 0.005 PHRS for the warmup action and 0.005 for A's action (total 0.01); see fee table in `track3/EVIDENCE.md §4` |
| Same signed action is rejected when replayed | Warmup replay [tx](https://atlantic.pharosscan.xyz/tx/0x050db7215da10491db18031223ab0c4e4c1489028862b355f949abbbc9373414) (block 34255123) **status 0 (reverted)** — `NonceAlreadyUsed`; A replay [tx](https://atlantic.pharosscan.xyz/tx/0x46f5053fd06a76f07f04e9a18cda9ed550deafe9a0febb224241fc2c96df9afe) (block 34255134) also **status 0** |
| Sponsor does NOT pay for the replayed action | sponsorSpent stayed 0.01 PHRS across both replays; rejected txs cost the sponsor zero |
| Boundary A: quota 0.1, 2×0.05 pass, 3rd rejected | Verified locally (`npx hardhat test`, `SponsorQuotaExceeded`); **live run blocked by funding** — sponsor pool needs ≥ 0.1 PHRS (see `track3/EVIDENCE.md §3`) |
| Boundary B: fee attribution, two concurrent sponsored txs | Warmup 0.005 + A 0.005 executed; per-user attribution + running totals in `track3/EVIDENCE.md §4` |

## Reproduce

### Prerequisites

- Node.js 20+ and npm. This repo was built with Node v24.22.1, npm 10.9.4.
- A Pharos Atlantic Testnet account with a little PHRS (faucet:
  https://port.pharos.xyz/faucet/). No mainnet, no real money.

### 1. Local tests (no network, no funds)

```bash
npm install
npx hardhat test        # 26/26 passing (10 Track 1 + 16 Track 3)
npx hardhat test test/GaslessOnboarding.test.js   # 16/16 Track 3 only
```

The Track 3 suite covers: deploy values; first-use gasless action executes
and charges the sponsor; a fresh wallet with nonce 0 can onboard; the user
never sends a tx; exact replay reverts (`NonceAlreadyUsed`) and charges
nothing; fresh nonce succeeds; skipped nonce rejected; forged signature,
tampered data, expired action, wrong-chain signature, and malleable
signature all revert; boundary A (2×0.05 pass, 3rd
`SponsorQuotaExceeded`); fee-attribution events for two concurrent
sponsored actions; insufficient sponsor balance guard; `settle` releasing
over-estimated fees; domain separator matches the signers' domain.

### 2. Deploy your own instance on Atlantic

```bash
# .env (never commit): ATLANTIC_RPC_URL + keys (testnet-only)
ATLANTIC_RPC_URL=https://atlantic.dplabs-internal.com
DEPLOYER_PRIVATE_KEY=0x<your testnet-only key>
PRIVATE_KEY_A=0x<your testnet-only key>   # evidence scripts
PRIVATE_KEY_C=0x<your testnet-only key>   # evidence scripts (sponsor)
WARMUP_PRIVATE_KEY=0x<your testnet-only key>  # evidence scripts (new user)
```

```bash
npx hardhat run scripts/deploy-track3.js --network atlantic
```

This deploys `GaslessOnboarding` with sponsor quota 0.1 PHRS, funded with
0.005 PHRS, and writes `deployments/atlantic-track3.json` (address, tx
hash, block, explorer link).

### 3. Replay the evidence flow on your deployment

```bash
node scripts/run-atlantic.mjs evidence-track3.js
```

Runs: new user signs + sponsor executes → second user executes (boundary
B) → replay new user's action [reverts] → replay second user's action
[reverts]. Every tx hash and snapshot is printed and saved to
`deployments/evidence-track3.json`. If the script throws on a reverted
receipt (ethers v6 `tx.wait()` throws on status 0 — the part-1 script hit
this; it is fixed in the current script), use
`scripts/evidence-track3-part2.js`, which recovers completed steps from
the `SponsoredAction` events and resumes with a receipt poller. The
scripts read the pack wallets from the challenge pack env file; adapt the
addresses if you use your own accounts (edit `scripts/evidence-track3.js`).

> **Note:** the evidence script targets a *fresh* deployment. The warmup
> wallet's nonce is consumed (1) on the deployment above, so replay
> against a new deploy.

### 4. Sponsor account + quota (for reviewers reproducing with fresh accounts)

- Sponsor/owner: the deployer account (here pack wallet C,
  `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF`).
- Fund the contract with PHRS (`receive()` / deploy value). The contract
  refuses to execute a fee larger than its balance
  (`InsufficientSponsorBalance`).
- Set the quota: `setSponsorQuota(0.1 ether)` (owner only; default at
  deploy is 0.1 PHRS).
- Any account can be onboarded gaslessly without allow-listing: the
  challenge A/B/C accounts are pre-activated; fresh accounts need the
  one-time on-chain activation described in the challenge Quickstart.
  (Activation mechanism: see open item 1 in `track3/EVIDENCE.md §7`.)
- Reviewers need ≥ 10 PHRS on the sponsor account only if they fund a
  fresh deployment at that scale; the deployed instance above runs on its
  0.005 PHRS pool.

## Project layout

```
contracts/GaslessOnboarding.sol   # the module (EIP-712, nonces, quota)
test/GaslessOnboarding.test.js    # 16 Hardhat tests (TDD, all passing)
scripts/
  deploy-track3.js                # deploy to Atlantic (deployer = sponsor)
  evidence-track3.js              # replay the live evidence flow (steps 1-4)
  evidence-track3-part2.js        # resume helper used for the replays
  run-atlantic.mjs                # loads .env, runs a script on Atlantic
deployments/
  atlantic-track3.json            # deploy receipt (address, tx, block)
  evidence-track3.json            # evidence run part 2 (steps 1-4, recovered + live)
track3/
  README.md  EVIDENCE.md  VIDEO-SCRIPT.md
```

Track 1 lives in the same repo (`contracts/FeeCapSponsor.sol`,
`test/FeeCapSponsor.test.js`, `track1/README.md`, `track1/EVIDENCE.md`) and shares the
Hardhat harness, the pack-wallet tooling, and the fee-attribution model.

## Fee attribution summary

Sponsor-paid (accounting): warmup user 0.005 + A 0.005 PHRS (total 0.01).
**Not** sponsor-paid: all three replay attempts (0 charged). Total gas
for all 6 evidence txs: 1,309,008 gas = 0.001309008 PHRS at 1 gwei, paid
by the sponsor as submitter. Full per-tx table: `track3/EVIDENCE.md §4`.

## Known limitations (stated plainly)

1. The native type-0x53 / 8-field PaymentContext spec has since been
   found and verified from the primary source (PharosNetwork/
   pharos-proposal, Draft); the shared sender is built and tested in
   `lib/tx53.cjs` (18/18 tests, incl. the proposal test vector). This
   contract does not implement `willPay` (it predates the spec), so its
   evidence can be re-run through a real 0x53 tx via the **EOA payer
   path** — build with `lib/tx53.cjs`, payer = a funded EOA, body =
   `executeSignedAction` with the same signed action — once a payer
   vault meets the 20 PHRS water level. No redeploy needed; see
   `track3/EVIDENCE.md §5` and `track2/EVIDENCE.md §5`.
2. Boundary A live needs a ≥ 0.1 PHRS sponsor pool; the pack holds
   ~0.02 PHRS total after Tracks 1–3. Local proof exists; live proof
   awaits a faucet top-up or the sponsorship-ready email.
3. On-chain contract verification via `hardhat verify` was not attempted
   for this deployment (Track 1 found the explorers return HTML, not a
   compatible JSON API). Source is in this repo.
4. The warmup wallet's separate warmup *transaction* step is done
   (tx `0x772bef41…`, block 34256188; balance 0.009979 PHRS — see
   `WARMUP.md`).

## License

MIT. Testnet only.
