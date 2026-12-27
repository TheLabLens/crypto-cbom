## Where the single points are

If only one library implements a function in a project, a bug in that library, or the day nobody maintains it, leaves the project with nothing to fall back on. Our scoring calls this relying on a library alone: for a primitive the project uses to sign, exchange keys, prove or hash in one place, this library is the only provider.

By that definition, [75 libraries](site:builders?tab=single) are relied on alone by at least one project, and [162 projects](site:builders?tab=single) rely on at least one library alone. Pairing each library with each such project gives [291 pairs](site:builders?tab=single).

Intuition says single points should cluster on the most popular libraries: more users, more damage. The data does not support that.

## Popular libraries are almost never relied on alone

Rank crypto libraries by production users, and the 10 crypto libraries with the most users are `@noble/hashes`, `@noble/curves`, `hash.js`, `hmac-drbg`, `elliptic`, `aes-js`, `ethers`, `js-sha3`, `@scure/bip32` and `@scure/bip39`. Together they account for [7 of the pairs](site:builders?tab=impact), all of them from `@noble/curves` and `elliptic`. The top one, `@noble/hashes`, is in [155 projects](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fhashes) and relied on alone by [0](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540noble%2Fhashes).

The reason is simple. Popular libraries provide primitives that are everywhere, such as SHA-256, Keccak and secp256k1. A project that uses them usually carries other implementations as well, the redundancy described in [another article](site:articles/many-implementations-one-curve). Redundancy has costs of its own, but it is not a single point.

## Single points sit in narrow libraries, often unchosen

The libraries that are relied on alone tend to do one narrow job. [26 libraries](site:builders?tab=single) are relied on alone by at least half their users. The four with the most projects relying on them alone are all in that group: the Verkle libraries `go-ipa` and `go-verkle` (covered in [the Verkle article](site:articles/verkle-code-outlives-the-roadmap)), and two quieter ones.

`@stablelib/x25519` does X25519 key exchange. It is a production dependency of [21 projects](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519), [17 of which](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519) rely on it alone for that job, and the number of projects that declare it directly is [0](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519). Where lockfiles show who brings it in, it is mostly a wallet-connection SDK: `@walletconnect/utils` pulls it into [10 projects](site:builders?tab=impact&lib=pkg%3Anpm%2F%2540stablelib%2Fx25519). WalletConnect uses X25519 to agree on session keys that encrypt the messages a relay passes between wallet and app. Projects that added wallet connections received, along with them, a key-exchange implementation they probably never evaluated on its own. If it fails, the encrypted channel between user and wallet is what breaks, and nothing in the project's own declarations shows it was ever chosen.

In Go, `go-schnorrkel` implements sr25519 signatures. [20 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel) use it, [18](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel) rely on it alone, and [1](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2FChainSafe%2Fgo-schnorrkel) declares it directly. Most of these projects are L1 chains, and the sole reliance mostly sits in node-client code. Which upstream module pulls it in, our data cannot say: Go manifests do not record parents.

For contrast, `ed25519consensus` has more users, [51 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus). [11](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus) rely on it alone and [7](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fhdevalence%2Fed25519consensus) declare it directly.

## How many did the project choose?

Go back to all [291 pairs](site:builders?tab=single) and ask how the project came to use the library. Only [114](site:builders?tab=single) can be confirmed as declared directly by the project in some repository. Another [10](site:builders?tab=single) are bundled as a submodule or copy, [77](site:builders?tab=single) are pulled in transitively, and for [90](site:builders?tab=single) the depth is unknown. Fewer than half of the single points are confirmed choices of the project itself.

## What deserves attention over time

Attention, audits and funding tend to follow downloads and stars. Those signals lead to libraries like `@noble/hashes`. They matter, they are widely used, and someone is usually watching them. The single-point risk is somewhere else: in narrow libraries a project inherits through a chain it never designed. For those libraries, one bug or one repository nobody takes over has no fallback inside the project.

The more useful view puts two questions side by side: how many projects rely on a library alone, and how many of those projects declared it themselves. A library with many sole users and few direct declarations is the kind everyone overlooks. The [single-points view](site:builders?tab=single) in the builders section is ranked for exactly that reading.

## What the data cannot see

- "Relied on alone" is the scorer's S rule: the library is the only provider of that primitive in one function and position of the project. It does not say the code sits on a hot path.
- Go manifests record no parents, so we do not know what brings `go-schnorrkel` in, and we do not guess. Our dependency table holds only crypto-related packages and has no ecosystem field.
- Lockfiles do not mark dev-only parents, so some transitive uses may only occur in tests or builds.
- We have no maintainer counts, funding records or advisories. This article does not say any library named here is unsafe or unmaintained.
