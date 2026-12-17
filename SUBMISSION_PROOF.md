# SUBMISSION_PROOF — Pharos Build Gasless Developer Challenge (Step 2)

**Team:** Hoàng Nguyễn — GitHub [noctis1234](https://github.com/noctis1234)
— Telegram @suringuyen1 — Discord suri.vn — challenge pack `cohort_53`.
**Network:** Pharos Atlantic Testnet, chain ID 688689 (Step 2 guide v0.19.0;
native gas called PROS in the guide, PHRS in the early docs — same token).
**Submission form:** https://forms.gle/MZh3wVj4VYKg8qb36
**Explorer:** https://atlantic.pharosscan.xyz
**Date:** 2026-12-16 (tracks built Dec 9–10, Step 2 re-proof Dec 11,
Track 1 compliant redeploy Dec 16).

**No private keys in this repo.** Keys live only in the author's local
`.env` (gitignored — see `.gitignore`). Every script reads keys from the
environment; nothing is hardcoded.

---

## 1. Deliverables (one reusable deliverable per track)

| Track | Deliverable | Contract | Source |
|---|---|---|---|
| 1 | Sponsor policy — time-locked per-account fee caps + revocation, compliant ISponsor contract payer | **FeeCapSponsorV2 `0x982adaBfF71d766D45B0493c29F312777B44e12e`** (deploy tx `0xe985ba…e1f3a`, block 34753453); v1 FeeCapSponsor `0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6` kept for the Dec 9–10 boundary evidence | `contracts/FeeCapSponsorV2.sol`, `contracts/FeeCapSponsor.sol`, `track1/` |
| 2 | Preflight tool + gasless swap router — sponsorship and swap in one tx; a failed swap costs the sponsor nothing | GaslessSwapRouter `0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA` (deploy tx `0x23b039…5b06`, block 34255970); pool SimplePool `0x4b529f49F2b877520E83345849ccb28dBD4F0e5f`; token pUSD `0x20Ddc876673BCd3C15e084c6B271abde9855162a` | `contracts/GaslessSwapRouter.sol`, `SimplePool.sol`, `MockToken.sol`, `lib/tx53.cjs`, `track2/` |
| 3 | Gasless app — EIP-712 one-time signed onboarding actions with replay protection | GaslessOnboarding `0xD93Db5BB7A42673843d677DEEA9eF56167B114ce` (deploy tx `0x59fd39…9009`, block 34254986) | `contracts/GaslessOnboarding.sol`, `track3/` |

Shared: the type-0x53 sponsored-tx sender `lib/tx53.cjs` (14-field RLP,
sender digest, EOA payer digest with the `0x00` magic byte, `willPay`
selector `0x1e0cf379`) — see §5 for the one unresolved discrepancy.

Local tests: `npx hardhat test` — **83/83 passing** (10 Track 1 v1 + 15
Track 1 v2 + 24 Track 2 + 18 tx53 + 16 Track 3), no regressions.

---

## 2. Boundaries — Track 1 (FeeCapSponsor)

Sponsor quota 0.1 PROS (pool-wide); per-account daily cap 0.01 PROS;
contract funded 0.01 PROS at deploy (0.1 after the Dec 10 top-up).
Sponsor/owner: C `0xFe3f7C158B6BDC7b5c2394617DF1FE812a7a2ffF`.
Full tables: `track1/EVIDENCE.md`.

### Boundary 1 — sponsor quota 0.1 PROS (on-chain, live Dec 10)

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| Fund contract +0.09 (0.01 → 0.1) | `0xee79aadf8cde9547318b41a5f25cc0030e923ccd9c6e15936348afcbcae7e1e2` | 34294857 | 1 | pool 0.1 |
| `authorize(B, 0.04)` #1 | `0x637f4f3dbbf00fa0461c6500dfb92dfc18c82e815e16faf890fd2b4372a47fa6` | 34294887 | 1 | PASS, sponsorSpent 0.015 → 0.055 |
| `authorize(B, 0.04)` #2 | `0xf5abb0e2045b7b1bd28b021dab8ceb0a3a7fbf778bac0a5288b79c9659932480` | 34294898 | 1 | PASS, sponsorSpent 0.055 → 0.095 |
| `authorize(warmup, 0.04)` #3 — must be rejected | `0x391cd9c6d3baebcaca364fa11b07c6a2dd332a9a6b88edb6f610be4bfcd650c1` | 34294955 | 0 (reverted) | **REJECTED** — `SponsorQuotaExceeded(spent=0.095, fee=0.04, quota=0.1)`, proven from raw `eth_call` revert data (selector `0xa7e38bde`); sponsorSpent stayed 0.095 |

Honest note: the spec's literal variant (two 0.05 txs) could not run on
this deployment — `sponsorSpent` was already 0.015 from the Dec 9 evidence,
leaving 0.085 headroom. The run is structure-identical (two pass, third
rejected, quota exactly 0.1) at 0.04 per tx. The literal 0.05 amounts are
proven locally (`npx hardhat test`, boundary-A test: 2×0.05 pass, 3rd
`SponsorQuotaExceeded(0.1, 0.05, 0.1)`). Machine-readable record:
`deployments/evidence-track1-boundary-a.json`.

### Boundary 2 — daily cap + revocation (on-chain, live Dec 9)

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| `authorize(A, 0.005)` #1 | `0x9dcafc8be5ee37d3ba79b0840df8c512d22eab050fdfd8710fdc40538459a2f0` | 34254431 | 1 | PASS, A spent 0.005 |
| `authorize(B, 0.005)` (concurrent) | `0x2684a8f40a89402868f27222404e519ca5bc1f218c308242d194ba26a03272b3` | 34254438 | 1 | PASS, B spent 0.005 |
| `authorize(A, 0.005)` #2 | `0xca1cd174cbd39356194dd8a900d05c74d93639708476ebba5c0b0b4121fbcc86` | 34254446 | 1 | PASS, A at cap 0.01 |
| `authorize(A, 0.005)` #3 — must be rejected | `0xbe9ab8f46290972c75d5877b565a34e95f1f13cd684361d0982d08d914649257` | 34254499 | 0 (reverted) | **REJECTED** — `DailyCapExceeded` |
| `revoke()` by A | `0x5b15bdb2e7d85ce62c17db4b911b3242aeb612f830a8e1fcbf38e53495cb805c` | 34254509 | 1 | A revoked |
| `authorize(A, 0.005)` after revocation — must be rejected | `0x9afa60b83d70123354ce926fafbde785bf6c221335f5349c959f25011bf76f8f` | 34254515 | 0 (reverted) | **REJECTED** — `SponsorRevoked` |

Snapshots: A spent 0.01, B spent 0.005, sponsorSpent 0.015, A revoked =
true. Rejected attempts consumed no allowance and no quota. Revert reasons
are proven by the local tests (the Atlantic RPC returns a bare `execution
reverted` over `eth_call`); the receipts prove the rejections happened.


### Track 1 v2 — compliant ISponsor redeploy (live Dec 16)

Code's review of v1 (Dec 16) found it could not hold SponsorRegistry
funds: no `ISponsor.willPay(PaymentContext)` (0x1e0cf379), no registry
wrappers (`setMaxGasPrice` / `withdraw` / `claim`), and willPay-rule
violations (reads `block.timestamp`, writes a global shared
`sponsorSpent` slot). FeeCapSponsorV2 fixes all three:

- Implements `willPay` (selector 0x1e0cf379) + ERC-165
  `supportsInterface` (0x01ffc9a7 and 0x1e0cf379 true, 0xffffffff false).
- Time-locked fee caps without a clock: each user calls
  `setAllowance(capPerEpoch, validUntilEpoch)`; the operator advances an
  explicit epoch counter (daily reset + authorization expiry). willPay
  reads no `block.timestamp`/`block.number`/`blockhash`, makes no
  external calls, trusts `msg.sender` (`ctx.sender` must equal it), and
  declines by returning `false`.
- Writes only the calling sender's own slots (per-sender mapping), so
  sponsored txs from different senders never serialise. Reserves the
  worst case `gasLimit * maxFeePerGas` against the cap.
- Registry wrappers: `setMaxGasPrice`, `lockFunds`, `withdraw` (full
  balance), `claim`, `sweep` — vault funds can never be trapped.

Live evidence (Atlantic, Dec 16):

| Step | Tx / check | Result |
|---|---|---|
| Deploy FeeCapSponsorV2 (solc 0.8.24, Paris, optimizer 200; runtime 3,680 B) | `0xe985ba6aa8ae84db145c02bd0c77cf653e199535dfe8193fcd90041df63e1f3a`, block 34753453 | `0x982adaBfF71d766D45B0493c29F312777B44e12e` |
| `setMaxGasPrice(10 gwei)` via wrapper | `0x531b293b0ce2a4f2734465df2317740b2083d5d0f8cd9522eab2ac093b2290bd` | registry `maxGasPriceOf` = 10 gwei |
| B `setAllowance(0.01 PROS, epoch+7)` | `0x51e75560671e92369ac865b1ce3f22faab9ab9fe4742c2c46c2fb0f3abf1e0a2` | authorized |
| willPay preview, B, gasLimit 100k @10 gwei (worst 0.001) | `eth_call` from B | **true** |
| willPay preview, B, gasLimit 2M @10 gwei (worst 0.02 > cap) | `eth_call` from B | **false** (over cap) |
| Warmup authorize → preview → `revoke()` → preview | revoke tx `0x53a3b4e070f42d46ab407b21f70266c6688a57ec1e8c74178bd26a3a491a2d22` | true → **false** after revoke |

Requested tier per Code's Dec 16 guidance: 10 gwei cap / 205 PROS locked.
Machine-readable record: `deployments/atlantic-track1-v2.json`. Tests:
`test/FeeCapSponsorV2.test.js` (15 tests).

### Funded-vault live proof (Dec 17)

Code's source + deployed-bytecode audit passed FeeCapSponsorV2 (exact
bytecode match) and 205 PROS was locked into SponsorRegistry for it:
lock tx `0x9204ac3127cd7a226eb01cf3b29d08f2f28a166f142997f4731b7411ebd0de2d`,
block 34831522; registry read back `lockedBalanceOf` = 205.0 PROS,
`maxGasPriceOf` = 10 gwei. Real sponsored txs against the funded vault
(`scripts/evidence-track1-v2-live.js`, record
`deployments/evidence-track1-v2-live.json`):

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| Within cap: B (allowance 0.01 PROS/epoch) sponsored tx, payer = FeeCapSponsorV2, gasLimit 100k @10 gwei (reserve 0.001) | `0xb52e72541b22de9cc77277eab5743778ebb47bfb0ac8b03b64664303dc426c8c` | 34832654 | 1 | B balance delta exactly 0; vault paid 0.000054003 PROS (205 → 204.999945997); B `spentThisEpoch` = 0.001 reserved |
| Over cap: warmup allowance 0.0005 PROS, same reserve 0.001 > cap | `0x35fddd9674482d1922435f2250ab5aaca8eefb4cb90765eb0a7bab6f1ddd2456` | 34832672 | 0 | willPay declined; sender paid own gas 0.000031244 PROS; vault unchanged |

The vault stays locked until judging finishes, per Code's Dec 17 note;
afterwards remaining PROS returns to Event Treasury
`0xAD03fE9B8b61a5b8a840F092E993370e214cEC6B`.

---

## 3. Boundaries — Track 2 (GaslessSwapRouter)

Sponsor quota 0.1 PROS; sponsored fee 0.005 PROS per swap; swap value
0.001 PROS; contract funded 0.01 PROS. Pool seeded 0.008 PROS + 8 pUSD.
Full tables: `track2/EVIDENCE.md`.

### Boundary 1 — sponsored swaps succeed, failed swap costs the sponsor 0 (on-chain, live Dec 9)

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| `sponsoredSwap(B, 0.001)` | `0x730e97a1e62695c0ef99092061fabb16198757d325d37246ab3520153059b61b` | 34256031 | 1 | PASS, B +0.886517 pUSD, sponsor +0.005 |
| `sponsoredSwap(A, 0.001)` | `0x00f2400c7c482072eb580ba34370a97e0a4146cac5cc50082a1d918753f7a754` | 34256040 | 1 | PASS, A +0.709427 pUSD, sponsor +0.005 |
| `sponsoredSwap(B, 0.001)` | `0xd01024922936a12aafd0ad65cc0cf8aadc9c129803de3ba0b6903e546570c383` | 34256076 | 1 | PASS, B +0.580598 pUSD, sponsor +0.005 |
| `sponsoredSwap(B, 0.001)` | `0xe24df62fc605eab6883928c63b38402b27c59a04bc651d503bc9524bba7c5fc2` | 34256616 | 1 | PASS, B +0.483953 pUSD, sponsor +0.005 |
| `sponsoredSwap(A, 0.001)` | `0x9ee2f3a9bad99f3210df744c36a8344b9aae33439030725c50bf3280b0d87d41` | 34256624 | 1 | PASS, A +0.409593 pUSD, sponsor +0.005 |
| `sponsoredSwap(B, minOut 0.351156)` — must FAIL | `0xaa7c929a04c64c26b7b62f9af3158cd78888f8ea6f6af62ecef7e74b019c84e4` | 34256633 | 0 (reverted) | **REJECTED** — slippage: pool quoted 0.351155, floor was 1 base unit above; `InsufficientOutput`. sponsorSpent stayed 0.025, pool reserves stayed 0.013 PROS / 4.929912 pUSD |

Sponsor accounting total: 0.025 PROS (B 0.015 + A 0.01). Total gas for the
6 evidence txs: 626,163 = 0.000626163 PROS at 1.000000001 gwei, paid by B
as submitter. Working swap interface with live estimates:
`track2/interface.html`.

### Boundary 2 — quota boundary (local) + Step 2 tamper/revert re-proof (on-chain)

- Local (`npx hardhat test`, boundary-A test): two 0.05 PROS sponsored
  swaps pass (sponsorSpent 0.1), the third reverts with
  `SponsorQuotaExceeded(0.1, 0.05, 0.1)`. A live run needs a ≥ 0.1 PROS
  sponsor pool — not yet funded; this is the same open item as Track 1's
  pre-Dec-10 state, stated plainly.
- On-chain re-proof against ChallengeSponsor: see §6 (challenge:01 tamper
  decline + challenge:02 revert-burn and ledger forensics). The router
  implements `willPay` (selector `0x1e0cf379`) with the Track 2 policy;
  the built native 0x53 tx (`scripts/build-tx53-track2.js`,
  `deployments/tx53-track2.json`, hash
  `0xffea389e463b9c8a5d94357cf3d8977357866f7003b4ad0638fa739c8d0806d4`) was
  **not broadcast** — its preflight returns `InsufficientLockedFunds`
  (router vault holds 0 locked; water level is 40 PROS at the 2 gwei cap).


### Tracks 2/3 re-proof through TargetedSponsor (live Dec 16)

Both contracts passed the team's source + deployed-bytecode audit and
were allowlisted on TargetedSponsor
(`0x78e4F60a08118F57b63f063bAC296cC38a4adA66`) on Dec 16
(`sponsoredTarget == true`; allowlist txs `0x222122…f7bad` block 34753575
and `0x625a9d…33b` block 34753606). Re-proof with TargetedSponsor as the
0x53 contract payer, same day:

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| Track 2: B `sponsoredSwap` 0.001 PROS, payer TargetedSponsor | `0xcbf509db5c8b5d5f3dcc25bd2cc0683c2edca42b08fd0d9eef45c759826c6666` | 34754073 | 1 | B balance delta exactly −0.001 PROS (swap value only, gas 0), received 0.000000000000351155 pUSD |
| Track 3: fresh user `0xF0AF8E6C5fddBC389Cc8a71f11C8cA7ac5d7Cd2f` signed action, relayer A submits, payer TargetedSponsor | `0x5ca4ac57b537d2ef5e9df3449367679e9e826f29802f489eff4a68a490b0ba2b` | 34754079 | 1 | onboarded = true, nonce 0→1, fresh user balance 0 and tx count 0, relayer delta 0 |
| Track 3 replay: identical signed action resubmitted | `0xa7731fb2817ee7a1e27ba294d7d8787c2e9130b803762c532e49c9c0175d25fa` | 34754087 | 0 | **REJECTED** (`NonceAlreadyUsed`) |

Machine-readable record:
`deployments/evidence-targeted-sponsor-reproof.json`; script:
`scripts/evidence-targeted-reproof.js`.

---

## 4. Boundaries — Track 3 (GaslessOnboarding)

Sponsor quota 0.1 PROS; sponsored fee 0.005 PROS per action; contract
funded 0.005 PROS. New user: warmup wallet
`0x89b64d664546111BC3593b13eBCB34924a1483ee` (fresh, nonce 0, 0 PROS —
signs off-chain only, never submits). Full tables: `track3/EVIDENCE.md`.

### Boundary 1 — first-use gasless action, user sends no transaction (on-chain, live Dec 9)

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| `executeSignedAction(warmup, onboard, nonce 0)` | `0x4f9d1b19e70234526fbd45efca50d8a78e0d6ee248a80ad15d6e7600002c4fdf` | 34255020 | 1 | **PASS** — warmup onboarded, nonce 0→1, sponsor charged 0.005, warmup on-chain tx count **0** |
| `executeSignedAction(A, onboard, nonce 0)` (concurrent) | `0x5d00593730c38a0c0796ba5cf58533d0b21b199870bb8b7c06d9f0ec4ffef3a8` | 34255028 | 1 | **PASS** — A onboarded, sponsor charged 0.005 (total 0.01) |

The warmup wallet's on-chain transaction count stayed **0** from start to
finish; its balance stayed 0 PROS throughout. EIP-712 domain
`GaslessOnboarding` v1, chain ID and verifying contract bound into the
domain separator.

### Boundary 2 — replay is rejected, sponsor charged 0 (on-chain, live Dec 9)

| Step | Tx | Block | Status | Result |
|---|---|---|---|---|
| REPLAY of the warmup action (nonce 0) — must be rejected | `0x050db7215da10491db18031223ab0c4e4c1489028862b355f949abbbc9373414` | 34255123 | 0 (reverted) | **REJECTED** — `NonceAlreadyUsed` |
| REPLAY of A's action (nonce 0) — must be rejected | `0x46f5053fd06a76f07f04e9a18cda9ed550deafe9a0febb224241fc2c96df9afe` | 34255134 | 0 (reverted) | **REJECTED** — `NonceAlreadyUsed` |

sponsorSpent stayed 0.01 across both replays. Total gas for all 6 evidence
txs: 1,309,008 = 0.001309008 PROS at 1 gwei, paid by C as submitter.
Boundary A (0.1 quota) is proven locally only (same funding note as
Track 2). Step 2 re-proof path for this contract is the TargetedSponsor
allowlist (see §6) — ChallengeSponsor only sponsors `run()` on
ReferenceApp, so this contract cannot be re-proven against it directly.

---

## 5. Successful control transaction (B) — Step 2

One successful control tx from B, as the Step 2 guide requires. It does
not count as a boundary.

| Item | Value |
|---|---|
| Tx | [`0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441`](https://atlantic.pharosscan.xyz/tx/0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441) |
| Type / status | 0x53 / 1 (SUCCESS) |
| Block | 34361781 |
| From → to | B `0x6AcF4C81BB20656040C79aBC6BFD56987801E6CD` → ReferenceApp `0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983`, `run(1)` |
| Payer | ChallengeSponsor `0xfa219F1493D5ee63cEbC266327E40F0A299D431B` |
| Gas | 34,266 @ 1 gwei = 0.000034266 PROS, paid by the payer |
| Sender balance delta | 0 |
| B budget | 0.01 → 0.00946523 PROS (before/after, block 34361775 → 34361785) |

Record: `step2-evidence/b-control.json`.

---

## 6. Step 2 re-proof against ChallengeSponsor (Dec 11, 2026)

Preflight: `ATLANTIC_PREFLIGHT_OK`, no warnings, block 34361682, gas
10 gwei. ChallengeSponsor vault: **409.997088546 PROS locked @ 20 gwei
cap**, pending exit 0 (just above the ~400 water level), paused = false,
allowed target ReferenceApp, `maxGasLimitPerTx` 300,000. Budgets
(`remainingBudgetWei`): A 0.02 granted, B 0.01 granted, C 0 not granted.
Record: `step2-evidence/preflight.json`.

### challenge:01 — identity & call isolation — `allPassed: true`

| Step | Tx | Block | Type / status | Fee bearer | Budget after |
|---|---|---|---|---|---|
| C spoofs A in `payerData` | `0x454b73553f3ab4ebe7a97d8b659cf203337d38942b5ebb70a634a9ab7b0ccee7` | 34361757 | 0x53 / 0 | Sender C paid 0.00002912 | C 0 (unchanged) |
| A tampers `value=1 wei` | `0x5998bbce64f56095482153127dfe3d569b4a1228bd308b9df0893badc78c6522` | 34361769 | 0x53 / 0 | Sender A paid 0.000027399 | A 0.02 (intact) |
| B control `run(1)` | `0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441` | 34361781 | 0x53 / 1 | Payer paid 0.000034266 | B 0.01 → 0.00946523 |

Both declines are classified `SPONSOR_DECLINED_AT_EXECUTION`. Record:
`step2-evidence/challenge-01-isolation.json`.

### challenge:02 — revert & ledger forensics — `allPassed: true`

| Step | Tx | Block | Type / status | Fee bearer | Budget after |
|---|---|---|---|---|---|
| A approved-then-reverts `run(0)` | `0x593c66f56736f1257db35a0520d08955ad8f36681b38efc3bd6f83fb8724a27e` | 34361803 | 0x53 / 0 | **Payer** paid 0.000034233 | A 0.02 → **0.0185** (0.0015 reserve spent — quota burns on revert, as designed) |
| A direct `willPay` call (type 0x02) | `0x085a0ffa3eb6de100c4289cc1292504e54017926d720af03d2a0a58e107c5859` | 34361815 | 0x2 / 1 | Sender A paid 0.00002995 | A 0.0185 (untouched) |
| B control (reused, no second spend) | `0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441` | 34361781 | 0x53 / 1 | — | B 0.00946523 (independent of A) |

Sponsor vault after both challenges: 409.997020047 PROS — down exactly
0.000068499, the sum of the two payer-paid fees. Record:
`step2-evidence/challenge-02-ledger-forensics.json`. Full run log:
`STEP2.md` §11.

**Track mapping:** Track 1 re-proves quota accounting (approved spend is
final even when the target fails) and identity isolation (only the real
sender's budget moves). Track 2 re-proves tamper decline and fee
attribution (who pays when a call reverts). Track 3's own contract cannot
be re-proven against ChallengeSponsor (it only sponsors `run()` on
ReferenceApp) — its re-proof path is the TargetedSponsor allowlist
(`0x78e4F60a08118F57b63f063bAC296cC38a4adA66`), requested by email; the
Dec 9 evidence above is the template to re-run through it once allowlisted.

---

## 7. Repo structure

```text
contracts/          FeeCapSponsorV2, FeeCapSponsor, GaslessOnboarding,
                    GaslessSwapRouter, SimplePool, MockToken, ISponsor,
                    ISponsorRegistry, MockSponsorRegistry
lib/                tx53.cjs — shared type-0x53 sender
test/               FeeCapSponsor (10), FeeCapSponsorV2 (15),
                    GaslessSwapRouter (24), GaslessOnboarding (16),
                    tx53 (18) — 83/83 passing
scripts/            deploy + evidence scripts per track, build-tx53-track2.js,
                    run-atlantic.mjs (.env runner), diagnostics
deployments/        deploy receipts + machine-readable evidence JSONs
track1/             Track 1 README, EVIDENCE, VIDEO-SCRIPT, WARMUP
track2/             Track 2 README, EVIDENCE, VIDEO-SCRIPT, RESEARCH,
                    interface.html (working swap UI)
track3/             Track 3 README, EVIDENCE, VIDEO-SCRIPT
step2-evidence/     challenge-01-isolation.json,
                    challenge-02-ledger-forensics.json, b-control.json,
                    preflight.json
README.md           repo overview + reproduce + honest notes
SUBMISSION_PROOF.md this file
STEP2.md            Step 2 guide summary, setup, verification, run log
RESEARCH.md         shared research notes (incl. the 0x53 spec)
hardhat.config.js   Atlantic network (env-based), Solidity 0.8.24
package.json        ethers 6.17.0, hardhat 2.30.0, dotenv
.gitignore          .env, *.env, node_modules/, artifacts/, cache/,
                    coverage/, *.log, .DS_Store
```

## 8. How to reproduce

```bash
npm ci
npx hardhat test        # 68/68 passing
```

Live (Atlantic): create a `.env` (never commit) with `ATLANTIC_RPC_URL`
and testnet-only `PRIVATE_KEY_A/B/C` (plus `WARMUP_PRIVATE_KEY` for
Track 3), then `node scripts/run-atlantic.mjs
<deploy|evidence>-track<N>.js [A|B|C]`. The deployed contracts above
already hold the live evidence; re-runs target fresh deployments (A is
revoked on the Track 1 deployment; `sponsorSpent` counters are cumulative).

## 9. Open items (stated plainly)

1. **EOA-payer digest discrepancy (unresolved):** `lib/tx53.cjs`
   implements the 6-field EOA payer digest from the official proposal
   (test vector passes); the Step 2 starter kit's agent skill documents a
   9-field variant (adds `to/value/data`). No EOA-payer 0x53 tx has been
   broadcast from this repo. The Step 2 evidence above used the
   contract-payer path and does not depend on this digest.
2. **Track 2/3 boundary A live** needs a ≥ 0.1 PROS sponsor pool
   (Track 1 funding request pending with the Pharos team); proven locally.
3. **Contract verification on pharosscan pending** — no compatible
   verifier API; source is in this repo.
4. **Demo videos** are recorded separately (scripts in each track folder).
