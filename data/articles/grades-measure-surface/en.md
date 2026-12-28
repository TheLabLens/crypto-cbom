## A letter that invites the wrong reading

Every graded project on this site carries a letter from A to E. It is the first thing a visitor sees on a project page, and the most tempting thing to compare. A funder deciding where support is worth giving, in the sense this site uses (support for shared code and research, not investment), might reasonably start by sorting projects by grade and looking at the bottom.

That would point attention at the wrong thing. Across the [266 graded projects](site:funders?tab=method), grades fall as cryptographic surface grows, and they do so by design.

## What the grades line up with

The [method tab of the funders section](site:funders?tab=method) puts the grade table next to three plain counts. The [14 A-grade projects](site:funders?tab=method) have a median of [24 primitives](site:funders?tab=method), [11 production crypto libraries](site:funders?tab=method) and [1 repository](site:funders?tab=method). The [43 E-grade projects](site:funders?tab=method) have a median of [48 primitives](site:funders?tab=method), [78 production crypto libraries](site:funders?tab=method) and [3 repositories](site:funders?tab=method). The rows in between climb in the same direction. Over all graded projects, the Spearman correlation of the risk score R with the number of primitives is [0.56](site:funders?tab=method).

Categories show the same thing from another side. L1 chains collect [29 D grades](site:funders?tab=method) and [22 E grades](site:funders?tab=method), against a single A ([1](site:funders?tab=method)). DeFi protocols collect [6 A grades](site:funders?tab=method), [2 D grades](site:funders?tab=method) and [0](site:funders?tab=method) E grades.

A concrete pair makes it tangible. [Uniswap v4](site:project/uniswap-v4) is graded A with R at [12.4](site:project/uniswap-v4). [Sui](site:project/sui), an L1, is graded E with R at [66.7](site:project/sui). Uniswap v4 is a set of smart contracts; Sui is an L1 chain with its own node software. Their project pages list the primitives each one uses, and the second list is more than twice as long. Neither number says which team writes better code.

## Why this is built in

The scoring model, described on the [method page](site:method), is a failure-scenario model. It asks how much of a project's critical cryptographic function could fail in the planning horizon, and how badly. Each scenario is an event: a quantum computer breaking a signature scheme, a single library failing, a fragile assumption giving way. Events combine into R on a 0–100 scale.

A project with more cryptographic functions has more places where a scenario applies. A node client that signs blocks, verifies several curves, runs a peer-to-peer handshake and checks proofs will collect more events than a contract that checks one kind of signature. The correlation of [0.56](site:funders?tab=method) is that structure showing through. It is not evidence that surface causes poor engineering, and it is not something we discovered by accident; the model is meant to count exposure.

The quantum dimension adds to the effect. Q has a ceiling of 30, and [214 of the 266 graded projects](site:funders?tab=method) are already at it, because most projects use some Shor-breakable primitive in a material role. Sui's Q is [30.0](site:project/sui); Uniswap v4's is [3.1](site:project/uniswap-v4). Once Q is at its ceiling, grades differ through the single-library and fragility dimensions, and those grow with the number of functions and libraries. The [article on post-quantum code](site:articles/post-quantum-code-is-not-migration) explains why so many projects sit at that ceiling.

None of this makes the grade wrong. It makes it a measure of how much could fail, not of how carefully the project was built. An A grade does not mean a project is free of Shor-breakable code either: several A projects use such primitives, in roles the model rates as low damage.

## What a funder should read into it

Read as a quality score, a low grade misleads in a specific way. It sends attention to L1 nodes and large stacks simply because they do more cryptography, and away from the shared libraries underneath them, which no grade belongs to. Read as what it is, a low grade marks where cryptographic exposure concentrates. That is useful: it says where a failure would reach furthest and where support has the most to protect. It is not a judgement on the people.

This is why the [funders section](site:funders) ranks libraries and research directions instead of projects. A library's single-library points add up the exposure of every project that relies on it alone, which is a measure of shared dependency rather than of size. A research direction's points add up the exposure that one open question drives. Both cut across categories, which is the view a funder needs. The [article on single points under migration](site:articles/maintaining-what-migration-replaces) shows what that ranking looks like.

The grade stays useful in two places. Inside one category, where projects do similar amounts of cryptography, it separates more exposed designs from less exposed ones. And for one project over time, a falling R means a real change in its exposure.

## The long view

Attention that follows the letter will keep landing on the biggest systems and missing the shared code under them. Attention that follows exposure and shared dependencies lands where a single fix or a single grant reaches the most projects. The grade table on the [method tab](site:funders?tab=method) is there so that anyone can check the first claim for themselves; the libraries and research tabs are there for the second.
