This is the first entry in a learning log, not a tutorial. The Rust Book explains ownership far better than I can. What I want to record is where the rules collided with habits I brought from other languages, and where they turned out to name something I was already doing by hand.

Learning period: 2026-12. Edition: Rust 2024 (stable since Rust 1.85, [announcement](https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/)).

## Why now

Two reasons. The practical one: more of the tools I use and read about (CLIs, runtimes, parts of the agent tooling ecosystem) are written in Rust, and I want to read that code without guessing. The convincing one: Google's write-up on Rust in Android ([link](https://blog.google/security/rust-in-android-move-fast-fix-things/)) reports that memory-safety bugs fell sharply as new code moved to memory-safe languages, without slowing the team down. That is not a language-war argument; it is a measured engineering result, and those are the ones I trust.

My materials: [the Rust Book](https://doc.rust-lang.org/book/) chapters 1 to 6, [Rustlings](https://github.com/rust-lang/rustlings) for practice, and Google's [Comprehensive Rust](https://google.github.io/comprehensive-rust/) as a second explanation when the Book's version did not click.

## What I expected / what actually happened

### "Assignment copies a reference"

**Expected:** in the languages I use most, `b = a` on an object means two names for the same thing.

**Actually:** for a heap-owning value like `String`, `let b = a;` *moves* it. `a` is no longer usable. The first compile error felt like the language being difficult. Then it clicked: this is the rule that makes "who frees this?" a question with exactly one answer.

```rust
let a = String::from("log");
let b = a;          // ownership moves to b
// println!("{a}"); // error: a was moved
```

### "Passing to a function is free"

**Expected:** pass something in, keep using it afterwards.

**Actually:** passing by value moves too. If I want to keep it, I lend it: `&value` for reading, `&mut value` for changing. The function signature now says, in the type, whether it will keep, read, or change what I give it. That is documentation the compiler checks.

### "Shared and mutable is normal"

**Expected:** many parts of a program holding a reference to the same object and changing it is just how things are.

**Actually:** Rust allows either many readers or one writer at a time, never both. This was the rule I fought most in Rustlings. But it is also the rule I already try to follow by hand in concurrent code and in data files that several tools write to. Rust just refuses to let me forget.

## The intuition that helped

The analogy that worked for me is one from my own workflow: each piece of work belongs to exactly one owner at a time. A task is handed over (moved), or someone is allowed to look at it (borrowed), or one person at a time is allowed to change it (mutable borrow). Nobody edits a thing someone else is in the middle of editing. I had arrived at the same rules for parallel agents (see [One Worktree per Agent](post:one-worktree-per-agent)), just enforced by convention instead of by a compiler.

[![Three moves of ownership: move, borrow, mutable borrow](assets/posts/rust-log-1-ownership/ink-ownership.en.svg)](assets/posts/rust-log-1-ownership/ink-ownership.en.svg)

## What I will do next

- Finish the ownership exercises in Rustlings without reaching for `.clone()` as the first fix. Cloning is a valid choice, but I want it to be a choice.
- Read about lifetimes only when an error forces me to, not before.
- Next log: traits, and whether an SDK's contract can be expressed so that misuse fails at compile time.
