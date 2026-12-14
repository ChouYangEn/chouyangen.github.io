Once a full period of 815,111 addresses ran in 15 seconds, the first thing to surface was not where matches were wrong but where there were none: 185,842 addresses unmatched, 22.8%. Classify them, and for 134,066 the reason is that **the dictionary simply does not contain the institution**. That bucket is 72% of the unmatched, and no algorithm, however good, matches what the dictionary does not have.

[The previous episode](post:col-er-9-aca-core) folded five matching flows into one pipeline. This one is about the question that only became visible once the pipeline was fast: the dictionary matters more than the algorithm, and the dictionary is maintained by people. Two tools that "feed the dictionary" are described, followed by a piece of prehistory from January 2026 that did the same job in the opposite direction.

The basis of the numbers first: the classification of the unmatched comes from a full-period run with the rule core on 2026-11-03, classified by the dictionary cleaner's criteria (project document §3); the trial numbers of the two tools are records from 11-10 to 11-17; the prehistory section is a real run of 11-11. I did not re-run any of it here.

## The problem

A row in the first-level authority dictionary is a term plus a qualifier plus an institution code; about 87,000 rows are valid this period, maintained by librarians through the legacy UI. "Edit" in that UI deletes the old row and inserts a new ID, so the dictionary has no versions, only time windows. No screen could answer "which terms have never matched" or "which institution's terms sit under another code", because the old system took 48 minutes per period and wrote only the hits.

[![A full period of 815,111 addresses: 629,269 matched (488,157 single institution, 141,112 several); 185,842 unmatched in four classes: not in dictionary 134,066, generic term 24,166, suspected missing spelling 21,362, blocked by qualifier 6,248](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)

The four classes are defined by the program: **not in dictionary** means no dictionary term of 10 or more characters occurs in the address; **generic term** means a dictionary term occurs but has no power to identify an institution (a department of something, a children's hospital); **suspected missing spelling** means the address segment is longer than the dictionary term, so the dictionary may lack this spelling; **blocked by qualifier** means the segment is exactly a dictionary term but its qualifier does not cover this address. The four classes call for different actions: the first needs new institution terms, the third needs new spellings, the fourth needs looser qualifiers, and for the second nothing should be done at all.

Separately, 150 terms carry a full-width space or a tab at either end and could never match in the old system (episode four of the other series covered this; the rule core lists them as `stripped_terms`). They are the smallest sample of a "broken" dictionary: the problem had existed for years and nobody saw it, because nothing reported it.

## The options compared

**Widen the matching: Levenshtein tolerance.** The desktop tool's tree route did that. The comparison of 10-27 already had the answer: of the extra hits the tolerance produced, 93.3% were differently named institutions, because the dictionary had a misspelt term registered under another institution and the tolerance reconnected it to addresses with the correct spelling. Looser matching amplifies dictionary errors into results, and it does nothing at all for the first class (not in dictionary).

**Ask the librarians to fix the dictionary by hand, with no tooling.** Librarians know institutions; they do not know what is hiding in 180,000 addresses. Without reports such as "never matched" or "under the wrong code", manual fixing reaches only the typos one can see.

**Write tools that feed the dictionary: find the problems, attach one action to every suggestion, have a person confirm, write back insert-only.** The tools apply no fix automatically. Their job is to turn what a 15-second run produces into a list a librarian can read and act on.

## The decision and why

I took the third and built two tools. Their inputs differ; their outputs converge on the same place.

[![Two dictionary-feeding tool chains: the nine-check dictionary health check starts from the dictionary and a full period of addresses; new-institution term generation starts from a list of new institutions and the addresses; both pass through human confirmation, produce retire and add files, and enter the dictionary through insert-only writers](assets/posts/col-er-10-dictionary-gap/ink-feeders.en.svg)](assets/posts/col-er-10-dictionary-gap/ink-feeders.en.svg)

**Tool one: the dictionary health check, nine items.** It takes the current dictionary plus a full period of addresses and lists every problem the dictionary can reveal in nine items: broken terms, terms that have never matched, misspelt variants hanging under another institution, one institution with two codes, qualifier problems, flags on terms, time windows, version drift, and the unmatched report (the four classes above). One full period takes 246 seconds (record of 11-17). It was first built at the end of October as a read-only analysis version and run once on one period; when the platform version was built on 11-02 the judgement module was moved as it was, not a character changed, and the validation re-ran the same period: all nine numbers identical to the analysis version.

Every suggestion carries an **action**: rewrite, move to another institution, retire, add, for reference only. This is deliberate: a list that only says "something is odd here" gets no attention, while a list where every row says "do this" gets acted upon. The third item (suspected wrong institution) can first put a yes/no question to the AI, off by default; a person judges row by row on the review page or uploads a judged table, and the judgements go into the verdict table.

Writing back has exactly one shape: **a correction is retiring the old row plus adding a new one.** Because the dictionary's history is time windows, not versions, updating in place would make re-runs of earlier periods irreconcilable. So there are only two apply files, the retire file (ID, end time) and the add file (13 columns), each going through its own insert-only derived writer. The two steps are not in one transaction, so a probe counts nulls before and after the write to make sure of things like "an empty text column is written as an empty string, not NULL", as the legacy UI does. As of 11-10 the write-back step had been unfrozen but had not yet actually written to the production dictionary.

**Tool two: how to produce terms for a new institution.** The ranking authority pipeline (next episode) turns up dozens of institutions a year that the dictionary lacks, which amounts to a named list for a small piece of the first class. This tool takes three inputs: the list of new institutions (from that pipeline's standard-name output, the new rows on the handover table, or typed by hand), one period's addresses (SELECT only), and the current dictionary and institution master. Each institution is first given a status: truly new; already has terms but under a legacy code (to be moved); suspected renamed; already a standard code. Then distinctive words are used in a LIKE query to pull candidate addresses, and the term is produced by **segmenting only within that institution's candidates**, with a country qualifier (`SAME ($country$)`) added; doubts are listed, a yes/no AI question can be enabled, and the result goes to human confirmation; finally the rule core actually runs the new terms to verify the hits before the add file is written.

Trial on 20 institutions (11-10): their names occur in 11,978 addresses, the 85 terms produced matched 11,738 of them, recall 98.0%; of the 85 terms inspected by eye, 4 were wrong and 3 needed a person; about 46 mismatches (0.4%). The status distribution was 7 truly new, 10 with terms under a legacy code, 2 suspected renamed, 1 already standard, that is, **only 7 of 20 actually needed new terms**, the rest needed a move, which is visible only because status comes first. Two spellings were compared during the trial: switching to `$term$` word-boundary containment would cut the terms from 85 to 36 and raise hits to 11,843, but the dictionary as it stands is mostly segment equality (only 117 terms carry `$`), so the dictionary's convention was followed. Tolerance at 0.95 rescued 12 typos but paired one city university with an institution in another, similar-sounding city, so tolerance goes only into suggestions.

**Prehistory: the same job in the opposite direction.** In January 2026, in the desktop-tool era, I built a "term intake judgement": take the institution authority terms on the Web of Science side against the dictionary's terms, form three set differences, and for the set only WoS has, let 16 algorithms each say whether to take the term in (10 rule-based columns: suffix, N-gram, Jaccard, longest common subsequence, one score formula and their variants; ML types: TF-IDF, TextRank, LDA, embedding clustering, LSH, network similarity), then align them with the human judgements. One of them was a 1,566-line "word network" module, which I replaced with one closed-form formula: the score of a new term against the set of existing terms equals, for every existing term and every estimator, the weighted estimate summed and divided by the number of existing terms. The network version computed exactly that quantity, only by a roundabout route.

On 11-11 it was re-run on the platform with real data: the WoS authority terms of 17 universities against the current dictionary, 1,169 terms that only WoS has, recommendation add 77, for a person 175, do not add 917; the AI was asked only 7 supplementary questions in 1 call, the rest read from the cache of early 2026. All 77 of the "add" terms had been judged "take in" by a person that year and still had not entered the dictionary. But one number matters more: **without the human judgements, the machine can decide fewer than three in ten by itself** (add 41, for a person 848, do not add 280). The lesson of this piece shaped the two tools above: algorithms suggest, human judgement is the main force, and what has been judged goes into the verdict table and is not asked again. The difference from the two new tools is direction: it answers "should this foreign term be taken in", they answer "where are the holes in the dictionary and what should fill them". Finding the holes from the unmatched addresses first and the terms second is a correction of order.

## Consequences

Gains:

- "The dictionary matters more than the algorithm" went from a feeling to a table: 72% of the 22.8% unmatched are not in the dictionary, so loosening the algorithm can only touch the remaining 28%, and amplifies errors while doing so.
- For the first time the librarians have a list with actions and an insert-only path to write back. The 150 broken terms and the 437 terms that never matched became visible to someone for the first time.
- Terms for new institutions are no longer guessed by a person leafing through addresses: 20 institutions, 85 terms, 98% recall, and status first, which saved the work on 13 institutions that needed no new term.

Costs:

- Neither tool has yet actually written to the production dictionary. As of 11-17, the health check's write-back "has not really been written", and new-institution term generation succeeded in 1 of 6 trial runs (connection drops with no retry; one failing institution voids the whole batch).
- For the generic-term class (24,166 rows) the tool does nothing, and should do nothing; but they will appear in the unmatched list every period, and the librarians have to learn to skip them.
- The nine criteria of the health check are written in code. The third, "misspelt variant under the wrong institution", relies on a similarity threshold that I set and that has not been validated.
- Write-back is split into two steps that are not one transaction; a break in between leaves "old row retired, new row not in". A probe can show it; there is no automatic compensation.

## Not yet verified

- The four-class classification of the unmatched was done on one period only; the "10 or more characters" in the criterion is a threshold, and whether the proportions hold on another period has not been measured.
- The 98.0% recall for new-institution terms is a trial on 20 institutions using an offline sample; the runs on the web against the real database dropped their connection several times.
- Of the 16 algorithms in the prehistory tool, the 10 rule-based columns differ in 0 cells from the desktop-tool era output (the suffix column's threshold differs from the original and is noted separately); the ML columns read "not installed" throughout because 5 packages are not installed on the platform. Whether they are useful has no answer this time.
- Whether the hit rate of the next period actually rises after the dictionary is written back has, as of mid-December, no before-and-after comparison on any period. That is the number this episode most needs and does not yet have.

## What a senior engineer would ask

**Why not just widen the matching and skip maintaining a dictionary?**
Because 72% of the unmatched are institutions the dictionary does not have, and loose matching helps them not at all; for the rest, the comparison of 10-27 already measured it: 93% of the tolerance's extra hits pair with a differently named institution. The right place for loose matching is the suggestion bucket, not the hits.

**Why not let a large language model propose authority terms directly?**
AI has a place in both tools, but always as a yes/no question, always off by default, always with a call limit: ask "is this term under the wrong institution", never "please write a term for this institution". A term has to map back to a spelling that actually occurred in real addresses, and has to be run through the rule core to verify its hits; a term a model writes from impression cannot be reconciled with anything. The 1,169 terms in the prehistory section say the same: 7 questions with a cache, 59 calls without, and the machine can settle fewer than three in ten.

**What happens on Linux, or across machines?**
The health check and the term generator are pandas plus the rule core and run on Linux as they are. The bottleneck is the one query that reads a full period of addresses and the LIKE queries that pull candidates, both on the database side; more machines would mean nothing. Real speed would come from storing the period's addresses as a local file instead of pulling them every time.

**With insert-only write-back, doesn't the dictionary grow without bound?**
It does. Retired rows stay with their end time written in; that is the old system's own convention and the price of "re-runs of earlier periods must reconcile". Clearing retired rows is the database side's decision, and the tool does not make it for them.

## Next

Once the holes in the dictionary are filled, the remaining question is process: a pipeline that runs once a year, in nine steps, with files passed back and forth between people and programs. How does it become one that stops only once? [Episode eleven](post:col-er-11-one-stop).
