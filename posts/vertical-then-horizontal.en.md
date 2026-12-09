This follows on from [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection). That piece was about whether to use a given pattern. This one is about another decision I had backwards for a long time: whether to cut through a feature first or lay a layer flat first. In other words, vertical slices and horizontal slices, and which comes first.

## Two ways to slice

A **horizontal slice** builds one layer at a time. You lay out the architecture first, design the data access layer, the business logic layer and the interface layer each in full and decoupled from one another, and then fit the features in one by one.

A **vertical slice** cuts one feature from top to bottom. From the screen through the API and the logic down to the database, you build only the path that this feature needs, and when it is done it can be used.

## What I used to believe

For a long time my habit was the horizontal slice. Given a requirement, I would lay out the architecture, build the abstraction layers and decouple everything first, think through each layer's responsibility in terms of design patterns, and only then start implementing. I genuinely believed this was the best engineering practice.

Many people in industry, and most beginners, work in vertical slices: they write the feature straight through from end to end, without much thought for how maintainable it will be or whether other code can share it. To be honest, back then I thought of that as the way rookies work.

## What I found later

The problem was not the horizontal slice itself. It was that I put it first.

Before a single feature exists, the abstraction layers I design are guesses: guesses about what will be shared and how things will change later. Few of the guesses are right, and the layers that are wrong have to be carried around anyway. And until the whole architecture is built, there is nothing anyone can use or validate.

So now the order is reversed. In the MVP stage, or when a new task comes in, I start from the existing architecture (or from zero) and build a vertical slice first, ship it quickly, and get to something that can be validated. Once the same thing has repeated two or three times and a stable pattern or some code smells have appeared, I consider refactoring and do the first round of horizontal abstraction.

This is the same idea as "abstract on the third repetition" from the previous piece, scaled up from a single pattern to the rhythm of a whole architecture.

## A simplified example

Say the admin back end needs an "export orders as CSV" feature. The vertical-slice way is one handler written from top to bottom:

```python
def export_orders(request):
    start, end = request.args["start"], request.args["end"]
    rows = db.query(
        "SELECT id, customer, total, paid_at FROM orders "
        "WHERE paid_at BETWEEN ? AND ?", start, end)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["Order ID", "Customer", "Total", "Paid at"])
    writer.writerows(rows)
    return Response(buf.getvalue(), headers={
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=orders.csv",
    })
```

A few weeks later members need exporting, and a few weeks after that, stock. Put the three handlers side by side and they are almost identical: each reads a date range, writes rows out as CSV and sets the download headers. The only differences are what gets queried and which columns come out. That is when it is time to abstract:

```python
def csv_export(request, filename, header, query):
    start, end = request.args["start"], request.args["end"]
    if start > end:
        raise BadRequest("start must not be after end")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(db.query(query, start, end))
    return Response(buf.getvalue(), headers={
        "Content-Type": "text/csv",
        "Content-Disposition": f"attachment; filename={filename}",
    })


def export_orders(request):
    return csv_export(
        request, "orders.csv",
        ["Order ID", "Customer", "Total", "Paid at"],
        "SELECT id, customer, total, paid_at FROM orders "
        "WHERE paid_at BETWEEN ? AND ?")
```

Abstracting is also tidying up. If the orders handler had grown its own formatting for amounts, that belongs to orders and should stay out of the shared layer. If the members handler checked the date range and the other two forgot, then once it is pulled out, everyone gets the check. A fourth export after that only needs a query and a list of columns: a very thin vertical slice.

Had I designed a "general export framework" on day one instead, I would probably have guessed that it needed Excel support, scheduling and permission settings. Until three real exports existed, I would not have known that what actually repeats is just the date range, the CSV and the download headers.

## Like building a house

I have come to think about this as building a house.

You start on the ground. You put up the load-bearing pillars and get the implementation standing quickly. Each pillar is a vertical slice, and it is normal for them to be of different heights.

When you build the first floor, the abstraction layer sets the level of that floor: trim what sticks out, fill in what falls short. That is the refactoring of the first-stage vertical slices. The pillars have to be the same height for the floor to sit flat.

Once the first floor is in place (with a round of both vertical and horizontal behind it), the next batch of MVPs stands on the updated structure, and they are quick vertical slices again. When those have repeated two or three times as well, you lay the next floor.

[![The vertical-then-horizontal cycle: vertical slices of uneven height go up on the ground; after two or three repetitions they are refactored into a first floor, trimming the excess and filling the gaps; the next vertical slices are stacked on that floor, and once they accumulate the next floor is laid](assets/posts/vertical-then-horizontal/ink-cycle.en.svg)](assets/posts/vertical-then-horizontal/ink-cycle.en.svg)

## Vertical or horizontal?

I find both extremes too one-sided. If all you do is "get the MVP done fast", the pillars lean more with every one you add, and some day you have to stop and level them, which gets harder the longer you wait. If you think "I've learned design patterns, so I'm invincible and always go horizontal first", you are laying floors where there are no pillars yet, and however good the floor looks, you cannot tell whether anything underneath will hold it.

What I think sets a senior engineer apart now is understanding the trade-off and letting vertical and horizontal give way to each other. When to do which is a repeating cycle, and at each decision point you judge whether this is the moment to cut through or the moment to stop and level.

That judgement also covers when it is fine to leave some technical debt, even to leave it on purpose and deal with it later. In the example above, the duplication is already visible once the second export is written, but with only two samples I would rather let it repeat and leave the tidying for the third. I have only touched technical debt at this level so far and do not have deeper insight into it yet, so I will leave it there.

## What I do now

- When a new feature or task comes in, build a vertical slice on the existing structure first, aiming for something that can be validated as soon as possible.
- Watch for duplication and smells along the way, but note them rather than rushing to abstract.
- When the same thing shows up a second or third time and the pattern is stable, refactor it into a horizontal layer: trim the excess, fill the gaps.
- After the refactor, the next features stand on the new layer, and it is back to vertical slices.

I still build horizontal layers, and I still like a tidy layered design. I just no longer make it the first step. At each decision point now, I ask myself: should I cut straight through here, or stop and level the floor?
