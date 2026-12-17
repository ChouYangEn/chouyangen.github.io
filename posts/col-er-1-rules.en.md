One university can be written dozens of ways across different databases.

"Natl Taiwan Univ", "National Taiwan University, Dept. of Physics", "NTU, Taipei": a person sees at a glance that these are the same place. A program sees three different strings.

That was my job while I was a research assistant at National Taiwan University: teaching programs to decide whether two institution names are the same one.

The work is called authority control, which means mapping every spelling of a name to one code on a standard list. The yearly reports have to credit each paper to the right institution, so every spelling has to land somewhere.

I worked on this for more than a year and wrote eleven posts about it. I also know nobody is going to read eleven posts to get to know me. So this one tells the whole thing from start to finish: what the trouble was, what I tried first, why I changed direction, how I knew I had not got it wrong, and where it stands now.

Reading this one is enough; if you want the detail of any part, there is a list at the bottom.

Three things before I start. First, the institution names here are invented or generic examples; the real lists and rules are the unit's working assets.

Second, I wrote most of the 2025 code myself, line by line; from 2026 on much of the code was implemented with AI coding agents, with the architecture, trade-offs and acceptance mine.

Third, I never had an answer key to compute accuracy against, so I will not tell you how accurate it is. I will tell you how I checked that it had not gone wrong. There is a whole chapter on that.

[![Story map: nine stops joined into one road. One, the problem: one university, dozens of spellings. Two, a model tried and then stopped. Three, rules a person can read. Four, too many pairs, so buckets first. Five, let the co-authors vouch. Six, the ladder: the program, an LLM and people each take a part. Seven, the wall: questions strings cannot answer. Eight, how do I know it is right. Nine, one pipeline, and back to feeding the dictionary](assets/posts/col-er-1-rules/story-map.en.svg)](assets/posts/col-er-1-rules/story-map.en.svg)

*A map of the whole road. The numbers are the chapters below.*

## 1. The problem: why one university never finishes matching

Let me start with why this is troublesome, because every later decision was forced by it.

Institution names are typed by people. Some write the full name, some abbreviate, some put the department first, some drop the country or add a comma, and some misspell. One release of publication data has hundreds of thousands of such addresses, and each one has to map to a standard code.

Before me, people did it: open the sheet, read row by row, decide row by row. Volume was one problem. The other was that there was no consistent standard; why this row was accepted and that one was not stayed in the head of whoever decided.

The first two jobs I was given were concrete. One was "should this be included": an external bibliographic database shows a spelling that is not on the in-house list, and someone has to decide whether it comes in and under which institution.

The other was "who belongs together": in patent data one company appears with every variation of case, punctuation and suffix, and they have to be grouped.

The two jobs had one thing in common, and it shaped every design after it: **a person reviews the result at the end.** So the machine cannot hand over just a score. The reviewer has to see why, or else they simply decide again themselves and the machine has helped nobody.

The first thing I tried did not take care of that.

## 2. I tried a model first, then stopped it

The first thing I tried was training a model: there were plenty of existing names, so let a model learn from them.

I took the existing spellings of one institution as teaching material and trained an LSTM (a neural network built for reading sequences of text) to sort each term into a "kind of institution", then tested it on outside spellings it had not seen.

The result was consistent, and it was bad. I tried one thousand rounds, five thousand, fifteen thousand, and two learning rates, and it looked the same every time: it knew the teaching material by heart and guessed on anything new.

Most test answers fell into "cannot classify", and the model's own confidence was between 0.14 and 0.27.

[![Two training curves, five thousand rounds on the left and fifteen thousand on the right. The blue line is the error on the teaching material and stays at zero; the green line is the error on unseen data, drifting upwards with sudden spikes. The model memorised the material without learning to judge](assets/posts/col-er-1-rules/deck-lstm-loss.webp)](assets/posts/col-er-1-rules/deck-lstm-loss.webp)

Few samples and very uneven classes were part of the cause. But the slides I wrote that week listed eight conclusions, and one of them went deeper than "not enough data": **the question itself was wrong.**

I had the model learn "what kind of institution is this term" when what I needed to answer was "are these two spellings the same one". As an analogy, I taught it to tell universities from hospitals and then asked whether two business cards belong to the same person. With the wrong question, more data does not help.

Another conclusion was about order: build string similarity and a score people can read first, and talk about models later.

There was also a premise in those days: my supervisor did not agree to using AI techniques (someone had proposed a model before, and my experiment was not adopted either), so this kind of problem was to be solved with algorithms.

People with a background in natural language processing would probably say this was never an algorithm problem, and I came to think so too. But I had to find a way within that premise, and the whole toolkit that followed was forced out by it.

Five days later I changed direction: rules written in a configuration file, and a score computed in a way a person can follow.

## 3. The turn: every decision has to carry its reason

With the model stopped, I went back to the condition that had been there all along: a person reviews at the end. So I worked backwards. What does the reviewer need to see?

Three things: which rule decided this row, which part of the two names lined up, and how alike they are. So I ordered the flow as "rules decide first, then similarity, then a person looks".

[![The inclusion flow: the in-house list and the outside spellings are split three ways and screened by paper count; a hit on a forced include or exclude term decides at once and is labelled with the rule; the rest is scored by three similarity measures and included only above a threshold; everything is exported as a coloured Excel file showing the rule path and the matched span, for a person to review](assets/posts/col-er-1-rules/pipeline.en.svg)](assets/posts/col-er-1-rules/pipeline.en.svg)

The rules part is simple: some terms always mean include, some always mean exclude. Where do those terms come from? From the previous year's human decisions. A hit decides the row at once, labelled with which rule it was.

Only the rest gets a similarity score. I mainly used two measures. One is the longest common subsequence, which in plain words is the longest run of the two names that lines up in order; the other is Jaccard, which ignores order and looks at how much of the words the two sides share.

A row is included only above a threshold, and then everything is exported to a coloured Excel file: the matched span coloured letter by letter, and every row stating the path it took. The reviewer opens it and sees the reason, without deciding all over again.

One small thing needed handling here. Names differ a lot in length. "Ten letters matched" is nearly everything for a short name and a small piece of a long one, so what you divide the score by changes the answer. I compared four ways of dividing, plotted how sensitive each was to long and short names, and then picked the defaults.

Each rule also states in which sense it means "same": exactly equal, contained, alike in order, alike regardless of order. The reviewer reads that first and the score second.

There is a loop inside this design that later became the backbone of the whole thing: **what people decided becomes a rule, and next year the program uses it first.** Every program I wrote afterwards repeats this loop in a different form.

It had holes, and I will say so. The thresholds are values I tuned by looking at the data, not derived from an answer key. The exclusion check has a gap; I know the right fix and did not finish it.

A third measure, vector similarity, I switched off about a month later, and I left no note saying why, so I will not make up a reason now.

Rules can account for "why was this row decided this way". The second job brought a different kind of problem: volume.

## 4. Too many: over ten billion pairs, so buckets first

The numbers for the patent job: nearly seventy thousand new names from two years, to be merged into more than one hundred and seventy thousand existing ones. Comparing every pair is 12.2 billion comparisons. One machine cannot finish that.

So the question changed from "how to compare" to "how to compare less". I thought about how people use a dictionary: nobody reads from page one to the end; you look at the first letters and go to that section.

A program can do the same. First I made the spellings uniform, things like company suffixes and `&` versus `and`, so that "Example Tech Co., Ltd." and "EXAMPLE TECH CO LTD" are already the same at this step.

Then the first letter of every word in a name becomes a "bucket"; a name goes into several buckets and is compared only with names in the same bucket. Using the first letter of every word, not just the first word, is what catches reversed word order: the order changes, the initials do not.

One more difficulty: A resembles B, B resembles C, so the three belong together, but a threshold cannot see a friend of a friend.

I used a data structure called union-find, which exists to remember who is in the same gang; once two names are judged alike they are merged, and groups form by themselves.

Two years of patent data finished within a day. The slides at the time gave a theoretical speed-up of 280 times; what was measured was 28.

I had a guess about the missing factor of ten (a few very large buckets held everyone up) and did not chase it, because more work was queued behind. I did not measure it, so I will not claim it.

Two decisions in this version turned out to matter later.

The first: the output has two columns. One is the grouping the program will vouch for, merging only what is certainly the same; the other is a suggestion for people, merging what looks alike one level further. People edit only the suggestion column.

In the end a little over nine thousand rows needed a person, and the person changed 87. These two columns grew into the three outcomes every later tool has: matched, suggested, unmatched.

The second was something we decided not to do. A colleague brought a set of examples: one school written as "the school", "the school plus a campus", "the campus plus a foundation", "the school plus a foundation". Are they the same?

As strings they look like a tree, one inside the other; in reality, whether that foundation belongs to the campus or to the school is something the string cannot say. We agreed not to force a merge and to leave it to a person when it is really needed.

Eight months later this question became the hardest wall in the whole story.

Bucketing has something it cannot save: a name misspelled in its very first letter never reaches the right bucket.

At this point I could answer "do these two strings look alike", at any volume. The next problem asked something else: is this the same person.

## 5. A similar name is not the same person: let the co-authors vouch

The publication data had a set of authors from our own university whose affiliation stopped at the university, with the department blank: more than three thousand rows. The reports count by department, so the blanks had to be filled.

There was little to go on: the author's name, sometimes a researcher ID, the other authors of the same paper, and very rarely an email.

I first did it the usual way: compare the name on each blank row against every author row with a known department. It ran for eleven hours. And even where it matched, a similar name does not mean the same person; too many people share a name.

So I asked a different question: **who can vouch for this person?**

Two people with similar names may be one person or just share a surname. But if the names are similar and the two papers also share collaborators, it is a very different matter. The same group publishing together is much stronger evidence than a name.

I wrote this idea down as several kinds of "testimony", strict to loose: the corresponding author plus overlapping co-authors; the same researcher ID with a compatible name; the same email with a compatible name (added later for single-author papers, which have no collaborators to vouch).

Each kind of testimony has the same three steps: pick out who might be the same person (candidates), decide which department to copy (bind), then confirm with a condition (verify). With a fixed shape, a new testimony is quick to add; the email one took a day.

Speed was solved the same way. It had been row against row on names; now the authors of one paper form a group, and what is compared is how much two groups overlap. There are far fewer groups, and the overlap is itself the evidence I wanted.

Eleven hours became about half an hour. The two runs did not use quite the same input, so I only say it went from "a day" to "half an hour" in scale, not how many times faster.

One practice from here I later carried elsewhere: **the strict testimony runs first, whoever is identified is crossed off the list, and only the rest gets the looser testimony; if this year's data cannot identify someone, look one year further back.** People change units, and recent testimony is more trustworthy than testimony from five years ago.

While verifying I caught a mistake of my own. In some papers the author I was looking for had no department in that paper either, and the early version would fill that blank back in as the answer. The fix was one more condition: in the paper that vouches, the author must have a department himself.

How much came back? It depends on how many years there are to look back through. For the lists of recent years, roughly four to six in ten; for the earliest year, which can only be compared with itself, under one in ten.

What could not be filled I did not hand straight to a person; I sorted it first: single-author papers, authors wrongly credited to our university, people who appeared only once in several years, people attached to two institutions at once.

Some can be solved by changing the program, some need the upstream data fixed, some are a matter of policy, and some have no solution. Sorting tells people which ones are worth their time.

To be honest about it: nobody checked row by row whether the departments this version filled in were right.

"Strict first, cross off what is identified, weaker evidence for the rest": a month later I carried this over to school names, and it grew into a ladder.

## 6. The ladder: match the certain, ask an LLM about the fuzzy, give people only the doubtful

This problem was the school names on four world university rankings. The spellings on the lists change every year, and each has to be matched back to a standard list of institutions, one to one: a name on a ranking corresponds to exactly one school on the list.

One similarity threshold does not work. Set it high and many true matches are missed; set it low and many false ones get through.

So instead of one threshold I used a row of them. That is the ladder: twenty stages, strict to loose.

The first two accept only names that are identical after cleaning, and take them directly. The other eighteen are fuzzy matching, with the threshold lowered stage by stage.

The key is that whatever is matched in a stage is removed from both tables, and the next stage compares only what is left. With the certain ones gone, the looser thresholds face fewer candidates, and the chance of a wrong match falls with them.

[![The twenty-stage ladder: ranking names and the standard list first go through two stages where names identical after cleaning are accepted without asking AI; the next eighteen stages are fuzzy matching, with candidates sent to an LLM and accepted only on a yes; matches are removed from both tables and the next stage compares only what is left; finally the result is reconciled with last year's human answers and the doubtful ones go to a person](assets/posts/col-er-2-ladder/ladder.en.svg)](assets/posts/col-er-2-ladder/ladder.en.svg)

The ladder lived in a desktop matching tool I wrote myself, and it did not arrive in one go. The flow chart changed three times in two weeks; the first version was just "exact match, then fuzzy match, the rest to a person", and the person's share was the largest.

This is also where the LLM (a large language model, the ChatGPT kind) came in. It was allowed only after the rule-based work had results to show and I had spent some time persuading my supervisor; I judged that a model I trained myself would not do well, so I chose to call an existing LLM. Every candidate from the fuzzy stages is first put to it as "are these two the same institution", and is accepted only if it says yes.

But I did not treat it as an all-knowing judge. I treated it as an outside helper that is expensive, can fail, and can be confidently wrong, and gave it rules:

- Ask only about what the program is unsure of; never about the certain.
- Twenty pairs per question, and the answer can only be yes, no or unsure.
- It counts only when two different models give the same answer; otherwise it is recorded as unsure and goes to a person.
- Every answer is stored, the noes included. The same pair is asked once, and the answer still works next year.

Why store the noes? Because no is the bulk.

After more than ten thousand verdicts had accumulated I went back and counted: only 443 were "the same one". That ratio needs a discount, because, as I explain later, a filter was broken at the time and more was sent than should have been.

But it supports one thing that holds: **a score above the threshold does not mean the same institution.** Fuzzy matching can only suggest.

The money was less than you might expect. The one round with records made a little over nineteen thousand calls, and the two models together cost about 95 New Taiwan dollars.

Is agreement between two models enough? No; they can be wrong together. So after verification there is one more gate: the result is reconciled against last year's human answers, and whatever differs from last year is marked doubtful and goes to a person.

By now the division of labour had a shape: the program handles the certain, the LLM handles the fuzzy, people look only at the doubtful. But the next two problems were ones this division could not help with.

## 7. The wall: however fast you compute, some questions strings cannot answer

The first wall was volume, in the same month as the ladder, and far larger than the patent job. Two hundred and sixty thousand addresses against eighty-seven thousand rules, deciding for each address which institution it belongs to: 23.1 billion pairs.

This had been done by a legacy system the unit had used for many years, and now my tool was to run it. Extrapolating from my first version's speed, it would take 2,615 days.

This time I worked out the bill before touching anything. Rewrite in a faster language? What I found said ten times at most, which is not enough. Buy machines? There were none, and the data could not leave the unit's network.

So it had to be done on the one workstation I had: whatever a cheap method can settle should never reach the expensive fuzzy comparison; spread the work over every processor core at once; submit a whole batch at a time instead of pair by pair; write results in batches too. The estimate on screen ended at nine days.

To be clear, both 2,615 days and nine days are estimates, and I have no record of whether that full run ever finished. What was actually measured was at smaller scales, where the batch-writing step alone was more than a hundred times faster.

What I learnt from this round I really learnt a year later.

We later moved the legacy system's original method over unchanged, and a whole release ran in forty-eight minutes; with an index built over the rules (like the index at the back of a book: look up the few likely ones, then compare), fifteen seconds. In other words, the route I had worked so hard on was much slower than the old method it was meant to replace.

When I computed "how many times faster", I was always comparing against my own first version and never against the old method. Since then, the first thing I ask of any performance number is: compared with what?

One small decision in that round was right. An address can satisfy the rules of several institutions at once, and I did not let the program pick the highest score; I marked it "one to many" for a person to look at first. The highest score is not the right answer: when an address resembles both a university and its affiliated hospital, the higher score often just belongs to the longer name.

That leads to the second wall. When a person decides such a case, they are not looking at the string at all. They are thinking: does this hospital count as that university?

A few months later that wall stood right in front of us. An external database releases a batch of new institution spellings every year, and each has to be judged: include or not, and under which code.

We tried more than ten algorithms on seventeen institutions, and wherever the boundary was blurred, all of them failed. Asked directly, an AI gave different answers to the same question on three runs.

Algorithms could not do it, AI could not do it, and both failed in the same place. Then the trouble is probably not in the matching tools but in the thing being matched. "Data coupling" was the term a colleague put on it in discussion: **our list was one table doing three jobs.**

[![Top, the current state: four spellings, the school itself, its affiliated hospital, a branch of that hospital and a department, all under the same code, so one row answers three questions at once: name to code, code to level, level to relation. Bottom, the proposal: split into a name-variant table and a relation table; the name side can be automated in a fixed order, the relation side always needs a person. At the very bottom, a counter-example I built myself](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)](assets/posts/col-er-7-why-authority-is-hard/ink-three-responsibilities.en.svg)

Imagine four rows in the table: a university, its affiliated hospital, a branch of that hospital, and one of the university's institutes. All four carry the same code, each for a different reason.

Some are only spelling variants, some are "a subordinate unit counts towards the parent", some are "include this institute, but not the institute of the same name at the school next door". None of those reasons is in the table. They are in the head of whoever maintains it.

So "does the affiliated hospital count as that university" has no answer at the level of strings. It is a fact, and someone has to know it. Remember the foundation in chapter 4? It is the same thing.

My proposal was to split the table. One table answers only "whose spelling is this", and that side can be given to programs. The other records only "who is whose parent, which year they merged, which year they were renamed", and that side always needs a person; the program reads it and never guesses.

I had supplied a counter-example for this diagnosis myself. Earlier, to let my matching engine read the legacy system's rules, I had simplified those rules into a table that was easier to handle and added a little tolerance (one or two letters off still counts as a hit).

A year later it was checked on twenty thousand real addresses: of the extra matches the tolerance produced, 93% went to a different institution with a different name. I froze that line and moved the old rules over word for word instead, which agreed with the original system on 19,999 of 20,000.

Press several things into one shape and information is lost, and no engine gets it back.

Splitting the table went only one small step: five institutions built half by hand, plus a small tool for drawing the relations. The change for all institutions was not done.

Twice in a row I had thought I had it right and found out later that I had not. So how do I know whether what I build is right?

## 8. How do I know it is right

The biggest gap first: I never had an answer key. There was no set of matches, checked by people and guaranteed correct, to compute accuracy against. So nowhere along the way could I say "it is 95% accurate".

I do not want to step around that. What I can offer is three kinds of evidence, weaker but honest.

The first is **reconciliation**. This year's program output is compared with last year's human answers. Later these methods were rewritten on the unit's new web platform, and in that version six sources together had a little over nine thousand matches the same as last year and zero different.

What that proves is "last year's answers were not damaged", not "this year's new matches are all right". Those are very different sentences, and I keep them apart.

The second is **cell-by-cell comparison**. Whenever a program was rewritten or moved, I required the same input to give outputs identical in every cell, old and new. That too guarantees only "nothing was broken"; if the old one was wrong, the new one is wrong in exactly the same way.

The third is **a rough estimate on a small sample**, only a handful of times in the whole story. One was 73 rows with human answers to check against: the algorithm alone got 15 right, and with an AI choosing among the candidates, 46. With a sample that small, and assuming the human answers are all correct, it is only a rough estimate.

Weak as they are, these checks did catch things. A year later I led a full inventory and found several things that had been broken for a long time.

One: the scores in the ladder were never kept; all were recorded as full marks. So the filter "send only the most similar candidate for each school name" did nothing, which is where the discount on the ratio in chapter 6 comes from.

Another: the matching engine silently compared less than it should. One small case should have compared 96 pairs and compared 24, with no error. It went unnoticed for more than a year for an ironic reason: my check compared the old and new versions of the same engine with each other, both fell short together, and so they always "agreed".

**Comparing a thing with itself proves only that it did not change, not that it is right.** Since then, acceptance always goes against an independent baseline.

And one that is both the funniest and the most alarming: two records whose institution name was blank were judged "the same", with full marks. The blank cells were read as the same token, so two blanks became two identical strings.

I later set one rule for all cases, with the most conservative default: missing data is not evidence. Two people who both left the address blank do not live together.

On the AI side I ran one experiment too: the same set of questions, three runs each on the two best models.

The same question got different answers on different runs, and the more complicated the question, the more it changed. So my stance on AI has stayed the same: trust it only when two agree; and when it says "unsure", do not write that into the accumulated answers. The accumulated answers are meant to be answers; store an "unsure" there, and next year it is treated as decided.

The last item is more of an account to myself. I did not read the literature before doing any of this; I only learnt the term "entity resolution" afterwards.

A year on I went through the textbooks and found that every move has a name: buckets first is called blocking, strict to loose is iterative matching, and asking only about the uncertain ones is the intuition behind active learning. Knowing the names told me which parts everyone does and which I added, and where to look next.

And the largest piece the textbooks have that I never built is exactly that answer key, which the literature calls a labelled set. With it, all the "I will not claim" above could become numbers.

Only with verification at this level did I dare do the next thing: gather the scattered methods into one.

## 9. One pipeline, and then finding that the thing to feed was the dictionary

By autumn 2026, "are these two names the same institution" existed in our hands as five flows that had each grown on their own: one for rules, one for the ladder, one comparing addresses, one identifying authors, one reading the legacy system's rules. People depended on every one of them.

What the people asking for it wanted fitted in one sentence: whatever the data and however many columns, a user should be able to find a suitable way to match and get it done, without knowing the details.

Before that I had laid some groundwork: the cleaning and matching code that was hard-wired into the desktop tool was pulled out into one shared library. The rule from the last chapter, missing data is not evidence, was made uniform there.

Then came the gathering. Looking back at the five flows, I saw that the middle of each computes differently but the outside shape is the same. So the pipeline is fixed at five stages, in order:

**Past answers → rules → the similarity ladder → AI → people.**

The order is simply the order of cost. Past answers are free, rules are cheap, the ladder takes computing time, AI costs money, and people cost the most. The cheap go first, and the expensive handle only what remains.

At the end every row falls into one of three buckets, matched, suggested, unmatched, and every row carries "which stage matched it". There is also one iron rule: whatever a person has judged "not the same" is removed, whichever stage produces it later.

Looking back, nothing in those five stages was new. Readable rules come from chapter 3, the ladder from chapter 6, and "human answers are used first next time" had been there from the very beginning. The pipeline only lines up the road of the past year and more.

What let me fold five into one was the method of the last chapter: each of the five old flows was run through the new pipeline, and its output matched the original in every cell.

There is also a time my design was sent back, which I think is worth telling. I was asked whether there was a way to know which step had joined the data wrongly. My first version computed how alike the two names in each match were, and listed the batch for a person when too many were unlike.

It was rejected, and the reason was: "every step should be checked in a better way, not by a person stepping in to inspect."

The second version has the program check itself: for the row number written in the match table, go back to the original table and see whether it is still the name that was compared. If it is not, the run fails at once and nobody is bothered. An error a program can check should not be handed to a person.

With the pipeline in place, and the fifteen-second version from before, a whole release of 810,000 addresses runs quickly. And then something that had been invisible came into view.

[![One whole release of about 810,000 addresses: about 630,000 matched and about 186,000 unmatched. The unmatched fall into four classes: the dictionary does not have the institution, 72%; a term too generic, a spelling probably missing, or blocked by a qualifier, together under 30%. Only the last class is about the matching rules; the others are all in the dictionary](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)](assets/posts/col-er-10-dictionary-gap/ink-unmatched.en.svg)

The old system recorded only what matched in each release; nothing anywhere told you what had not. Now that a whole release runs quickly, the unmatched could be looked at all together for the first time. There were more than 180,000 of them. I sorted them, and 72% had the same cause: **the dictionary simply did not have that institution.**

That finding was a blow to me, and it is also the biggest lesson of the whole story. I had spent more than a year refining how to match, but however good the algorithm, it cannot match what the dictionary does not contain. Loosening the match does not help either; the 93% in chapter 7 had already told me that loosening only magnifies the errors.

So what I built in the end was not a cleverer matcher but two tools that feed the dictionary: one gives the dictionary a health check, the other produces the terms a new institution should have in it. Neither touches the dictionary by itself; they list the problems, attach a suggested action to each, and write back only after a person confirms.

In the same period I also tidied up a flow that runs once a year: matching the school names on the rankings back to standard codes. It used to be nine steps, with files going back and forth between people and programs, stopping four or five times a round to wait for someone, who each time had to get back into context.

I wrapped a layer around it so that each major part stops only once, with everything a person has to decide gathered on one page; the three programs underneath, which people were already using, were not changed by a single line.

Where it stands, plainly. As I write, neither dictionary-feeding tool has actually written into the production dictionary; and for the yearly flow, this year's real list is still running in a colleague's hands and the result is not back. So I can say they are built and run through on test data; I cannot yet say they have succeeded on real data.

From a model that was stopped to here, it has been the same thing all along: let the program decide first, hand what it cannot decide to an AI or a person, and use what people decided directly next time. The methods changed many times. Two rules never did: what a program can check is not handed to a person; what a person has decided is not asked a second time.

A lot is still unfinished, and I have written it all down in the individual posts. But I can say why each step was taken the way it was, and that is what I value most from this year and more.

## For the details, read on

The ten posts below are the details of each stop, grouped by the chapters above. Each can be read on its own.

**Chapters 3 and 4: rules and buckets**

- [12.2 billion pairs you cannot finish: first-letter buckets, in-bucket comparison, union-find to close](post:col-er-4-patent-bucketing): how the bucket key was chosen, why one name goes into several buckets, and where the theoretical 280 times and the measured 28 times part ways.

**Chapter 5: let the co-authors vouch**

- [Let the co-authors vouch for you: the candidate, bind, verify trio and walking back through years](post:col-er-5-na-refilling): the conditions of each of the four testimonies, how much each year filled in, and the classes of what could not be filled.

**Chapter 6: the ladder and the LLM**

- [A 20-stage ladder and ten thousand verdicts](post:col-er-2-ladder): where each stage's threshold comes from, how the verification layer wraps the LLM, and the three broken things a later inventory found.

**Chapter 7: the two walls**

- [23.1 billion pairs: work out the ETA before touching anything](post:col-er-6-231-billion): how to work out the cost before starting, what each of the five cuts saved, and which numbers are estimates and which are measured.
- [Why the authority table resists automation: one table doing three jobs](post:col-er-7-why-authority-is-hard): what the three jobs are, what the two tables look like, and the counter-example I built myself.

**Chapter 8: knowing whether it is right**

- [Two blank cells matched with full marks: after extracting name matching into a shared library](post:col-er-3-library): how the code was pulled out one small step at a time, how the rule for missing values was set, and which old behaviours could not be changed even though they are known to be poor.
- [A year later, against the textbooks: what I added and what I left out](post:col-er-8-what-i-later-learned): what each move is called in the literature, and the pieces I did not build.

**Chapter 9: the pipeline, the dictionary and the yearly flow**

- [Five matching flows folded into one pipeline, each still cell-identical](post:col-er-9-aca-core): how the five stages hand over, how the three buckets are divided, and how each of the five old flows was shown to be unchanged.
- [Of 180,000 unmatched addresses, 72% are not in the dictionary](post:col-er-10-dictionary-gap): how the unmatched were classified, what the two dictionary-feeding tools do, and the results of the trial runs.
- [From nine steps with four stops to one stop per stage](post:col-er-11-one-stop): how the programs underneath are made to "note it and carry on" when they want to stop, how it all becomes one page for a person, and the two times a real run was blocked.
