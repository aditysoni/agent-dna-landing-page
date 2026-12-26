---
title: "Why Traditional Cybersecurity Measures Are Insufficient for AI Agents?"
summary: "Although the existing security mechanisms provide a strong foundation for managing identities and access permissions, they don't necessarily account for the contextual and dynamic nature of AI Agents."
date: 2026-12-24
author: content/authors/arnab-ghose.yml
cover: /assets/blog/traditional-cybersecurity-cover.png
draft: false
---
> [OpenAI AI Agent Breaches Hugging Face Infrastructure](https://arstechnica.com/ai/2026/07/how-an-openai-benchmark-test-turned-into-a-real-world-cyberattack/)
>
> [EchoLeak: Microsoft 365 Copilot Zero-Click Vulnerability Enabled Data Exfiltration](https://www.scworld.com/news/microsoft-365-copilot-zero-click-vulnerability-enabled-data-exfiltration)
>
> [AI Agent Autonomously Exfiltrates Internal PostgreSQL Database](https://airisk.mit.edu/ai-incidents/1670-threat-actor-reportedly-used-llm-agent-to-exfiltrate)

The public release of ChatGPT in late 2022 marked a major milestone in the field of AI.

Large Language Models (LLMs) became increasingly capable of responding coherently to complex user queries and requirements. The research and developments that followed accelerated the emergence of AI Agents, autonomous systems that use LLMs as their underlying reasoning engines.

This opened up new avenues for performing tasks at incredible speeds, some of which would otherwise take humans hours or even days to complete. Enterprises took notice and began exploring AI adoption across various business-critical operations.

However, security concerns became increasingly apparent as organizations began deploying these agents. What many failed to realize was that we weren't dealing with conventional automation anymore. These were systems capable of interpreting instructions, making decisions, and taking actions with varying degrees of autonomy.

This is where traditional Identity and Access Management (IAM)  needs to evolve. Although the existing security mechanisms provide a strong foundation for managing identities and access permissions, they don't necessarily account for the contextual and dynamic nature of AI Agents. Unlike conventional automation, where execution generally follows predefined instructions and workflows, agents dynamically interpret information and determine how to accomplish a given objective, which can be deliberately manipulated by malicious actors.

In this blog, we will cover two key challenges that are relevant to Agentic Workflow systems.

## Handing Over-Permissioned Tokens to AI Agents

One of the first security concerns with AI agents is how easily we hand over existing credentials and access tokens to them. Consider an AI agent integrated with Microsoft Outlook via an MCP server, where it is provided with an access token that allows it to read and send emails. Now, imagine the user only wants the agent to retrieve a particular email conversation and summarise its contents. Although the task is limited to reading information, the agent still possesses the technical capability to send emails, read other emails that it was never intended to access.

Unlike regular automation which is based on deterministic rules, AI agents dynamically interpret context and form a plan  based on user's prompt. Given the probabilistic nature of LLMs, there's always a possibility for them to misinterpret instructions, with room for exploitation by malicious actors.

The operation it performs may be perfectly valid, but the actual intention behind it is never taken into account.

## Missing Chain of Delegation

Imagine a scenario where an Agent is tasked to prepare a Financial Report. To accomplish this, it could create multiple Swarm Agents, each assigned a specific part of the task. They would interact with multiple IT systems to retrieve information.

Now it's quite possible that one of these agents could perform an operation it wasn't intended to. Now, here's a question: How do we establish why did it happen? Was it because of something written in the user's prompt? Or was it instructed by the parent Agent?

An absent Audit Trail misses the opportunity to uncover the context behind the operation.

## AgentDNA: Security and Governance Platform for AI Agents

As enterprises increasingly look to bring AI agents into their critical operations, one question becomes difficult to ignore: how do we make sure these agents can be trusted to operate securely?

At AgentDNA, we recognised this gap and built a Security and Governance Platform for AI Agents. It verifies agent decisions and enforces policies at runtime, helping ensure that agents operate within their intended boundaries. Every agentic workflow is represented as a Directed Acyclic Graph (DAG), with its execution history recorded on an immutable ledger. This provides organisations with a verifiable record of User, Agent  and other actor's activities, backed by cryptographic verification, making it easier to trace actions, establish accountability, and detect and stop unauthorised operations.
