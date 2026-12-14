前面幾篇一個一個 pattern 講，查表就找得到。這一篇處理查表查不出來的兩件事：**兩個 pattern 都像的時候怎麼選**，以及**什麼時候該把兩個組起來用**。

Decorator 和 Proxy 的類別圖幾乎一模一樣，Strategy 和 State 也是。類別圖只告訴你物件怎麼連，分得開它們的是你為什麼這樣連。所以下面每一組都先給一個能把它們分開的問題，再給一張對照表。

## Strategy、State、Command、Template Method

這四個都在處理「一塊會變的行為」。下面這張圖的順序跟[行為型](post:col-dpa-4-behavioral)那篇的流程圖相反：那張照家族排列、Strategy 在第一題；這張先問窄的，Strategy 是最後的「否則」。兩張答得不一樣時，以這張為準。

[![分辨流程圖：從「有一塊會變的行為」開始。用子類別覆寫其中幾步來換，是 Template Method；被持有的物件代表一次請求、要排隊、記錄、撤銷，是 Command；由物件自己依目前狀態把行為換掉，是 State；否則由外部挑選並注入，是 Strategy。](assets/columns/dp-atlas/flow-vs-behavior.zh.svg)](assets/columns/dp-atlas/flow-vs-behavior.zh.svg)

**先問**：誰決定換、什麼時候換？

| | Strategy | State | Command | Template Method |
|:--|:--|:--|:--|:--|
| 變的是 | 一個演算法（怎麼做） | 整組行為（現在是什麼狀態） | 一個請求（要做什麼） | 流程裡的幾個步驟 |
| 誰決定換 | **外部**的呼叫端 | **物件自己**（狀態轉移） | 建立命令的人 | 寫子類別的人 |
| 什麼時候換 | 建立時或偶爾 | 執行中隨時 | 每個請求一個新命令 | 寫程式時就定了（選哪個子類別） |
| 機制 | 組合 | 組合 | 組合 | **繼承** |
| 彼此認識嗎 | 不認識：策略之間互不知道 | 認識：狀態要知道下一個狀態是誰 | 不認識 | — |
| 會被存起來嗎 | 不會 | 不會 | **會**：排隊、記錄、撤銷 | 不會 |

兩個最常被追問的細節：

- **Strategy 和 State 的類別圖一樣**，差別在「狀態物件彼此認識」。`IdleState.handle()` 裡寫著 `ctx.transition_to(RunningState())`；策略物件裡永遠不會寫「換成另一個策略」。如果你的「策略」開始自己決定下一個策略是誰，它已經是 State 了。
- **Command 和 Strategy 都是「把行為包成物件」**，差別是 Command 包的是「**一次**要做的事」，帶著接收者和參數，可以被延後、排隊、重播；Strategy 包的是「**怎麼做**」，會被重複使用在很多次呼叫上。

## Decorator、Proxy、Adapter、Facade

這四個都是「一個物件包住別的東西」。

[![分辨流程圖：從「有一個包住別人的物件」開始。包的是一整個子系統，是 Facade；對外介面跟被包的不一樣，是 Adapter；目的是控制存取（何時建立、能不能用、要不要真的呼叫），是 Proxy；目的是加功能、可疊多層、由組裝的人決定順序，是 Decorator；都不是，就只是一般的委派。](assets/columns/dp-atlas/flow-vs-wrapper.zh.svg)](assets/columns/dp-atlas/flow-vs-wrapper.zh.svg)

**分辨的關鍵**：包起來之後，對外的介面變了沒有？為了什麼包？

| | Adapter | Facade | Proxy | Decorator |
|:--|:--|:--|:--|:--|
| 對外介面 | **換成**呼叫端要的 | **新的**、更簡單的 | **相同** | **相同** |
| 包住 | 一個物件 | 一整個子系統 | 一個物件 | 一個物件，可以一層層疊 |
| 目的 | 讓接不上的接上 | 讓難用的好用 | 控制存取 | 加功能 |
| 被包的物件誰建立 | 外部傳入 | Facade 自己或外部 | 常常是 Proxy 自己（延遲建立） | 外部傳入 |
| 呼叫端知道有包裝嗎 | 知道（它要的就是轉換後的介面） | 知道 | 通常不知道 | 組裝的人知道，使用的人不必知道 |
| 典型例子 | 第三方 SDK 轉成自己的介面 | `Computer.start()` | ORM 延遲載入、RPC stub | Java I/O 串流、Python 的計時裝飾器 |

延伸到 Bridge：Bridge 的類別圖也是「抽象持有一個實作」，但它是**事先設計**、為了兩個維度各自變化；Adapter 是**事後補救**、為了接上已經存在的東西。

## Factory Method、Abstract Factory、Builder（再加 Simple Factory 與 Prototype）

**看三件事**：一次要產生幾個東西、要幾步、決定權在誰手上？

| | Simple Factory | Factory Method | Abstract Factory | Builder | Prototype |
|:--|:--|:--|:--|:--|:--|
| 一次產生 | 一個 | 一個 | **一組**相關的 | 一個**複雜**的 | 一個（複本） |
| 步驟 | 一步 | 一步 | 每種產品一步 | **多步**，最後 `build()` | 一步（複製） |
| 決定權 | 一個函式裡的分支 | **子類別** | **換哪個工廠物件** | Director 或呼叫端的呼叫順序 | **選哪個樣本** |
| 加新的種類 | 改那個函式 | 加子類別 | 加新家族容易，加新產品種類難 | 加一個 builder | 加一個樣本 |
| Python 的輕量版 | dict | 把類別當參數 | 一個模組或一個由建構函式組成的 dataclass | `dataclass`＋關鍵字參數 | `copy`、`dataclasses.replace` |

常見的組合：Abstract Factory 的每一個方法，本身常用 Factory Method 或 Prototype 實作（GoF 書中就是這樣寫的）；Builder 也可以拿一個 Abstract Factory 來產生它要組裝的零件。

## Observer、Mediator、Event Bus

這三個都在處理「一個物件發生了事，別人要知道」。

**先問**：誰認識誰？協調的規則住在哪裡？

| | Observer | Mediator | Event Bus |
|:--|:--|:--|:--|
| 誰認識誰 | 主題持有觀察者清單、只認得觀察者介面；觀察者向主題註冊（拉模式下還持有主題） | 每個同事認識中介者；中介者認識**所有**同事 | 雙方都只認識匯流排和主題名稱 |
| 規則住在哪 | 每個觀察者自己決定怎麼反應 | **中介者裡**：誰該做什麼 | 每個訂閱者自己決定；匯流排只轉送 |
| 方向 | 一對多 | 多對多變成多對一 | 多對多，經過一個中間人 |
| 典型例子 | 資料改了更新畫面 | 對話框裡元件連動、聊天室 | 下單後各模組各做各的事 |
| 主要風險 | 忘了取消訂閱（洩漏或懸空指標） | 中介者變成上帝物件 | 「誰在聽」找不到；事件遺失 |

判斷順序：如果需要**一個地方寫出「A 變了，B 要灰掉，C 要清空」這種規則**，那是 Mediator。如果只是「我變了，有興趣的人自己看著辦」，而發布者和訂閱者在同一個模組、彼此知道，用 Observer；跨模組、不該互相 import，用 Event Bus。

## Composite 與 Decorator

兩個都是**遞迴組合**：一個節點持有和自己同介面的東西。

**分辨的關鍵**：持有幾個？目的是表示「整體」，還是替「一個」加功能？

| | Composite | Decorator |
|:--|:--|:--|
| 持有子節點 | 零到多個 | **剛好一個** |
| 目的 | 表示部分—整體，把操作分配給所有子節點並彙總 | 在轉交前後加上職責 |
| 結果的形狀 | 樹 | 一條鏈 |
| 典型操作 | `total_size()` 加總所有子節點 | `read()` 先解壓縮再回傳 |

GoF 指出兩者常一起出現：Decorator 可以看成只有一個子節點的 Composite，只是目的不同。

## Chain of Responsibility、Decorator、Middleware pipeline

三者都是「一串物件，請求依序經過」。

**看兩件事**：每一層都會做事嗎？可以中途停嗎？

| | Chain of Responsibility（GoF） | Decorator | Middleware pipeline |
|:--|:--|:--|:--|
| 誰處理請求 | **一個**：第一個能處理的 | **每一層**都加一點，核心物件最後處理 | **每一層**都可以處理 |
| 可以中途停嗎 | 可以，處理了就停 | 一般不會（會停的通常叫 Proxy） | 可以：直接回應，不呼叫下一層 |
| 回程 | 沒有 | 有：可以處理回傳值 | 有：洋蔥的另一半 |
| 誰決定順序 | 建鏈的人 | 組裝的人 | 設定檔或註冊順序 |
| 例子 | 審批分級、例外往上拋 | `BufferedInputStream(GZIPInputStream(...))` | Django／ASGI middleware |

Middleware 是兩者的混血：結構是 Decorator（每一層包住下一層），但每一層又可以像責任鏈一樣決定「到我為止」。

## 其他常被問的對

| 這兩個 | 一句話分辨 |
|:--|:--|
| Bridge vs Strategy | 結構一樣；Bridge 的實作端是長期存在的平台或後端、兩邊都是會長的階層，Strategy 是可替換的單一演算法 |
| Mediator vs Facade | Facade 單向，子系統不知道它；Mediator 雙向，同事會主動找它 |
| Memento vs Command 的撤銷 | Memento 存**狀態快照**；Command 存**操作**，撤銷靠反向操作 |
| Flyweight vs Singleton vs Object Pool | Flyweight：很多個、依內容共享、不可變；Singleton：只有一個；Pool：一批可變的、借了要還 |
| Prototype vs Abstract Factory | 都能讓呼叫端不認識具體類別；Prototype 靠複製樣本，Abstract Factory 靠換工廠 |
| Visitor vs Strategy | Visitor 依**元素型別**選方法（雙重分派），Strategy 只換一個演算法 |
| Repository vs DAO | Repository 以領域物件為單位、像集合；DAO 以資料表為單位、像 SQL |
| Proxy vs Adapter | Proxy 介面不變；Adapter 介面改變 |
| Template Method vs Facade | 都把一串步驟收成一個方法；要讓子類別替換其中幾步是 Template Method（行為型，靠繼承），步驟固定、只想讓呼叫端少寫幾行是 Facade（結構型，靠組合） |

## 組合：為什麼是 A＋B，而不是 C＋D

Pattern 很少單獨出現。下面的組合大多在我的筆記 Palace 第 6 課練習過（Palace 是我學 pattern 時寫的 Python 練習，見[總流程那篇](post:col-dpa-1-map)，不是上線的系統）；我在工作專案裡用過的，另外附上那篇文章。每一組寫的是「為什麼這兩個搭」以及「什麼時候該換一組」。

### Command＋Memento：撤銷

- **為什麼搭**：Command 記錄「做了什麼」，Memento 記錄「做之前長什麼樣」。命令在 `execute()` 時向接收者要一個 Memento 存起來，`undo()` 時交還。
- **而不是只用 Command 的反向操作**：Palace 的 `Increment.undo()` 用減法撤銷加法，這在操作可逆時最省記憶體。但「取代全部文字」「刪除一張圖層」這種操作沒有便宜的反向操作，這時 Memento 比較安全。
- **反過來的時候**：狀態很大、操作很頻繁，每一步都存快照太貴，就回到反向操作，或只存差異。

### Saga：Command＋補償＋協調者

- **為什麼搭**：Palace 的 `分散式 Saga 補償機制.py` 裡，每個步驟是一個有 `execute()` 和 `compensate()` 的命令，`SagaCoordinator`（就是 Invoker）記錄成功的步驟，失敗時反向呼叫補償。Saga 這個詞來自 Garcia-Molina 與 Salem 1987 年談長時間交易的論文。
- **而不是分散式交易（兩階段提交）**：跨服務的兩階段提交需要每個參與者在提交前鎖住資源、協調者掛了大家一起等；一般認為在服務各自擁有資料庫的架構裡，它通常不可行或不划算。
- **代價**：補償沒辦法讓原本的動作像沒發生過。「取消訂位並退款」是一個新的業務動作，期間別人可能已經看到中間狀態；補償本身也可能失敗，所以要能重試、要冪等。

### State＋有限狀態機：類別還是表格

- **為什麼搭**：狀態機是模型，State pattern 是實作。Palace 的 `fsm1.py` 是教科書版本，`fsm2.py` 加上 `on_enter`／`on_exit`，是遊戲引擎裡常見的形狀。
- **而不是一張轉移表**：每個狀態的行為很豐富（不同的更新邏輯、不同的動畫、不同的輸入處理）時，一個狀態一個類別比較好讀。
- **反過來的時候**：狀態多、行為薄、轉移規則需要被檢查或畫成圖，就用 `(狀態, 事件) → 下一個狀態` 的表格。

### Repository＋Unit of Work

- **為什麼搭**：好幾個 repository 共用同一個 Unit of Work 的 session，一次業務操作只有一次提交；Repository 讓業務邏輯可以用假的實作測試。
- **而不是 Active Record**：Active Record（Fowler 的名詞；Django 的 model、Rails 的 ActiveRecord 都是這個形狀）讓物件自己會 `save()`，簡單直接；代價是業務物件跟資料庫綁在一起，測試要資料庫，跨物件的交易邊界要另外管。
- **反過來的時候**：以 CRUD 為主、業務規則薄的應用，Active Record 少很多層，通常是更好的選擇。

### Adapter＋Proxy：先轉換，再控制

- **為什麼搭**：Palace 的 `Adapter + Proxy/notion.py` 是 `CachingProxy(NewToOldAdapter(NewAPI()))`：先把新 API 轉成舊介面，再在外面加快取。
- **順序的意義**：Proxy 在外面，快取的鍵和值都是**轉換後的**介面語言，換掉底層 API 時快取不用動；反過來把 Proxy 放在 Adapter 裡面，快取就綁在新 API 的形狀上。
- **注意**：同一個資料夾的 `SmartAdapter` 用 `__getattr__` 把其他屬性都轉給被包的物件，同時是 Adapter 和 Proxy。方便，但 Adapter 的價值本來是「只露出呼叫端需要的窄介面」，整個轉交出去就失去了這一層保護。

### Decorator＋Policy（Strategy）：橫切的權限檢查

- **為什麼搭**：Palace 的 `Decorator/notion.py` 用 `@require("delete")` 裝飾器做權限檢查，而真正的判斷交給一個可替換的 `Policy` 物件。裝飾器負責「在哪裡檢查」，Policy 負責「怎麼判斷」——換權限規則不用動任何被裝飾的函式。
- **而不是在每個函式開頭寫 `if not is_admin(user)`**：那正是 Decorator 要治的味道。
- **兩個實作細節值得在 code review 指出**：`policy=Policy()` 寫在參數預設值裡，預設值只在定義時建立一次，所有呼叫共用同一個實例（無狀態時沒問題，有狀態時就是共享狀態）；`user` 被包裝函式吃掉，被裝飾的函式自己拿不到使用者是誰。

### Retry＋Circuit Breaker：誰包誰

- **為什麼搭**：重試處理暫時失敗，斷路器處理持續失敗；只有重試，對方掛了你會把它打得更死；只有斷路器，網路抖一下就被誤判。
- **順序**：讓重試在外、斷路器在內，**每一次重試都會經過斷路器、被它計數**；斷路器一打開，剩下的重試立刻收到「斷路」而不再打到下游（重試邏輯要設定成不對「斷路」這種錯誤重試）。反過來把重試包在斷路器裡，一整串重試才算一次失敗，斷路器要等更久才會反應。Palace 的 `resilient` 把兩者寫進同一個裝飾器、共用一個計數，效果上接近前者。

### Composite＋Visitor／Iterator：處理一棵樹

- **為什麼搭**：Composite 定義樹，Iterator 決定怎麼走，Visitor 決定走到每個節點時做什麼。編譯器的語法樹是三者同時出現的典型。
- **而不是把每個運算寫成 Composite 節點上的方法**：運算的種類比節點種類變得快時（見[行為型](post:col-dpa-4-behavioral)那篇的 expression problem），Visitor 比較划算；反之就把方法寫在節點上。

### Strategy＋Factory：用名字挑策略

- **為什麼搭**：設定檔或使用者輸入給的是字串，策略是物件；中間需要一個「名字 → 策略」的工廠。
- **而不是一個專門的工廠類別**：在 Python 裡，這個工廠就是一個 dict（[總流程那篇](post:col-dpa-1-map)的 `PAYMENTS`）。需要外掛自己註冊時，用一個註冊用的裝飾器往 dict 裡加——Palace 的 `AdapterRegistry.register` 就是這個形狀。我在 ACA 也是用一個字典當 Command 的工廠，見[讓畫面被一份 JSON 開](post:col-aca-3-command)。

### Abstract Factory＋Singleton，還是 Abstract Factory＋DI

- **為什麼常一起出現**：一個程式通常只需要一個具體工廠，GoF 自己就建議把具體工廠做成 Singleton。
- **而今天比較好的組合**：在組裝點建立一個工廠實例，注入給需要的人（[建立型](post:col-dpa-2-creational)那篇）。工廠還是只有一個，但依賴看得見，測試時可以換成另一個家族。

## 圖鑑的最後一頁

回到[總流程那篇](post:col-dpa-1-map)的第零個問題：一個函式、一個 dict、多一個參數，能不能解決？這六篇裡幾乎每一個條目都有一個更簡單的替代。這本圖鑑的用途，是讓你在簡單的做法撐不住的那一天，知道該翻到哪一頁，以及翻過去之後要付出什麼。下次想在 code review 寫「這裡該用某某 pattern」之前，先在症狀索引找到那一列，看右欄的簡單寫法撐不撐得住。

**參考**：Gamma 等, *Design Patterns*（1994）；Martin Fowler, *Patterns of Enterprise Application Architecture*（2002）（Active Record、Repository、Unit of Work）；Hector Garcia-Molina 與 Kenneth Salem, "Sagas"（ACM SIGMOD, 1987）；Michael Nygard, *Release It!*（第 2 版, 2018）。
