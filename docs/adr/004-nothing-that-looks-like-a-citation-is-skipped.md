# 004. Nothing that looks like a citation is skipped

**Status:** accepted

## Context
A checker that ignores what it doesn't understand looks most confident exactly where it knows least.

## Decision
The reader goes over the text twice. The first time it takes the citations it fully understands. The second time it looks for anything left that resembles one, such as "the following article", "the settled case law of the Supreme Court" or a law outside the index. Those are reported as "can't be checked", with the reason.

It never guesses which law "the same Code" means, even when a person would know.

## Consequences
Real answers will have more open citations than wrong ones. On the held-out set, this second look still missed one phrase, "O STJ tem entendido de forma uniforme". Later, removing the rules one by one turned up a worse one: after a law outside the index, the reader took the next citation as part of that law's name, so an invented article could hide there. Both are fixed. There will be others.
