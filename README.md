# citation-checker

Finds every law and ruling an AI answer cites and checks each one against the sources the model was given. Portuguese law, plain code, no model.

An invented citation looks exactly like a real one. "Artigo 9999.º do Código do Trabalho" has the right form, the right law and a wrong number. The usual check asks how similar it is to a real one, and the answer is: very.

It started in LEXpert, a legal research app I built to learn. This is a rewrite of one part of it, as a small CLI with no runtime dependencies. **The law here is real. The answers are invented**, and they say nothing about what the cited rulings decided.

## One answer

The model was given two articles and two rulings ([`sources.json`](examples/sources.json)) and wrote this ([`answer.txt`](examples/answer.txt)):

```text
O despedimento por facto imputável ao trabalhador exige justa causa (artigo 351.º do Código do Trabalho).
O procedimento começa com a nota de culpa, nos termos do artigo 353.º, n.º 1, do CT.
A decisão segue os artigos 357.º e 357.º-B do CT, bem como o disposto no artigo seguinte.

Ver o Acórdão do STJ de 17/12/2026, proc. 4821/22.5T8LSB.L1.S1, e o Acórdão da Relação
do Porto de 17/12/2026, proc. 3880/22.5T8CSC.L1.S1.
```

```
$ citation-checker check examples/answer.txt --sources examples/sources.json --index examples/index.json
line 1  in the sources      CT 351
line 2  not in the sources  CT 353                    it exists, but the model wasn't given it
line 3  in the sources      CT 357
line 3  doesn't exist       CT 357-B                  the CT has no lettered article after 357
line 3  can't be checked    "artigo seguinte"         an article without a number
line 5  in the sources      STJ 4821/22.5T8LSB.L1.S1
line 5  doesn't exist       TRP 3880/22.5T8CSC.L1.S1  not as written: that case is STJ, 17/12/2026

7 citations: 3 in the sources, 1 not in the sources, 2 doesn't exist, 1 can't be checked
```

| Verdict | Meaning |
|---|---|
| in the sources | The model was given this article or ruling |
| not in the sources | It exists, but the model wasn't given it, so it came from memory |
| doesn't exist | Impossible, missing from a list known to be complete, or real with a wrong court or date |
| can't be checked | Unknown law, unclear reference, or a ruling the index doesn't have |

Only the first one is a pass.

**What a pass doesn't mean:** the source may not support the sentence. A right citation under a wrong claim passes. Checking that needs a model and its own labelled set. It's in development, not in this repo.

## Why not similarity

The original turned each citation into numbers with an embedding model, looked for the closest text and trusted the score: over 0.85 is found, over 0.70 is partly found. This is that method on the 79 labelled citations in this repo:

```
$ node compare/similarity.ts
79 citations, 5159 lines in the index

Does it exist? (closest line in the index): 62, of which 46 should pass
  given     36  0.962 to 1.000, median 1.000
  real      10  0.808 to 1.000, median 1.000
  invented  16  0.714 to 0.997, median 0.976
  limit 0.70: 16 wrongly passed, 0 wrongly failed
  limit 0.85: 15 wrongly passed, 1 wrongly failed
  best limit found afterwards, 0.9973: 0 wrongly passed, 6 wrongly failed

Was the model given it? (closest of its sources): 79, of which 36 should pass
  given     36  0.962 to 1.000, median 1.000
  real      10  0.593 to 0.975, median 0.930
  invented  16  0.597 to 0.992, median 0.920
  unclear   17  0.556 to 0.891, median 0.688
  limit 0.70: 30 wrongly passed, 0 wrongly failed
  limit 0.85: 21 wrongly passed, 0 wrongly failed
  best limit found afterwards, 0.9924: 0 wrongly passed, 3 wrongly failed
```

The invented ones score a median of 0.976 against the index. An article 9999 gets 0.949, because article 99 is almost the same text. With the original limit of 0.85, 15 of the 16 pass as existing.

The best limits come close to 1, which means "only accept the same text". That's a comparison of references with extra steps ([ADR 001](docs/adr/001-compare-references-not-meaning.md)).

The comparison gives similarity a good hand: this tool's reader first writes each citation out in the same words as the index, and the best limits are picked on the same data they're scored on. It differs from the original in one way: the original searched full legal texts, and this index only has reference lines, such as "Artigo 351.º do Código do Trabalho".

## Results

The set has 40 answers. Every citation in them was labelled before the checker ran on it. The last 10 were written after the rules were frozen, and scored once.

| | Citations | Not given, but passed or never noticed | Given, but didn't pass | Called made up, but wasn't |
|---|---|---|---|---|
| First 30 answers | 53 | 0 | 0 | 0 |
| **Held-out 10, first and only blind run** | 26 | **1** | **4** | 0 |
| Held-out 10, after fixing what it found | 26 | 0 | 0 | 0 |

The middle row is the one to go by. The full output is in [`results/held-out-first-run.txt`](results/held-out-first-run.txt). That run also skipped a wrong date without saying so. The last row only shows that the fixes work: the set isn't blind any more.

The answers and the checker have the same author, and the answers are invented. So this shows how the rules behave, not how often a real model invents citations.

## How it works

```mermaid
flowchart LR
    A[Answer] --> R[Strict reader<br/>articles and rulings]
    A --> L[Loose reader<br/>anything else that<br/>looks like one]
    R --> J{Compare}
    S[Sources the<br/>model was given] --> J
    I[Index: laws, articles,<br/>rulings] --> J
    J --> V[Verdict and<br/>reason]
    L -->|can't be checked| V
```

| Rule | Why |
|---|---|
| Missing only means "doesn't exist" where the list is complete | "Not in my index" isn't proof ([ADR 002](docs/adr/002-missing-is-only-proof-where-the-list-is-complete.md)) |
| A right case number with a wrong court or date doesn't exist as written | It's the mistake that survives a quick look ([ADR 003](docs/adr/003-a-wrong-detail-is-not-a-match.md)) |
| Whatever looks like a citation is reported, even if it can't be read | Skipping it would look like approval ([ADR 004](docs/adr/004-nothing-that-looks-like-a-citation-is-skipped.md)) |
| "The same Code" is never guessed | A wrong guess would be a wrong verdict |
| An answer without citations isn't a pass | There was nothing to check ([ADR 005](docs/adr/005-no-citations-is-not-a-pass.md)) |
| An unknown ruling stays open | No list of rulings is complete ([ADR 007](docs/adr/007-a-ruling-outside-the-index-stays-open.md)) |

It reads single articles, lists, ranges, inserted articles (1682.º-A), paragraphs, short and full names, and rulings with or without a date, in the forms Portuguese lawyers use.

## The index

Five complete codes (Labour, Civil, Criminal, Civil Procedure, Criminal Procedure) and 24 rulings from three courts, collected from [pgdlisboa.pt](https://www.pgdlisboa.pt) and [dgsi.pt](http://www.dgsi.pt) on 22 December 2026. It holds names, article numbers, courts, case numbers and dates. No legal texts and no names of people ([ADR 006](docs/adr/006-the-law-is-real-the-answers-are-invented.md)).

## Limits

- **A right citation under a wrong claim passes**, as said above.
- Paragraphs aren't checked. The output says so where it matters.
- It doesn't know if an article is still in force, or what it said on a given date. An article that was repealed but kept its number counts as existing.
- The index is as old as its date. A law changed after that needs an update by hand.
- A well-made invented ruling ends as "can't be checked", not as invented.
- Quotes aren't compared with the text of the law.
- Portuguese only, and only the citation forms I thought of.

## Use

```bash
npm install
node src/cli.ts check examples/answer.txt   --sources examples/sources.json --index examples/index.json
node src/cli.ts score examples/cases.json   --index examples/index.json
node compare/similarity.ts --measure        # needs Ollama with nomic-embed-text, about 2 minutes
```

A source is a law and an article (`"CT 351"`), or a court, a case number and a date (`"STJ 2069/22.8T8BRG.S1 2026-12-17"`). `--json` prints every verdict with its place in the text.

| Exit | Meaning |
|---|---|
| 0 | There were citations, and all of them were in the sources |
| 1 | Wrong use, or a broken file |
| 2 | Anything else, including an answer without citations |

Node ≥ 22.18 runs the TypeScript directly, so there's no build step.

## Tests

```
npm test   # 95 tests
```

- **Most tests are named after a mistake**, for example *"1682-A read as 1682"* or *"a case newer than its ruling"*.
- **The labelled sets** have to stay without mistakes.
- **The README is tested.** Every command output on this page is compared with what the command prints.
- **One test reads the whole repo** and fails on any link that isn't to an official legal site or GitHub, and on any email, phone number or handle.

To check that the tests guard real behaviour, I removed or changed 82 rules and checks one at a time. In the first round, 36 of 83 changes went unnoticed, most of them in the scoring code, the file checks and the rarer citation forms. They have tests now. Writing those tests turned up a bug that none of the 40 answers had: after a law outside the index, the next citation was taken as part of that law's name, so an invented article could hide there.

## Non-goals

Correcting the answer, fetching laws from the web, and legal advice.

## How this was built

I built the original, and this repo is a clean-room rewrite of one part of it: no code, prompts, texts or data were copied. I used Claude Code as a pair programmer. Before writing it, I measured the original's method: four invented citations scored between 0.74 and 0.82, and two real ones 0.77 and 0.78. All six came out as "partly found".

## License

MIT
