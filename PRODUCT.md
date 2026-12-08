# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: semantic HTML, CSS, and JavaScript with genlayer-js 2.x and a static build, so the signed-out record can stay fast and wallet controls can call the same contract directly

## Users

Committee stewards propose amendments and move reviews forward. Voters decide whether their ballot may carry across editorial changes, and whether to authorize each new motion version.

## Product Purpose

Amendment Floor records how committee motion changes affect previously cast ballots. It shows a public case file and gives voters wallet controls to vote, reaffirm, and inspect the resulting tally.

## Positioning

GenLayer validators independently judge whether two frozen motion texts preserve the actor, authorized action, obligation, amount, beneficiaries, and operative conditions. Contract code applies each voter's recorded carry preference and recalculates the tally.

## Operating Context

The signed-out application opens on a completed fictional community equipment fund case. Each case links to a permanent amendment history. The original motion authorizes up to 10,000 credits for library equipment. A spelling correction demonstrates an editorial change; a change to 100,000 credits demonstrates a material change. A separate semantic case tests permission changing to obligation and includes a faithful paraphrase control.

## Capabilities and Constraints

- Eligible wallets, proposer, motion text and digest, version, voting deadline, quorum, passage rule, and amendment criterion are fixed at deployment.
- An amendment review binds to its base version and proposed digest. The current motion remains authoritative while review is pending.
- Only the proposer can submit an amendment. One proposal can be pending at a time. An unresolved proposal can expire after its chain-time cutoff.
- Only a finalized EDITORIAL judgment can carry ballots, and only for voters who opted in. MATERIAL and INSUFFICIENT require fresh ballots from everyone.
- Ballots remain attributable to their wallet and version. A reaffirmation replaces one effective ballot and does not count twice.
- Awaiting ballots are not NO votes. Quorum is a majority of the frozen eligible roster; passage requires YES to exceed NO after close.
- The application records decisions and tallies; it does not execute spending or verify a participant's real-world identity.

## Evidence on Hand

The case details and three voter roles come from the user-provided build brief and are fictional teaching data. The Recusal project was inspected for wallet and receipt patterns only; its challenge and replacement workflow is not part of this product. No real committee, participants, or spending authorization is represented.

## Product Principles

- A ballot records the version and consent preference its voter actually chose.
- Show the changed wording, affected ballots, and tally in one scan.
- Preserve every prior version's final tally and ballot provenance.
- Keep validator judgment separate from deterministic identity, permission, time, and counting rules.
- Label public reads, submitted receipts, and finalized outcomes distinctly.

## Accessibility & Inclusion

The web application must work on desktop and mobile, expose wallet actions by keyboard, use readable contrast, and distinguish YES, NO, awaiting, pending, finalized, and failed states in text as well as color.
