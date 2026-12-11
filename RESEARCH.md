# RESEARCH — Pharos Build Gasless Developer Challenge, Track 1
## "EIP-7702-Style Time-Locked Fee Caps"

**Researched:** 2026-12-09 (evening, +07) · **Research only — nothing built or deployed.**
**Challenge:** Build Gasless on Pharos · **Network:** Pharos Atlantic Testnet · **Baseline:** v18.0 ·
**Campaign:** 7–17 Dec 2026 · **Reward pool:** 1,500 PROS across top 5 submissions.

---

## 0. TL;DR — the single most important finding

**The 0x53 / PaymentContext specification is NOT published in any public place
this research could reach.** The official docs site (`docs.pharos.xyz`, full
`llms.txt` index read 2026-12-09) contains **no** page on sponsored
transactions, no `PaymentContext`, no sponsor-contract registration, and no
0x53 transaction type. Web search for `"PaymentContext" Pharos` returns zero
relevant hits, and `"0x53" Pharos sponsored` returns nothing technical either.
The Notion challenge page's text crawl stops at the end of §2 — §§3–7 (tracks,
boundary checks, submission checklist, Quickstart links) were **not**
retrievable by text fetch (see §7, Gap G1).

**Consequence for the build:** the exact 8-field `PaymentContext` layout, the
0x53 RLP field order, and the sponsor registration/activation flow must come
from one of these — in this order:
1. The challenge Quickstart / sponsor-contract docs linked **inside** the
   Notion page (sub-pages / toggles the text crawl did not expose) — open the
   Notion page in a live browser and follow its links.
2. The Pharos Discord `#builders-chat` / the rolling FAQ the Notion timeline
   promises for Days 3–7, or asking Pharos team member "code" (Telegram
   `@code_pharos`) — he is the challenge contact.
3. The GitBook docs MCP server (`https://docs.pharos.xyz/~gitbook/mcp`) or the
   docs "ask" interface — note the ask endpoint returned HTTP 403 to the
   text fetcher on 2026-12-09, so it may need a live browser.
4. Probing the live chain: inspect a real 0x53 transaction on the explorer
   (if any exist) and decode its fields; check whether `eth_getTransactionByHash`
   / receipts expose a sponsor field.

Do **not** guess the PaymentContext field order — a wrong guess means
sponsored txs silently fail or get charged to the sender. Everything below is
only what could actually be verified.

---

## 1. Network facts (verified against official docs)

| Item | Value |
|---|---|
| Network | Pharos Atlantic Testnet |
| Chain ID | **688689** (`0xa8231`) |
| Gas token | **PHRS**, 18 decimals |
| RPC (public, no API key) | `https://atlantic.dplabs-internal.com` |
| WSS (public) | `wss://atlantic.dplabs-internal.com` |
| Explorer | `https://atlantic.pharosscan.xyz/` (PharosScan; also `https://testnet.pharosscan.xyz` seen in the wild) |
| Token explorer (alt) | `https://pharos-testnet.socialscan.io` |
| RPC rate limit | 500 requests / 5 min |
| Max pending txs per address | 64 |
| Mainnet (for contrast, do NOT use) | Pacific Mainnet, chain ID 1672, token PROS, RPC `https://rpc.pharos.xyz`, explorer `https://www.pharosscan.xyz` |

Source: official docs, Atlantic Testnet page —
https://docs.pharos.xyz/getting-started/network/atlantic-testnet.md
(crawled 2026-12-09). RPC endpoint independently corroborated by many
third-party sources (Bifrost docs, Uniblock, LobeHub MCP listings, RPCScan
probe 2026-12-09 showing the endpoint live at block ~34,245,291).

### Tooling that already works on Atlantic (standard EVM, no sponsorship needed)
- **viem** with `defineChain({ id: 688_689, nativeCurrency: { name: "PHRS",
  symbol: "PHRS", decimals: 18 }, rpcUrls: { default: { http:
  ["https://atlantic.dplabs-internal.com/"] } }, testnet: true })` — verbatim
  from the official x402 Atlantic guide.
- **ethers.js / web3.js / Foundry / Hardhat** — standard EVM; the docs' Gas
  Model page recommends `estimateGas()` + ~20% buffer. Foundry contract
  verification uses `--verifier-url
  https://api.socialscan.io/pharos-atlantic-testnet/v1/explorer/command_api/contract
  --verifier blockscout`.
- Test USDC on Atlantic: `0xE0BE08c77f415F577A1B3A9aD7a1Df1479564ec8`
  (per official x402 guide; it notes this "is not an official address").

### Faucets
- `https://port.pharos.xyz/faucet/` — official Pharos Port faucet page (live,
  title "Pharos Testnet Faucet | Get Testnet Tokens"; JS app, details behind
  wallet connect).
- `https://faucets.chain.link/pharos-atlantic-testnet` (Chainlink faucet).
- `https://zan.top/faucet/pharos` (ZAN faucet).
- `https://testnet.pharosnetwork.xyz` — older Pharos testnet faucet, still cited
  in community docs.

---

## 2. Challenge facts (from the Notion page — §§1–2 only, see Gap G1)

Source: https://daffy-helicona-72b.notion.site/Build-Gasless-on-Pharos-Developer-Challenge-42be6346f1e880538bc4d1da4389ca72
(crawled 2026-12-09 12:41 UTC; the crawl returned only 74 lines, §§1–2).

### §1 Campaign overview and timeline (verified quotes)
- "Pharos invites developers to build reusable sponsorship modules, tools and
  applications on Pharos Atlantic Testnet, with 1,500 PROS for the best five
  submissions."
- Network: Pharos Atlantic Testnet · Technical baseline: **v18.0** · Chain ID
  **688689** · Gas token **PHRS** · Campaign **07/12/26 to 17/12/26** ·
  Reward pool **1,500 PROS across the top five submissions**.
- Registration form: https://forms.gle/7hU3vY5B9r3NMEKi7
- Submission form: https://forms.gle/MZh3wVj4VYKg8qb36
- Timeline: **Days 1–2** Launch and warmup — "Access the Quickstart, sponsor
  contracts and challenge rules. Complete the warmup and receive your
  pre-activated A/B/C accounts after registration." · **Days 3–7** Build and
  test — "Develop your chosen solution, run boundary checks and receive
  technical support. A rolling FAQ will address setup issues, sponsorship
  behavior and fee attribution." · **Days 8–9** Submission cutoff and
  independent review — "Submissions close at the published deadline. Reviewers
  reproduce entries using fresh accounts and verify the required boundary
  evidence and Account B control transaction." · **Day 10** Results, feedback
  and contributions — "approved contributions are merged into the Pharos
  examples repository with their authors' permission."

### §2 "Activate Once, Run Gasless After" (verified quotes)
- "Pharos native sponsorship allows a contract to cover transaction fees
  according to programmable rules while preserving the original sender's
  identity through msg.sender."
- "For this challenge, your address must be activated once on-chain before
  sending sponsored transactions. After activation, eligible transactions can
  have their gas fees covered by a sponsor contract."
- "You'll work with native sponsored transactions of type 0x53 and the
  8-field PaymentContext interface."
- Fee rules (verbatim):
  - "An approved sponsored transaction can have its gas covered by the
    sponsor."
  - "An application-level revert still consumes sponsor quota and charges gas
    to the payer."
  - "A rejected transaction that is included on-chain may charge gas to the
    sender."
  - "Your tests should demonstrate these distinctions clearly."

### Track 1 and §§3–7 — NOT retrievable by text fetch (Gap G1)
The task brief states the Track 1 requirements as follows — these come from
the parent agent's brief / earlier re-read of the Notion page, **not** from
this research session's crawl, so treat them as brief-sourced, to be
re-confirmed against the live Notion page before submitting:
- **Track 1: "EIP-7702-Style Time-Locked Fee Caps"** — a sponsorship module
  enforcing a per-account daily spending limit (**0.01 PHRS**) and revocation.
  Evidence: Account A sets cap 0.01 PHRS, submits two 0.005 PHRS txs, third
  0.005 PHRS tx **MUST be rejected**; Account A revokes the sponsor, then a
  sponsored tx **MUST be rejected**. Acceptance: reject requests exceeding the
  cap; never spend more than 0.01 PHRS/day/account; no sponsored tx after
  revocation.
- **Mandatory boundary verification (all tracks):** (A) sponsor quota
  **0.1 PHRS**, two 0.05 PHRS txs pass, third rejected; (B) fee attribution,
  two concurrent sponsored txs, snapshot; (C) optional identity bypass.
- **Submission needs** (per brief): project name + track, team + wallet
  addresses, public GitHub repo/PR + README, deployed contract addresses +
  tx hashes, demo video 1–2 min (EN or VN with EN captions), README with
  reproduction steps, sponsor account + quota, log of sponsor-paid txs; fee
  attribution required. Judging: Correctness 40%, Completeness 20%, Clarity
  15%, Utility 15%, Innovation 10% (Pharos + Prodsight teams). No specific
  submission deadline hour on the page; Days 8–9 cutoff, winners announced
  17 Dec 2026.
- **Other tracks** (per brief): Track 2 "Gasless Swap Router" (swap 0.001
  PHRS, sponsorship+swap in same tx, failed swap not sponsored, working swap
  UI with estimated fee); Track 3 "Gasless Onboarding + Replay Protection"
  (new user gasless first action, replay protection).

---

## 3. Sponsored transactions — what is actually known

### 3.1 What the public record establishes
- Sponsored Transactions went live on Pharos **Testnet** with the "Agent
  Native" upgrade announced at Korea Blockchain Week, **30 Sep 2026**. They
  "separate the party initiating a transaction from the party paying its gas
  fee" and "an application or approved sponsor can cover the network cost
  while preserving the identity of the original sender" (multiple press
  reports: MPost, DefiEdge, Coinlaw, Blockster, CryptoWisser — all Sep 30
  2026). Mainnet gas sponsorship is roadmap only, planned H1 2027.
- The Pharos homepage roadmap confirms: "2026 Q4 … Testnet, Gas Sponsorship"
  and "2027 H1 … Mainnet, Gas Sponsorship … Spec, Agent Account".
- The portal https://ai.pharos.xyz bundles "Pharos Chain MCP, Developer Docs
  MCP, and the official SkillEngine" — the Docs MCP is the intended route to
  the sponsored-tx spec if it exists anywhere public.

### 3.2 What is NOT known (gaps — do not guess)
- **PaymentContext 8-field layout: UNKNOWN.** Field names, order, and types
  are not in the official docs, not in the examples repo, and have zero web
  search hits. (Note: web search for `PaymentContext` only returns unrelated
  Worldline/Ingenico payment SDKs and a Go design-pattern example — none of
  them is Pharos.)
- **0x53 transaction RLP field order: UNKNOWN.** No library (ethers.js, viem,
  web3.js) documents a 0x53 type; standard libraries support types 0x0, 0x1,
  0x2 (and 0x4 for EIP-7702) only. A custom serializer/signer will almost
  certainly be required. Whether the Atlantic RPC accepts a raw 0x53 tx via
  standard `eth_sendRawTransaction` is unverified.
- **Sponsor contract registration / funding / activation: UNKNOWN.**
  No docs page describes how a sponsor contract is registered, how it is
  funded, how an account is "activated once on-chain", or what the activation
  transaction looks like. The A/B/C pre-activated pack (cohort_53) sidesteps
  activation for the supplied accounts, but a fresh-account reproduction by
  reviewers (promised in §1: "Reviewers reproduce entries using fresh
  accounts") implies activation must be documented in the submission README.
- **How the sponsor's approval is enforced on-chain: UNKNOWN.** Whether the
  sponsor contract implements a specific interface the protocol calls (e.g. a
  `validatePayment`/`approve` hook receiving the PaymentContext), or whether
  sponsorship is purely an off-chain signer arrangement, is not documented
  anywhere public.

### 3.3 Design sketch for Track 1 (conditional on the spec — see §6)
The fee-cap logic itself is standard Solidity and does not depend on the 0x53
details; only the *plumbing* (how a sponsored tx reaches the contract) does.
Sketch of the intended module, to be adapted once the PaymentContext layout
is known:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/// @notice Per-account daily fee cap + revocation for a Pharos sponsor.
/// @dev The sponsor entry point that the protocol calls (name/signature TBD —
///     see Gap G2) must call `authorize(payer, estimatedFee)` BEFORE the
///     sponsored tx executes, and `settle(payer, actualFee)` after, OR the
///     cap check must live in the sponsored call path itself.
contract FeeCapSponsor {
    uint256 public constant DAILY_CAP = 0.01 ether; // 0.01 PHRS
    mapping(address => uint256) public spentToday;  // per account, per day
    mapping(address => uint256) public dayOf;       // day index of spentToday
    mapping(address => bool) public revoked;        // account revoked sponsor

    event CapSet(address indexed account, uint256 cap);
    event Revoked(address indexed account);
    event Sponsored(address indexed account, uint256 fee, uint256 spentToday);

    function _day() internal view returns (uint256) {
        return block.timestamp / 1 days; // UTC day boundary; confirm vs. challenge
    }

    /// @dev Called by the sponsorship path for each sponsored tx.
    function authorize(address account, uint256 fee) external {
        require(!revoked[account], "sponsor revoked");
        uint256 d = _day();
        uint256 spent = (dayOf[account] == d) ? spentToday[account] : 0;
        require(spent + fee <= DAILY_CAP, "daily cap exceeded");
        // record optimistically; settle() corrects to actual fee afterwards
        dayOf[account] = d;
        spentToday[account] = spent + fee;
        emit Sponsored(account, fee, spent + fee);
    }

    function revoke() external { revoked[msg.sender] = true; emit Revoked(msg.sender); }
}
```

Worked numbers for the required evidence (Track 1):
- Cap = 0.01 PHRS = 10^16 wei. Two txs at 0.005 PHRS each = 0.01 total → both
  pass. Third 0.005 PHRS tx → spent + fee = 0.015 > 0.01 → **must revert /
  be rejected by the sponsor** (and per §2, a rejected tx included on-chain
  may still charge gas to the sender — the evidence must show the *sponsor
  did not pay* and the cap was not exceeded, not merely that the tx failed).
- Boundary check (A): quota 0.1 PHRS; two 0.05 PHRS txs pass (0.10 total);
  third 0.05 PHRS tx → 0.15 > 0.10 → rejected.
- **Critical subtlety:** "0.005 PHRS tx" means a tx whose *gas cost* is
  0.005 PHRS (gasUsed × gasPrice), not a 0.005 PHRS *value transfer*. The
  test harness must control gas cost precisely (fixed gas limit × fixed gas
  price, or a contract call with a known gas cost) — otherwise the fee
  amounts will not land exactly on 0.005 / 0.01. Also note the docs' Gas
  Model page: Pharos charges by **gas_limit at inclusion time**, and the
  base fee is dynamic per epoch — so a fee cap enforced on *actual charged
  fee* vs *estimated fee* can differ; the design must pick one and document
  it. If the sponsor is charged gas_limit × gasPrice, the harness should set
  gasLimit so the charge equals exactly 0.005 PHRS.
- **Day boundary:** the challenge says "daily" without defining the day
  (UTC calendar day vs rolling 24h). Use UTC calendar day
  (`block.timestamp / 1 days`) as the default and state it in the README;
  confirm with the FAQ / Code if possible.

### 3.4 How a type 0x53 tx is probably sent (hypothesis — UNVERIFIED)
By analogy with EIP-2718 typed transactions (0x2 = EIP-1559, 0x4 = EIP-7702):
a 0x53 tx is likely `0x53 || rlp([chainId, nonce, maxPriorityFeePerGas,
maxFeePerGas, gasLimit, to, value, data, paymentContext, ...signature...])`
— but the field list, the position of the PaymentContext, and the signing
hash are all **unverified guesses**. Do not implement from this guess; get
the spec from the Quickstart / Discord / Code first, or decode a real 0x53
tx from the explorer. If no spec surfaces, a fallback is to build the
fee-cap module as a normal contract plus an off-chain relayer that pays gas
from the sponsor account (standard type-0x2 txs), and document clearly that
native 0x53 sponsorship could not be verified from public docs — but that
would likely fail the "must implement native sponsored txs" requirement, so
it is a last resort, not a plan.

---

## 4. Example code / repos

| Repo / link | What it is | Sponsored-tx relevance |
|---|---|---|
| https://github.com/PharosNetwork/examples | Official "Pharos Examples" (13 stars, 17 commits, main `f08e921`) | **No sponsored/gasless example.** Directories: `block-bls-verification`, `dapp`, `interoperability/call-evm-from-wasm`, `nft`, `skills/x402-pharos`, `spv-verification`, `token`, `transaction`, `uniswap`. The `transaction` dir was not inspected (contents not exposed by the repo-page crawl) — check it in a live browser; it is the most likely place for a tx-type example. README points to docs at `docs.pharosnetwork.xyz`. |
| https://github.com/PharosNetwork/examples/tree/main/skills/x402-pharos | Official x402 skill (linked from the docs x402 guide) | x402, not native sponsorship — but the closest official "pay for something on Atlantic" code; shows viem chain config + test USDC `0xE0BE08c77f415F577A1B3A9aD7a1Df1479564ec8`. |
| https://github.com/PharosNetwork/contracts | Official system contracts (ChainConfig, RuleManager, TransactionDeny, Staking; Foundry, Solidity 0.8.22) | System-level contracts; no sponsor/PaymentContext code visible in the README outline. |
| https://github.com/PharosNetwork/docs | (linked from the docs site's SPN section) | Docs source; may contain a sponsored-tx page not yet published to docs.pharos.xyz — worth a code search in a live browser. |
| Community: `pharos-paygate` (npm `pharos-paygate`, https://github.com/Oseodion/pharos-paygate), `pharos-bastion`, `pharos-agentpay` (https://github.com/gunksd/agentpay-escrow) | Third-party MCP/skills on Atlantic | All use **standard** txs (ethers/viem) + x402/ERC-4337-style flows. None implements native 0x53 sponsorship. Useful only as references for Atlantic wiring (RPC, chain config, explorer links). |

**No official Pharos JS SDK / npm package for sponsored transactions was
found.** The only npm hit for "pharos-sdk" (`@nuveminc/pharos-sdk` 0.0.6) is
an unrelated Polymesh/Polkadot SDK. There is no `@pharos/*` npm package for
sponsored txs in the public record. Standard libraries (ethers.js v6, viem,
web3.js) do **not** support tx type 0x53 out of the box — expect to hand-roll
RLP encoding + signing (e.g. viem's low-level `toRlp`/`keccak256` helpers, or
`@ethereumjs/tx` with a custom tx type, or a raw `eth_sendRawTransaction`
of a manually built payload).

---

## 5. Sponsor registration / activation — what is known

- **Per Notion §2:** "your address must be activated once on-chain before
  sending sponsored transactions." No mechanism is described in the crawled
  text.
- **Per Notion §1 / Discord (2026-12-08):** for participants not using their
  own address, the pre-activated A/B/C pack is sent by email to the
  registration address. Hạnh's pack (cohort_53) was received and verified
  2026-12-09; its wallets are funded and activated. **This pack is the
  practical path for the build** — activation is already done for A/B/C.
- **What remains unknown:** how a *fresh* account (the reviewers' accounts,
  or any account outside the pack) gets activated; whether activation is a
  contract call, a faucet action, or a team operation; whether a sponsor
  contract itself must be registered/approved somewhere before the protocol
  accepts it as a payer; and how the sponsor contract is funded (does it hold
  PHRS? is there a deposit? a quota registry?).
- **Working assumption to verify:** the sponsor is likely a contract the
  builder deploys and funds with PHRS, and the sponsored tx's PaymentContext
  names that sponsor contract; the protocol calls the sponsor to approve the
  fee. If instead sponsorship requires allow-listing by the Pharos team, the
  build must ask Code early — this is a schedule risk, not just a technical
  one.

---

## 6. Gaps / uncertainties (explicit)

- **G1 — Notion §§3–7 not retrieved.** The text crawl of the challenge page
  returned only §§1–2 (74 lines). `browser.find` for "Track 1" and
  "Quickstart" on the crawled page found no track text (only a timeline
  mention of "the Quickstart"). The track definitions, §5 boundary checks,
  §7 submission checklist, Quickstart links and sponsor-contract links are
  therefore **brief-sourced only** (§2 above) and must be re-read in a live
  browser before building or submitting. The GitBook "ask" endpoint that
  could have answered from the docs returned HTTP 403 to the text fetcher.
- **G2 — PaymentContext 8-field layout unknown.** Names, order, types,
  encoding (ABI vs RLP list) all unknown. This is the critical blocker.
- **G3 — 0x53 tx format unknown.** Field order, signature scheme (EIP-155
  style `yParity` vs `v`), signing hash, and whether `eth_sendRawTransaction`
  accepts it — all unknown.
- **G4 — Sponsor registration/funding/activation unknown** (see §5).
- **G5 — No official JS SDK for sponsored txs; no library support for 0x53**
  (see §4). Expect custom RLP/signing code.
- **G6 — No sponsor example contract in the official examples repo**
  (17 commits; no gasless/sponsor directory as of the 2026-12-09 crawl).
- **G7 — "Daily" day boundary undefined** (UTC calendar day assumed).
- **G8 — Fee-charging basis undefined in the challenge text:** docs say
  Pharos charges by gas_limit at inclusion; the challenge's "0.005 PHRS tx"
  presumably means gas cost, but whether the cap is enforced on estimated,
  gas-limit-based, or actual-charged fee is not stated.
- **G9 — Submission deadline hour unknown.** "Days 8–9 cutoff" with no hour
  on the page (per brief); winners announced 17 Dec 2026. Assume the
  conservative deadline: end of Day 9 in the challenge's timezone — confirm
  in Discord / on the live page.
- **G10 — Multiple submissions / all-3-tracks question is still open.**
  The Notion page (per brief) says "Choose one of the following three tracks"
  per submission with no stated limit on multiple submissions; Hạnh asked
  Code on Telegram — answer pending at research time.

## 7. Recommended next steps (for the parent agent / build)
1. **Unblock G1/G2 first, before writing sponsor plumbing:** open the Notion
   page in the live browser, expand all toggles/sub-pages, and collect the
   Quickstart + sponsor-contract links and the full §§3–7 text.
2. Ask Code (`@code_pharos`) or `#builders-chat` for: (a) the PaymentContext
   field layout, (b) a 0x53 example tx / code snippet, (c) how a sponsor
   contract is registered + funded, (d) how a fresh account is activated.
3. Check the `transaction` directory of
   https://github.com/PharosNetwork/examples in a live browser, and code-search
   https://github.com/PharosNetwork/docs for "sponsor"/"PaymentContext"/"0x53".
4. If a real 0x53 tx exists on `atlantic.pharosscan.xyz`, decode it and derive
   the field order empirically.
5. Only then implement: FeeCap contract (Solidity, §3.3 sketch) + custom
   0x53 sender (viem/ethers low-level) + test harness driving the exact
   0.005/0.01/0.05/0.1 PHRS fee amounts + fee-attribution snapshot script.

---

## 8. Sources used (every doc URL consulted)

- Challenge (Notion): https://daffy-helicona-72b.notion.site/Build-Gasless-on-Pharos-Developer-Challenge-42be6346f1e880538bc4d1da4389ca72
- Official docs home: https://docs.pharos.xyz/ · index: https://docs.pharos.xyz/llms.txt
- Atlantic Testnet: https://docs.pharos.xyz/getting-started/network/atlantic-testnet.md
- Gas Model: https://docs.pharos.xyz/getting-started/gas-model.md
- x402 Atlantic Testnet: https://docs.pharos.xyz/developer-guide/x402/x402-atlantic-testnet.md
- Pharos homepage / roadmap: https://www.pharos.xyz/ · AI portal: https://ai.pharos.xyz (mentioned, not opened)
- Faucet: https://port.pharos.xyz/faucet/
- Official examples: https://github.com/PharosNetwork/examples
- Official system contracts: https://github.com/PharosNetwork/contracts
- Org: https://github.com/PharosNetwork
- Press (Agent Native / sponsored txs, 30 Sep 2026): https://mpost.io/pharos-unveils-agent-native-upgrade-with-testnet-sponsored-transactions-and-ai-portals-for-realfi/ ·
  https://defiedge.com/defi/pharos-network-ships-sponsored-transactions-on-testnet-t-402c1ec3 ·
  https://coinlaw.io/pharos-network-agent-native-testnet-upgrade/ ·
  https://blockster.com/pharos-wants-ai-agents-to-do-more-than-talk-about-your-money ·
  https://www.cryptowisser.com/news/pharos-network-lets-ai-agents-hold-assets-and-pay-their-own-gas/
- Press (gas substitution / programmable gas): https://www.einpresswire.com/article-print/960157937/programmable-gas-vs-traditional-gas-fees-what-changes-for-autonomous-ai-agents/ ·
  https://www.einpresswire.com/article-print/957187743/gas-substitution-explained-how-ai-agents-transact-without-native-tokens ·
  https://news.thenewsbee.com/story/591314/ai-agents-and-native-gas-tokens-how-gas-substitution-works.html
- Third-party Atlantic references: https://developers.bifrost.io/docs/vtokens/stpros ·
  https://docs.uniblock.dev/reference/jsonrpc/688689/pharos-atlantic-overview ·
  https://rpcscan.tech/rpc/https%3A%2F%2Fatlantic.dplabs-internal.com ·
  https://www.chainindex.dev/chains/pharos-atlantic-testnet ·
  https://agent-fos-docs.vercel.app/pharos/deploy-contract
- Community projects (standard-tx only, for Atlantic wiring reference):
  https://github.com/Oseodion/pharos-paygate · https://github.com/gunksd/agentpay-escrow ·
  https://pharos-agentpay.vercel.app/skill
- Registration form: https://forms.gle/7hU3vY5B9r3NMEKi7 · Submission form: https://forms.gle/MZh3wVj4VYKg8qb36

*No private key or credential appears anywhere in this file. The A/B/C pack
wallet addresses and keys are NOT recorded here (keys live only in the
goal's hidden_files).*
