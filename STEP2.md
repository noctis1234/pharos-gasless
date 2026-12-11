# Step 2 — setup, verification, dry-run status & re-proof plan

Date: 2026-12-11 (Dec 11, +07). Step 2 guide: https://gist.github.com/code-tsao/92d422995552b995c03150009f3c9249
Starter kit: https://github.com/code-tsao/pharos-sponsored-tx-challenge-starter-kit, release v0.20.0
Local clone: `~/workspace/pharos-fee-caps/starter-kit` (read-only so far — see §1 blocker)

## 0. Key dates (UTC+8)

| Date | What |
| --- | --- |
| Wed Dec 16, 23:59 | LAST DAY to email allowlist, Track 1 funding, BYO wallet requests |
| Thu Dec 17 | Last allowlist batch + funding decisions |
| Fri Dec 18 | Last day for quota top-ups (ask in Telegram group) |
| **Sat Dec 19, 23:59** | **Submissions close** (15:59 UTC) |
| ~Dec 26 | Winners announced |

Submission form (same as before): https://forms.gle/MZh3wVj4VYKg8qb36

## 1. SETUP STATUS — BLOCKED at the run step (read the whole section)

What was done (safe, read-only):
- Kit cloned to `starter-kit/`; README, AGENT.md, `skills/pharos-sponsored-tx/SKILL.md`,
  `config.atlantic.json`, `.env.example`, `contracts/ChallengeSponsor.sol`,
  `contracts/ReferenceApp.sol`, `lib/sponsored_tx.js`, `challenges/01-*.mjs`,
  `challenges/02-*.mjs` all READ in full (plain file viewing only).
- On-chain verification done with our OWN script (`/tmp/step2-verify.cjs`, our
  project's ethers v6.17.0) — see §2. No kit code was executed.

What was NOT done — and why:
- **The kit failed an execution-risk check.** The runtime flagged the cloned
  content: it can run code during ordinary processing (git hooks, npm install
  scripts, `lab`/`challenge` scripts). Per the notice, I did NOT: run `./lab`,
  run `npm ci` / `npm run challenge:*`, create the kit `.env`, copy the skill
  folder into `~/workspace/custom-skills/`, or run any git/package-manager
  command inside `starter-kit/`.
- **Needed before anyone runs the kit:** Hạnh's explicit go-ahead in plain
  words. The parent agent must ask her. Until then the kit stays inert
  (cloned files only, nothing executed, nothing installed, no keys wired in).
- The skill was NOT copied. It is real guidance (see §5), but the copy step is
  part of the blocked set. If approved later, copy
  `starter-kit/skills/pharos-sponsored-tx/` → `~/workspace/custom-skills/`
  after a manual review pass.

## 2. ON-CHAIN VERIFICATION (own RPC reads, block 34358342, chain 688689)

| Item | Address | Result |
| --- | --- | --- |
| ChallengeSponsor | 0xfa219F1493D5ee63cEbC266327E40F0A299D431B | code 6,483 bytes; `paused=false`; `allowedTarget`=ReferenceApp; `allowedSelector`=0xa444f5e9 (`run(uint256)`); `maxGasLimitPerTx`=300,000 |
| ReferenceApp | 0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983 | code 219 bytes; `ping()`=true; `run(1)`=1; `run(0)` reverts `0xaf458c07` (= `ZeroInput()` selector, verified) |
| TargetedSponsor | 0x78e4F60a08118F57b63f063bAC296cC38a4adA66 | code 268 bytes (proxy, as the kit README says) |
| SponsorRegistry | 0x6971878d08a820dcd2ac83a879752788ade4f6c5 | code 268 bytes (proxy) |

ChallengeSponsor vault (`vaultStatus()` + registry reads — same values both ways):
- locked: **409.997157045 PROS**; maxGasPrice: **20 gwei**; pending exit: 0.
- Water level at 20 gwei cap ≈ 400 PROS → vault is just above it (~410). This
  confirms the guide's "~400 PROS at a 20 gwei cap".

Budgets on ChallengeSponsor (`remainingBudgetWei`):
- A 0x22e5…20ea6: **0.02 PROS**, granted=true
- B 0x6AcF…E6CD: **0.01 PROS**, granted=true
- C 0xFe3f…2ffF: **0.0 PROS**, granted=false

Wallet native balances (same chain): A 0.010891, B 0.002466, C 0.012374,
warmup 0.009979 PROS. Nonces: A 4, B 14, C 21, warmup 1.

## 3. PREFLIGHT EQUIVALENT (my own `checkPayment` previews — NOT the kit's `./lab preflight`)

The kit's `./lab preflight` was NOT run (see §1). I replicated its core reads
with my own script. Preview params: gasLimit 100,000, maxFeePerGas 10 gwei
(reserve 0.001 PROS each):

| Preview | Decision | Reserve | Remaining |
| --- | --- | --- | --- |
| B → ReferenceApp.run(1) | **Approved** | 0.001 | 0.01 |
| C → ReferenceApp.run(1) | **InsufficientBudget** | 0.001 | 0.0 |
| A → ReferenceApp.run(1) | **Approved** | 0.001 | 0.02 |
| B → ReferenceApp.run(0) | **Approved** (sponsor-level; target reverts at execution — the revert-burn boundary) | 0.001 | 0.01 |

Warnings carried over: ChallengeSponsor vault (~410 PROS) sits just above the
~400 water level at its 20 gwei cap; a cap raise or a large lock withdrawal
would push it below. Our A/B budgets are small: at 10 gwei, run(1) reserves
~0.000535 (guide) — A ≈ 37 calls, B ≈ 18 calls at that size; larger gasLimits
burn budget faster. Declined txs are still included (status 0) and the SENDER
pays gas — C's declines cost C's own balance (C has 0.012374).

## 4. DRY-RUN STATUS — NOT RUN (blocked, see §1)

`npm run challenge:01` / `challenge:02` WITHOUT `--broadcast` were NOT executed.
What they would have done (from reading the challenge files):
- **challenge:01** (Identity & Call Isolation): C spoofs A inside `payerData`
  (must be declined); A tampers with `value=1 wei` (must be declined);
  B control succeeds with 0 sender balance deduction; declined attempts must
  leave A's budget intact. Dry run prints a preview JSON (quota snapshots +
  policy previews, no verdict — verdict only on `--broadcast`).
- **challenge:02** (Revert & Ledger Forensics): A approved-then-reverts via
  `run(0)` (status 0, quota still spent, payer pays gas, sender pays 0);
  direct self-paid 0x02 call to `willPay` (sender pays own gas, budget
  untouched); B's budget independent of A's; B control succeeds.
- Broadcast versions write `evidence/challenge-01-isolation.json` and
  `evidence/challenge-02-ledger-forensics.json` inside the kit.

To run after approval: `npm ci` in `starter-kit/`, copy `.env.example` → `.env`
with `PHAROS_RPC_URL=https://atlantic.dplabs-internal.com`,
`PHAROS_CHALLENGE_SPONSOR=0xfa219F1493D5ee63cEbC266327E40F0A299D431B`,
`PRIVATE_KEY_A/B/C` from `hidden_files/cohort_53.env` (never commit `.env`),
then `./lab preflight`, `npm run challenge:01`, `npm run challenge:02`
(dry runs first), then the same with `--broadcast` only on explicit go-ahead.

## 5. SKILL NOTES (from `skills/pharos-sponsored-tx/SKILL.md`, read in full)

- 0x53 envelope = 14-field RLP; sender digest `keccak256(0x53 || RLP(11 unsigned))`
  — matches our `lib/tx53.cjs`.
- `willPay` selector `0x1e0cf379`, `PaymentContext` 8 fields — matches our spec.
- **DISCREPANCY — EOA payer digest:** the skill's formula is
  `keccak256(0x53 || 0x00 || RLP([chainId, sender, nonce, maxPriorityFeePerGas,
  maxFeePerGas, gasLimit, to, value, data]))` — **9 fields**, including
  `to/value/data`. Our `lib/tx53.cjs` was verified against the Pharos proposal's
  **6-field** formula (no `to/value/data`). The kit's own encoder
  (`lib/sponsored_tx.js`) implements ONLY the contract-payer path, so the kit
  cannot settle this. **Do NOT broadcast any EOA-payer 0x53 tx until this is
  re-verified** (live test against a known-good EOA payer, or the proposal repo).
- **Error-code corrections** (skill is the newer source): `TX_SPONSOR_BELOW_WATER_LEVEL`
  = 159 (earlier brief said 164); `TX_SPONSOR_GASPRICE_TOO_HIGH` = 160 (earlier: 165);
  `TX_SPONSOR_WITHDRAW_PENDING` = 161; `TX_GAS_PAYER_AUTH_NULL` = 104.
- Water level: 10 gwei cap → ~200 PROS locked; 20 gwei cap → ~400 PROS.
  (README says Track 1 funding ~200 PROS at 10 gwei; gist says ~400 at 20 gwei —
  consistent, same M·G·P scaling.)
- Quota sponsors reserve `gasLimit × maxFeePerGas` upfront; approved-then-revert
  still spends quota and payer gas; `willPay` writes persist only on canonical
  `true`; declines cost the sender a nonce + gas.
- Per-sender slots for parallelism (no shared counters in `willPay`).

## 6. TOKEN NAME: PROS vs PHRS

- Step 2 guide + kit config + Chainlink CCIP directory for Atlantic all call
  the chain-688689 native gas **PROS**.
- Older testnet docs (pharos-skills README, vibur-kr skill, GetBlock, Bifrost
  stPROS docs) call the Atlantic native gas **PHRS**; mainnet (chain 1672)
  is PROS. One source says the testnet phase "used a separate PHRS token"
  before mainnet PROS launched (Apr 2026).
- **Conclusion:** same chain, same native gas, same balances — this is a
  relabel by Pharos (aligning testnet naming with the PROS ticker), NOT a
  different token. There is only one native gas token on 688689; a "different
  token" would be an ERC-20, and all budgets/balances here are native gas.
  No action needed. Use **PROS** in Step 2 submission docs to match the guide.
  (Explorer text fetch was 403-blocked, so the explorer's own label could not
  be read directly.)

## 7. RE-PROOF PLAN (per track — boundaries must be re-proven vs ChallengeSponsor)

Submission needs: ONE reusable deliverable + (1) two boundaries relevant to the
work, at least one with on-chain evidence (receipt or `remainingBudgetWei` reads
at stated block heights before/after); (2) one successful B control tx;
(3) source + SUBMISSION_PROOF.md + evidence files. No private keys. An unchanged
copy of the kit's reference contracts is NOT a submission.

### Track 1 — FeeCapSponsor (sponsor policy)
- Already proven live on OUR OWN sponsor (Dec 10): funded to 0.1, 2×0.04 pass,
  3rd rejected `SponsorQuotaExceeded`. Counts as track work, but must be
  re-proven against ChallengeSponsor (or our own funded sponsor).
- Re-proof vs ChallengeSponsor (kit exercises):
  - **Boundary 1 (on-chain): challenge:02 revert-burn** — A's approved `run(0)`
    reverts yet still spends quota + payer gas. Maps to Track 1's quota
    accounting (approved spend is final even when the target fails).
  - **Boundary 2 (preflight or on-chain): challenge:01 identity isolation** —
    C spoof declined, A tamper declined, A's budget intact. Maps to Track 1's
    revocation/identity rules (only the real sender's budget moves).
- **Track 1 funding email — DEADLINE Wed Dec 16, 23:59 UTC+8** (see §8).
  Own sponsor needs ~400 PROS locked at a 20 gwei cap; until funded, test
  locally + meet the on-chain requirement against ChallengeSponsor.

### Track 2 — GaslessSwapRouter + preflight tool (our `lib/tx53.cjs` + preflight logic)
- Kit archetype: `tracks/02-preflight-guard/` (preflight guard SDK).
- Re-proof vs ChallengeSponsor (same kit exercises, framed for Track 2):
  - **Boundary 1 (on-chain): challenge:01 tamper decline** — value/target/
    selector/gas tampering is declined before execution; fee attribution from
    receipt (who paid) via `./lab inspect` logic.
  - **Boundary 2 (on-chain): challenge:02 revert-burn + ledger forensics** —
    approved-then-revert spends quota; direct `willPay` call charges the
    sender, not the pool. This is Track 2's fee-attribution core.
- **Allowlist email — DEADLINE Wed Dec 16, 23:59 UTC+8** (see §8). Prereq:
  verify GaslessSwapRouter source on pharosscan FIRST (see §9 blocker).

### Track 3 — GaslessOnboarding (gasless app)
- ChallengeSponsor only sponsors `run()` on ReferenceApp, so Track 3's own
  contract CANNOT be re-proven against ChallengeSponsor directly.
- Re-proof path: **allowlist → TargetedSponsor** sponsors GaslessOnboarding
  calls; then re-prove on-chain via TargetedSponsor: (1) first gasless action
  succeeds with sponsor paying gas, user tx count stays 0; (2) replay of the
  same signed action is rejected (no sponsor spend). Our Dec 9 evidence
  (onboarded with tx count 0; replays reverted) is the template — re-run it
  through TargetedSponsor once allowlisted.
- **Allowlist email — DEADLINE Wed Dec 16, 23:59 UTC+8** (see §8). Prereq:
  verify GaslessOnboarding source on pharosscan FIRST (see §9 blocker).

## 8. EMAILS NEEDED (none sent in this run — parent/Hạnh to send)

| # | To | Subject | Deadline (UTC+8) | Contents |
| --- | --- | --- | --- | --- |
| 1 | code@pharos.xyz | `Track 1 funding: <team name>` | Wed Dec 16, 23:59 | Public source repo (needs GitHub repo under noctis1234 first — login needed), sponsor address (FeeCapSponsor 0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6, or "not deployed yet" if a fresh policy is written), gas-price cap (suggest 20 gwei → ~400 PROS). Reviewed by AI + Pharos team before funding. |
| 2 | code@pharos.xyz | `Allowlist: <team name>` | Wed Dec 16, 23:59 | Contract address(es): GaslessSwapRouter 0xF0F69Bc00fbC1CeCC6949F4bBA0e736e8A5D51DA and/or GaslessOnboarding 0xD93Db5BB7A42673843d677DEEA9eF56167B114ce; public source repo; what each contract does. Reviewed in batches ~every 12h. **Prereq: verify source on pharosscan first** (see §9). |
| — | Telegram group | (quota top-up request, no email) | Fri Dec 18 (last day) | Ask for A/B top-up if budgets run low during re-proof. Current budgets: A 0.02, B 0.01. |

Team name: use the name on the registration (Hoàng Nguyễn / hacker90f6f65) unless
Hạnh says otherwise. Do NOT send these from this run — report first.

## 9. OPEN BLOCKERS / UNKNOWNS

1. **Kit execution blocked** (see §1): `./lab preflight`, `challenge:01/02`
   dry runs, skill copy, and `.env` setup all await Hạnh's explicit go-ahead
   after the execution-risk flag. Nothing was broadcast.
2. **Contract verification status UNKNOWN for our 3 contracts.**
   Explorer text fetch returns 403; the explorer `/api?module=contract…`
   endpoint returns an HTML shell (not a JSON API); `hardhat verify` already
   failed Dec 9 (no compatible verifier API). Verification is a PREREQ for
   the allowlist email (§8 #2) — needs a live-browser session on pharosscan's
   verify form, or another verification path. Parent to arrange.
3. **EOA payer digest discrepancy** (see §5): 6-field (proposal, our lib) vs
   9-field (kit skill). No EOA-payer broadcasts until resolved.
4. **No live 0x53 tx has ever been broadcast** by us (water level blocked it
   before; ChallengeSponsor now solves it — vault ~410 PROS > ~400 water
   level). First live 0x53 must be the kit's B control or challenge:01/02
   broadcast, after approval.
5. **GitHub repo still missing** (needed for both emails in §8): public repo
   under noctis1234 — needs Hạnh's login via secure entry. No keys in any repo.
6. **Demo videos (3) still to record** (scripts ready); form submission
   (MZh3wVj4VYKg8qb36) due by Sat Dec 19, 23:59 UTC+8.

## 10. Files touched in this run

- `~/workspace/pharos-fee-caps/starter-kit/` — cloned (read-only; NOT run/installed).
- `~/workspace/pharos-fee-caps/STEP2-PLAN.md` — this file.
- `/tmp/step2-verify.cjs` — own read-only verification script (not a deliverable).
- `/tmp/step2-gist.md` — gist text snapshot (not a deliverable).
- No `.env` created; no keys written anywhere; no emails sent; no broadcasts.

## 11. KIT RUN RESULTS — 2026-12-11 ~06:10 +07 (Hạnh approved running the kit)

Setup: `npm ci` OK (9 packages); `.env` created from cohort_53.env (keys never printed/committed; `.gitignore` covers `.env`; secret scan of evidence/reports/plan = clean).

Preflight (`./lab preflight`, block 34361682): status `ATLANTIC_PREFLIGHT_OK`, no warnings.
Vault locked 409.997088546 PROS @ 20 gwei cap, pending exit 0. Gas price 10 gwei.
Budgets: A 0.02 granted (13 revert calls), B 0.01 granted (6), C 0.0 not granted.
Balances: A 0.010890947 (nonce 4), B 0.002466479 (nonce 14), C 0.012373911 (nonce 21).
Report: `starter-kit/reports/2026-12-10T23-10-02-134Z-preflight.json`.

Dry runs (no broadcast): challenge:01 previews — C spoof InsufficientBudget, A tamper NonZeroValue,
B control Approved (reserve 0.00053477); challenge:02 previews — A run(0) Approved at sponsor level,
B control Approved. All as expected.

Broadcast challenge:01 --broadcast: verdict allPassed=true.
- C spoof: 0x454b73553f3ab4ebe7a97d8b659cf203337d38942b5ebb70a634a9ab7b0ccee7, block 34361757,
  type 0x53, status 0, SPONSOR_DECLINED_AT_EXECUTION, sender C paid 0.00002912, C budget unchanged 0.
- A tamper (value=1 wei): 0x5998bbce64f56095482153127dfe3d569b4a1228bd308b9df0893badc78c6522, block 34361769,
  type 0x53, status 0, SPONSOR_DECLINED_AT_EXECUTION, sender A paid 0.000027399, A budget intact 0.02.
- B control: 0x77422118e10d5cac6515a1c0a279f5658d3aaa9e9bfe50e807c5e9286df4f441, block 34361781,
  type 0x53, status 1 SUCCESS, SPONSORED_EXECUTION_SUCCESS, gas 34266, fee 0.000034266 paid by payer,
  sender delta 0, B budget 0.01 -> 0.00946523.

Broadcast challenge:02 --broadcast: verdict allPassed=true.
- A approved-then-reverts run(0): 0x593c66f56736f1257db35a0520d08955ad8f36681b38efc3bd6f83fb8724a27e, block 34361803,
  type 0x53, status 0, SPONSORED_EXECUTION_REVERTED, sponsor approved, fee 0.000034233 paid by PAYER,
  sender delta 0, A budget 0.02 -> 0.0185 (reserve 0.0015 spent).
- A direct willPay (type 0x02): 0x085a0ffa3eb6de100c4289cc1292504e54017926d720af03d2a0a58e107c5859, block 34361815,
  status 1, SELF_PAID_STANDARD_TX, sender A paid 0.00002995, A budget untouched 0.0185.
- B control: REUSED from evidence/b-control.json (same tx 0x77422118..., block 34361781) — no second B spend.
  B budget independent of A: 0.00946523.

Independent verification (own script /tmp/step2-verify-broadcasts.cjs, block 34361850): all 5 receipts
match the kit forensics exactly (type/status/block/from/to/gasUsed). Budgets after: A 0.0185, B 0.00946523,
C 0.0. Sponsor lockedBalance 409.997020047 (down 0.000068499 = 0.000034266 + 0.000034233, exactly the two
payer-paid fees). Balances: A 0.010833598 (nonce 7), B 0.002466479 (nonce 15), C 0.012344791 (nonce 22),
warmup 0.009979 (nonce 1, untouched).

Evidence files: starter-kit/evidence/challenge-01-isolation.json,
starter-kit/evidence/challenge-02-ledger-forensics.json, starter-kit/evidence/b-control.json.
Skill copied after manual review (single SKILL.md, 516 lines, guidance only, no executables):
~/workspace/custom-skills/pharos-sponsored-tx/SKILL.md.

Still open (unchanged): EOA-payer digest discrepancy (6-field vs 9-field) — NO EOA-payer 0x53 broadcast
was made; all broadcasts used the contract-payer path (ChallengeSponsor). No emails/forms/repos touched.
