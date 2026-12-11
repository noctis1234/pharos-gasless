# DEMO VIDEO SCRIPT — Track 1: FeeCapSponsor (1–2 minutes)

**Format:** screen recording, 1–2 minutes. Narration in Vietnamese or
English (if Vietnamese, add English captions — required by the challenge).
Show the terminal + the explorer (https://atlantic.pharosscan.xyz) + the
repo. No private keys on screen at any point — only public addresses and
tx hashes.

**Total target:** ~90 seconds.

---

## 0:00–0:10 — What this is (10s)

**On screen:** README.md open, contract address visible.
**Say:** "Track 1 — FeeCapSponsor. A sponsorship module with a per-account
daily fee cap of 0.01 PHRS and revocation, on Pharos Atlantic Testnet.
Contract: 0xca90…E9D6."

## 0:10–0:30 — The cap: two txs pass (20s)

**On screen:** terminal, run the evidence replay (or show the two
successful txs on the explorer).
**Say:** "Account A has a daily cap of 0.01 PHRS. First sponsored fee of
0.005 passes — A has spent 0.005. Second 0.005 passes — A is now exactly
at the cap, 0.01."
**Show:** tx `0x9dcafc8b…59a2f0` (block 34254431) and tx `0xca1cd174…bcc86`
(block 34254446), both status Success; snapshot A spentToday = 0.01.

## 0:30–0:50 — The cap: third tx rejected (20s)

**On screen:** explorer page of the rejected tx, status Failed.
**Say:** "A third 0.005 would take A to 0.015 — over the cap. The sponsor
rejects it on-chain. The transaction is included but reverted, and A spent
stays at 0.01. The sponsor paid nothing for it."
**Show:** tx `0xbe9ab8f4…49257` (block 34254499), status Failed;
snapshot sponsorSpent still 0.015.

## 0:50–1:10 — Revocation (20s)

**On screen:** explorer pages of revoke + post-revoke rejection.
**Say:** "Now A revokes the sponsor. Any later sponsored transaction for A
is rejected too — the sponsor cannot pay for an account that revoked it."
**Show:** revoke tx `0x5b15bdb2…cb805c` (block 34254509, Success), then
tx `0x9afa60b8…76f8f` (block 34254515, Failed). Final snapshot:
A revoked = true, A spent 0.01, B spent 0.005, sponsor total 0.015.

## 1:10–1:30 — Fee attribution + close (20s)

**On screen:** EVIDENCE.md §4 table (or the terminal fee table).
**Say:** "Fee attribution: the sponsor paid 0.01 PHRS for A and 0.005 for
B. The rejected transactions cost the sponsor zero — only the submitter's
gas. Local tests: 10 out of 10 passing, including the 0.1 PHRS quota
boundary check. Code and reproduction steps are in the repo."
**End card:** repo URL + contract address + explorer link.

---

## Recording checklist

- [ ] Terminal font large enough to read at 1080p.
- [ ] Explorer tabs pre-opened: contract page + the 5 key txs (deploy,
      2 passes, 1 rejection, revoke, post-revoke rejection).
- [ ] Never show `cohort_53.env`, private keys, or the `.env` file.
- [ ] Captions: if narrating in Vietnamese, add English captions.
- [ ] Keep it under 2:00. Cut pauses, not content.
- [ ] Upload (unlisted is fine) and put the link in the submission form.

## Key links (for the video description)

- Contract: https://atlantic.pharosscan.xyz/address/0xca90b4FDEf20e6B5b00430E3E365C7C39f22E9D6
- Deploy tx: https://atlantic.pharosscan.xyz/tx/0x5a55752639876e77e97c67b514d7e3ff29df95fdd8ce4c171b39d5eabb681ce2
- Evidence: EVIDENCE.md in the repo (all tx hashes + snapshots + fee table)
