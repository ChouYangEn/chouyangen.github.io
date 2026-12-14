這是學習日誌的第一篇，不是教學。所有權的規則 Rust Book 講得比我好得多。我想記下的是：這些規則跟我從其他語言帶來的習慣在哪裡相撞，又在哪裡其實替我一直手動在做的事取了名字。

學習期間：2026-12。Edition：Rust 2024（Rust 1.85 起穩定，[公告](https://blog.rust-lang.org/2025/02/20/Rust-1.85.0/)）。

## 為什麼現在學

兩個理由。實際的那個：我用的、讀到的工具（CLI、runtime、agent 工具生態的一部分）越來越多是 Rust 寫的，我想看得懂而不是用猜的。有說服力的那個：Google 談 Android 採用 Rust 的文章（[連結](https://blog.google/security/rust-in-android-move-fast-fix-things/)）指出，新程式碼改用記憶體安全的語言後，記憶體安全類的漏洞大幅下降，而且團隊速度沒有變慢。這不是語言之爭，是量測出來的工程結果，我信這種。

材料：[Rust Book](https://doc.rust-lang.org/book/) 第 1～6 章、[Rustlings](https://github.com/rust-lang/rustlings) 練手，Book 的講法看不懂時用 Google 的 [Comprehensive Rust](https://google.github.io/comprehensive-rust/) 當第二種解釋。

## 我原本以為／實際上

### 「賦值就是複製參照」

**原本以為：**在我最常用的語言裡，物件 `b = a` 就是同一個東西有兩個名字。

**實際上：**像 `String` 這種擁有堆積記憶體的值，`let b = a;` 是*移動*，之後 `a` 就不能用了。第一次看到編譯錯誤時覺得是語言在刁難；後來想通了：就是這條規則，讓「誰負責釋放？」永遠只有一個答案。

```rust
let a = String::from("log");
let b = a;          // 所有權移到 b
// println!("{a}"); // 錯誤：a 已經被移走
```

### 「傳進函式不用付出什麼」

**原本以為：**傳進去，之後照樣用。

**實際上：**以值傳遞也是移動。要留著用，就借出去：只讀用 `&value`，要改用 `&mut value`。於是函式簽章用型別寫明它會拿走、只看、還是會改你給它的東西——這是編譯器會檢查的文件。

### 「共用又能改是常態」

**原本以為：**程式好幾個地方拿著同一個物件的參照、各自去改，本來就是這樣。

**實際上：**Rust 只允許「很多人讀」或「一個人寫」，不能同時。這是我在 Rustlings 裡卡最久的規則。但它也正是我在並行程式、在好幾個工具會寫同一個資料檔時，本來就努力手動遵守的規則。Rust 只是不讓我忘記。

## 幫上忙的直覺

對我有用的類比來自自己的工作方式：每件工作同一時間只屬於一個負責人。任務可以交出去（移動）、可以讓別人看（借用）、或同一時間只讓一個人改（可變借用）。沒有人會去改別人正在改的東西。我替平行的 agent 定過一模一樣的規矩（見[一個 worktree 一個 agent](post:one-worktree-per-agent)），只是那邊靠慣例，這邊靠編譯器。

[![所有權的三個動作：移動、借用、可變借用](assets/posts/rust-log-1-ownership/ink-ownership.zh.svg)](assets/posts/rust-log-1-ownership/ink-ownership.zh.svg)

## 接下來

- 把 Rustlings 所有權那幾題做完，而且不先拿 `.clone()` 當解法。複製是合理的選擇，但我要它是選擇，不是逃避。
- 生命週期等到錯誤逼我時再讀，不提前。
- 下一篇：trait，以及 SDK 的契約能不能寫成「用錯就編譯不過」。
