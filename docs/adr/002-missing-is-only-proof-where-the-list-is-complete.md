# 002. Missing is only proof where the list is complete

**Status:** accepted

## Context
"Not in my index" and "doesn't exist" are different claims. Mixing them up accuses a correct answer of inventing.

## Decision
Every law in the index says whether its list of articles is complete. Only then does a missing article get "doesn't exist". Otherwise it's "can't be checked". The field has no default: an index without it is refused.

## Consequences
The five codes here are complete, checked against the official page of each one. A law that's changed later makes the index wrong until someone updates it, which is why it carries its date (`asOf`).
