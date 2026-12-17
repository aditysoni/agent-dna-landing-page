---
title: Your first signed workflow in Python
summary: One user, one agent, one request. Sign it, check it, record it, in about thirty lines.
date: 2026-12-09
category: Engineering
author: content/authors/agentdna-team.yml
draft: false
---
We'll take the smallest case there is. Alice asks an assistant to summarise a document, and the assistant answers. By the end you'll have a record of both, signed by whoever wrote them.

## Set up

```
pip install agent-dna
```

During the beta you also need an API key, which you get from the [dashboard](https://dashboard.agentdna.io).

Everyone who takes part gets their own `AgentDNA` object, people included:

```python
from agentdna.core import AgentDNA
from agentdna.error import RESULT_OK

alice = AgentDNA(name="Alice", type="user", api_key=API_KEY)
assistant = AgentDNA(name="Assistant", type="agent", api_key=API_KEY)
```

## Alice asks

```python
workflow = alice.build(payload='{"request": "Summarize this document."}')
```

That's her request in a signed envelope. Change a character of it later and the signature stops matching.

## The assistant checks before it starts

```python
code = assistant.verify(workflow)

if code != RESULT_OK:
    failed = assistant.build(payload="invalid workflow received", verification_code=code)
    assistant.record(failed)
    raise RuntimeError("Invalid AgentDNA workflow")
```

Don't skip the `record` in the failure branch. It's tempting to raise and move on, but the requests you turned away are often the ones you'll want to look at later.

## It answers, and you keep the result

```python
workflow = assistant.build(
    payload='{"summary": "..."}',
    previous_workflows=workflow,
)

card_id = alice.record(workflow)
```

`previous_workflows` is what ties the answer to the question. Leave it out and you've started a new workflow with no history.

Hold on to `card_id`. It's the ID of the finished record, with Alice's request and the assistant's reply in it.

## Adding a second agent

It's the same loop again: verify what you were handed, do the work, build on top, pass it on. When your agent starts calling tools, the [MCP guide](https://docs.agentdna.io/docs/getting-started/agent-resource-interaction) covers how to check those calls on the server's side.
