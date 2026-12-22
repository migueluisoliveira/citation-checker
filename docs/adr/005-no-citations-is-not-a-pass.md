# 005. No citations is not a pass

**Status:** accepted

## Context
A legal answer without a single source has no wrong citations. A check that only counts mistakes would let it through.

## Decision
The tool says there was nothing to check and exits with 2, the same code as for a citation that failed.

## Consequences
Exit 0 means one thing only: there was at least one citation, and the model had been given all of them.
