# 006. The law is real, the answers are invented

**Status:** accepted

## Context
Citation forms can't be tested on an invented country, because the forms are the hard part. But real answers come from real questions, and those are confidential.

## Decision
The index holds public facts about Portuguese law: names, article numbers, and the court, case number and date of 24 rulings. No legal texts and no names of people. Each law and court has the official page its facts came from.

The answers were written for the tests. They say nothing about what the cited rulings decided. A test reads the repo and fails on any link that isn't to an official legal site or to GitHub, and on any email, phone number or handle.

## Consequences
The results show how the rules behave. They don't show how often a real model invents citations. The test can't recognise a person's name, so that was checked once outside this repo, before publishing.
