這個系列是一本圖鑑，不是教學。教學是從 pattern 出發：「這是 Observer，它長這樣」。圖鑑反過來，從你手上的痛點出發：「改一個類別要通知五個地方」「建構子有八個參數」「同一段 if 判斷散在每個方法裡」，再告訴你該翻到哪一頁、那一頁的 pattern 會帶來什麼代價、什麼時候其實不該用它。

另一個同時連載的系列講的是 pattern 背後的設計思路：為什麼要解耦、不同語言的記憶體與生命週期怎麼影響設計、什麼時候一個函式就夠了。這一個系列只做一件事：**把情境對到 pattern，再把長得像的 pattern 分開**。

## 這本圖鑑怎麼讀

六篇的分工：

| 篇 | 內容 | 什麼時候翻 |
|:--|:--|:--|
| 1（這篇） | 讀圖記號、總決策流程、症狀索引 | 不知道從哪裡開始 |
| 2 | 建立型：Factory Method、Abstract Factory、Builder、Prototype、Singleton（與 DI）、Object Pool | 痛在「要產生哪個物件、怎麼產生」 |
| 3 | 結構型：Adapter、Bridge、Composite、Decorator、Facade、Flyweight、Proxy | 痛在「介面接不上、物件怎麼組合或包裝」 |
| 4 | 行為型：GoF 的 11 個 | 痛在「行為怎麼換、請求怎麼傳、物件怎麼溝通」 |
| 5 | GoF 之外：Event Bus、Repository、Unit of Work、Specification、Null Object、Retry 與 Circuit Breaker、Middleware | 痛在應用程式的邊界：資料、事件、外部服務 |
| 6 | 長得像的 pattern 怎麼分、pattern 怎麼組合 | 兩個都像，不知道選哪個 |

每一個 pattern 的條目都是同一個格式，方便對照：

- **意圖**：一句話，它要解決什麼。
- **什麼情境用**：具體的場景，越像你真的會遇到的越好。
- **治什麼味道**：用了它之後消失的那個 code smell。沒有這個味道就不需要它。
- **什麼時候不要**：更簡單的替代方案（常常是一個函式、一個 dict、一個參數）。
- **結構圖**：一張最小的 UML 類別圖。只畫參與者和關係，不畫你用不到的。

範例盡量對齊我自己的筆記 repo [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace/tree/LearningBranch/pack)（Python）。筆記裡有幾個範例是簡化版，跟 GoF 原本的定義有落差（例如筆記裡的 `FactoryPattern.py` 其實是 Simple Factory，不是 Factory Method），遇到時會直接寫出差在哪裡，因為這種落差正是最容易在面試或 code review 被追問的地方。

## Pattern 是什麼，不是什麼

一個 design pattern 是**一個反覆出現的問題，加上一個有名字、代價已知的解法**。重點有三個：

1. **名字是溝通工具。** 在 code review 寫「這裡用 Strategy」比寫「把這段邏輯抽成一個介面，讓呼叫端注入不同實作」快，而且對方立刻知道你要承擔什麼代價。
2. **它描述的是關係，不是程式碼。** 同一個 Observer，在 Python 可以是一串 callback，在 C# 是 `event`，在 C++ 可能是一組 `std::function`。圖鑑裡的類別圖只畫關係，語言只是寫法。
3. **每個 pattern 都有代價。** 多一層間接、多幾個類別、多一個讀程式的人要先理解的概念。只有在「沒有它的痛」大於「有它的成本」時才划算。

最常被引用的分類來自 GoF（Gamma、Helm、Johnson、Vlissides 的 *Design Patterns*，1994）：23 個 pattern 依**目的**分成建立型 5 個、結構型 7 個、行為型 11 個。比較少人記得的是它還有第二個維度——**範圍**：

| 範圍 | 意思 | GoF 裡屬於這一類的 |
|:--|:--|:--|
| 類別（class） | 關係靠繼承建立，編譯時就固定 | Factory Method、Adapter（類別版）、Interpreter、Template Method |
| 物件（object） | 關係靠組合建立，執行時可以換 | 其餘全部 |

這張表本身就是一條設計建議：23 個裡只有 4 個靠繼承，其他都靠「持有另一個物件」。GoF 在書的開頭就寫了這個原則——優先用物件組合，而不是類別繼承。後面第 6 篇分辨 Template Method 和 Strategy 時，這個維度就是那一刀。

## 第零個問題：真的需要 pattern 嗎

所有流程圖的第一格都是同一個問題：**一個函式、一個 dict、或多一個參數，能不能解決？**

Python 裡函式是一等公民，很多 pattern 的「物件」部分可以直接省掉：

```python
# Strategy：不用介面和類別，傳一個函式就好
def checkout(amount, pay=pay_by_card):
    return pay(amount)

# 用字串挑策略：一個 dict 就是一張分派表
PAYMENTS = {"card": pay_by_card, "paypal": pay_by_paypal}
checkout(100, PAYMENTS[method])
```

判斷要不要升級成完整的 pattern，有兩條常被混在一起的經驗法則，分清楚：

- **三次法則（Rule of Three）**：同樣的東西寫到第三次再抽象化。第一次直接寫，第二次忍著複製，第三次才看得出哪些是真的共通、哪些只是巧合（Fowler 在《Refactoring》裡引用 Don Roberts 的說法）。這是在問「**什麼時候**抽象化」。
- **童軍法則（Boy Scout Rule）**：離開營地時讓它比你來時乾淨一點（Robert C. Martin 推廣的說法）。這是在問「**每次經過時**順手整理」，跟要不要引入 pattern 是兩回事。

這個系列的每一個條目都有「什麼時候不要」，就是為了讓這一格不是口號。

## 讀圖的記號

圖鑑裡的圖只用兩種：**UML 類別圖**（看關係）和**流程圖**（做決定）；少數地方用到 UML 時序圖和狀態圖，到時候再說明。記號一律照標準畫，因為箭頭方向畫反了，意思就反了。

[![記號對照表：上半部是 UML 類別圖六種關係，繼承是實線加空心三角形指向父類別，實作介面是虛線加空心三角形，組合是實心菱形在擁有者端，聚合是空心菱形在擁有者端，關聯是實線，相依是虛線加開放箭頭指向被使用的一方；中間是類別框，斜體代表抽象，底線代表靜態；下半部是流程圖的終端、處理、判斷、預定義程序四種形狀。](assets/columns/dp-atlas/legend.zh.svg)](assets/columns/dp-atlas/legend.zh.svg)

幾個最常畫錯、也最常被問的地方：

- **三角形一定在父類別（或介面）那端。** 箭頭的意思是「我是一種它」，從子類別指向父類別。
- **實線三角形 vs 虛線三角形**：繼承一個類別（拿到實作）是實線；實作一個介面（只承諾行為）是虛線。在 Python 裡繼承 `ABC` 或寫 `Protocol` 都算後者——你承諾的是方法簽名，不是拿到程式碼。
- **菱形畫在「整體」那端。** `Car ◆—— Engine` 讀作「Car 擁有 Engine」。實心（組合）表示部分的生命週期跟著整體：整體被刪除，部分也跟著沒了；空心（聚合）表示部分可以獨立存在，甚至同時屬於別人。
- **關聯 vs 相依**：關聯是長期持有一個參照（通常是一個欄位）；相依是短暫用到（參數、區域變數、在方法裡 `new` 出來）。相依的箭頭指向被用到的那一方。`«create»` 是相依的一種，表示「這裡會建立它」。
- **斜體**：類別名稱是斜體表示抽象類別；方法是斜體表示抽象方法。底線表示靜態成員（屬於類別本身，不屬於某個實例）。

流程圖用 ISO 5807 的形狀：圓角的**終端**（開始、結束）、矩形的**處理**、菱形的**判斷**（一定只有「是／否」兩個出口），以及兩側有雙線的**預定義程序**——意思是「這一步的內容定義在別處」，在這個系列裡就是「翻到某個 pattern 或某一篇」。

## 總決策流程

[![總決策流程圖：從「遇到一個設計上的痛點」開始依序問五題。一個函式、dict 或參數就能解決，就先不用 pattern；痛在要產生哪個物件看第 2 篇建立型；痛在介面接不上或組合包裝看第 3 篇結構型；痛在行為怎麼換、誰來處理、物件怎麼溝通看第 4 篇行為型；痛在資料存取、跨模組事件、外部服務失敗看第 5 篇；都不是，可能是分層與模組邊界的問題。](assets/columns/dp-atlas/flow-master.zh.svg)](assets/columns/dp-atlas/flow-master.zh.svg)

這張圖（還有後面每一篇的流程圖）的規則是**第一個答「是」的就停**。問題的順序是刻意排的：越具體、越不容易誤判的訊號越先問。圖片可以點開看原尺寸。

兩個使用上的提醒：

1. **一個痛點可能同時屬於兩個家族。** 例如「要撤銷操作」：把操作包成物件是 Command（行為型），保存狀態快照是 Memento（行為型），兩個常一起用。流程圖給你第一個候選，第 6 篇才處理「兩個都像」和「該怎麼組合」。
2. **最後一格不是失敗。** 有些痛不是任何一個 pattern 能治的：模組邊界畫錯、該分層的沒分層、資料模型本身有問題。這時候硬套 pattern 只會把問題藏得更深。

## 症狀索引

流程圖適合從頭走；這張表適合已經說得出症狀的時候直接查。左欄盡量寫成你在 code review 裡會說的話。

| 你看到的症狀 | 先看 | 篇 | 更簡單的替代 |
|:--|:--|:--|:--|
| 一長串 `if/elif` 依種類挑演算法，而且種類會增加 | Strategy | 4 | 函式 dict |
| 同一組 `if self.state == …` 散在每個方法 | State | 4 | 狀態轉移表（dict） |
| 好幾個子類別複製同一個流程，只改中間兩步 | Template Method | 4 | 把那兩步當參數傳進去 |
| 要撤銷／重做、排隊、記錄「做了什麼」 | Command（＋Memento） | 4 | 存 `(函式, 參數)` |
| 改一個物件，要手動通知越來越多地方 | Observer | 4 | callback 清單 |
| 一群 UI 元件互相引用，改一個牽動全部 | Mediator | 4 | 一個協調函式 |
| 對一棵樹到處寫 `isinstance(node, Folder)` | Composite | 3 | — |
| 穩定的型別階層，卻一直要加新的運算 | Visitor | 4 | `functools.singledispatch` |
| 建構子 8 個參數，一半選填，還有跨欄位檢查 | Builder | 2 | 關鍵字參數＋`dataclass` |
| `new ConcreteX()` 散在 20 處，換實作要改 20 處 | Factory Method／DI | 2 | 一個工廠函式 |
| 一整組元件要一起換（深色／淺色、MySQL／Postgres） | Abstract Factory | 2 | — |
| 「全域變數」換了名字叫 `XxxManager.getInstance()` | 用 DI 取代 Singleton | 2 | 模組層級的一個實例 |
| 第三方 SDK 的介面跟你的程式對不上 | Adapter | 3 | 一個轉換函式 |
| 做一件事要依序碰六個子系統 | Facade | 3 | 一個函式 |
| 要延遲載入、加權限、加快取，又不想改原類別 | Proxy | 3 | `functools.cache` |
| 子類別數量照「功能 × 平台」相乘 | Bridge 或 Decorator | 3 | — |
| 大量相似的小物件把記憶體吃光 | Flyweight | 3 | `sys.intern`、快取 |
| 程式到處都在檢查 `if x is None` | Null Object | 5 | `Optional` 加一次檢查 |
| SQL 散在業務邏輯裡，測試要開資料庫 | Repository | 5 | 一個查詢模組 |
| 好幾個寫入要一起成功或一起失敗 | Unit of Work | 5 | ORM 的 session／交易 |
| 篩選條件的組合越寫越多 | Specification | 5 | 謂詞函式 |
| 外部服務一掛，整個系統跟著卡住 | Retry＋Circuit Breaker | 5 | 逾時（timeout） |
| 模組 A 發事件，不該知道 B、C、D 在聽 | Event Bus | 5 | 函式加 dict |

最右欄不是湊數。這個系列的立場是：**能用右欄解決，就不要用中間那欄。** 中間那欄的價值，在於右欄撐不住的那一天——種類多到 dict 管不住、需要的不只是一個函式而是一組相關行為、或者團隊需要一個大家都認得的名字來溝通。

## 接下來

下一篇從建立型開始。第一個要拆開的，就是最常被混為一談的三個名字：Simple Factory、Factory Method、Abstract Factory。

**參考**：Gamma, Helm, Johnson, Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software*（Addison-Wesley, 1994）；Martin Fowler, *Refactoring*（第 2 版, 2018）；OMG, *Unified Modeling Language* 2.5.1（2017）；ISO 5807:1985（流程圖符號）。
