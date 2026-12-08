# Scaling Amendment Floor

## Current shape

The current contract holds one motion and the complete version/proposal/ballot history in a serialized JSON document. It permits 2–50 eligible wallets and motion text up to 4,000 characters. Each write decodes and serializes the growing document, and `get_state` returns the full record. That is simple to audit for a small committee, but its cost and response size grow with the number of versions, ballots, and amendments.

The first scale boundary is organizational: deploy one contract per motion. A committee can run many independent motions without increasing a single contract’s history or locking unrelated voting behind one pending amendment.

## Storage migration

When measurements show history size or write fees becoming material, move to indexed storage while preserving the contract’s consent rules:

1. Store immutable motion text once per version, keyed by version number, with its SHA-256 digest beside it.
2. Store proposals by proposal ID and keep only the active proposal ID in the motion header. Bind every judgment to the proposal ID, base version/digest, and proposed digest.
3. Key effective ballots by `(version, voter)` and append ballot events by ballot ID. A reaffirmation replaces the current ballot pointer and keeps the superseded event for provenance.
4. Maintain deterministic YES, NO, and awaiting counters as ballots change. Keep a read verifier that independently recomputes these counters from paginated ballot records.
5. Add bounded views such as `get_version_summary(version)`, `get_ballots_page(version, cursor, limit)`, and `get_proposals_page(cursor, limit)`. Enforce a small maximum page size on chain.
6. Keep the existing adoption transaction atomic: finalize the judgment, freeze the new version, apply eligible editorial carry-forward, and update the current-version pointer in one write.

This removes whole-history serialization from ordinary votes while preserving independently checkable history. A digest alone is not a substitute for publishing the full text and ballot provenance; page links and source text must remain inspectable.

## Discovery across motions

Keep each motion’s result and authorization on its own contract. Add an optional read-only directory for committee or motion discovery only when users need cross-motion search. The directory can index titles, tags, contract addresses, and current status, but the client must still read the referenced motion contract before presenting a tally or decision as authoritative. Directory unavailability must not prevent a voter from using a known contract address.

## Measurement gates

Before adopting the indexed schema, profile a representative range of voter counts and version histories on a fee-reporting Studio environment. Record deploy and per-method fee estimates, state bytes, `get_state`/page response bytes, and finalization latency. Include the maximum roster, long motion text, repeated editorial carries, material resets, and reaffirmations. Choose migration thresholds from those measurements; do not infer capacity from the 50-voter validation limit alone.

After migration, run direct invariant tests and a Studio consensus workflow that repeats the spelling carry, exact-only ballot, material reset, and stale-judgment rejection cases. Preserve the reviewer’s primary invariant:

> Can any vote count on a materially changed motion without fresh authorization from its voter?
