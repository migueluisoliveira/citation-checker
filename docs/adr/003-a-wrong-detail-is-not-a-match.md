# 003. A wrong detail is not a match

**Status:** accepted

## Context
Models often get a citation almost right: a real case number with another court, or another date. Someone who looks it up finds a real ruling and stops looking.

## Decision
If the case number is known and the court or the date is different, the ruling "doesn't exist" as written. The output shows the real court and date.

## Consequences
A typing mistake by an honest writer gets the same verdict. That's fine, because the citation has to be corrected either way.
