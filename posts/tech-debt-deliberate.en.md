This follows on from [Vertical First, Then Horizontal](post:vertical-then-horizontal). Near the end of that piece I brought up technical debt in a single paragraph, then said I had no deeper insight into it yet and left it there. I still don't. But rather than wait until I have it figured out, I want to write down where my understanding stands now, so that when I look back I can see how much it has changed. So this is a note, not a conclusion.

## Why it needs its own note

The example in the previous piece was CSV exports: once the second export was written the duplication was already visible, but I chose not to abstract yet and to tidy up on the third. I called that leaving technical debt on purpose.

That phrase has bothered me since. "On purpose" sounds reasonable, but how is it different from just not getting round to it? If I can't name the difference, it is only a nicer-sounding excuse. This note is an attempt to pin that difference down, at least as far as I can today.

## What I understand so far

The technical debt metaphor, as far as I remember, comes from Ward Cunningham in the early 1990s. The idea is simple: when you skip doing something properly so you can move faster now, you have taken out a loan. The work you skipped is the principal. The extra effort you spend every time you touch that code later, because it was never tidied up, is the interest.

What stays with me about the metaphor is that borrowing is not bad in itself. Borrowing to hit a deadline or to validate an idea first is a normal decision. The trouble starts when you never pay it back, or never knew you borrowed.

Later Martin Fowler split technical debt into four quadrants (if I remember right, he calls it the technical debt quadrant). One axis is **deliberate or inadvertent**: whether you know you are taking on debt. The other is **prudent or reckless**: whether taking it on makes sense. In my own words, the four look roughly like this:

- Deliberate and reckless: "No time for design, just write it," with no plan to come back.
- Deliberate and prudent: "We ship now, we know the cost, and we will deal with it later."
- Inadvertent and reckless: you don't know there is a better way, or that you owe anything.
- Inadvertent and prudent: you did it carefully, and only afterwards understood how it should have been done.

What I think deserves attention is the last one. It says that even when you are careful you end up in debt, because some things only make sense once you have done them: what you choose in the moment is not necessarily the best implementation, and that happens a lot. It also echoes what I said in the previous piece: do not treat "always horizontal slice" as a truth.
That is exactly the vertical-first situation. The first pillars come out at different heights not because I was lazy, but because I had not built them before and could not know what would repeat.

## What deliberate debt looks like

Back to the export example. After the second one, I could see that both handlers read a date range, wrote CSV and set download headers in almost the same way. I decided not to abstract yet, because with two samples I couldn't tell what was genuinely shared and what only happened to look alike.

My current view is that a debt only counts as deliberate if three things are true:

1. **It was chosen.** I saw it, thought about it, and decided to leave it for now.
2. **It is written down.** Not just in my head.
3. **It has a trigger for repayment.** A condition that says when it should be dealt with, concrete enough that someone else could tell when it has been met.

The record does not need to be elaborate. A comment or a ticket will do. For that example it might look like this:

```python
# TECH-DEBT: export_members and export_orders duplicate the date range, CSV output and download headers.
# Why it stays for now: only two samples; can't yet tell what is genuinely shared.
# Pay back when: a third export appears; extract a shared csv_export then.
```

Three lines: what is owed, why it was left, and when to pay it back. They tell the next person to open the file (including me a few months from now) that this was a decision, not an oversight, and they make sure someone remembers when the third export arrives. It is the same habit as "write the trade-off down" near the end of [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection), except that here what gets written down is an open account.

So my current answer to "on purpose versus not getting round to it" is this: deliberate debt has all three of those things, and the other kind has none.

[![The four quadrants of debt, and three conditions for 'deliberate'](assets/posts/tech-debt-deliberate/ink-debt-quadrant.en.svg)](assets/posts/tech-debt-deliberate/ink-debt-quadrant.en.svg)

## When it goes bad

In the house metaphor from the previous piece, pillars of uneven height standing on the ground are fine. The problem is stacking more floors on top of them.

Interest grows because more and more ends up resting on the debt. Take the exports again: if nobody tidies up when the third one arrives, the fourth and fifth will most likely be copied from the ones before. Two copies become five, each grows its own small differences, and by the time someone abstracts, there are far more than three places to reconcile. The higher the building, the harder it is to replace the pillars underneath.

The ways I can see debt going bad are roughly these:

- **Nobody recorded it.** After a while no one remembers it was meant to be temporary, and it becomes "just how it is".
- **There is no trigger.** All it says is "later", and there is always something more urgent than later.
- **The trigger came and nobody acted.** The third export showed up, everyone was busy, and the condition slipped past.

Then there is inadvertent debt. It was never recorded, not because someone forgot, but because nobody noticed it. I don't have a good approach for that yet, beyond writing down what I see while refactoring, which turns it from inadvertent into deliberate.

## What I don't know yet

These are questions I genuinely don't have answers to:

- **How do you measure the interest?** I say it gets more expensive the longer you wait, but I can't say by how much. And how, exactly, should I decide whether to pay it back right now (mostly it is a feeling: whether I get stuck more often when changing that part, whether I'm becoming reluctant to touch it)?
- **How do you negotiate time for repayment with a team?** Deciding on my own to tidy up on the third repetition is easy. In a team, paying down debt competes with new features for time, and I don't yet know how to convince others that the time is worth spending and should be spent. Nor do I know how, in later tasks, to judge whether the time that once seemed worth spending actually helped, and where.
- **When is a debt not worth paying back?** Some code is rarely touched again, or will be removed wholesale. Maybe that debt can simply stay, but I'm not sure how to tell, or whether "leave it" would turn into another excuse, or whether that part might suddenly become a core piece of the architecture later.

## What I do now

- **When I leave debt, I know I'm leaving it**: for example, write an ADR (Architecture Decision Record) to record the thinking and the decision.
- **Debt left behind is written in three lines**: what is owed, why it was left, when to pay it back.
- **The trigger is concrete**: like "when a third one appears", rather than "later".
- **When the trigger fires**: pay it back, or judge it again and write down a new trigger, so it never just slips by. Even if a meteor hits, leave a doc recording the problem as best you can.

None of this is advanced, and it is probably not the whole story of technical debt. But with what I understand today, doing these few things at least lets me be sure that what I left behind is debt and not an excuse.
