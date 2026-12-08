# Amendment Floor architecture

## Boundary

- The contract owns the proposer and frozen voter roster, current motion text and SHA-256 digest, version history, voting deadline, quorum, passage rule, proposal cutoff, judgment evidence, ballot provenance, and every tally.
- Validators independently compare the two frozen motion texts. Each ruling must cite exact passages; consensus requires matching decision and criterion, while validators may cite different valid passages.
- The browser renders public state, requests wallet signatures, tracks submitted transaction hashes, and never decides whether a vote carries.
- GenLayer contract reads, fee estimates, and transaction tracking use the canonical stable Studionet RPC. The EIP-1193 wallet must report chain ID 61999, while the Studio RPC must report its v0.6 fee configuration as enabled.
- No server or indexer is authoritative. Read-only views come from the deployed contract; any bundled case record is marked as a preview until its chain source is verified.

## State transitions

1. Deployment fixes the proposer, voters, motion, deadline, majority quorum, strict YES-over-NO passage rule, and amendment criterion.
2. Voters record YES or NO for the current version. The carry-forward choice defaults to false.
3. After at least one ballot exists, the proposer may open one amendment. Votes may continue on the old version while review is pending.
4. Anyone may advance the validator review before the cutoff. The ruling stores EDITORIAL, MATERIAL, or INSUFFICIENT, verbatim passages from both texts, criterion, explanation, base version, and proposed digest.
5. Adoption checks every stored binding again and updates the motion version and effective ballots in one transaction. Only EDITORIAL carries an opted-in ballot. All other outcomes start with every voter awaiting.
6. A fresh ballot replaces a carried ballot for that voter and version. A fresh ballot cannot be submitted twice.
7. An unresolved proposal may expire after its chain-time cutoff. The old motion and ballots stay authoritative. A proposer can reject a resolved proposal.
8. After the frozen voting deadline, anyone may close the final version. The contract records PASSED, DEFEATED, or NO_QUORUM.

## Invariants

- A judgment is usable only when its proposal ID, base version, base digest, and proposed digest still match the pending proposal and current motion.
- A carried ballot keeps its original wallet, originating version, choice, and carry preference.
- Each voter has one effective ballot per version. Reaffirming supersedes rather than duplicates.
- Each vote includes the version number and motion digest that the voter approved. A transaction waiting on a signature or consensus cannot authorize a new version adopted in the meantime.
- Historical version tallies stop changing when a new version is adopted.
- Quorum is ceil(eligible voters / 2). Passage requires YES > NO among recorded final-version ballots after quorum is met.
- Vote cutoff is inclusive: votes are allowed at the exact deadline; close is allowed only after it.
- Review cutoff is inclusive: judgment is allowed at the exact cutoff; expiry is allowed only after it.

## Demo motions

Featured base motion: “The committee may purchase library equipmnt using up to 10,000 credits.”

Editorial correction: “The committee may purchase library equipment using up to 10,000 credits.”

Material amount change: “The committee may purchase library equipment using up to 100,000 credits.”

Semantic material control: “The committee must purchase library equipment using up to 100,000 credits.”

Faithful editorial paraphrase: “The committee is authorized to buy library equipment for no more than 100,000 credits.”
