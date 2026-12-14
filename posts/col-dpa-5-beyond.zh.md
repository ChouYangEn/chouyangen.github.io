GoF 的 23 個 pattern 寫於 1994 年，談的是一個程式內部的物件怎麼組織。今天大部分程式真正痛的地方在**邊界**：跟資料庫之間、模組與模組之間、跟會失敗的外部服務之間。這一篇收的是在這些邊界上最常出現的 pattern，它們大多來自後來的書：Fowler 的 *Patterns of Enterprise Application Architecture*（2002）、Evans 的 *Domain-Driven Design*（2003）、Nygard 的 *Release It!*（2007）。

## 決策流程

[![GoF 之外的決策流程圖：從「痛點在應用程式的邊界」開始依序問七題。發事件的一方不該知道誰在聽選 Event Bus；業務邏輯裡散著查詢選 Repository；好幾個寫入要一起成功或一起失敗選 Unit of Work；規則要組合、重用選 Specification；到處檢查 None 選 Null Object；外部服務失敗會拖垮呼叫端選 Retry 加 Circuit Breaker；每個請求都要經過同一串橫切關注選 Middleware pipeline；都不是就回到第 2 到 4 篇。](assets/columns/dp-atlas/flow-beyond.zh.svg)](assets/columns/dp-atlas/flow-beyond.zh.svg)

## Event Bus／Publish–Subscribe（事件匯流排）

[![Event Bus 類別圖：OrderService 只依賴 EventBus，呼叫 publish(topic, event)；EventBus 依主題保存零到多個處理函式（聚合）；send_receipt 與 reserve_stock 是透過 subscribe 註冊的處理函式，發布者從不參照它們。](assets/columns/dp-atlas/event-bus.svg)](assets/columns/dp-atlas/event-bus.svg)

- **意圖**：發布者和訂閱者都只認識匯流排和「主題」，彼此不認識。
- **什麼情境用**：下單成功後要寄收據、扣庫存、加點數、通知物流——這些是不同模組的事，下單模組不該 import 它們；外掛系統；遊戲裡的成就、音效、UI 都對同一個「敵人死亡」事件有反應。
- **治什麼味道**：核心模組為了「通知別人」而 import 了一堆它本來不需要知道的模組，形成循環相依。
- **最小實作就是一個函式加一個 dict**——這也是整個系列反覆強調的：

```python
from collections import defaultdict

_handlers = defaultdict(list)          # topic -> [fn, ...]

def subscribe(topic, fn):
    _handlers[topic].append(fn)

def publish(topic, event):
    for fn in list(_handlers[topic]):  # 複製一份：處理函式可能在途中取消訂閱
        fn(event)
```

  在一個行程裡，這十行通常就夠了。不需要先寫一個 `EventBus` 類別、一個 `Event` 基底類別、一個 `IHandler` 介面。這兩個方向我都走過：以前遇到「某件事發生要通知幾個地方」會直接寫一個 EventBus 類別，後來改成一個 dict 加一個函式，經過寫在[最好的實作不是最完美的](post:tradeoff-not-perfection)；ACA 的四個畫面區塊要互相通知時，我寫了自己的事件匯流排，一年後回頭列的注意事項在[四個區塊怎麼知道彼此變了](post:col-aca-2-fsm-bus)。
- **什麼時候不要**：只有一個固定的接收者（直接呼叫）；或流程有嚴格順序、需要回傳值（那是函式呼叫，不是事件）。
- **代價**：
  - **「誰在聽？」變難回答。** 控制流程從程式碼裡消失，只剩一個主題字串。主題用常數或列舉，事件用有型別的資料（`dataclass`），至少讓搜尋找得到。
  - **一個處理函式丟例外，後面的就不跑了。** 上面的十行沒處理這件事；正式使用要逐一 `try/except` 並記錄。
  - **同步的匯流排會讓發布者等。** 處理函式慢，發布者就慢。
  - **行程掛了事件就沒了。** 要跨行程、不能遺失，就是訊息佇列的領域（Kafka、RabbitMQ 這類），還要處理「資料庫寫入成功但事件沒發出去」這類一致性問題——那已經不是這個 pattern 能單獨解決的。
- **跟 Observer 的差別**：Observer 的觀察者直接向**某個主題物件**註冊，知道自己在觀察誰；Event Bus 中間多了一個匯流排，雙方只共享一個主題名稱。[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇有完整比較。

## Repository（儲存庫）與 Unit of Work（工作單元）

這兩個幾乎總是一起出現，所以畫在同一張圖。

[![Repository 與 Unit of Work 類別圖：PlaceOrder 把 UnitOfWork 當 context manager 使用；UnitOfWork 以組合擁有 session 與建立在它上面的 products、orders 兩個儲存庫，離開時決定 commit 或 rollback；ProductRepository 是介面，SqlProductRepo 與給測試用的記憶體版 FakeProductRepo 實作它。](assets/columns/dp-atlas/repository-uow.svg)](assets/columns/dp-atlas/repository-uow.svg)

### Repository

- **意圖**：用一個「像集合一樣」的介面存取領域物件（`get(id)`、`add(obj)`、`list(...)`），把怎麼查資料庫藏在後面。
- **什麼情境用**：業務邏輯要能在不開資料庫的情況下測試（換成圖上的 `FakeProductRepo`，背後只是一個 dict）；同一個領域物件的查詢散在十個地方，想集中、想用業務的名字命名（`orders.overdue()` 而不是一段 SQL）。
- **治什麼味道**：SQL 或 ORM 查詢散在業務邏輯裡；測試一個計價規則也要準備資料庫。
- **什麼時候不要**：應用程式本身就是對資料表的 CRUD，沒有值得保護的業務邏輯。另一個常見的反模式是「泛型 Repository」：在 ORM 外面再包一層只會把每個方法原封不動轉交的 `Repository[T]`，它沒有隱藏任何東西，只多了一層。
- **跟 DAO 的差別**：DAO（Data Access Object）通常以**資料表**為單位、方法貼近 SQL；Repository 以**領域物件**為單位（DDD 所說的 aggregate：一組要一起保持一致的物件，跟 UML 的「聚合」菱形是兩回事）、介面像一個集合。

### Unit of Work

- **意圖**：追蹤一次業務操作裡所有的修改，最後**一次**提交；失敗就全部不算。
- **什麼情境用**：下單要同時扣庫存、建訂單、記帳，必須一起成功或一起失敗（我的筆記 Palace 裡的電商訂單範例正是這樣：庫存不足時 rollback。Palace 是我學 pattern 時寫的 Python 練習，見[總流程那篇](post:col-dpa-1-map)）。
- **治什麼味道**：每個 repository 各自 commit，中間一步失敗就留下一半的資料；或者交易的開始與結束散在好幾個函式裡，沒人說得清楚邊界在哪。
- **什麼時候不要**：你用的 ORM 已經是 Unit of Work。SQLAlchemy 的 `Session` 會追蹤物件的變化並在 flush／commit 時一起寫出，文件就把它描述成 unit of work；EF Core 的 `DbContext`，官方文件直接寫它是 Unit of Work 和 Repository 的組合。小專案直接用 session 的交易就好。
- **為什麼要用 `with`**：我寫這份筆記時，在最後留了一個自己答不出來的問題：為什麼要特地用 `with`，用別的流程控制不行嗎？現在的答案是：可以，`try/except/finally` 一樣做得到，`with` 的價值在於**讓你沒辦法忘記**。交易邊界有三條路徑——正常結束、丟例外、提早 `return`——每一條都要正確地 commit 或 rollback。手寫 `try/finally` 時，每個使用的地方都要寫對；寫成 context manager 後，這個保證只寫一次。我當時的範例看起來多此一舉，是因為 `InMemoryDB` 沒有「還沒提交的修改」這個概念，`commit()` 只是加一行標記；到了電商訂單那個範例有了 rollback，價值才顯現。
- **兩種提交風格**：我筆記裡的版本是「沒有例外就自動 commit」（SQLAlchemy 的 `with Session.begin():` 也是這樣）。另一種是 Percival 與 Gregory 在 *Architecture Patterns with Python* 裡的做法：`__exit__` 一律 rollback，**必須明確呼叫 `uow.commit()`** 才會寫入——預設安全，忘了提交只會讓資料沒寫進去，而不會把你沒打算提交的東西寫進去。兩種都合理，團隊選一種、寫清楚。

## Specification（規格）

[![Specification 類別圖：Specification 是介面，有 is_satisfied_by(x) 以及 and_、or_、not_ 組合方法；InStock 與 PriceBelow 是葉節點規格；AndSpec 實作 Specification 並以組合擁有兩個子規格，所以規則可以組成一棵樹。](assets/columns/dp-atlas/specification.svg)](assets/columns/dp-atlas/specification.svg)

- **意圖**：把一條業務規則（「有庫存」「價格低於 100」「VIP 客戶」）封裝成一個可以組合的物件，回答「這個東西符不符合」。
- **來源**：Eric Evans 與 Martin Fowler 的論文 *Specifications*，也收在 Evans 的 *Domain-Driven Design*。結構上它是 Composite，語意上是一個小型的 Interpreter。
- **什麼情境用**：同一條規則要用在三個地方：篩選列表、驗證輸入、產生查詢條件；使用者可以自己組合條件（進階搜尋、告警規則）。
- **治什麼味道**：`if p.stock > 0 and p.price < 100 and not p.discontinued` 這種條件在好幾個地方各寫一份，改規則要找遍全專案，而且總會漏一份。
- **什麼時候不要**：規則只用一次。Python 裡，謂詞函式就是規格；想要 `&`、`|`、`~` 的寫法，十幾行就有：

```python
class Spec:
    def __init__(self, pred): self.pred = pred
    def __call__(self, x): return self.pred(x)
    def __and__(self, other): return Spec(lambda x: self(x) and other(x))
    def __or__(self, other): return Spec(lambda x: self(x) or other(x))
    def __invert__(self): return Spec(lambda x: not self(x))

in_stock = Spec(lambda p: p.stock > 0)
cheap = Spec(lambda p: p.price < 100)
picks = [p for p in products if (in_stock & cheap)(p)]
```

- **它真正值錢的時候**：同一個規格**既能在記憶體裡判斷，又能轉成資料庫查詢**。這時每個規格類別多一個 `to_query()`。如果你用的 ORM 的查詢運算式本身就能組合（SQLAlchemy 的條件運算式可以 `and_()`、`or_()`），很多時候不需要再包一層。

## Null Object（空物件）

[![Null Object 類別圖：Client 對工廠回傳的任何 Animal 呼叫 speak；Dog 與 NullAnimal 都實作 Animal；沒有符合時工廠回傳 speak 什麼都不做的 NullAnimal，而不是 None，所以呼叫端不需要檢查 None。](assets/columns/dp-atlas/null-object.svg)](assets/columns/dp-atlas/null-object.svg)

- **意圖**：用一個「什麼都不做」但介面完整的物件，取代 `None`，讓呼叫端不必到處檢查。
- **來源**：Bobby Woolf 在 *Pattern Languages of Program Design 3*（1998）。Palace 第 4 課的 `NullObjectPattern.py`：找不到動物時回傳 `NullAnimal`。
- **標準函式庫裡就有**：`contextlib.nullcontext()`（一個什麼都不做的 context manager，讓「有時候要上鎖、有時候不用」的程式碼只寫一種）；`logging.NullHandler`（函式庫預設掛上它，使用者沒設定 logging 時就安靜地丟掉訊息）。
- **治什麼味道**：`if logger is not None: logger.info(...)` 這種判斷散在每一個呼叫點。
- **什麼時候不要**：「沒有」本身是一個需要處理的錯誤——例如找不到使用者應該回 404，而不是假裝找到一個什麼都不做的使用者。Null Object 會把這種錯誤藏起來，讓它在很遠的地方才出現奇怪的結果。這時用 `Optional` 型別加一次明確的檢查，或直接丟例外。

## Retry 與 Circuit Breaker（重試與斷路器）

重試處理的是**暫時的**失敗（網路抖一下）；斷路器處理的是**持續的**失敗（對方掛了）——它不讓你繼續打一個已經掛掉的服務，把對方和自己都拖垮。

[![Circuit Breaker 的 UML 狀態圖：初始狀態是 Closed。在 Closed 裡，失敗次數小於門檻 N 時失敗會讓計數加一，成功會歸零；失敗使計數達到 N 時轉到 Open，並設定 open_until 為現在加 T。在 Open 裡每次呼叫都直接拒絕；經過時間 T 後轉到 HalfOpen。在 HalfOpen 裡成功就回到 Closed 並歸零，失敗就回到 Open。](assets/columns/dp-atlas/circuit-breaker.svg)](assets/columns/dp-atlas/circuit-breaker.svg)

這張是 **UML 狀態機圖**，記號跟類別圖不同：實心圓是初始狀態；圓角框是狀態，框內下半部是**內部轉移**（不離開狀態）；箭頭上的文字是「事件 [守衛條件] / 動作」，例如 `failure [fails+1≥N] / open_until=now+T` 讀作「發生失敗、而且這次失敗會讓計數達到 N 時，設定重新開放的時間」；`after(T)` 是 UML 的時間事件。

- **意圖**：Retry——對暫時性錯誤自動再試；Circuit Breaker——連續失敗後直接拒絕呼叫一段時間，之後放一次試探，成功才恢復。
- **來源**：斷路器由 Michael Nygard 的 *Release It!*（2007）推廣；退避加抖動（jitter）可以參考 AWS 架構部落格的 "Exponential Backoff and Jitter"（Marc Brooker, 2015）。
- **什麼情境用**：任何呼叫外部服務的地方：資料庫、第三方 API、另一個微服務、LLM 服務。
- **治什麼味道**：對方一掛，你的執行緒全部卡在等待逾時，整個系統跟著掛；或對方剛恢復，就被所有客戶端同時重試打回去。
- **Retry 的規則**：
  - **只重試冪等的操作。** 「扣款」重試三次可能扣三次。
  - **指數退避加抖動。** 所有客戶端用一樣的間隔重試，會在同一個瞬間一起打回去。
  - **限制總次數與總時間，而且只在一層重試。** 三層服務每層最多嘗試 3 次，最下層最多會被打 3×3×3＝27 次。
- **我筆記裡的實作**：Palace 第 6 課的 `resilient` 裝飾器把三件事寫進一個裝飾器：斷路器的狀態放在閉包的 dict 裡、失敗計數、指數退避。它沒有明寫 HalfOpen，但仔細看會發現**其實有**：開路時間過了之後計數沒有歸零，所以下一次呼叫若失敗，計數立刻達到門檻、馬上再打開；成功則歸零——這正是 HalfOpen 的「放一次試探」。跟標準實作的差別是，它沒有限制 HalfOpen 時同時放行幾個呼叫，多執行緒下可能一次放進很多個試探。
- **什麼時候不要**：內部、同一個行程裡的呼叫；失敗本來就應該直接回報給使用者的操作。至少要有**逾時**——沒有逾時的呼叫，重試和斷路器都救不了。
- **組合的順序**：[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇會談 Retry 跟 Circuit Breaker 誰包誰。

## Middleware pipeline（中介層管線）

- **意圖**：每個請求都經過同一串處理層（記錄、驗證、壓縮、錯誤處理），每一層都可以在呼叫下一層之前和之後做事，也可以不呼叫下一層而直接回應。
- **結構**：每一層都是「接收下一層、回傳一個包好的處理函式」——這就是[結構型](post:col-dpa-3-structural)那篇的 Decorator 套在函式上，所以這裡不另畫類別圖。Palace 第 6 課有一份把 Saga 和責任鏈結合起來的練習，正是手寫的洋蔥（`saga_core` 是最裡面真正做事的那一層；Saga 是什麼見[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇的組合段）：

```python
onion = logger_middleware(auth_middleware(saga_core))
# 進去：Logger → Auth → Saga；回來：Saga → Auth → Logger
```

- **在哪裡看得到**：ASGI／WSGI 的 middleware、Django 的 `MIDDLEWARE` 設定、Express、ASP.NET Core 的請求管線。
- **治什麼味道**：每個請求處理函式開頭都複製同一段「檢查 token、記錄、量時間」。
- **什麼時候不要**：只有一兩個端點需要那段邏輯（直接用函式裝飾器）。另外**順序就是語意**：驗證放在記錄之前，被拒絕的請求就不會被記錄。
- **跟責任鏈的差別**：GoF 的責任鏈是「有人處理就停」；middleware 是「每一層都處理，再交給下一層」。[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇把兩者和 Decorator 放在一起比。

## 這一篇的總表

| Pattern | 一句話 | 最小可行的寫法 | 常見來源 |
|:--|:--|:--|:--|
| Event Bus | 雙方只共享主題名稱 | 函式＋dict | 各框架 |
| Repository | 像集合一樣存取領域物件 | 一個查詢模組 | Fowler, PoEAA |
| Unit of Work | 一次業務操作一次提交 | ORM 的 session | Fowler, PoEAA |
| Specification | 可組合的業務規則 | 謂詞函式 | Evans & Fowler |
| Null Object | 什麼都不做的替身 | `nullcontext`、`NullHandler` | Woolf, PLoPD 3 |
| Retry＋Circuit Breaker | 暫時失敗再試、持續失敗就斷開 | 逾時＋有上限的重試 | Nygard, *Release It!* |
| Middleware | 每一層包住下一層 | 函式裝飾器 | 各 Web 框架 |

最後一篇處理查表查不出來的兩件事：長得很像的 pattern 怎麼分開，以及什麼時候該把兩個 pattern 組合起來用。

**參考**：Martin Fowler, *Patterns of Enterprise Application Architecture*（2002）；Eric Evans, *Domain-Driven Design*（2003）；Eric Evans 與 Martin Fowler, *Specifications*；Harry Percival 與 Bob Gregory, *Architecture Patterns with Python*（O'Reilly, 2020）；Michael Nygard, *Release It!*（2007；第 2 版 2018）；Marc Brooker, "Exponential Backoff and Jitter"（AWS Architecture Blog, 2015）；SQLAlchemy 與 EF Core 官方文件。
