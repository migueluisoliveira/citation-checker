# 007. A ruling outside the index stays open

**Status:** accepted

## Context
A code has a last article. Rulings don't have a last one, and the public database doesn't hold all of them.

## Decision
A ruling that isn't in the index "can't be checked". It only "doesn't exist" when it's impossible (31 February, or a case newer than its ruling) or when its details contradict the index.

## Consequences
A well-made invented ruling isn't caught as invented. It still doesn't pass, because the model wasn't given it. The output leaves it to a person to look it up.
