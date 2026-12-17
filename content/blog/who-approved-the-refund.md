---
title: Who approved the refund?
summary: A support agent sends £4,000 to the wrong customer. Finance wants a name, and the log says "support-bot".
date: 2026-12-16
category: Identity
author: content/authors/hari.yml
draft: false
---
Picture a Tuesday morning. Your support agent refunded £4,000 to the wrong customer overnight. Nobody hacked anything. Finance asks a fair question: who approved this?

You open the payment system's log. It says `support-bot`, 02:14, refund created. That's all it has.

## The log is right, and it doesn't help

`support-bot` is a service account. Five agents might use it. One of them was working on a ticket, the ticket came from a customer, and a support lead had asked the agent to clear the overnight queue. The payment system saw none of that. It saw a valid key and did what it was told.

So now somebody spends the day matching timestamps across four systems, trying to work out which agent it was and what it had been asked to do. If they're lucky, the clocks agree.

We've had this problem with shared accounts for decades. We mostly got away with it because scripts are boring. A script that issues refunds does the same thing every night, and you can read it. An agent decides what to do when it gets there, so "which account was it?" tells you much less than it used to.

## What I'd want on that log line

Four things:

- which agent did it, rather than which key it used
- who it was working for at that moment
- what that person asked for, in their words
- what got checked before the money moved, and what the answer was

With those, the refund takes five minutes to explain. Maybe the support lead typed "clear the queue" and the agent took that to include refunds. Fine. Now you know what to fix, and it probably isn't the model.

Without them you'll end up in a meeting where somebody suggests switching the agent off.

## Try it before you need it

Pick one thing an agent did in your company last week. Something small, like a ticket it closed or a record it changed. Then try to get from that change back to the person who asked for it, using only what your systems recorded. No asking around.

If you get there, good. You're ahead of where most people would expect to be.

If you get stuck, look at where. It's usually a hand-off: the point where the agent picked up the job, or where it called a tool with a key that belongs to nobody in particular. That's the first place to put a proper identity.

This is the reason AgentDNA exists. Each step in a job gets signed by whoever did it and linked to the step before, all the way back to the original request. When finance asks who approved the refund, you can open the record and read it out.
