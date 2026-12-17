---
title: Put the check in front of the tool
summary: You can write "never delete anything" in the prompt. Or you can make the delete call fail. Only one of these holds up.
date: 2026-12-15
category: Engineering
author: content/authors/arnab-ghose.yml
draft: false
---
There are three places you can stop an agent from doing something it shouldn't.

You can ask it nicely in the system prompt. You can add a check in the agent's own code. Or you can put the check in front of the tool, so the call never lands.

I'd do the third one first, every time.

## Why not the prompt?

Because it's a request. "Never delete a repository" works right up to the point where something in the context talks the model out of it, or a long conversation pushes it out of mind. Keep the line in, it does help. Just don't count it as a control.

A check in the agent's code is better, since it's real code. The trouble is you now need the same check in every agent that touches that tool, written by every team that builds one. Somebody will forget. Somebody will also copy an old version.

The tool is the one place every request has to pass through. Put the check there and you write it once. It also covers the agent that somebody builds next month without telling you.

## What it looks like on an MCP server

With [FastMCP](https://docs.agentdna.io/docs/getting-started/agent-resource-interaction) it's a piece of middleware:

```python
from fastmcp import FastMCP
from agentdna.core import AgentDNA
from agentdna.mcp.server.fastmcp import AgentDNAMCPMiddleware

from cbac import authorize

server = AgentDNA(name="GitHub MCP", type="tool", api_key=API_KEY)

mcp = FastMCP("github")
mcp.add_middleware(AgentDNAMCPMiddleware(server, authorize))
```

Your tools stay as they are. Before one runs, the middleware checks that the agent is on the whitelist, that the signed chain behind the request holds up, and that `authorize` says yes.

## Writing your own authorize

You can use our CBAC service for that last part, or bring your own function. It gets the agent, the server, the tool, the arguments and what the user originally asked for. It has to return the string `"allow"`, or the call doesn't go through.

Here's about the simplest useful one, a read-only list:

```python
import hashlib

READ_ONLY = {"list_issues", "get_issue", "search_code"}

async def authorize(
    agent_id, server_id, tool, args, intent, description, intent_id
):
    ok = tool in READ_ONLY
    note = f"{agent_id} called {tool}"
    digest = hashlib.sha256(note.encode()).hexdigest()
    return ("allow" if ok else "deny", 200 if ok else 403, digest)
```

The third value is a hash because the message might have personal data in it, and you don't want that sitting in a permanent record.

It's crude, and I'd still take it over a paragraph of instructions in a prompt. Run it for a week and look at what gets denied. Some of it will be your list being too tight. The rest is the interesting part, and it tells you what the next version of the function should look at. Usually that's `intent`: closing an issue is fine when somebody asked for it and strange when they asked for a summary.

One warning. This only works if the agent can't go around it. If the agent's environment also has a GitHub token lying about, it has a second door, and no middleware is watching that one. Take the token away first.
