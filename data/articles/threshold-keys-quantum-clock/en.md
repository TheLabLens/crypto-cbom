## Splitting a key does not split the risk
Custody runs on threshold signing. A private key is cut into shares held by different machines or people, and enough of them must cooperate to sign. No single device ever holds the whole key. Among the [10 institutions](site:cex?tab=quantum) in our exchanges and custody section, [4](site:cex?tab=threshold) publish threshold-signing code, and we have [7 hand-reviewed claims](site:cex?tab=threshold) about it: OKX's two-party ECDSA and Ed25519 library, Coinbase's multi-party ECDSA and two-party EdDSA, Fireblocks' CMP and FROST implementations, and BitGo's DKLs key shares on secp256k1.

Vitalik Buterin describes why exchanges go to this trouble ([post](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)):

> Because of the high values at stake, the security protocols used by exchanges are crazier still, and often involve using multi-party computation between several devices to further reduce the chance of a hack against a single device compromising a key.

That is exactly the threat threshold signing answers: one stolen laptop, one compromised server, one insider. Every one of the seven claims, though, ends in the same place. The protocol runs among the share holders, and what comes out is an ordinary ECDSA or EdDSA signature. The chain verifies it like any other, which is the point: nothing on chain has to change for a custodian to adopt threshold signing.

## What the chain sees
It is also why splitting the key does not split the quantum risk. A quantum computer running Shor's algorithm attacks the public key, which the chain sees in full, and recovers the private key as if it had never been split. How many shares there were, and how carefully they were guarded, stops mattering at that moment.

The way out sits with the chain, not with the custodian. In the account-abstraction part of his post on the Splurge, Vitalik puts the starting point plainly ([post](https://vitalik.eth.limo/general/2024/10/29/futures6.html)):

> Today, a transaction can only be verified in one way: ECDSA signatures. Originally, account abstraction was meant to expand beyond this, and allow an account's verification logic to be arbitrary EVM code.

and he is explicit about how far multi-party computation can go:

> while some challenges (especially the "convenience" challenges) can be solved with incremental techniques such as multi-party computation or EIP-7702, the bulk of the security goals that motivated the original account abstraction proposal can only be solved by going back and solving the original problem: allowing smart contract code to control transaction verification.

He does not say that threshold schemes can never be quantum-safe. He says that the security goals need a change in how transactions are verified, which is a protocol decision.

## The chains move first
Our data already shows the order in which this will happen. [7 chains](site:cex?tab=quantum) ship post-quantum signature code in their node clients today; across the ten exchanges and custodians, the number our catalogue recognises is [0](site:cex?tab=quantum). ML-DSA at its smallest parameter set alone appears in the node code of [7 chains](site:cex?tab=keys) and in [0 institutions](site:cex?tab=keys). One of those chains is X Layer, which OKX built, while OKX's own scanned code carries none; X Layer's ML-DSA comes in through libcrux-ml-dsa, part of Cryspen's formally verified cryptography, whose past bug sat in low-level code with no completed proofs, as discussed in [an earlier article](site:articles/post-quantum-code-is-not-migration).

Node code is not account policy: a chain that ships ML-DSA may not yet let accounts sign with it. But when a chain does switch, every custody stack that holds assets on it needs a threshold version of the new scheme, built, audited and run across its share holders. Custodians support many chains at once, so the work multiplies with each chain that moves.

## What a dependency scan sees of this layer
Very little, and that is a finding in itself. Our catalogue lists [2 threshold primitives](site:cex?tab=threshold), GG20 and FROST. The protocols the custodians actually name, CMP, DKLs and Lindell 17, have no entry and count as plain ECDSA. [2 repositories](site:cex) in the section are inactive and were not scanned; one of them is OKX's threshold library. The only GG20 evidence in the whole dataset is kryptology, Coinbase's archived Go library, listed in the `go.sum` files of [9 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcoinbase%2Fkryptology), of which [0](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcoinbase%2Fkryptology) declare it directly. Go does not record which package pulled a module in, so we cannot tell whether any of them compiles that code, and this article does not say they run GG20. The [GG20 primitive page](site:primitive/gg20) counts the same [9](site:primitive/gg20).

Where the threshold code is scanned, the picture matches the claims. Coinbase's cb-mpc shows [25 primitives, 12 of them Shor-breakable](site:cex?tab=threshold); Fireblocks' mpc-lib shows [15, 9 of them Shor-breakable](site:cex?tab=threshold). cb-mpc also contains ML-KEM, which makes Coinbase the [1 institution](site:cex?tab=quantum) in the section with post-quantum code that our catalogue recognises. ML-KEM is key exchange, not signing, and Coinbase's quantum score Q stays at [30.0](site:project/coinbase), the same ceiling the earlier article explains.

The blind spot cuts both ways. Anchorage publishes a Rust implementation of SQIsign, a post-quantum signature scheme. Our catalogue has no SQIsign entry, so the scan sees only the hash, cipher, BIP-32 and secp256k1 code around it, and the [quantum tab](site:cex?tab=quantum) lists this as a known gap instead of correcting the state by hand.

## What deserves sustained work
Two things. The first is post-quantum threshold signatures that custodians can run in production: schemes, implementations and audits, for the signature families chains are adopting. Our catalogue has none, so we cannot say how far any project in our data has got with one. The second is tooling that can see this layer at all. A scanner that recognises threshold protocols, not just the curve under them, would turn the question "which custodians depend on which protocol" from guesswork into data.

Vitalik's other objection to MPC is worth keeping in mind here, because it concerns time rather than quantum computers ([post](https://vitalik.eth.limo/general/2023/06/09/three_transitions.html)):

> This kind of social recovery via MPC is not a sufficient solution for wallets, because it means that not only current guardians but also previous guardians could collude to steal your assets, which is an unacceptably high risk.

Old shares do not expire on their own. A migration that reshares keys is also a chance to retire them, and whether custodians rotate shares is something no public repository shows.

## What the data cannot see
- Closed custody code: HSMs, policy engines and signing services.
- Which protocol version runs in production, and how often shares are rotated.
- Any threshold protocol the catalogue does not name, including post-quantum ones.

The tables behind every number are on the [threshold tab](site:cex?tab=threshold); the reserves side of the same institutions is in [the companion article](site:articles/proof-of-reserves-trade-offs). The Ethereum section maps the related concerns to projects: [post-quantum account signatures](site:ethereum?tab=concerns&concern=pq-account-signatures) and [social recovery via MPC](site:ethereum?tab=concerns&concern=mpc-recovery).
