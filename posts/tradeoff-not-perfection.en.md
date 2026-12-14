This is a reflection, not a tutorial. I want to write down how my idea of "good architecture" changed: from chasing perfection to accepting that engineering is a matter of trade-offs. It is written for myself a few years ago, and for anyone who is just starting to learn design patterns.

## What I used to believe

A few years into the job, when I was first able to plan an architecture on my own, I was fixed on one thing: writing the code "right". Every layer had to be decoupled and every part that might change needed an extension point. An `if/else` made me want a Strategy, and modules that had to notify each other made me think of Observer or an event bus. I spent a good deal of time practising these, and [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace) is the set of notes I kept then, one pattern at a time.

My standard in those days was that the more correct and complete the patterns, the better the architecture. If someone could not follow it, they had not learned enough yet.

## What actually happened

That standard fell apart one piece at a time.

First, perfection is expensive. Most of the extension points I left for requirements that had not arrived were never used, yet each one had to be written, tested and understood by someone. Time spent there was time not spent on what actually had to ship.

Second, other people could not take it over. This is the one I took longest to admit. I would write something I thought was elegant, and a colleague who needed to change one small behaviour had to understand three layers of abstraction before daring to touch it. In the end they either came to ask me or wrote a separate version around my design. **Code that only its author can change is a liability for the team, however elegant the design.**

Third, I was solving the wrong problem. I cared about whether the code was written correctly, but the real problem was getting the thing built within a certain time, at a certain cost, by these particular people, in a form they could go on maintaining. Correctness was only one of the conditions.

## One function, one dictionary

What changed my mind most was a very small example. The requirement: when something happens, several places need to be told to act. I used to go straight to an event bus:

```python
class EventBus:
    def __init__(self):
        self._subscribers = {}

    def subscribe(self, event_type, handler):
        self._subscribers.setdefault(event_type, []).append(handler)

    def unsubscribe(self, event_type, handler):
        self._subscribers[event_type].remove(handler)

    def publish(self, event):
        for handler in self._subscribers.get(type(event), []):
            handler(event)


class OrderPaid:
    def __init__(self, order_id):
        self.order_id = order_id


bus = EventBus()
bus.subscribe(OrderPaid, send_receipt)
bus.subscribe(OrderPaid, update_stock)
bus.publish(OrderPaid(order_id=42))
```

Nothing here is wrong. But if the whole system has three or four kinds of event, and the handlers are fixed when the program starts, this is enough:

```python
HANDLERS = {
    "order_paid": [send_receipt, update_stock],
    "order_cancelled": [refund, restore_stock],
}

def dispatch(event, **data):
    for handler in HANDLERS.get(event, []):
        handler(**data)

dispatch("order_paid", order_id=42)
```

One dictionary and one function. Who gets notified is visible in one glance at the file, and a newcomer adds a handler by adding one line to a list. It does the same job as the event bus: the code that raises the event does not need to know who is listening.

What it leaves out should be stated just as plainly: no subscribing or unsubscribing at runtime, no typed events, no guarantees about ordering or about isolating a failing handler. The question is, **do you need those now?** If you do, write the event bus, and that is the right choice. If you do not, every extra line in the class version is something the team has to read and maintain. And when the need does arrive, replacing the dictionary with a class takes an afternoon, because callers only know about `dispatch`.

I used to treat a pattern as an answer. Now I treat it as a trade-off with a name: it spends some complexity to buy one kind of flexibility. I ask whether that flexibility is worth it before deciding to pay.

[![Callers only know dispatch: a dict today, an event bus tomorrow if needed](assets/posts/tradeoff-not-perfection/ink-dispatch-seam.en.svg)](assets/posts/tradeoff-not-perfection/ink-dispatch-seam.en.svg)

## The four sides of a trade-off

When I make a design decision now, I look at four things together:

- **Technology.** Does this approach solve the problem? Where are the known risks?
- **Time.** When is it due, and what does being late cost?
- **Cost.** Not only the cost of writing it, but of every later read, change and debugging session.
- **Team capability.** Can the people here now take it on? If not, do we spend time bringing everyone up to it, or choose something simpler?

The last one is what I used to leave out entirely. The same design is an asset in a team that knows it well and an obstacle in a team that is not ready for it. If the team cannot absorb it, I choose a simpler pattern that everyone can follow, keep the original version in my notes, and bring it out when both the team and the requirements have caught up. That does not lower the standard. It makes "can the team maintain this" part of the standard.

These four rarely all score full marks, which is why it is called a trade-off. **The best implementation is not the most perfect one. It is the one this team needs most right now, with the trade-off weighted in the right place.**

## For engineers who are starting out

Design patterns are still worth learning. If you do not know them, you cannot even tell what you are giving up. And simple is not the same as careless: a simple solution still needs clear boundaries. My only reminder is to ask a few questions before reaching for one.

1. Can I state the problem I am solving in one sentence? If not, it is too early to choose a pattern.
2. Has this variation already happened, or am I guessing that it will? Abstracting on the third repetition is usually soon enough.
3. What is the simplest thing that would work? Would a function, a dictionary or an `if` do?
4. What kind of flexibility does this pattern give me, and what does it cost? More files, more indirection, more jumps when debugging.
5. If a teammate has to change this tomorrow, how much must they understand before they dare to?
6. If I have guessed wrong, how much work is it to replace later? A decision that is easy to change does not have to be made perfectly now.

If the pattern still makes sense after these, use it with confidence, and use it properly. The questions are not there to stop you using patterns. They are there so that you know why you are using one.

## What I do now

- Write the simplest version I can explain clearly, and keep its boundary clean (like `dispatch` above), so the implementation can change later without touching the callers.
- Add structure when a requirement has really repeated and the pain is visible.
- Treat "who will take this over" as part of the requirements during design, not as a documentation problem afterwards.
- Write the trade-off down: what was chosen, what was given up, and when it should be reconsidered.

I still like elegant architecture, and I still write a pattern out in full in my notes. I have just stopped judging my designs by how perfect they are. I ask other questions now: is the problem solved, can the team take it over, and was this trade-off weighted in the right place?
