## A question worth asking carefully

Foundations, grant programmes and companies that sponsor open source keep asking a reasonable question: which shared cryptographic code is worth funding or attention? On this site, and in this article, "worth funding" means support for public code and research. It is not investment advice, and nothing here rates a token or a company.

The [funders section](site:funders) answers the question with numbers the scoring model already computes, and nothing else. When a project relies on one library alone for a material function, such as signing a transaction or exchanging a key, the scorer records a single-library event and states how far the project's risk score would fall if that event went away. Those values are modelled risk points: they measure what the model says could fail, not a loss anyone has observed. Added up per library, [75 libraries](site:funders?tab=libraries) in [291 library–project pairs](site:funders?tab=libraries) carry [1,891.6 modelled risk points](site:funders?tab=libraries).

The ranking that falls out of this is less a list of famous libraries than a portrait of what the ecosystem will have to rebuild.

## The critical code is the code a migration retires

Of those points, [1,729.2 modelled risk points](site:funders?tab=libraries), or [91.4%](site:funders?tab=libraries), sit on pairs whose primitive a quantum computer running Shor's algorithm would break: elliptic-curve signatures, elliptic-curve key exchange, pairing-based commitments, RSA. For comparison, across all production library use in our data only [42.1%](site:funders?tab=libraries) of library–project pairs involve such a primitive. The top 10 libraries carry [49.3%](site:funders?tab=libraries) of the modelled risk points, and every one of them implements a Shor-breakable primitive.

Part of this is built into the model, and it should be said plainly. A single-library event counts only when the function matters, and the model weighs signing, key exchange and commitments far above hashing and symmetric ciphers. The heavy functions are the public-key ones, and public-key cryptography in this ecosystem is almost entirely elliptic curves and RSA. So the high share is what the model's weights say once they are added up; it is not an independent discovery about libraries. The weights and their reasons are on the [method tab](site:funders?tab=method).

What the weights do not decide is which libraries end up at the top. That part is the finding.

## Who is on the list

The first row is `go-schnorrkel`, a Go implementation of sr25519 signatures. It carries [139.5 modelled risk points](site:funders?tab=libraries): [18 projects](site:funders?tab=libraries) rely on it alone, out of [20 production users](site:funders?tab=libraries). Almost everyone who uses it has no second implementation of that function.

The second and the seventh rows are Verkle code from the Ethereum ecosystem: `go-ipa`, with [132.2 modelled risk points](site:funders?tab=libraries) from [29 projects](site:funders?tab=libraries) that rely on it alone, and `go-verkle`, with [85.9 modelled risk points](site:funders?tab=libraries) from [19](site:funders?tab=libraries). Vitalik Buterin wrote in [The Verge](https://vitalik.eth.limo/general/2024/10/23/futures4.html):

> Verkle trees are vulnerable to quantum computers, and so if we replace the current KECCAK Merkle Patricia tree with Verkle trees, we will later have to replace the trees again.

That is his judgement about the roadmap, and it says nothing about the quality of these two libraries. It does mean that two of the libraries carrying the most single-library points in our data implement a design whose future the protocol's own researchers have questioned. The [Verkle article](site:articles/verkle-code-outlives-the-roadmap) follows that code through the projects that ship it.

[5 of the top 10](site:funders?tab=libraries) are Go modules. Go records no parent package, so for those rows our data cannot say which dependency pulls the module into a project. The people best placed to understand such a row may maintain a package one level up, and we cannot name them.

Libraries everyone has heard of sit lower. `@noble/curves` is at rank [13](site:funders?tab=libraries) with [41.3 modelled risk points](site:funders?tab=libraries), despite [139 production users](site:funders?tab=libraries). Popularity and sole reliance are different things; [an earlier article](site:articles/single-points-nobody-chose) explains why.

## Not a reason to stop maintaining them

It would be easy to read this ranking as a sign that the critical libraries are obsolete and can be left alone. That reading is wrong. In [the first part of his roadmap series](https://vitalik.eth.limo/general/2024/10/14/futures1.html) Vitalik describes the scale of the change:

> each piece of the Ethereum protocol that currently depends on elliptic curves will need to have some hash-based or otherwise quantum-resistant replacement.

A replacement of that size takes years, and for all of them the current code keeps running and keeps signing. A single point that nobody hardens during the migration is still a single point, and the projects that rely on it have nothing to fall back on while they wait. The [article on post-quantum code](site:articles/post-quantum-code-is-not-migration) shows how far shipping some post-quantum code is from having migrated.

What the ranking argues for is funding in pairs. One half hardens today's single point: review, fuzzing, constant-time checks, a maintainer with time. The other half builds the way out for the projects that rely on it alone: a second implementation of the function, or the code path to its replacement.

## The next concentration is already forming

The second half matters because the replacements are few. Our data has [7 post-quantum libraries](site:funders?tab=libraries) with any production users. The largest, `circl`, is used in production by [19 projects](site:builders?tab=impact&lib=pkg%3Agolang%2Fgithub.com%2Fcloudflare%2Fcircl). And the scorer already finds projects that rely on a single post-quantum library for a function: Stellar on the ml-dsa crate and Tezos on libcrux-ml-dsa. Those rows carry no points yet, because the model treats post-quantum code as informational, but they have the same shape as the single points this article started with.

If funding only follows today's ranking, the post-quantum code that projects will depend on years from now starts out as narrowly maintained as the elliptic-curve code it replaces.

## What the data cannot see

The ranking is a model measure, and it is blind in ways that matter for anyone deciding where money goes. We have no maintainer counts, no record of existing grants or corporate backing, no audit history, and no security advisories. Of the [75 single-point libraries](site:funders?tab=method), [1](site:funders?tab=method) has its upstream repository in our repository list and [33](site:funders?tab=method) have a repository URL at all, so we cannot say how active any of them is. The scorer also stores only the top events per project and dimension; [2 single-library events](site:funders?tab=method) fall outside that cap, so every total here is a lower bound.

A library high on this list may already be well funded. Look before you act.

## The long view

Money spent only on today's single points buys time but no exit. Money spent only on post-quantum code builds an exit that the projects relying on today's code may not reach in time. The ranking says both halves are needed, and that the second is the one with fewer hands on it. The [research directions](site:funders?tab=research) and the [article on trusted setups](site:articles/trusted-setup-beyond-zk) look at the same question one level up, where the open problems are mathematical rather than a matter of code. [Another article](site:articles/grades-measure-surface) explains why the section ranks libraries and not projects.
