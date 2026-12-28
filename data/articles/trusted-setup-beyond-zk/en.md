## Where we expected to find it

A trusted setup sounds like a detail of zero-knowledge projects. Some proof systems and commitment schemes need public parameters generated once, by a ceremony, and their security rests on that ceremony having been done honestly. If you wanted to know who depends on such ceremonies, you would look at the ZK provers and privacy protocols first.

The data says to look elsewhere. This article is part of the [funders section](site:funders), where "worth funding" means support for shared code and research, not investment; it looks at one open research question: replacing KZG with something quantum-resistant and free of a trusted setup that also suits distributed block building. The protocol's own researchers say they know of no such candidate yet.

## Who carries the trusted-setup events

The scoring model records a fragility event for a project that uses KZG commitments or Groth16 proofs, both of which need a trusted setup, in a material role. [100 projects](site:funders?tab=research&direction=transparent-setup) carry such an event. By category, [39 are L1s](site:funders?tab=research&direction=transparent-setup) and [25 are L2s](site:funders?tab=research&direction=transparent-setup). ZK projects, where we expected the weight to sit, account for [11](site:funders?tab=research&direction=transparent-setup).

KZG is the larger part: [74 projects](site:funders?tab=research&direction=transparent-setup) carry the KZG setup event and [34](site:funders?tab=research&direction=transparent-setup) the Groth16 one, a few of them both. Counting every project whose production evidence includes either scheme, not only those where the scorer found a material use, gives [148 projects](site:funders?tab=research&direction=transparent-setup). Together the events add up to [336.0 modelled risk points](site:funders?tab=research&direction=transparent-setup), the third-largest total of any direction.

The pairing curves underneath tell the same story. The scorer's cause event for progress in number-field-sieve attacks on pairing-friendly curves, such as BN254 and BLS12-381, reaches [125 projects](site:funders?tab=research&direction=pairing-security), and [52 of them are L1s](site:funders?tab=research&direction=pairing-security).

We do not know, and do not claim, how KZG reaches most of these chains or what each of them uses it for. Many carry it as a dependency of other code, and for Go projects our data records no parent package. What the data does show is that the assumption sits under base layers as much as under proof systems.

## Why a shared ceremony is a shared assumption

Vitalik Buterin's [explainer on trusted setups](https://vitalik.eth.limo/general/2022/03/14/trustedsetup.html) describes the trust model:

> Everyone using Zcash at that point was effectively trusting that at least one of the six participants was honest. More modern protocols usually use the powers-of-tau setup, which has a 1-of-N trust model

A 1-of-N ceremony is a good bargain: one honest participant out of many is enough. But the bargain is shared by every project that uses the ceremony's output. When the output is reused across many codebases, so is the assumption, and so is whatever would follow if it failed. None of this suggests that any ceremony was compromised; it says the assumption is common, and a common assumption is a common point of attention.

Among several possibilities for how the field could move, the same post lists one that goes further: that quantum computers could make anything based on elliptic curves non-viable, leaving trusted-setup-free hash-based protocols as the option. KZG and Groth16 both rest on pairing-friendly elliptic curves, so that possibility and the shared-ceremony assumption point the same way.

## The replacement is still research

In [The Surge](https://vitalik.eth.limo/general/2024/10/17/futures2.html), Vitalik is direct about where things stand:

> We also want to eventually migrate away from KZG to a quantum-resistant, trusted-setup-free alternative. Currently, we do not know of candidates that are friendly to distributed block building.

This is the difference from most of the other directions on the [research tab](site:funders?tab=research). Retiring SHA-1 or MD5 is engineering: the replacement exists, and the work is finding the uses and changing them. Replacing KZG with something quantum-resistant, setup-free and practical for distributed block building is a problem the protocol's own researchers say they cannot yet solve.

The obvious candidates are hash-based proof systems: STARKs, the FRI commitment underneath them, and the newer FRI-style schemes Basefold and WHIR. [34 projects](site:funders?tab=research&direction=proof-soundness) already use at least one of these four in production. Our catalogue rates every one of those primitives "unknown" for quantum security, and the scoring model has no events for them, so they carry no points. That is not a verdict either way. It means that the security of the likely successors at the parameters actually deployed is something we cannot rate, and that rating it is itself research.

## What deserves sustained support

Two kinds of work follow from this, and both are worth funding.

The first is the cryptanalysis and soundness work on hash-based proofs: how sound they are at the field sizes and parameters projects really use, and how their implementations fail. The [Ethereum section](site:ethereum?tab=concerns&concern=proof-system-bugs) collects Vitalik's concerns about proof-system bugs, which are the practical side of the same question.

The second is making a setup-free replacement practical for base layers: commitments that work for distributed block building, with proofs small and fast enough to replace KZG where it sits today. The [concern page for KZG](site:ethereum?tab=concerns&concern=kzg-replacement) and the [AI-math page](site:ai-math) track the mathematical side.

Neither is a short project, and neither shows up as a single library to sponsor, which is why it is easy to underfund.

## The long view

On the research tab this direction comes third by modelled risk points, behind post-quantum signatures and pairing security, and its fix is still research rather than engineering. Engineering work can be scheduled once the answer exists. Research has to be supported before anyone knows whether it will pay off, and it has to start before the code that needs it is written. The [article on single-point libraries](site:articles/maintaining-what-migration-replaces) makes the same argument one level down, for code; the [proof-of-reserves article](site:articles/proof-of-reserves-trade-offs) shows a Groth16 setup in an exchange's own code.
