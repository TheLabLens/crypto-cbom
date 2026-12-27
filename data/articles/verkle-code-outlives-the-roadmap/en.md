## The roadmap changed course

Ethereum's state tree was meant to move from the Merkle Patricia tree to Verkle trees. When Vitalik Buterin wrote about cross-L2 reads on 2023-06-20, Verkle trees were still the next step, with one hedge: once quantum computers became an issue, or once proving Merkle branches got cheap enough, Verkle trees "could be replaced in-place with a binary hash tree" ([post](https://vitalik.eth.limo/general/2023/06/20/deeperdive.html)).

By 2024-05-09 the tone had shifted. Verkle trees "are not quantum-resistant, and are not optimal for newer waves of STARK proving systems" ([post](https://vitalik.eth.limo/general/2024/05/09/multidim.html)). The Verge, published on 2024-10-23, spelled out the cost:

> Verkle trees are vulnerable to quantum computers, and so if we replace the current KECCAK Merkle Patricia tree with Verkle trees, we will later have to replace the trees again.

([The Verge](https://vitalik.eth.limo/general/2024/10/23/futures4.html)) Two migrations instead of one is a good argument for skipping Verkle altogether. It is a research position, not a decision, and the post presents it that way.

## The code moved first

While the roadmap was being argued, Verkle code was already shipping. We looked at two Go libraries.

go-ipa, the IPA commitment library written for Verkle trees, is a production dependency of [36 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcrate-crypto%2Fgo-ipa). In [29 of them](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcrate-crypto%2Fgo-ipa) it is the only implementation of that commitment, which our scoring counts as a single point of dependency. go-verkle, the tree itself (the copy under the ethereum organisation), appears in [26 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fethereum%2Fgo-verkle), and [19](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fethereum%2Fgo-verkle) of them rely on it alone.

The surprise is upstream. In the go-ethereum commit we scanned (`91bc0a9`), neither go-ipa nor go-verkle is among the production dependencies in go.mod. Polygon's bor and Gnosis's fork of go-ethereum, on the other hand, both list go-ipa as a direct dependency (compare the reports for [Polygon](site:project/polygon), [Gnosis](site:project/gnosis) and [Ethereum](site:project/ethereum)). Most of the remaining projects require it indirectly: their go.mod marks it as something another module needs. Code that is no longer visible in the upstream client survives in its forks, and in other projects whose go.mod still requires it.

Inside the Ethereum section, [24](site:ethereum?tab=concerns&concern=verkle-not-pq) of the [143 projects](site:ethereum?tab=groups) ship Verkle-related code in production: commitment libraries, the Bandersnatch curve, or Verkle fork and state-tree handling. [14](site:ethereum?tab=concerns&concern=verkle-not-pq) of those are L2 networks, Polygon and Gnosis among them. Most are counted through their go-ipa dependency; for others the source scan found Verkle state-tree code inside a client fork, as in Optimism's op-geth. The evidence is not equally strong. Arbitrum's Nitro is counted because of one comment that mentions Verkle and one check that reads the `enableVerkleAtGenesis` setting, and four L2 chains built on Nitro (Arbitrum, Arbitrum Nova, Deri Chain and Xai) are counted through it.

## Why this deserves sustained attention

Cryptographic code has an asymmetry. Adopting it takes one upgrade; removing it takes an action by every downstream user. When a roadmap abandons a path, upstream can delete the code cleanly, but forks and the projects that depend on them have no equivalent trigger. Over time the code becomes something nobody actively maintains that still runs in production.

None of this says go-ipa is broken. Vitalik's argument is about quantum computing: Verkle commitments rest on elliptic-curve discrete logarithms, which a quantum computer could solve, and there is no public classical attack today. The open question is one of stewardship. If Ethereum moves to binary hash trees, who keeps this code current for the forks and projects that still require it? Our data has no maintainer counts and no funding records, so it cannot answer that. It can only show where the question applies.

That is the case for a library-level view. Discussing rollup stages, Vitalik asked data providers to show maturity "of the proof system implementation, not the rollup as a whole" ([post](https://vitalik.eth.limo/general/2025/05/06/stages.html)). The same reasoning applies to every turn in the roadmap: the turn happens in a specification, and its consequences land on specific libraries and the projects that use them. Having that list is what tells you where a migration has to start.

## What the data cannot see

- An indirect requirement is not a call. A module listed in go.mod does not show that a binary executes its Verkle logic.
- Go manifests do not record which module pulled in which, so we cannot say through which dependency each project got go-ipa.
- The scanner's Verkle rule also matches fork switches, configuration keys and comments, such as the `enableVerkleAtGenesis` check in Nitro. A match like that shows the code knows about the Verkle fork, not that it ships a commitment implementation.
- The production label comes from the manifest. The contract repositories of Yearn and M0 list `@nomicfoundation/ethereumjs-verkle` and `rust-verkle-wasm` in yarn.lock, The scan has no development-dependency flag for these entries, so they count as production, and it does not show which package brought them in.
- "Touches" means the production code ships the primitive or library, not that it is vulnerable. The full list and every quoted passage are under [the Verkle concern](site:ethereum?tab=concerns&concern=verkle-not-pq).
