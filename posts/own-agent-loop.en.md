An agent framework gives you a loop for free: call the model, run the tool it asks for, feed the result back, repeat. Writing that loop by hand is a small amount of code. What it teaches is not how to write it, but how many decisions a framework was quietly making on your behalf.

It sits in this series because the checks in [Gates Matter More Than Agent Count](post:gates-over-agent-count) all receive replies that leave this loop through one of its exits; knowing why the loop stopped, and where, is what tells a gate what to check. The only code below is a sketch.

## What I expected: just plumbing

The loop itself is the classic ReAct shape ([Yao et al., 2022](https://arxiv.org/abs/2210.03629)): the model reasons, takes an action, observes the result, and goes again. I expected the hand-written version to be mostly plumbing, and a framework to be mostly a way of not writing that plumbing.

## Every line is a policy

The plumbing really is short. Stripped down, it looks like this:

```python
for step in range(MAX_STEPS):
    reply = model(messages)
    if reply.is_final:
        return reply
    result = run_tool(reply.tool_call)   # may fail
    messages.append(observation(result))
return give_up(messages)
```

Every line in that sketch hides a policy. When is the work finished? What happens when a tool fails? What shape must the reply have? How much should the model think before answering? A framework answers all of these with defaults. Writing the loop yourself means answering them on purpose.

## Four decisions a framework makes for you

[![The loop is short; four decisions hide inside it](assets/posts/own-agent-loop/ink-loop-decisions.en.svg)](assets/posts/own-agent-loop/ink-loop-decisions.en.svg)

### When to stop

"The model said it was done" is only one way a loop ends. There is also a step limit, a cost or time budget, a run of steps that make no progress, and an error that should not be retried. Each needs its own exit, and each exit needs to say *why* it stopped, because "gave up after 20 steps" and "finished" should never look the same to whoever reads the result.

### What to do with errors

A failed tool call can stop the loop, or it can go back to the model as an observation so it can try something else. Feeding errors back is often what makes an agent useful, but it raises its own questions: how much of the error message to include, how many retries to allow, and which errors are worth showing the model at all versus handling in code.

### What shape the reply must have

The loop depends on parsing the model's reply: which tool, which arguments, final or not. OpenAI's Structured Outputs ([announcement](https://openai.com/index/introducing-structured-outputs-in-the-api/)) guarantees that output matches a JSON Schema when strict mode is on, though only for a subset of JSON Schema, and with exceptions such as a refusal or output cut off for length. That removes a whole class of parsing failures. It does not make the content correct: a reply can match the schema perfectly and still name the wrong tool or the wrong file. OpenAI's Ted Sanders has also warned (quoted in Simon Willison's [post](https://simonwillison.net/2024/Aug/6/openai-structured-outputs/)) that with this approach failures are rarer but worse: the model can keep producing validly formatted output until it hits the length limit, which is slow and expensive. So the schema check is the first gate, not the only one.

### How much to let the model think

Reasoning models made thinking time a dial. OpenAI's o1 write-up ([link](https://openai.com/index/learning-to-reason-with-llms/)) reports performance improving with more test-time compute. Inside a loop, that dial is a per-step choice: deciding which tool to call next rarely needs the same effort as planning the whole task or judging whether it is finished. A framework usually applies one setting everywhere.

## What frameworks hide, and why that is fine

None of this is an argument against frameworks. Anthropic's "Building effective agents" ([link](https://www.anthropic.com/research/building-effective-agents)) suggests starting with direct model API calls and simple patterns, and adding a framework only when it helps, while understanding what it does underneath. That is the position this post lands on: a framework is fine once you know which defaults it chose for these four questions, and risky when you do not.

## What I will do next

- Give every loop explicit exit reasons, not just a step limit, and report which one fired.
- Decide per tool which errors go back to the model and which are handled in code.
- Treat schema validation as the first check on a reply, and keep separate checks for whether the content makes sense.
- Spend extra reasoning on planning and final checks, not on every step.
- When I use a framework, look up its defaults for these four questions before trusting it.

Next: once the loop hands back a reply, how the work order it receives should be written and what it should get to see is in [Five takeaways on context engineering](post:curated-context-engineering).
