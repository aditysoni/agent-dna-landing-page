---
title: Why short-lived tokens aren't enough for agentic AI
summary: "Cost, latency and single-use authorization: OAuth 2.0 Token Exchange (RFC 8693) vs. AgentDNA's nested envelope architecture."
date: 2026-12-22
category: Access
author: content/authors/hari.yml
cover: /assets/blog/short-lived-tokens-cover.png
draft: false
---
An account-balance inquiry in an agentic banking system might involve several agents, a workflow engine and an MCP server. Unlike a conventional application, the execution path may not be known in advance. Agents decide which services to invoke, delegate tasks and create parallel branches at runtime.

Each delegation needs an appropriate credential or proof of authority. One approach is OAuth 2.0 Token Exchange ([RFC 8693](https://www.rfc-editor.org/rfc/rfc8693.html)), in which an authorization server, acting as a Security Token Service (STS), issues a token for a downstream recipient.

Exchanging a token at every delegation boundary has a cost. Reusing a token reduces that cost, but unless additional controls exist, it also allows the credential to authorize more than one interaction.

AgentDNA takes a different approach: agents sign nested envelopes and transmit them with the request, allowing the recipient to verify them without obtaining a fresh credential from a central issuer.

This article compares three aspects of these architectures: single-use authorization, latency and cost. It evaluates the delegation mechanism itself; final business-policy enforcement at the service provider, including AgentDNA's CBAC, is outside the performance and cost comparison.

## 1. Short-lived does not mean single-use

Consider an agent that has a payment-initiation token valid for 30 seconds.

A short expiry limits the time during which the credential can be used. It does not inherently limit the number of requests that can be authorized during that interval. Thirty seconds may represent a small window for a human, but an autonomous agent can generate many operations within it.

More importantly, access to a payment service is not authority to initiate every payment that service can process. If a user approves one payment of $100 to a specified recipient, the relevant authorization is for that specific transaction, not merely for access to the payment API.

This is the distinction between time-bound and transaction-bound authorization.

```mermaid
flowchart TD
    U["User approves one payment of $100"] --> T["Reusable payment access token"]
    U --> E["Signed, interaction-bound envelope"]
    T --> A["First permitted payment request"]
    T --> B["Another payment request before expiry"]
    B --> C["May pass token checks unless usage is restricted"]
    E --> F["Verify signed request and nonce"]
    F --> G["Enforce originating mandate at service boundary"]
    G --> H["Authorize once; atomically record consumption"]
    E --> I["Replay of the same envelope"]
    I --> J["Reject previously consumed nonce"]
```

RFC 8693 can issue tokens with restricted audiences and scopes. It does not mandate that each exchanged token authorize exactly one operation. OAuth also has mechanisms for finer authorization, including Rich Authorization Requests ([RFC 9396](https://www.rfc-editor.org/rfc/rfc9396.html)) and sender-constrained tokens ([RFC 9449](https://www.rfc-editor.org/rfc/rfc9449.html)). A single-use DPoP proof, however, does not automatically make the underlying access token single-use.

An OAuth deployment can achieve transaction-bound, single-use authorization. It could issue a fresh action-specific token for each invocation, or retain a reusable credential and implement action-specific controls at the receiving service. The latter avoids repeated issuance but requires contextual policy and application state.

With AgentDNA, the agent signs an envelope containing the delegated intent, relevant context and a nonce. The receiving boundary verifies it, and the final service-provider authorization determines whether the requested operation is permitted.

A signed nonce enables replay detection, but does not by itself enforce single use. The receiver must reject consumed nonces, and the service must enforce the original mandate's usage limit even if an agent creates a second envelope with a new nonce. Consumption and business-operation handling need appropriate atomicity and idempotency.

The architectural advantage is the ability to create a fresh, interaction-bound proof inline, rather than requesting a new centrally issued credential for every dynamically generated action.

## 2. Latency: remote issuance vs. local cryptography

In an RFC 8693 architecture that exchanges a token at each delegation boundary, the request depends on an additional synchronous interaction with the STS.

```mermaid
sequenceDiagram
    participant A as Agent A
    participant S as Authorization server (STS)
    participant B as Agent B
    participant T as Tool / MCP server
    A->>S: Exchange token for Agent B
    S-->>A: Issue downstream token
    A->>B: Request + token
    B->>B: Validate received token
    B->>S: Exchange token for tool
    S-->>B: Issue downstream token
    B->>T: Request + token
    T->>T: Validate received token
    Note over A,T: Final service-provider policy outside comparison
```

In AgentDNA, the upstream envelope is included in the downstream request. The participating agents sign and verify the envelopes within the existing execution path.

```mermaid
sequenceDiagram
    participant A as Agent A
    participant B as Agent B
    participant T as Tool / MCP server
    A->>A: Construct and sign envelope E1
    A->>B: Request + E1
    B->>B: Verify E1
    B->>B: Construct and sign nested envelope E2
    B->>T: Request + E2 containing E1
    T->>T: Verify required signatures
    Note over A,T: Final CBAC and service policy outside comparison
```

The comparison assumes locally available verification keys and isolates delegation overhead. Remote key resolution, revocation lookups, serialization, delegation checks, envelope transmission and replay-state access may add latency. These must be included in an implementation benchmark. Business-level policy evaluation is excluded on both sides.

### Measuring the cryptographic component

As an order-of-magnitude baseline, a local ECDSA P-256 / SHA-256 microbenchmark was run using a cached key and a 1 KiB payload. Each operation was measured 5,000 times after 300 warm-up iterations.

| Local operation | P50 | P95 | P99 |
|---|---:|---:|---:|
| Signing | 0.021 ms | 0.040 ms | 0.106 ms |
| Signature verification | 0.062 ms | 0.118 ms | 0.189 ms |

Test environment: AMD EPYC 9V74, x86-64; Python 3.12.16; cryptography 50.0.0; single-threaded local benchmark, no network or remote key lookup.

These are primitive-level measurements, not full AgentDNA latency measurements. A single sign-plus-verify pair has an illustrative crypto budget of about 0.083 ms when combining the measured medians. That sum is not a measured joint percentile.

### What happens over a sequence of delegations?

Assume a fresh token exchange takes 5, 10 or 25 ms including network and issuer processing. These are hypothetical scenarios, not OAuth vendor benchmarks. For AgentDNA, use the measured median signature timings as an illustrative cryptographic budget.

| Sequential delegations | Exchange at 5 ms | Exchange at 10 ms | Exchange at 25 ms | One sign + one verify per hop | Full chain reverified at each hop |
|---:|---:|---:|---:|---:|---:|
| 10 | 50 ms | 100 ms | 250 ms | 0.83 ms | 3.60 ms |
| 50 | 250 ms | 500 ms | 1.25 s | 4.15 ms | 79.61 ms |
| 100 | 500 ms | 1 s | 2.5 s | 8.29 ms | 313.21 ms |

The rightmost columns use 0.0213 ms per signature and 0.0616 ms per verification. They model only cryptographic work. The left columns model issuance round trips; downstream token validation would be additional. Neither side is a full measured protocol stack.

For a chain of depth D, verifying only the new signature at each hop requires D verifications, if previously verified evidence can safely be reused. Independently revalidating every upstream signature at every hop requires D(D+1)/2 verifications. This is a material difference; caching or other optimization cannot be assumed without preserving the security guarantees.

Consequently, a large number of interactions does not necessarily imply a deeply nested chain. A workflow with 100 interactions can have a critical-path depth of 10 and substantial parallel execution. The actual overhead is determined by graph shape, verification strategy and network topology.

### P95 and P99

Average latency is not the only concern. In a parallel workflow that must wait for multiple downstream calls, even infrequent slow exchanges can delay completion.

For N independent exchanges with identical latency distributions, the probability of at least one exceeding an individual exchange's p-percentile threshold is:

```text
P(at least one exceedance) = 1 - p^N
```

| Exchanges | At least one above individual P95 | At least one above individual P99 |
|---:|---:|---:|
| 10 | 40.1% | 9.6% |
| 50 | 92.3% | 39.5% |
| 100 | 99.4% | 63.4% |

This is the tail-amplification effect discussed in Dean and Barroso's [The Tail at Scale](https://research.google/pubs/the-tail-at-scale/). It does not calculate the workflow's P95 or P99. Real exchanges can be correlated due to congestion, throttling and shared issuer capacity.

Local verification removes the additional synchronous issuance dependency, not every source of tail latency. The local cryptographic and protocol overheads must still be measured at production load.

## 3. Cost: the economics of centralized issuance

Consider one million workflows daily, each averaging 100 downstream authorization interactions. At 100% fresh exchanges, the authorization server would process three billion exchanges in a 30-day month.

| Fraction requiring fresh exchange | Monthly exchanges | Average exchanges/sec |
|---:|---:|---:|
| 100% | 3 billion | 1,157 |
| 10% | 300 million | 116 |
| 1% | 30 million | 12 |

The issuer must be sized for peak demand, availability and operational headroom rather than average throughput alone.

For a usage-priced service, the transaction charge is simply exchange volume multiplied by the effective price. At a hypothetical $10 per million exchanges, the three cases represent $30,000, $3,000 and $300 per month. This is a sensitivity model, not a vendor tariff or a forecast of actual costs.

A self-hosted STS may not charge per transaction. Its economic cost is compute, network, infrastructure, licensing where applicable, and the capacity reserved to meet peak demand.

### Modeling local cryptographic cost

A second local microbenchmark measured mean process CPU time in batches of 20,000 operations: 23.6 microseconds per signing operation and 68.4 microseconds per verification.

For three billion interactions, assuming one sign and one verification per interaction, the aggregate measured primitive-level CPU model is approximately **76.7 core-hours/month**.

For comparison, the required issuer compute depends on the actual CPU demand of an exchange:

| Delegation workload | CPU time per interaction | Modeled CPU core-hours/month |
|---|---:|---:|
| Local sign + verify (one pair) | 0.092 ms | 76.7 |
| Hypothetical issuer processing | 0.25 ms | 208.3 |
| Hypothetical issuer processing | 1 ms | 833.3 |
| Hypothetical issuer processing | 5 ms | 4,166.7 |

The issuer scenarios are assumptions, not measurements. Issuer-only CPU excludes downstream token validation; local crypto excludes envelope handling and additional signature checks. If the average recipient verifies k signatures, the local CPU estimate is 0.0236 + 0.0684k ms per interaction, before other overheads.

Importantly, network wait time is not CPU consumption. Neither the latency table nor this CPU model is a total infrastructure bill. A fair comparison requires measured compute, bandwidth, storage, utilization and provisioning across both complete delegation paths.

AgentDNA shifts the signing and verification workload to the participating agents and receiving boundaries. This removes the requirement to scale a central issuer in proportion to every fresh delegation. It does not remove the work itself.

## Conclusion

The issue is not that OAuth is unsuitable for agentic AI. RFC 8693 is a useful mechanism for obtaining credentials across trust boundaries. An OAuth system can also enforce transaction-specific authorization without a fresh exchange, using additional local controls.

The narrower question is whether centralized credential issuance should sit on the critical path of every autonomous interaction.

Reusable access tokens amortize issuance cost but do not inherently limit each credential to a single action. Fresh action-specific tokens can improve authorization granularity at the expense of repeated issuance. AgentDNA's inline signed envelopes are designed to support interaction-bound authority without that additional centralized dependency.

The comparison should ultimately be made using **cost and latency per equivalently protected interaction**. That means measuring both delivery paths at the same delegation depth, fan-out, throughput and security requirements, while treating final service-provider authorization as a separate concern.

---

### References

1. [RFC 8693: OAuth 2.0 Token Exchange](https://www.rfc-editor.org/rfc/rfc8693.html)
2. [RFC 9396: OAuth 2.0 Rich Authorization Requests](https://www.rfc-editor.org/rfc/rfc9396.html)
3. [RFC 9449: OAuth 2.0 Demonstrating Proof of Possession (DPoP)](https://www.rfc-editor.org/rfc/rfc9449.html)
4. [Dean and Barroso, The Tail at Scale, Communications of the ACM, 2013](https://research.google/pubs/the-tail-at-scale/)

*Microbenchmark results are local ECDSA primitive measurements. The scaling and cost figures are explicit mathematical models, not measured end-to-end AgentDNA or OAuth product results. No production speedup or cost reduction is claimed.*
