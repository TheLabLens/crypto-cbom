## We were looking for single points

When people talk about risk in cryptographic dependencies, the first picture is usually a single point: many projects lean on one library, and when that library breaks, they all break. That happens, and [a separate article](site:articles/single-points-nobody-chose) is about it. For the most widely used signature curve, though, the data points the other way.

[260 projects](site:primitive/ecdsa-secp256k1) in our data use ECDSA over secp256k1 in production code. It is the curve behind Bitcoin and Ethereum account signatures. [248 of them](site:primitive/ecdsa-secp256k1) reach it through at least one package. Count, for each project, the packages that implement this primitive, and the median is [9 packages](site:primitive/ecdsa-secp256k1). [115 projects](site:primitive/ecdsa-secp256k1) have 10 or more.

## A package is not an implementation

Many of those packages are wrappers. `@ethersproject/signing-key` does no curve arithmetic of its own; it hands the work to `elliptic`. Our rule: when a scanned lockfile shows a package pulling in another crypto package for the same primitive, it counts as a wrapper for that primitive. What is left after removing wrappers counts as an implementation. The rule only catches wrappers that a lockfile exposes, so it is generous. Solidity libraries such as OpenZeppelin's `ECDSA` and solady recover signers through Ethereum's `ecrecover` precompile and do no curve arithmetic either, yet they count as implementations, as do bindings like `coincurve` and packages like `@cosmjs/amino` that delegate without a recorded lockfile edge. Read the implementation figures below as "places in a project that handle secp256k1 signatures", an upper bound on independent curve code.

By that rule the median project has [4 implementations](site:primitive/ecdsa-secp256k1). [174 projects](site:primitive/ecdsa-secp256k1) have 3 or more, and only [23](site:primitive/ecdsa-secp256k1) have exactly one. For comparison, ed25519 sits at a median of [4 packages and 2 implementations](site:primitive/ed25519). SHA-256 is higher, at [10 packages and 6 implementations](site:primitive/sha-256), which is no surprise for a hash function that turns up everywhere. A signature curve coming close to that level, by our count, is far less usual. The count runs high for secp256k1 in particular, because it treats Solidity libraries that wrap ecrecover as implementations, so the real gap to SHA-256 is wider than these two medians show. Even with that discount, this many copies of code for one signature curve is uncommon.

Take one project. Near carries [9 packages and 5 implementations](site:primitive/ecdsa-secp256k1): `k256`, `libsecp256k1-core`, `parity-secp256k1` and `secp256k1-sys` on the Rust side, and `@noble/curves` in JavaScript. Pyth Network has the most packages, [38, of which 12 count as implementations](site:primitive/ecdsa-secp256k1). The bridge Portal has the most implementations, [13](site:primitive/ecdsa-secp256k1), including two major versions of the same Go module, `dcrec/secp256k1/v2` and `dcrec/secp256k1/v4`.

## Old majors bring old curve code

Where do all these copies come from? The JavaScript ecosystem shows it most clearly.

ethers is a production dependency of [131 projects](site:library/pkg%3Anpm%2Fethers). [84 of them](site:library/pkg%3Anpm%2Fethers) carry two or more major versions at once, and [23](site:library/pkg%3Anpm%2Fethers) carry all three of v4, v5 and v6. Each major uses different curve code. v5 is split into the `@ethersproject/*` packages. Its signing part, `@ethersproject/signing-key`, is in [118 projects](site:library/pkg%3Anpm%2F%2540ethersproject%2Fsigning-key), every recorded version a v5, and lockfiles show it pulling in `elliptic` in [66 projects](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic). v6 moved to `@noble/curves`, which ethers pulls in directly in [48 projects](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves). ethers itself still pulls in `elliptic` in [18 projects](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic). Another route is the npm package named `secp256k1`, which brings `elliptic` into [53 projects](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic).

So the old and the new curve stacks live side by side in the same projects. `@noble/curves` is in [139 projects](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves), [30](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fcurves) of which declare it themselves. `elliptic` is in [137 projects](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic) and declared directly by only [7](site:builders?tab=impact&lib=pkg%3Anpm%2Felliptic). `hash.js`, which `elliptic` depends on, is in [138 projects](site:builders?tab=impact&lib=pkg%3Anpm%2Fhash.js) and declared directly by [1](site:builders?tab=impact&lib=pkg%3Anpm%2Fhash.js). Almost nobody chose it. In the lockfiles it arrives mostly through `elliptic`, `hmac-drbg` and the v5 `@ethersproject/*` packages.

## More copies are not more safety

Ethereum values client diversity because each node runs one client. When one client has a bug, nodes running the others keep following the rules, and the chain does not go wrong with it. Copies of a curve inside one project do not work that way. They do not vote and they do not check each other. Each serves its own code path, for example one for wallet connections, one for transaction signing and one for scripts. A bug in any of them lands on the path that uses it. More copies mean more code to audit and upgrade, not an extra layer of protection.

That matters most for long migrations. Writing about account abstraction, Vitalik put the current state plainly:

> Today, a transaction can only be verified in one way: ECDSA signatures.

He names quantum resistance as one reason account verification has to become more flexible ([post](https://vitalik.eth.limo/general/2024/10/29/futures6.html)). In our Ethereum section that concern touches [19 projects](site:ethereum?tab=concerns&concern=pq-account-signatures). When the signature scheme does change, the protocol is only part of the work. Every place in every project that signs or verifies secp256k1 has to move too: [a median of 4 per project](site:primitive/ecdsa-secp256k1) by our count, including the ones an old major brought along and the contracts that check ECDSA through the precompile.

The work that deserves sustained support is therefore the few core implementations everyone shares, and the unglamorous job of getting old majors out of dependency trees, rather than one more wrapper. Each old major removed is one less copy to migrate later.

## What the data cannot see

- A package in a manifest does not prove its code runs. We count production-scope declarations, not calls.
- The wrapper rule is global: if any lockfile shows a package pulling in another package for the same primitive, it counts as a wrapper in every project.
- A package with no lockfile edge to another crypto package counts as an implementation. That includes Solidity ECDSA libraries over the `ecrecover` precompile, such as OpenZeppelin's, which are common in these projects, and bindings or adapters such as `coincurve` and `@cosmjs/amino`. Implementation counts are therefore an upper bound on independent curve code.
- Go manifests record no parent links, so Go wrappers are not detected and Go counts run high. A package count is also not a count of independent codebases: some binding crates embed the same C library, and our data does not record that.
- Version strings mix manifest ranges with versions resolved in lockfiles.
- We have no maintenance, audit or advisory data. This article does not say `elliptic` or any other package is unsafe. It says how many copies there are and where they come from. The full table is on the [ECDSA secp256k1](site:primitive/ecdsa-secp256k1) page.
