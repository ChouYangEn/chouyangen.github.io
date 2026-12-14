In January 2026, after a year of matching, I hit a problem that would not come out right whichever way it was done. Every year Web of Science releases a batch of institution authority terms, and someone has to decide which of them should enter the authority table of the university's legacy bibliometric system, and under which code. A dozen string algorithms were tried school by school on 17 institutions and all of them failed wherever the boundary was blurred; asking an AI directly gave different answers on three runs of the same question.

The usual reaction is a stronger matcher, or a better prompt. The conclusion I wrote in the technical report of 27 January was something else: the bottleneck was not the matcher but the data model — that one authority table was doing three jobs at once: name to code, code to level, level to relation. An algorithm sees only strings, and there is no single way to phrase three questions to an AI. What I proposed was to split it into two tables, and then to be clear about which parts can be automated and which will always need people.

This post is how that diagnosis and proposal were derived, how far it was taken afterwards, and what was not done. It has no accuracy figure, because it is not an algorithm; it is a diagnosis. Every institution, code and term in the text is made up.

## The problem

The task first. Authority terms fall into three classes: present on both sides, present only in the legacy system, present only in Web of Science. The third class is the work: a newly released term — should it be adopted, and under which code. The batch arrives once a year, and whatever was left undecided last year comes back this year; a separate line handles terms extracted from address strings, which first have to be checked on Web of Science for an oversized hit count, and the two lines are cleaned separately.

Look at what the current authority table is like, with made-up names:

| Authority term (string) | Code | What it really is | Implicit rule |
|:--|:--|:--|:--|
| NATL X UNIV | X | the school itself | — |
| NATL X UNIV HOSP | X | the affiliated hospital | counted into the school (subordinate) |
| NATL X UNIV HOSP S BRANCH | X | a branch of the hospital | also counted in |
| INST OF Y, NATL X UNIV | X | a department | counted in; the same-named department at the neighbouring school is not |

All four rows carry the same code, but the reason behind each row is different: one is a spelling variant, one is a subordinate institution "counted into the parent", one is a department. None of those reasons is written in the table; they are in the heads of the people who maintain it. For the same school, some subordinates are counted and some are not, depending on that year's decision.

That is "one table doing three jobs":

1. **Name → code**: whom this string belongs to.
2. **Code → level**: whether this is the school, a college, the hospital or a branch.
3. **Level → relation**: whether a subordinate counts towards its parent, whether an alliance counts, whose a merged school is.

[![Top: the current state, one authority-term row answering name-to-code, code-to-level and level-to-relation at once; bottom: split into a name-variant table and a relation table, listing what can be automated and what always needs people; underneath, the counter-example where flattening the dictionary into a tree produced a lossy intermediate table](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)

In practice this causes three things; the report of 27 January put it roughly like this: every year a person has to work out "how to merge so as to satisfy the implicit relation rules", which is hard to automate; when an institution's relations change, many rows of the whole table have to change; and the implicit relations weaken the association between the terms themselves, so algorithms do worse, and there will be no single way of asking that lets an AI handle every institution.

**Evidence one: algorithms.** Take 17 institutions and run a dozen methods on the same batch of terms (suffix match, n-gram, Jaccard, LCS, fuzz, embedding, TF-IDF, TextRank, LDA, embedding clustering, LSH), recording accuracy and remarks school by school. The conclusion was that they "cannot effectively handle problems with blurred boundaries" — the terms of one institution contain typos, several institutional authorities, a tangled hierarchy, keywords of very different lengths and abbreviations all at once. I have not copied the per-school accuracies here, because that table contains real institution names and would have to be redrawn anonymised.

**Evidence two: AI.** The same questions with two models (gpt-5.1, gemini-2.5-pro), several different prompts, three runs each, recording right, wrong or unsure cell by cell. The same question gives different answers on three runs. The cause is not model quality: Web of Science, the legacy system and the real world simply cover "institutional level" differently, the question is too complex, the model takes a different reasoning path each time, and the answer is not reproducible. The experiment was rerun in the repo on 4 February with the same conclusion.

Both pieces of evidence point to the same place: not that the matching is not good enough, but that **the thing to be matched is not itself well defined**. "Does NATL X UNIV HOSP count as X" has no answer at the string level.

## Options compared

**A stronger matcher.** The 17-school table is already the answer: not one of a dozen methods holds up at the boundary. The [ladder](post:col-er-2-ladder) of the second post works on one-to-one school names because both sides of that problem are at the "school" level; here the levels on the two sides do not line up.

**Better prompts, multi-model consensus.** Consensus can only hand the questions on which two models disagree to a person; it cannot make them agree. The root of the irreproducibility is in the question, not in the asking.

**Stay fully manual.** This is the status quo: every year someone reads the new terms one by one. Feasible, but over 2,000 institutions, once a year, and the decisions stay in people's heads — change the person next year and it starts over.

**Change the data model.** Make each table responsible for one thing. I wrote the cost plainly in the report: a big job; managing the legacy system becomes more complex; a formal data-usage guide is needed. This is what was chosen.

## The decision and the reasons

### Split into two tables: name variants and relations

Each row of the **name-variant table** answers one thing only: which code this string belongs to. The level goes into the code itself — school X, affiliated hospital X-H, branch X-H-S, hierarchical sub-codes. So "NATL X UNIV HOSP" maps to X-H, not X; whether X-H counts towards X is not this table's business.

The **relation table** records relations between nodes: who is whose parent, child or affiliate, from which year to which, and why (branch, merger, split, rename, regional alliance). Each relation is written as two rows, forward and reverse, so lookups need no detour. An alliance uses a virtual node: members point to it, it points to the members.

[![What the relation table looks like: on the left the node object's fields, parent list, child list, affiliate list, name and code; on the right sample rows for several relation kinds, branch, merger, split, alliance, rename, with start and end years and reasons](assets/posts/col-er-7-why-authority-is-hard/ink-relation-table.en.svg)](assets/posts/col-er-7-why-authority-is-hard/ink-relation-table.en.svg)

The node shape did not appear in January. At the end of July 2025, dealing with "one code against many authority terms", I had already written it as a Node class: a list of superiors, a list of affiliates, a list of direct reports, plus name, code and local-language name, and each list holds Nodes too, so the hierarchy can be walked to the end. It entered the repo in August, and the December deck drew it as a class diagram. The January relation table is that class flattened into rows.

[![The Node class diagram from the December 2025 deck: self has three Node lists, Supervisors, Affiliates and directReports, plus fields such as ac_name, serial_number and ch_name](assets/posts/col-er-7-why-authority-is-hard/deck-node-class.webp)](assets/posts/col-er-7-why-authority-is-hard/deck-node-class.webp)

### After the split: what can be automated

The name-variant side is what the earlier posts of this series did, and it has a fixed order:

1. Previous answers (judged by people → judged by AI → old answers)
2. Rules (the authority-term language)
3. The similarity ladder
4. AI choosing among candidates
5. People, who see only what remains

Anything a person has judged "no" is removed afterwards whichever stage produces it. The point of the order is cost: previous answers are free, rules are cheap, the ladder costs compute, AI costs money, people cost most, and each stage sees only what the previous one left. In November 2026 this order became a five-stage pipeline on the platform, each stage switchable, and every match carries the reason of which stage and which step produced it.

### What always needs people

The relation side. Mergers, splits and renames are facts, not things a string can compute; a relation needs filling in once a year; the program reads it and never guesses it. The moment a person fills it in is the source of the data — who, in which year, on the basis of which announcement — and that has to be recorded with the relation, or next year it is someone else's memory again. The cost is the start: the hierarchy of over 2,000 institutions has to be built entirely by hand. So the experiment plan of 3 March shrank it to three minimal experiments —

- **Experiment one**: under human-supervised, limited data, adopt only the Web-of-Science-only terms of National Taiwan University first; then pick a few institutions whose authorities are messy.
- **Experiment two**: relation adoption. Simulate "the legacy system does not know about a particular merger" and see whether the relation table catches it; then do it once more with a 1970 split case.
- **Experiment three**: assess whether one and two can reach full automation, and confirm the fallback.

Tools came before the experiments, because building school by school by hand was too slow: an automatic coarse splitter (pre-grouping the authority terms under one code, 508 lines) and a relation-graph editor (draw links, edit, reverse, undo, export CSV, with Excel readable back into the same graph, 1,789 lines). By 3 March the fine-grained authority tables and relation tables of five institutions had been built semi-manually, experiment one had completed the "analysis of why classification fails" for National Taiwan University, and the rest were queued.

### One pros-and-cons table

The report has a six-row comparison (status quo versus after the split); I have shrunk each row to a sentence:

| Aspect | Status quo | After the split |
|:--|:--|:--|
| Maintenance cost | a relation changes, the whole table moves | only the relation table changes |
| Algorithms | levels mixed into strings, blurred boundaries | compare within one level, clear boundaries |
| AI | no single way of asking | the question shrinks to "is this string a variant at this level" |
| Database | one wide table | two tables; the lookup has to change |
| Cost of adding | adopting a term means deciding level and relation at once | adopting is adopting; relations are filled separately |
| Future research | no relation data to use | the relation table is itself data |

The "after the split" column is a proposal, not a measurement.

### Counter-example: what flattening three things into one table throws away

From October to November 2025, to let the desktop tool's tree engine digest the legacy system's authority rules, I flattened the rule table into a tree table: qualifiers could only be substrings, authority terms could only be segment-equal, plus a Levenshtein tolerance. The word-boundary symbols and wildcards of the rule language were stripped in the flattening — it became a **lossy intermediate table**.

Compared on 20,000 real rows a year later: the tolerance stage over-matched 2,069 groups, 93% of them differently named institutions (94% on the full set); the stripped rules missed another 291. On 2 November 2026 that line was frozen, with its unfreezing conditions written down, and the main line moved to the rule core ported verbatim.

This is the same matter as the diagnosis above: once a representation squeezes several things together, the information is gone, and no engine afterwards gets it back. The engine itself was fine — the same general comparison tree is still in use on other lines.

The term "data coupling" was pointed out by a colleague in the discussions of that period; the three-way split is mine, but "algorithms and AI perform badly for one shared reason" was not my discovery alone.

## Consequences

The report has no accuracy figure; it is a diagnosis and a proposal. The consequences that can be stated are how far it was taken afterwards:

- **March 2026**: two tools (coarse splitter 508 lines, editor 1,789 lines), five institutions built semi-manually; the first step of experiment one done, two and three not started.
- **October to November 2026, on the platform**: the relation table became a feature — import an initial table, map old to new column names, validate cycles and years, produce JSON / CSV / a history-event import file and a read-only SVG; nodes can be dragged, arrows drawn and years edited in the browser, up to 400 nodes / 800 links, **with no route that writes back to the database**. The coarse splitter was ported verbatim as another feature. On the school-name side there is a new SQL schema (one institution, many names, each name carrying source and year; the old table's shape reproduced by a view, identical cell for cell) and a design draft for an "entity–name-variant" model (a draft, not yet adopted).
- **The database overhaul of the hierarchy for all institutions was not done.** The relation table is still filled by people, read by programs, drawn read-only.

What it cost:

- The relation table's start rests entirely on people. Five institutions done, over 2,000 not.
- Who issues codes for virtual nodes (alliances) is undecided.
- Which event's year counts for a merger or split (announcement, effect, adoption by a ranking system) differs between ranking systems and is not unified.

## Not yet verified

- **Whether algorithms and AI perform better after the split** — experiments one, two and three were not completed, so there is no figure. The right-hand column of the pros-and-cons table is inference.
- The per-school accuracy table of the 17 institutions exists but is not in this post.
- Whether the relation table's columns suffice (for instance an institution belonging to two systems at once) was tried only on five institutions.

## What a senior engineer would ask

**Isn't this just database normalisation?**
Yes. The difficulty is not the answer but the move: that table was maintained by hand for twenty years, the downstream lookup reads it through the rule language with the reading hard-coded; after the split the lookup has to change, and the legacy system cannot stop. That is why a verbatim port had to come first (the rule core agrees at 19,999/20,000) before growing the new thing beside it.

**Why not let an LLM generate the relation table?**
The 27 January experiment asked directly, and it was not reproducible. Relations are facts, and facts need sources; a model can be a candidate generator ("these two may be related, check it") but not a source of facts.

**Is this a knowledge graph?**
The smallest kind: nodes, directed edges, start and end years, reasons. I did not use a graph database; two tables and one read-only picture are enough; the 400-node cap is a limit of drawing in the browser, not of the data.

**Don't the hierarchical sub-codes duplicate the relation table?**
A little. The level in the code says "which level this name belongs to" and does not change over time; the relation table says "what relation holds between two nodes, from which year to which" and does change. After a merger the old school's code stays, and the relation table gains two rows.

**If relations always need people, what is the point of automating?**
Shrinking what a person has to look at from "how to merge the whole table" to "the year and reason of this one relation". The former restarts every year; the latter is filled in once.

## Next

After the split, the matchers the name-variant side needs are the same ones the earlier posts of this series used; to make them usable on the new tables, and shareable between the platform and the desktop tool, they first had to be pulled out of the desktop tool into a standalone library — that is the [third post](post:col-er-3-library). The last post of the series, the [eighth](post:col-er-8-what-i-later-learned), sets the methods of these eight posts against the textbooks.
