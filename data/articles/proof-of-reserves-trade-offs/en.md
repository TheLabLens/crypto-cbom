## One job, opposite choices
A proof of reserves has to show two things: what an exchange owes its customers, and that it holds at least that much. [4 of the 7](site:cex) centralised exchanges in our data publish code for it, in [5 repositories](site:cex). Read side by side, the four make nearly opposite choices on the liabilities side, the part that commits to customer balances.

Bybit and Bitget hash a Merkle tree with SHA-256. Their claims quote the code directly, and the repository scan finds [0 Shor-breakable primitives](site:cex?tab=reserves) in either. Binance proves its tree with a zk-SNARK: Groth16 over the BN254 curve, with Poseidon hashing the account commitments. That repository carries [4 Shor-breakable primitives](site:cex?tab=reserves), [1 that needs a trusted setup](site:cex?tab=reserves) (Groth16 itself), and [2 whose quantum status our catalogue rates unknown](site:cex?tab=reserves). OKX's second design builds a Merkle sum tree inside a Plonky2 proof, again with Poseidon. There the scan finds [0 Shor-breakable primitives](site:cex?tab=reserves), [0 that need a trusted setup](site:cex?tab=reserves), and [3 rated unknown](site:cex?tab=reserves).

None of this says that any of these proofs is broken. It says that four teams solving the same problem picked different cryptographic assumptions, and the assumptions have different futures.

## What a plain tree leaves out
Vitalik Buterin's post on exchange solvency explains why the simplest version is not enough ([post](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)). If every leaf is a balance and the root commits to the total, a dishonest exchange can still shrink its liabilities by adding a fake account with a negative balance:

> One important subtlety of the scheme is the possibility of negative balances

The fix is a tree whose nodes carry sums, so a negative leaf cannot quietly cancel a real one:

> this is the reason why we specifically need a Merkle sum tree and not a regular Merkle tree.

ZK proofs then add privacy. Instead of giving each user the neighbouring nodes, the exchange proves the constraints directly:

> The simplest thing that we can do is put all users' deposits into a Merkle tree (or, even simpler, a KZG commitment), and use a ZK-SNARK to prove that all balances in the tree are non-negative and add up to some claimed value.

Our data records which hash and which proof system each repository uses. It does not record whether a tree sums balances, so this article makes no claim about the Bybit or Bitget trees on that point. OKX's claim says its v2 tree is a sum tree; that is the claim's wording, shown on the [reserves tab](site:cex?tab=reserves).

## The setup belongs to the prover
A pairing-based SNARK such as Groth16 needs a one-off setup ceremony. Whoever keeps the secret from that ceremony can forge proofs. In most applications that is a risk to users from a third party. In a proof of reserves, the party that would gain from a forged proof is the exchange, the same party that publishes the proof. That makes the question of who ran the setup, and how many independent people took part, weigh more here than almost anywhere else. Our data does not record who ran the setup for Binance's circuit. It is one of the things a reader should ask the exchange, not something we can answer.

## A truncated hash
Bitget's claim quotes the line that builds each node: the SHA-256 output is cut to its first 16 hexadecimal characters, which is 64 bits. For collisions, the birthday bound on a 64-bit value is about 2^32 hash evaluations, which is within reach of ordinary hardware. Whether a collision would let anyone do something useful depends on how the tree binds leaves to users and sums, and we have not analysed that. We note the length because the code quote shows it, not because we found a flaw.

## The cheap half and the hard half
A liabilities proof is checked when it is published. A quantum computer that arrives later cannot reach back and change what users verified last month; it can only threaten the proofs published after it exists. Swapping the hash or the proof system is therefore the cheapest part of an exchange's cryptography to migrate, and in Bybit's, Bitget's and OKX's v2 code the scan already finds no Shor-breakable primitive.

The asset side is different. OKX's older repository is where the asset proofs live: its [README](https://github.com/okx/proof-of-reserves) (checked 2026-12-28) describes a tool that verifies a signature OKX made with each published address. That repository carries [11 Shor-breakable primitives](site:cex?tab=reserves), because proving control of an address means signing with the very keys that hold the reserves, on every chain those reserves sit on. Vitalik points out why this is costly for exchanges whose keys sit behind multi-party computation ([post](https://vitalik.eth.limo/general/2022/11/19/proof_of_solvency.html)):

> Given this kind of setup, making even a single extra message to prove control of an address is an expensive operation!

Those keys cannot be migrated by changing a tree. They move only when the chains change how accounts are verified, and when the custody systems behind them follow. That is the subject of [the companion article](site:articles/threshold-keys-quantum-clock).

## What deserves sustained work
Transparent, hash-based proof systems remove both the setup assumption and the Shor exposure from the liabilities side. Yet the primitives they rest on, FRI, PLONK-style arithmetisation and algebraic hashes like Poseidon, are exactly the ones our catalogue still rates unknown for quantum security. That is not a verdict against them. It marks a research gap: careful, public analysis of these primitives under quantum attack would let exchanges choose a liabilities proof that is settled for the long term, not just plausible. The Ethereum section maps the same post to our data in its [proof-of-solvency concern](site:ethereum?tab=concerns&concern=proof-of-solvency).

## What the data cannot see
- Audits of these proofs, and whether the published code is the code that produced a given report.
- The off-chain part of asset checks, such as which addresses are included and how balances at a block height are read.
- Kraken's and Coinbase's reserve reporting: we have no proof-of-reserves repositories for them.
- Whether any tree sums balances, beyond what a claim states.

The full tables, with each claim's code quote, are on the [exchanges & custody page](site:cex?tab=reserves); the [method page](site:method) explains how primitives are rated.
