---
title: Agents are bad at passing on messages
summary: You ask for a draft. Three agents later, an email has gone out. How a request changes on the way, and how to keep the original attached.
date: 2026-12-11
category: Provenance
author: content/authors/ashish.yml
draft: false
---
Say you have three agents. A planner breaks work up, a researcher finds things, and a mailer writes and sends email.

You tell the planner: "Find out which customers are still on the old plan and draft a note to them."

The planner tells the researcher to list customers on the old plan. Good. Then it tells the mailer: "Write to these customers about moving off the old plan."

Did you spot it? You said *draft*. The mailer got *write to*. It sends mail for a living, so it sends the mail.

## Nobody did anything wrong

Read each step by itself and it looks reasonable. The planner summarised, which is what planners do. The mailer followed its instructions. One word fell out in the middle, and there was no way for the mailer to know it had ever been there.

Every hand-off between agents is a rewrite. The next agent sees the last agent's version of the job and takes it as the job. With two agents you can live with that. With six, the last one is working from a rumour.

A longer prompt for the planner won't really fix this. You'll catch "draft" and lose something else next week.

## Send the original along

What does help is to stop relying on the summary. Let the planner summarise all it likes, but attach what the user actually said, in a form the planner can't edit.

That's how a workflow works in AgentDNA. Each participant adds a signed envelope on top of the ones before it:

```python
from agentdna.error import RESULT_OK

code = mailer.verify(workflow)
if code != RESULT_OK:
    failed = mailer.build(payload="invalid workflow received", verification_code=code)
    mailer.record(failed)
    raise RuntimeError("Invalid AgentDNA workflow")

# ... the mailer does its part ...

workflow = mailer.build(
    payload='{"draft": "..."}',
    previous_workflows=workflow,
)
```

Each envelope points at its parents. So when the mailer gets its turn, it's holding the planner's instruction and, underneath that, yours. "Draft a note" is still there, signed by you. If somebody changes it along the way, the signature no longer matches and `verify` says so.

Now a check before the send has something to compare with. The user asked for a draft, and this is a send. Stop.

## Signing won't make the planner smarter

It's worth being clear about the limits. The planner will still drop words. A signature proves who said what, and it has no opinion on whether the planner understood you. You still need something that compares the action with the request before it goes out.

What you get is the ability to make that comparison at all, and a way to see afterwards exactly where "draft" went missing. Anyone who has debugged a chain of agents by scrolling through six separate logs will know what that's worth.

If you're running more than one agent today, try this: print what the last agent in the chain received, and put it next to what the user typed. Do it for twenty real requests. It's a quick way to find out how much of a game of telephone you're running.
