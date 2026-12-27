## Post-quantum code has arrived

Quantum computers are not here yet, but post-quantum code already is. Among projects that depend on Shor-breakable primitives (elliptic curves, pairings, RSA), [39](site:quantum?state=exposed_pq) already ship a post-quantum algorithm in production code. [226](site:quantum?state=exposed_pq) do not, and only [15 projects](site:quantum?state=exposed_pq) use no Shor-breakable primitive at all.

[13 projects](site:quantum?state=exposed_pq) go a step further. The scorer finds post-quantum and classical algorithms in the same function, for example the same signing logic. They are Algorand, Aptos, Coinbase, CosmosHub, Dash, Dogecoin, Ledger, Near, Stellar, Sui, Tacit, Tezos and Trezor.

We expected these projects to score lower on quantum risk. They do not.

## Quantum risk has barely moved

Of [the 39](site:quantum?state=exposed_pq), [38](site:quantum?state=exposed_pq) have a quantum score Q of 29 or 30, against a ceiling of 30. The one exception is a project whose scan covers only an SDK.

The reason is in the model. The quantum dimension models one common event: a quantum computer strong enough to break every Shor-breakable primitive at once. `lambda_quantum = 0.30` is the planning likelihood we assign to that event, which gives Q its ceiling of 30. Each function, such as signing at the protocol level or key exchange in a wallet, has its own damage, and the model combines the functions into one number. As long as one critical function stays fully exposed, the combined damage stays close to the maximum.

What post-quantum code can do is halve the quantum damage of the function it sits in (`pq_mitigation = 0.5`, see the [method](site:method)). Other functions are untouched. A large codebase typically uses ECDSA or BLS in several places, protocol, node, wallet and SDK. Adding a post-quantum algorithm in one of them hardly changes the combined figure.

Ledger is a clean example. Its risk score R is [29.6](site:project/ledger) and its quantum score Q is also [29.6](site:project/ledger); single library S and fragility F are both [0.0](site:project/ledger). All of its modelled risk comes from the quantum event, and it already ships post-quantum code.

## Low grades come from elsewhere

Now look at the grades. Of [the 39](site:quantum?state=exposed_pq), [14 are graded D and 7 are graded E](site:quantum?state=exposed_pq). Of [the 13](site:quantum?state=exposed_pq) with both kinds of code in one function, [5 are D and 4 are E](site:quantum?state=exposed_pq). That does not mean post-quantum code makes a project worse. Most of them are L1 chains, their Q sits at the ceiling like everyone else's, and their grades are separated by the single-library (S) and fragility (F) dimensions.

Tezos has a risk score R of [63.5](site:project/tezos) and grade E. Its Q is [29.7](site:project/tezos), at the ceiling like the rest. What pulls it down to E is S at [17.9](site:project/tezos) and F at [36.8](site:project/tezos). It is further along on post-quantum code than most projects, and its grade is about something else.

## Most of it arrived as a side effect

Where does this post-quantum code come from? ML-KEM is in [30 projects](site:primitive/ml-kem). Cloudflare's Go library circl alone brings it into [19](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl), and the number of those projects that declare circl directly is [0](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl). For most projects, ML-KEM came in with a dependency. It was not their own migration decision.

The dedicated ML-DSA signature packages are all still before 1.0. The highest versions we see are fips204 [0.5.0](site:library/pkg%3Acargo%2Ffips204), libcrux-ml-dsa [0.0.12](site:library/pkg%3Acargo%2Flibcrux-ml-dsa), ml-dsa [0.1.2](site:library/pkg%3Acargo%2Fml-dsa) and @noble/post-quantum [0.7.1](site:library/pkg%3Anpm%2F%2540noble%2Fpost-quantum). A low version number is a maturity signal, not a defect.

libcrux-ml-dsa is instructive. It is part of Cryspen's formally verified cryptography, and [2 projects](site:library/pkg%3Acargo%2Flibcrux-ml-dsa) in our data use it: Tezos on 0.0.5 and X Layer on [0.0.12](site:library/pkg%3Acargo%2Flibcrux-ml-dsa). In his post on formal verification, Vitalik quotes Nadim Kobeissi describing a bug Filippo Valsorda reported: libcrux-ml-dsa v0.0.3 "produced different public keys and signatures on different platforms given identical deterministic inputs". The fault sat in low-level code that had no completed proofs ([post](https://vitalik.eth.limo/general/2026/05/18/fv.html)). Both projects run later versions, so that bug does not apply to them. The first general lesson Vitalik draws from such cases is:

> Situations where only part of the code is being verified (because verifying the rest is too hard), and it turns out that the non-verified code is more buggy (and in more critical ways) than the author imagined

The full picture for this concern is in the [Ethereum section](site:ethereum?tab=concerns&concern=verified-code-gaps).

## The hard part is account signatures

In the model, risk only falls when the classical algorithm leaves the function that matters. The hardest one to leave is the account signature. Writing about account abstraction, Vitalik notes that transactions today can only be verified with ECDSA signatures, and that "allowing privacy-preserving applications to work without relayers, and quantum resistance, are both very important" reasons to loosen the limits on account validation ([post](https://vitalik.eth.limo/general/2024/10/29/futures6.html)). In our Ethereum section that concern touches [19 projects](site:ethereum?tab=concerns&concern=pq-account-signatures). And the protocol is not the only place to change: a typical project carries several copies of secp256k1 code, as [another article](site:articles/many-implementations-one-curve) counts.

The work that deserves sustained investment is therefore twofold. One part is the path that actually removes classical signatures from accounts and consensus, including account abstraction and signature replacement at the protocol level. The other is hardening the few post-quantum libraries everyone will end up sharing, so they reach stable releases that hold up under audit. One more project that merely ships post-quantum code does not, by itself, lower anyone's quantum risk.

## What the data cannot see

- Whether the post-quantum code is reachable from the signing path. Tests and docs are mostly outside the scan scope, but build-scope matches remain, and "same function" requires confirmed use.
- Whether circl's ML-KEM is called at all or only linked in. Go has no call data in our scans.
- The closed-source parts of hardware wallets, which are outside the scan.
- A version below 1.0 is not a vulnerability. This article does not say any library named here is unsafe.
