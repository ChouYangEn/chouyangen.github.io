Anthropic's article on context engineering puts a name on something I had been doing by trial and error: deciding what an agent gets to see each time it works (the context is all the text the model can read on this call). The key points below are in my own words; under each one is how I apply it to the handoff notes and briefs I write for agents. The original is linked in the source card above and is worth reading in full.

## Key points (in my own words)

### 1. Context is a budget, not a bucket

A model's context window is finite, and more tokens do not give proportionally better results. As the context grows, the model gets worse at finding and using what is in it. The article calls this "context rot". The job is to find the smallest set of high-signal tokens that gets the task done.

**How I apply it:** a handoff note is not a log of everything that happened. It says what was decided, what is still open, and where to look. If a detail can be found in the repository, I point to it instead of pasting it. The 8 briefs this website has kept all use the same sections: status, background, task and off-limits areas, setup, verification, what to hand back.

[![Context is a budget: what goes first, what loads later, what stays outside](assets/posts/curated-context-engineering/ink-context-budget.en.svg)](assets/posts/curated-context-engineering/ink-context-budget.en.svg)

On the left is how the context of one piece of work is laid out, rules first and room left before the limit; on the right are the handoff notes and sub-agents that live outside it.

### 2. System prompts need the right altitude

Instructions can fail in two directions: so specific that they become brittle if-else logic, or so vague that they assume shared context the model does not have. The useful middle gives clear principles plus a few concrete examples.

**How I apply it:** project conventions are written as short rules with one example each, not as a long checklist covering every case. When an agent breaks a rule, I first ask whether the rule was unclear before adding another one.

### 3. Fewer, clearer tools

Tools should be self-contained, hard to misuse, and not overlap. If a human cannot say which tool fits a situation, the agent cannot either.

**How I apply it:** I would rather give an agent one well-described check command than five scripts with similar names. The brief names the exact commands to run.

### 4. Load just in time

Instead of loading everything up front, an agent can keep lightweight references (file paths, queries, links) and fetch the content when it needs it. File names and folder structure are themselves information.

**How I apply it:** briefs list *which files to read first*, not their contents. Research and decisions live in dated documents under one folder, so the file name alone tells an agent what is there and how old it is.

### 5. Notes outside the window for long tasks

For work longer than one context window, the article describes compaction (summarising and restarting), structured notes the agent writes outside the context and reads back later, and sub-agents that work in clean contexts and return short summaries.

**How I apply it:** this is exactly what a handoff file is. It is external memory, in the same direction as the idea MemGPT ([arXiv 2310.08560](https://arxiv.org/abs/2310.08560)) borrowed from operating systems; the difference is that a person sets the format of my handoff files and they are read back whole. Each sub-agent gets a clean worktree and returns a short report, not its whole transcript.

I keep what is for me apart from what is for agents. For reports and stocktaking I ask the agent to make an artifact (a web page that Claude generates), which is easier for me to read; what is worth keeping is then saved as a document in the project, because that is the copy the next session's agent reads.

## My take

I agree with almost all of it, and the part I find most useful is the framing: context is a resource you spend, so every line in a brief should earn its place. That is also why I stopped writing long briefs "just in case".

Where I am less sure: just-in-time loading assumes the agent knows what it is missing. In my experience agents sometimes do not realise a convention exists and never go looking. So I keep a few non-negotiable rules up front (what not to touch, which checks must pass) and leave the rest to be loaded when needed.

The article mostly gives a direction; apart from noting that sub-agent summaries are often 1,000 to 2,000 tokens, it has no numbers for how much is too much. I judge the cut by the results.

Related: [One Worktree per Agent](post:one-worktree-per-agent), where the same idea shows up as self-contained briefs.
