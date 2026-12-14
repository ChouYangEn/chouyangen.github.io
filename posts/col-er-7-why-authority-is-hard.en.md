Web of Science (an international index of papers) releases a batch of institution authority terms every year, and someone has to decide which ones go into the authority table of the university's legacy metrics system, and under which code. A dozen string algorithms were tried school by school on 17 institutions and failed wherever the boundary was blurred; asking an AI directly, the same question run three times gave different answers.

The conclusion of that round's technical report was not about the matcher but about the data model: that one authority table manages three things at once, name to code, code to level, level to relation. This post is about how the diagnosis was derived, what the proposal splits it into, and how far it has since been built. It is a diagnosis and a proposal, so it has no accuracy figure.

Background first. The authority table is the core data of the legacy campus system: one row is one authority-term string paired with an institution code, over 2,000 institutions, maintained by hand for twenty years, read by the downstream finder through a rule language. Terms fall into three classes, in both systems, only in the legacy system, only in Web of Science; the third class is the work, it arrives once a year, and what was not decided last year comes back this year. It was January 2026. Every institution, code and term in this post is made up.

## The problem

A look at what the authority table is now:

| Authority term (string) | Code | What it really is | Hidden rule |
|:--|:--|:--|:--|
| NATL X UNIV | X | the school itself | — |
| NATL X UNIV HOSP | X | the affiliated hospital | counted into the school (subordinate) |
| NATL X UNIV HOSP S BRANCH | X | a branch of the hospital | also counted into the school |
| INST OF Y, NATL X UNIV | X | a department | counted; the same-named department at the neighbouring school is not |

Four rows carry the same code for different reasons: a spelling variant, a subordinate institution counted into its parent, a department. None of those reasons is written in the table; they live in the maintainers' heads. So one table manages three things: name to code, whom this string belongs to; code to level, whether this is a school, a college, a hospital or a branch; level to relation, whether a subordinate counts into its parent, whether an alliance counts, who gets the papers after a merger.

[![Top: the present state, one authority-term row answering name to code, code to level and level to relation at once; bottom: split into a name-variant table and a relation table, listing what can be automated and what always needs people; underneath, the counter-example where the dictionary flattened into a tree became a lossy intermediate table](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)

The practical consequences are three: every year people have to judge how to merge in a way that fits the hidden relation rules; one change in institutional relations touches many rows of the table; the hidden relations lower the relatedness between authority terms, algorithms do worse, and there is no single way to put the question to an AI.

Evidence one is the algorithms: 17 institutions, the same batch of terms, a dozen methods from suffix matching, n-grams, Jaccard and LCS to embedding clustering and LSH, with accuracy recorded per school. The conclusion is that they cannot handle blurred boundaries: one institution's terms contain typos, several kinds of authority, a confused hierarchy, keywords of very different lengths and abbreviations all at once. The per-school accuracy table contains real institution names and is not copied here.

Evidence two is the AI: the same questions, two models, several prompts, three runs each, with right, wrong and uncertain recorded cell by cell. The same question gets different answers across three runs. The cause is not a weak model: Web of Science, the legacy system and the real world cover "institutional level" differently to begin with, the question is too complex, and the model takes a different reasoning path each time. The experiment was later re-run in the repo with the same conclusion.

Both pieces of evidence point to the same place: the thing being compared is not itself well defined. "Does NATL X UNIV HOSP count as X" has no answer at the string level.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| A stronger matcher | Tried school by school on 17 schools, none held up at the boundary; the [ladder](post:col-er-2-ladder) works on school names because both sides of that problem sit on the same "school" level |
| Better prompts, multi-model consensus | Consensus can only hand the questions the two models disagree on to a person; it cannot make them agree |
| Stay fully manual | The status quo; over 2,000 institutions once a year, decisions stay in people's heads and start over when staff change |
| Change the data model so each table answers one question | A large undertaking; the legacy system becomes harder to administer; needs formal data-usage documentation |

I chose the last. The term "data coupling" was a colleague's, pointed out in the same round of discussion, and "algorithms and AI perform badly for one shared reason" was not my finding alone; that the legacy system cannot stop and the authority table must keep being read by the finder is a premise; whether to restructure the whole institution set is the unit's decision. Mine were how the three things are split, the shape of the two tables, the order of automation, and three minimal experiments.

## What I did

### One: split into two tables, name variants and relations

Each row of the name-variant table answers one thing only: which code this string belongs to. The level moves into the code itself: school X, affiliated hospital X-H, branch X-H-S, hierarchical sub-codes. "NATL X UNIV HOSP" maps to X-H rather than X; whether X-H counts into X is not this table's business.

The relation table records relations between nodes: who is whose parent, subordinate or ally, from which year to which year, and why, a branch, a merger, a split, a rename or a regional alliance. Each relation is written as two rows, forward and reverse, so queries need no detour. An alliance is a virtual node, members pointing to it and it to the members.

[![What the relation table looks like: on the left the fields of a node object, parent list, subordinate list, alliance list, name and code; on the right example rows for several relations, branch, merger, split, alliance, rename, with start and end years and reasons](assets/posts/col-er-7-why-authority-is-hard/ink-relation-table.en.svg)](assets/posts/col-er-7-why-authority-is-hard/ink-relation-table.en.svg)

The node shape existed half a year earlier. In July 2025, handling "one code, many authority terms", I wrote it as a Node class: a list of supervisors, a list of affiliates, a list of direct reports, plus name, code and Chinese name, each list holding Nodes too, so the hierarchy can be walked all the way down. The relation table is that class flattened into a table.

[![The Node class diagram from the deck: self has three Node lists, Supervisors, Affiliates and directReports, plus fields such as ac_name, serial_number and ch_name](assets/posts/col-er-7-why-authority-is-hard/deck-node-class.webp)](assets/posts/col-er-7-why-authority-is-hard/deck-node-class.webp)

### Two: what can be automated, what always needs people

The name-variant side is what the earlier posts of this series do, in a fixed order: previous answers, human verdicts, then AI verdicts, then old answers; rules, the authority-term language; the similarity ladder; the AI choosing among candidates; people looking only at what remains. Anything a person has judged "no" is removed no matter which stage later matches it. The order is about cost: previous answers are free, rules cheap, the ladder costs compute, the AI costs money, people cost most. In November of the same year this order became a five-stage pipeline on the platform, each stage switchable, every match recording which stage produced it.

The relation side always needs people. Mergers, splits and renames are facts, and no string computation yields them; a relation is filled in once a year; the program only reads it and never guesses. Who filled it in, in which year, on what announcement, is recorded alongside the relation, otherwise next year it is another person's memory.

### Three: three minimal experiments and two tools

The start-up cost is building the hierarchy of over 2,000 institutions entirely by hand, so the March experiment plan shrank it to three: experiment one, under human supervision, admit only National Taiwan University's Web of Science-only terms first, then a few institutions with messy authority records; experiment two, simulate a merger absent from the legacy system and see whether the relation table holds, then a 1970 split case; experiment three, assess whether the first two can go fully automatic.

Tools came before the experiments: one that roughly cuts the terms under one code into groups, 508 lines; a relation-graph editor that draws links, edits, reverses, undoes and exports CSV, which Excel can read back into the same graph, 1,789 lines. By early March the fine-grained authority tables and relation tables of five institutions were built semi-manually, and experiment one had finished the "why unclassifiable" analysis for National Taiwan University.

The report's pros-and-cons table, cut to four rows; the right column is the proposal, not a measurement:

| Aspect | Now | After the split |
|:--|:--|:--|
| Maintenance | One relation change moves the whole table | Only the relation table changes |
| Algorithms | Levels mixed into strings, blurred boundaries | Compare within one level |
| AI | No single way to ask | The question shrinks to "is this string a variant at this level" |
| Adding terms | Admitting a term means deciding level and relation at once | Admitting is admitting; relations are filled in separately |

## How far it is verified

What has been built since: two tools and five institutions in March. In October and November of the same year the relation table became a platform feature: import an initial table, map old and new column names, validate cycles and years, produce JSON, CSV, a history-event import file and a read-only SVG; in the browser nodes can be dragged, arrows drawn and years edited, capped at 400 nodes and 800 links, with no route that writes back to the database. The rough-cut tool was moved verbatim into another feature. On the school-name side there is a new SQL schema, one institution with many names, each name carrying its source and year, with the old table's shape reproduced as a view, identical cell for cell.

The counter-example is one I built myself. In October and November 2025, to make the desktop tool's tree engine accept the legacy system's rules, I flattened the rule table into a tree table: qualifiers could only be substrings, authority terms could only match whole segments, plus a Levenshtein tolerance; the rule language's word-boundary symbols and wildcards were stripped, and it became a lossy intermediate table. A year later, checked against 20,000 real rows: the tolerance step produced 2,069 extra groups, 93% of them matching institutions with different names, and the stripped rules missed another 291 groups. That line is frozen; the main line moved to a rule core ported verbatim, 19,999 of 20,000 against the original system.

When a representation squashes several things together the information is gone and no engine gets it back; the engine itself was fine, and the same comparison tree is still in use on other lines.

Not verified:

- Whether algorithms and AI perform better after the split. Experiment one finished its first step, two and three were not run, there are no figures; the right column of the table is inference.
- The per-school accuracy table for the 17 schools exists and is not in this post.
- Whether the relation table's fields suffice, for example an institution belonging to two systems at once, was tried on five institutions only.

## Costs and what is not done

- The institution-wide database restructuring was not done. The relation table is still filled by people, read by programs and drawn read-only; five institutions done, over 2,000 not.
- Who issues codes for virtual nodes is undecided.
- Which event fixes the "year" of a merger or split, the announcement, the effective date or adoption by a ranking system, differs between systems and is not unified.
- Hierarchical sub-codes overlap a little with the relation table: the level in a code does not change over time, the relation table does. After a merger the old school's code stays and the relation table gains two rows.
- This is database normalisation; the hard part is the move, because the table is read hard-coded by the downstream finder and the legacy system cannot stop, so first a verbatim copy, then the new thing grows beside it.
- An LLM cannot be the source of facts, only a candidate generator: "these two may be related, check it".

## Next

The matchers the name-variant side needs are the same batch as in the earlier posts. For them to work on the new table and be shared by the platform and the desktop tool, they first had to be pulled out of the desktop tool into a standalone library, the [next post](post:col-er-3-library).
