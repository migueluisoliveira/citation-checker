# 001. Compare references, not meaning

**Status:** accepted

## Context
The original looks for the closest text in its database and trusts the score. An invented "Artigo 9999.º do Código do Trabalho" scores 0.95 against the real article 99, because almost every word is the same. The digits that matter hardly count.

## Decision
A citation is a law and an article, or a court, a case number and a date. Those are read out of the text and compared exactly. No model, no score.

## Consequences
The checker only knows what its reader can read, so the reader is most of the code. What it can't read is reported ([ADR 004](004-nothing-that-looks-like-a-citation-is-skipped.md)). The comparison with the similarity method is in [`results/similarity.txt`](../../results/similarity.txt).
