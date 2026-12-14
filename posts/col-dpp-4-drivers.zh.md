很多人學完設計模式之後有一個階段，覺得用了模式的程式才是好程式。我想在這一篇把相反的事講清楚：架構簡單的時候，函式就夠了。一個函式配一個字典，就是一個 event bus。

[講三種做完的那篇](post:col-dpp-1-three-levels)用一個參數和一張表改寫結帳函式，沒有寫任何模式類別。這一篇要講的是那個想法最輕的實作長什麼樣子、它少了什麼、以及少的那些東西什麼時候才真的需要補。

## 三種「接下來跑哪一段」

一個程式的結構，很大一部分是在回答「接下來執行哪一段程式，由誰決定」。常見的有三種答法：

| | 誰決定接下來跑什麼 | 加新行為的方式 | 讀程式的人要去哪裡找答案 |
|:--|:--|:--|:--|
| 事件驅動 | 發生了一件事，關心的人各自反應 | 多訂閱一個 handler | 搜尋誰訂閱了這個事件 |
| 資料驅動 | 一張表或一份設定，程式只是照著做 | 在表上加一列 | 看那張表 |
| 函式驅動 | 呼叫的人把「要做什麼」當成值傳進來 | 傳一個不同的函式 | 看呼叫的地方 |

先講清楚用詞，因為這三個詞的標準化程度不一樣：

- 「事件驅動」是通行的說法，小到一個行程內的回呼，大到跨服務的訊息，指的都是「發出的人不知道誰會處理」。
- 「資料驅動」在這裡指的是**行為由資料決定**（規則表、狀態轉移表、設定檔）。它跟 data-oriented design 不是同一件事，後者講的是照 CPU 快取的特性安排記憶體佈局，是效能議題。
- 「函式驅動」不是教科書上的固定術語。我用它指的是「以函式為組合單位」：把行為當參數傳、把小函式接成大函式。它借了函數式程式設計的手法，但不要求純函式或不可變資料。

三種可以混用，實際的系統幾乎都是混用。分開講是因為它們各自取代掉一批模式類別。

[![三種「接下來跑哪一段」：由誰決定，差別在這](assets/posts/col-dpp-4-drivers/ink-three-drivers.zh.svg)](assets/posts/col-dpp-4-drivers/ink-three-drivers.zh.svg)

## 事件驅動：函式加字典

```python
from collections import defaultdict

_handlers = defaultdict(list)

def on(event, handler):
    _handlers[event].append(handler)
    return lambda: _handlers[event].remove(handler)   # 回傳取消訂閱的函式（呼叫兩次會丟 ValueError）

def emit(event, **payload):
    for handler in list(_handlers[event]):            # 複製：handler 裡可以取消訂閱
        handler(**payload)
```

```python
off = on("order.paid", lambda order_id, amount: print("寄收據", order_id, amount))
on("order.paid", lambda order_id, amount: print("扣庫存", order_id))

emit("order.paid", order_id=7, amount=180)   # 寄收據 7 180 / 扣庫存 7
off()
emit("order.paid", order_id=8, amount=20)    # 扣庫存 8
```

不算空行是八行。發出事件的人不知道有誰在聽，要多一個反應就多呼叫一次 `on`。Observer 與 Event Bus 要給的東西，它給了。

這不是 Python 才有的特權。C++ 是一個 `std::unordered_map<std::string, std::vector<std::function<void(const std::string&)>>>` 加 `on`、`emit` 兩個函式，C# 是一個 `Dictionary<string, List<Action<string>>>` 加兩個方法，走訪前一樣先複製清單。

### 它少了什麼

「夠用」的意思是「我知道少了什麼，而我現在不需要」。最常咬人的幾項：

| 少了 | 後果 | 什麼時候才真的痛 | 補的方式 |
|:--|:--|:--|:--|
| 事件名稱的檢查 | `"order.payed"` 打錯字，沒有任何錯誤，只是沒人收到 | 事件變多、或跨模組 | 用常數或列舉；再進一步是每個事件一個型別 |
| 錯誤隔離 | 一個 handler 丟例外，後面的都不會執行，例外回到發出事件的人 | handler 來自不同的負責人 | 逐一 try、記錄、繼續；要先決定這是不是你要的 |
| 生命週期 | 訂閱的東西死不了，或訂閱到已經死的東西 | 訂閱者比匯流排短命 | [上一篇](post:col-dpp-3-lifetime)整篇 |
| 重入 | handler 裡再 `emit`，形成巢狀甚至無限迴圈 | 事件互相觸發 | 佇列化：先排進去，這一輪做完再發 |
| 非同步與跨行程 | 全部在同一個呼叫堆疊上同步執行 | 處理很慢、或要跨機器 | 這時候才需要訊息佇列，而那是另一個等級的工程 |
| 可發現性 | 「付款之後會發生什麼」無法從 `emit` 那一行讀出來 | 永遠都有一點痛 | 訂閱集中寫在一個地方 |

最後一列是事件驅動本身的代價，不是這個簡單版的缺陷，再重的框架也不會讓它消失。

### 我的筆記走過同一條路

DesignPatternPalace 第五課的 11 個檔，是同一個 Observer 一路加東西的過程，照檔名的編號分成五步：每秒去問主體「變了沒」的輪詢 → 主體主動通知（其中 `RxPyStyle` 那一版的觀察者已經不是類別）→ 把訂閱關係搬到獨立的管理器 → 用裝飾器宣告 → 一個 `.when(…).do(…).debounce(…)` 的小語言，內部用 `threading.Timer` 做防彈跳，152 行。

第 2 步的 `RxPyStyle` 四十幾行，跟上面的函式加字典是同一類東西：一串可以呼叫的物件，只差沒有照事件名稱分流的那張表。第 5 步多出來的一百行，買到的是條件過濾與防彈跳。

把這個過程當成學習是對的：要走過一次才知道每一層買了什麼。把它當成範本就反了。第 5 步是「需要條件與防彈跳時」的版本，並沒有比第 2 步更好。沒有那個需求，第 2 步才是正確答案，而且它的每一行都看得懂。

工作上我走過同一條路的正式版本。ACA 的主視窗用狀態機加自寫的事件匯流排傳遞區塊之間的變化；後來為了寫文章整理，31 個事件類別裡真的有人發、有人聽的只有 16 個，剛過一半。回顧時我寫下的結論是：重來一次還會用這些模式，但順序倒過來，先一個函式加一個字典，被真的痛推著升級（[ACA 的回顧](post:col-aca-6-retro)）。

## 函式驅動：把行為當成值

### Strategy 縮成一個函式

筆記第一課的 Strategy 是三個類別：`PayByCreditCard`、`PayByPayPal`，各有一個 `pay(amount)`，加上一個 `PaymentContext` 持有策略並呼叫它。這是教科書的形狀。

當每個策略只有一個方法、沒有自己的狀態時，「一個只有一個方法的物件」就是一個函式：

```python
def by_weight(order): return 60 + 10 * order["kg"]
def flat(order):      return 80

def free_over(limit, otherwise):
    return lambda order: 0 if order["total"] >= limit else otherwise(order)

SHIPPING = {"weight": by_weight, "flat": flat, "promo": free_over(1000, flat)}

def shipping_fee(order, plan):
    return SHIPPING[plan](order)
```

`free_over(1000, flat)` 是一個帶設定的策略，而且它包著另一個策略。用類別寫，這是一個有建構子、有兩個欄位的類別，加上一點 Decorator 的味道；用閉包寫是一行。Context 類別不見了，因為它唯一的工作是「持有並呼叫」，而那就是一個參數。

**什麼時候該回到類別：**

- 策略不只一個操作（要 `validate` 也要 `execute`），而且它們要一起換。
- 策略有需要被檢視、序列化、或顯示在畫面上的設定。閉包裡的 `limit` 從外面看不到。
- 策略需要一個身分：要記錄「用了哪一個」、要比較兩個是不是同一個。
- 策略有自己的生命週期（要開連線、要釋放）。

四個都沒有，類別就只是在函式外面包了一層儀式。

### 其他幾個縮得動的

| 模式 | 類別版在做的事 | 函式版 | 縮不動的條件 |
|:--|:--|:--|:--|
| Command | 把一個請求包成物件，晚點執行 | 閉包，或 `functools.partial(fn, args)` | 要復原：那就需要 `execute` 與 `undo` 成對，還要存狀態 |
| Template Method | 父類別定骨架，子類別填步驟 | 一個函式，步驟當參數傳進來 | 步驟很多而且共用狀態，用參數傳會變成一長串 |
| Decorator | 包一層同介面的物件，加行為 | 接一個函式、回傳一個函式 | 被包的東西有很多方法，每個都要轉發 |
| Factory | 藏起建構方式 | 一個回傳物件的函式；類別本身就可以當工廠傳 | 要一次產生一整組互相搭配的物件（Abstract Factory） |
| Iterator | 一個記得走到哪的物件 | 產生器（`yield`） | 幾乎沒有，語言已經內建 |

最後一列是另一個重點：**有些模式已經被語言吸收了。** Python 的 `for` 與產生器、`with`、裝飾器語法；C# 的 `foreach` 與 `yield return`、`using`、`event`、LINQ；C++ 的範圍 `for`、RAII、`std::function`。在這些地方手寫模式類別，是在重做語言已經做好的事。

### 函式的組合

```python
from functools import reduce

def pipeline(*steps):
    return lambda value: reduce(lambda acc, f: f(acc), steps, value)

slugify = pipeline(str.strip, str.lower, lambda s: s.replace(" ", "-"))
slugify("  Design Pattern  ")    # 'design-pattern'
```

這是 Chain of Responsibility 與 Pipes and Filters 的最小形狀：每一步只知道自己的輸入與輸出。它的限制也很清楚：每一步都要是「一個值進、一個值出」，一旦某一步需要提早結束、需要分支、需要錯誤處理，這個 `reduce` 就不夠了。到那時候再換，換的成本很低，因為每一步本來就是獨立的函式。

## 資料驅動：把決定放進表裡

### State 縮成一張表

筆記第六課的第一個狀態機是 State 模式的標準寫法：抽象的 `State`、`IdleState` 與 `RunningState` 各自實作 `handle(context, action)`、一個 `Context` 持有目前狀態，61 行。它描述的狀態機是：閒置時收到 `go` 變成執行中，執行中收到 `stop` 回到閒置，其他動作不理會。

同一台機器：

```python
TRANSITIONS = {
    ("idle",    "go"):   "running",
    ("running", "stop"): "idle",
}

def step(state, action):
    return TRANSITIONS.get((state, action), state)   # 表上沒有的動作：留在原狀態
```

除了短，表有兩個類別版很難給的東西。

第一，**它可以被檢查**。有沒有哪個（狀態，動作）沒定義，是可以算出來的：

```python
states  = {s for s, _ in TRANSITIONS} | set(TRANSITIONS.values())
actions = {a for _, a in TRANSITIONS}
missing = [(s, a) for s in sorted(states) for a in sorted(actions)
           if (s, a) not in TRANSITIONS]
# [('idle', 'stop'), ('running', 'go')]
```

在類別版裡，「閒置時收到 stop 會怎樣」的答案散在每個類別的 `else` 分支，要讀完全部才知道有沒有漏。

第二，**它可以被別的東西讀**：畫成狀態圖、產生文件、給測試窮舉所有轉移。資料可以被程式處理，程式碼不容易。

轉移時要做事，就在表裡多放一格：

```python
TRANSITIONS = {
    ("idle",    "go"):   ("running", lambda: print("啟動")),
    ("running", "stop"): ("idle",    lambda: print("停止")),
}

def step(state, action):
    nxt, effect = TRANSITIONS.get((state, action), (state, None))
    if effect:
        effect()
    return nxt
```

**什麼時候該回到 State 類別：** 同一課的第二個狀態機就是答案。它是一個遊戲角色的狀態機，每個狀態有 `on_enter`、`on_update`、`on_exit` 三個掛點，`on_update` 每一幀都要跑，裡面是巡邏、追逐這些各自不同的邏輯，還要讀寫角色身上的資料，178 行。這裡每個狀態是一大塊**行為**，不是一個名字。把它塞進表裡，表的每一格會是三個函式，那些函式又需要共用狀態，最後等於用字典重新發明了類別。

判準是：狀態之間的差別主要是「下一個去哪」，用表；主要是「在這個狀態裡要做什麼」，用類別。

### 規則表

```python
RULES = [
    {"field": "age",     "op": "ge", "value": 18,           "error": "未成年"},
    {"field": "country", "op": "in", "value": {"TW", "JP"}, "error": "不支援的地區"},
]

OPS = {
    "ge": lambda a, b: a >= b,
    "in": lambda a, b: a in b,
}

def validate(record, rules=RULES):
    return [r["error"] for r in rules
            if not OPS[r["op"]](record[r["field"]], r["value"])]
```

加一條規則不用動程式；規則可以放進設定檔、可以列給非工程師看。`validate` 是一個極小的直譯器，`RULES` 是它的程式。

這句話同時是資料驅動的賣點與警告：

- **錯誤搬家了。** `"op": "gte"` 打錯，以前是語法或型別錯誤，現在是執行到那一條規則時的 `KeyError`。資料驅動的設計要在載入時驗證整張表，不然就是把編譯期的檢查丟掉了。
- **表會長成語言。** 先是加一個 `"and"`，再來是巢狀條件，然後有人要變數。每一步都合理，走到底是一個沒有文件、沒有除錯器、只有你懂的程式語言。這個現象有名字，叫 inner-platform effect。看到規則表開始需要流程控制，就該停下來：這些規則其實是程式，寫成函式。
- **誰能改這張表，誰就能改行為。** 表如果從外部載入，它就是輸入，要當成不可信的東西處理。

## 從最輕的開始，被什麼推著升級

把上面的內容收成一張表：

| 要解決的事 | 最輕的做法 | 升級的訊號 | 升到 |
|:--|:--|:--|:--|
| 可以換的行為 | 函式當參數 | 多個操作要一起換；需要身分、設定、生命週期 | Strategy 類別 |
| 依種類分派 | 字典查表 | 每個種類有好幾個相關的行為 | 多型 |
| 通知不特定的人 | 函式加字典 | 上面那張「少了什麼」的表裡，有一列開始痛 | 只補那一列；跨行程才上訊息佇列 |
| 狀態轉移 | 轉移表 | 每個狀態有大塊自己的行為 | State 類別 |
| 可以晚點執行的動作 | 閉包 | 要復原、要排隊持久化、要重試 | Command 類別 |
| 可以調整的規則 | 規則表 | 表開始需要流程控制 | 寫回程式 |
| 一連串處理 | 函式組合 | 要提早結束、分支、每一步各自處理錯誤 | Chain of Responsibility／middleware |

這張表要從左往右讀。升級的理由是訊號出現了，不是「之後可能會需要」。 從函式升到類別的成本很低：只要升級後它仍是「一個可以呼叫的東西」，呼叫的地方就不用改；變成好幾個操作要一起換時就不是這樣了，那正是升級的訊號之一。反過來，把一套沒人需要的類別階層拆回函式，得先說服每個已經依賴它的人。

[![從最輕的開始，被訊號推著升級（不是「之後可能會需要」）](assets/posts/col-dpp-4-drivers/ink-upgrade-ladder.zh.svg)](assets/posts/col-dpp-4-drivers/ink-upgrade-ladder.zh.svg)

## 什麼時候不要用模式

- **只有一個實作，而且看不到第二個。** 那層抽象保護的是一個沒發生的變動。
- **會變的是資料，不是行為。** 折扣是 0.9 還是 0.85 不需要 Strategy，需要一個數字。
- **語言已經內建。** 見上面那一段。
- **用了之後，流程從「讀得出來」變成「要執行才知道」，而你沒有換到東西。** 間接的成本是每個讀的人每次都要付的。
- **團隊裡會維護它的人讀不懂。** 一個沒人敢改的精巧設計，在第三層（團隊不會壞掉）上是失敗的。下一篇會細講。

反過來，這些情況值得直接用上完整的模式，不必從函式慢慢長：公開給外部的擴充點（外掛、SDK，改介面的成本很高）、框架已經規定了形狀（跟著框架）、以及問題的結構本身就是那個模式（編譯器的語法樹配 Visitor、畫面元件樹配 Composite）。

## 界線

- 這一篇的 Python 片段在 3.13 跑過，都是單一執行緒、同步執行的最小版本；C++ 與 C# 只用一句話描述型別，沒有附程式。
- 我沒有量測任何一種做法的效能，所以沒有「字典分派比虛擬函式快或慢」這類主張。在絕大多數應用程式的尺度下，這不是選擇的理由。
- 「函式驅動」是我為了整理而用的詞，不是通行術語。
- 筆記的行數（61、152、178）是直接數檔案的行數，含空行、註解與範例程式。〈三種做完〉開頭說第五課最長的檔 194 行，那是另一個檔，不是這裡的 152 行。

## 下一篇

這一篇講的是「可以更輕」。但實務上的問題常常是反方向的：東西已經太重了，或者輕重不一，或者只有寫的人看得懂。[最後一篇](post:col-dpp-5-practice)講模式在團隊裡實際出問題的幾種樣子，以及怎麼在 code review 裡把它們問出來。
