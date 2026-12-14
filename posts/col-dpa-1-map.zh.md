寫程式常遇到同一類麻煩：付款方式越加越多，`if` 判斷跟著越拉越長；一個物件改了，要通知的地方越來越多；建一個物件要塞八個參數。前人把這些麻煩各自的解法取了名字，叫設計模式（design pattern）；最常被引用的 23 個來自 1994 年四位作者合寫的一本書，大家簡稱 GoF。這個系列是一本查這些名字的圖鑑：從你手上的症狀出發，告訴你該翻到哪一頁、那一頁的 pattern 會帶來什麼代價、什麼時候其實不該用它。

一般的教學從 pattern 出發：「這是 Observer，它長這樣」，讀者要先猜得到名字才查得到。這本圖鑑反過來，而且每個條目都多寫一欄「什麼時候不要」和更簡單的替代，常常只是一個函式或一個 dict。我自己踩過的坑多半是 pattern 用得太早、太重，經過寫在[最好的實作不是最完美的](post:tradeoff-not-perfection)那篇；pattern 為什麼存在、什麼時候不值得用，由平行的系列[為什麼要懂設計模式](post:col-dpp-1-three-levels)處理，這一個系列只做查表。

範例來自我的筆記 [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace/tree/LearningBranch/pack)（下文簡稱 Palace）：我開始自己規劃架構那段時間，一個 pattern 一個 pattern 寫下來的 Python 練習，按課分資料夾（Course 1、Course 2…，下文寫「第 N 課」），不是上線的系統。這個系列是我回頭重讀它時整理的；當時寫得跟 GoF 原意有落差的地方（例如我把 Simple Factory 叫成 Factory Method），會直接寫出差在哪裡。

## 這本圖鑑怎麼讀

六篇的分工：

| 篇 | 內容 | 什麼時候翻 |
|:--|:--|:--|
| 這篇 | 總決策流程、症狀索引、讀圖記號 | 不知道從哪裡開始 |
| [建立型](post:col-dpa-2-creational) | Factory Method、Abstract Factory、Builder、Prototype、Singleton（與 DI）、Object Pool | 痛在「要產生哪個物件、怎麼產生」 |
| [結構型](post:col-dpa-3-structural) | Adapter、Bridge、Composite、Decorator、Facade、Flyweight、Proxy | 痛在「介面接不上、物件怎麼組合或包裝」 |
| [行為型](post:col-dpa-4-behavioral) | GoF 的 11 個 | 痛在「行為怎麼換、請求怎麼傳、物件怎麼溝通」 |
| [GoF 之外](post:col-dpa-5-beyond) | Event Bus、Repository、Unit of Work、Specification、Null Object、Retry 與 Circuit Breaker、Middleware | 痛在應用程式的邊界：資料、事件、外部服務 |
| [長得像的 pattern](post:col-dpa-6-lookalikes) | 長得像的 pattern 怎麼分、pattern 怎麼組合 | 兩個都像，不知道選哪個 |

每一個 pattern 的條目都是同一個格式，方便對照：

- **意圖**：一句話，它要解決什麼。
- **什麼情境用**：具體的場景，越像你真的會遇到的越好。
- **治什麼味道**：用了它之後消失的那個 code smell（壞味道：程式還能跑，但改起來越來越痛的跡象）。沒有這個味道就不需要它。
- **什麼時候不要**：更簡單的替代方案（常常是一個函式、一個 dict、一個參數）。
- **結構圖**：一張最小的 UML 類別圖。只畫參與者和關係，不畫你用不到的。

這本圖鑑是查表用的參考書，不收我在工作專案裡的決策經過。那些寫在別處：[ACA 系列](post:col-aca-1-why)記錄我第一次刻意把 FSM 加事件匯流排、Command、Composite 加 Strategy 組在一個桌面工具裡，以及[一年後回頭看哪裡過度設計](post:col-aca-6-retro)；研究資料平台上的人工確認頁面，則是[寫到第三次才抽成共用的一頁](post:col-dp-8-human-check)。

## Pattern 是什麼，不是什麼

一個 design pattern 是**一個反覆出現的問題，加上一個有名字、代價已知的解法**。重點有三個：

1. **名字是溝通工具。** 在 code review 寫「這裡用 Strategy」比寫「把這段邏輯抽成一個介面，讓呼叫端注入不同實作」快，而且對方立刻知道你要承擔什麼代價。
2. **它描述的是關係。** 同一個 Observer，在 Python 可以是一串 callback，在 C# 是 `event`。圖鑑裡的類別圖只畫關係，語言只是寫法。
3. **每個 pattern 都有代價。** 多一層間接、多幾個類別、多一個讀程式的人要先理解的概念。只有在「沒有它的痛」大於「有它的成本」時才划算。

GoF（Gamma、Helm、Johnson、Vlissides 的 *Design Patterns*，1994）把 23 個 pattern 依**目的**分成建立型 5 個、結構型 7 個、行為型 11 個。比較少人記得的是它還有第二個維度：**範圍**。

| 範圍 | 意思 | GoF 裡屬於這一類的 |
|:--|:--|:--|
| 類別（class） | 關係靠繼承建立，編譯時就固定 | Factory Method、Adapter（類別版）、Interpreter、Template Method |
| 物件（object） | 關係靠組合建立，執行時可以換 | 其餘全部 |

GoF 只把 4 個歸在類別範圍（Adapter 兩種版本都有），其他都靠「持有另一個物件」。也就是說，連整理出這些 pattern 的人，大多數時候都選組合；GoF 在書的開頭就寫了這個原則：優先用物件組合，而不是類別繼承。[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇分辨 Template Method 和 Strategy 時，「繼承還是組合」是對照表裡的一列。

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

要不要升級成完整的 pattern，我用三次法則（Rule of Three，Fowler 在《Refactoring》引用 Don Roberts 的說法）：第一次直接寫，第二次忍著複製，第三次才看得出哪些是真的共通。上面那個人工確認頁面，就是照這條等到第三次才動手。

## 總決策流程

[![總決策流程圖：從「遇到一個設計上的痛點」開始依序問五題。一個函式、dict 或參數就能解決，就先不用 pattern；痛在要產生哪個物件看第 2 篇建立型；痛在介面接不上或組合包裝看第 3 篇結構型；痛在行為怎麼換、誰來處理、物件怎麼溝通看第 4 篇行為型；痛在資料存取、跨模組事件、外部服務失敗看第 5 篇；都不是，可能是分層與模組邊界的問題。](assets/columns/dp-atlas/flow-master.zh.svg)](assets/columns/dp-atlas/flow-master.zh.svg)

圖上的五題，依序是：

1. 一個函式、dict 或參數能不能解決？能，就先不用 pattern。
2. 痛在「要產生哪個物件」？翻建立型。
3. 痛在介面接不上，或物件怎麼組合、包裝？翻結構型。
4. 痛在行為怎麼換、請求由誰處理、物件怎麼溝通？翻行為型。
5. 痛在資料存取、跨模組事件、外部服務失敗？翻 GoF 之外。

規則是**第一個答「是」的就停**。順序大致從容易確認的訊號開始；行為型那張圖的前幾題常同時答得出「是」，那篇會說明怎麼處理。圖可以點開看原尺寸，記號說明在文末。

兩個使用上的提醒：

1. **一個痛點可能對到兩個 pattern。** 例如「要撤銷操作」：Command 把操作包成物件，Memento 保存狀態快照，兩個常一起用。流程圖給第一個候選，[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇處理「兩個都像」和組合。
2. **走到最後一格，通常表示問題不在程式結構。** 有些痛不是任何一個 pattern 能治的：模組邊界畫錯、該分層的沒分層、資料模型本身有問題。這時候硬套 pattern 只會把問題藏得更深。

## 症狀索引

說得出症狀時，直接查這張表。左欄是 code review（同事互相檢查程式）時會聽到的抱怨，中欄是對應的 pattern，右欄是更簡單的寫法。

| 你看到的症狀 | 先看 | 在哪篇 | 更簡單的替代 |
|:--|:--|:--|:--|
| 一長串 `if/elif` 依種類挑演算法，而且種類會增加 | Strategy | 行為型 | 函式 dict |
| 同一組 `if self.state == …` 散在每個方法 | State | 行為型 | 狀態轉移表（dict） |
| 好幾個子類別複製同一個流程，只改中間兩步 | Template Method | 行為型 | 把那兩步當參數傳進去 |
| 要撤銷／重做、排隊、記錄「做了什麼」 | Command（＋Memento） | 行為型 | 存 `(函式, 參數)` |
| 改一個物件，要手動通知越來越多地方 | Observer | 行為型 | callback 清單 |
| 一群 UI 元件互相引用，改一個牽動全部 | Mediator | 行為型 | 一個協調函式 |
| 對一棵樹到處寫 `isinstance(node, Folder)` | Composite | 結構型 | — |
| 穩定的型別階層，卻一直要加新的運算 | Visitor | 行為型 | `functools.singledispatch` |
| 建構子 8 個參數，一半選填，還有跨欄位檢查 | Builder | 建立型 | 關鍵字參數＋`dataclass` |
| `new ConcreteX()` 散在 20 處，換實作要改 20 處 | Factory Method／DI | 建立型 | 一個工廠函式 |
| 一整組元件要一起換（深色／淺色、MySQL／Postgres） | Abstract Factory | 建立型 | — |
| 「全域變數」換了名字叫 `XxxManager.getInstance()` | 用 DI 取代 Singleton | 建立型 | 模組層級的一個實例 |
| 第三方 SDK 的介面跟你的程式對不上 | Adapter | 結構型 | 一個轉換函式 |
| 做一件事要依序碰六個子系統 | Facade | 結構型 | 一個函式 |
| 要延遲載入、加權限、加快取，又不想改原類別 | Proxy | 結構型 | `functools.cache` |
| 子類別數量照「功能 × 平台」相乘 | Bridge 或 Decorator | 結構型 | — |
| 大量相似的小物件把記憶體吃光 | Flyweight | 結構型 | `sys.intern`、快取 |
| 程式到處都在檢查 `if x is None` | Null Object | GoF 之外 | `Optional` 加一次檢查 |
| SQL 散在業務邏輯裡，測試要開資料庫 | Repository | GoF 之外 | 一個查詢模組 |
| 好幾個寫入要一起成功或一起失敗 | Unit of Work | GoF 之外 | ORM 的 session／交易 |
| 篩選條件的組合越寫越多 | Specification | GoF 之外 | 謂詞函式 |
| 外部服務一掛，整個系統跟著卡住 | Retry＋Circuit Breaker | GoF 之外 | 逾時（timeout） |
| 模組 A 發事件，不該知道 B、C、D 在聽 | Event Bus | GoF 之外 | 函式加 dict |

能用右欄解決，就不要用中間那欄。中間那欄留給右欄撐不住的那一天：種類多到 dict 管不住、需要一組相關行為而不只一個函式、或團隊需要一個大家都認得的名字。

## 讀圖的記號

不看圖也讀得懂這個系列，這一節給想讀圖的人。圖只有兩種：**UML 類別圖**（看關係）和**流程圖**（做決定）；少數用到的時序圖和狀態圖，到時候再說明。記號照標準畫，因為箭頭畫反了，意思就反了。

[![記號對照表：上半部是 UML 類別圖六種關係，繼承是實線加空心三角形指向父類別，實作介面是虛線加空心三角形，組合是實心菱形在擁有者端，聚合是空心菱形在擁有者端，關聯是實線，相依是虛線加開放箭頭指向被使用的一方；中間是類別框，斜體代表抽象，底線代表靜態；下半部是流程圖的終端、處理、判斷、預定義程序四種形狀。](assets/columns/dp-atlas/legend.zh.svg)](assets/columns/dp-atlas/legend.zh.svg)

幾個最常畫錯、也最常被問的地方：

- **三角形一定在父類別（或介面）那端。** 箭頭的意思是「我是一種它」，從子類別指向父類別。
- **實線三角形 vs 虛線三角形**：繼承一個類別（拿到實作）是實線；實作一個介面（只承諾行為）是虛線。在 Python 裡繼承 `ABC` 或寫 `Protocol` 都算後者：你承諾的是方法簽名，不是拿到程式碼。
- **菱形畫在「整體」那端。** `Car ◆—— Engine` 讀作「Car 擁有 Engine」。實心（組合）表示部分的生命週期跟著整體：整體被刪除，部分也跟著沒了；空心（聚合）表示部分可以獨立存在，甚至同時屬於別人。
- **關聯 vs 相依**：關聯是長期持有一個參照（通常是一個欄位）；相依是短暫用到（參數、區域變數），箭頭指向被用到的那一方。斜體表示抽象，底線表示靜態成員。

流程圖用 ISO 5807 的形狀：圓角是開始與結束、矩形是處理、菱形是只有「是／否」兩個出口的判斷，兩側有雙線的框表示「翻到某個 pattern 或某一篇」。

## 接下來

下一篇從建立型開始。第一個要拆開的，就是最常被混為一談的三個名字：Simple Factory、Factory Method、Abstract Factory。

**參考**：Gamma, Helm, Johnson, Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software*（Addison-Wesley, 1994）；Martin Fowler, *Refactoring*（第 2 版, 2018）；OMG, *Unified Modeling Language* 2.5.1（2017）；ISO 5807:1985（流程圖符號）。
