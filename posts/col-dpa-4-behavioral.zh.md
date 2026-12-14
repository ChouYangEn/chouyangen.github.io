行為型是 GoF 裡最大的一族，11 個。它們處理三類問題：

1. **行為怎麼換**：Strategy、State、Template Method。
2. **請求怎麼傳**：Command、Chain of Responsibility。
3. **物件怎麼溝通、怎麼被走訪**：Observer、Mediator、Memento、Iterator、Visitor、Interpreter。

這一族在 Python 裡最常見的問題是**用得太重**：很多行為型 pattern 的「物件」只是為了把一段行為帶著走，而 Python 的函式、閉包、產生器本來就能帶著走。每個條目的「什麼時候不要」會寫出對應的輕量寫法。

## 決策流程

[![行為型決策流程圖：從「痛點在行為或溝通」開始依序問十一題，第一個答是的就是候選：同一件事有好幾種做法由呼叫端挑選是 Strategy；行為跟著物件自己的狀態變是 State；流程骨架固定只有幾步不同是 Template Method；要把請求存成物件來排隊、記錄、撤銷是 Command；請求沿一串處理者傳、事先不知道誰處理是 Chain of Responsibility；一個物件變了、不定數量的其他物件要知道是 Observer；一群物件彼此引用成網是 Mediator；要存狀態快照之後還原是 Memento；要依序走訪集合是 Iterator；型別階層穩定卻一直加新運算是 Visitor；要執行一套小語言是 Interpreter；都不是就用一般的方法呼叫。](assets/columns/dp-atlas/flow-behavioral.zh.svg)](assets/columns/dp-atlas/flow-behavioral.zh.svg)

這張圖照上面三類問題的順序排，所以最寬的 Strategy 排在第一題。前四題（Strategy、State、Template Method、Command）常常同時答得出「是」，例如「訂單在不同狀態有不同做法」問 Strategy 也會答是。遇到這種情況，改用[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇的分辨圖：它先問窄的（是不是用子類別換步驟、是不是要排隊或撤銷、是不是物件自己換），最後才落到 Strategy，兩張圖答得不一樣時以那張為準。

## Strategy（策略）

[![Strategy 類別圖：PaymentContext 以聚合持有剛好一個由呼叫端選擇的 PaymentStrategy，並把 pay 轉交給它；CreditCard 與 PayPal 實作 PaymentStrategy。圖旁註記：在 Python 裡常常傳一個函式就夠了。](assets/columns/dp-atlas/strategy.svg)](assets/columns/dp-atlas/strategy.svg)

- **意圖**：定義一族可以互換的演算法，把每一個封裝起來，讓呼叫端決定用哪一個。
- **什麼情境用**：付款方式（我的筆記 Palace，學 pattern 時寫的 Python 練習，見[總流程那篇](post:col-dpa-1-map)；`StrategyPattern.py` 裡的 `PaymentContext` 持有 `PayByCreditCard` 或 `PayByPayPal`）；排序、壓縮、定價、路徑規劃這類「同一個目標、好幾種做法」；測試時換成假的實作。
- **治什麼味道**：`if method == "card": … elif method == "paypal": …`，而且這個分支出現在好幾個地方、選項還會增加。
- **什麼時候不要**：只有一種做法；或做法不會增加。Python 裡，策略只有一個方法時，直接傳函式：`execute(amount, pay=pay_by_card)`；要用字串挑，一個 `{"card": pay_by_card, ...}` 的 dict 就是策略表。只有當策略需要好幾個相關方法、或需要自己的狀態與設定時，才值得一個類別。

## State（狀態）

[![State 類別圖：Context 以聚合持有剛好一個目前的 State，把 request 轉成 state.handle；IdleState 與 RunningState 實作 State，並在 handle 裡呼叫 context.transition_to 決定下一個狀態。](assets/columns/dp-atlas/state.svg)](assets/columns/dp-atlas/state.svg)

- **意圖**：讓物件在內部狀態改變時改變行為，看起來像換了一個類別。
- **什麼情境用**：有明確狀態、而且每個狀態下行為差很多的物件：連線（連線中、已連線、斷線）、訂單（待付款、已付款、已出貨、已取消）、遊戲角色（待機、奔跑、攻擊）、文件審核流程。Palace 第 6 課的 `fsm1.py` 是教科書版本（`Context.transition_to()`），`fsm2.py` 是遊戲引擎常見的版本，每個狀態有 `on_enter`／`on_update`／`on_exit`。
- **治什麼味道**：每個方法開頭都是 `if self.state == "idle": … elif self.state == "running": …`，加一個狀態要改所有方法，而且很容易漏掉一個。
- **什麼時候不要**：狀態少、每個狀態的行為差異小——一張轉移表更清楚，也更容易一眼看出「哪些轉移是合法的」：

```python
TRANSITIONS = {("idle", "go"): "running", ("running", "stop"): "idle"}

def step(state, event):
    try:
        return TRANSITIONS[(state, event)]
    except KeyError:
        raise ValueError(f"{event} not allowed in {state}")
```

- **注意**：State pattern 跟「狀態機」不是同一件事。狀態機是**模型**（有哪些狀態、哪些轉移），State pattern 是**實作狀態機的其中一種方式**（每個狀態一個類別）。轉移表是另一種。狀態多、轉移規則要能被檢查或畫成圖時，轉移表比較好；每個狀態的行為很豐富時，State pattern 比較好。[GoF 之外](post:col-dpa-5-beyond)那篇的 Circuit Breaker 會用 UML 狀態圖畫一個狀態機。

## Template Method（範本方法）

[![Template Method 類別圖：抽象類別 Beverage 定義範本方法 prepare，固定步驟順序為 boil、brew、pour、add_condiments；brew 與 add_condiments 是抽象方法，由兄弟子類別 Coffee 與 Tea 實作；boil 與 pour 共用。](assets/columns/dp-atlas/template-method.svg)](assets/columns/dp-atlas/template-method.svg)

- **意圖**：在父類別定義演算法的骨架，把其中幾步留給子類別實作；子類別不能改骨架，只能填步驟。
- **什麼情境用**：框架的生命週期（測試框架的 `setUp` → 測試 → `tearDown`；`unittest.TestCase` 就是這樣）；資料匯入流程（讀取 → 驗證 → 轉換 → 寫入，只有讀取的格式不同）。這種「框架呼叫你，不是你呼叫框架」叫做好萊塢原則。
- **治什麼味道**：好幾個類別複製了同一個流程，只有中間兩步不同；某天流程要加一步，得改每一份。
- **什麼時候不要**：會變的步驟彼此獨立、可以自由搭配——那是好幾個 Strategy，用組合比繼承靈活。只有一兩步不同時，把那幾步當函式參數傳進去即可。
- **注意**：我筆記裡的 Template Method 範例讓 `Tea` 繼承 `Coffee` 並覆寫兩步。能跑，但它說的是「茶是一種咖啡」。比較乾淨的形狀是圖上這樣：抽出一個抽象的 `Beverage` 放骨架，`Coffee` 和 `Tea` 是兄弟。另外可以有**掛鉤（hook）**：父類別提供預設什麼都不做的步驟，子類別想要才覆寫。

## Command（命令）

[![Command 類別圖：RemoteControl（呼叫者）持有零到多個 Command，只會呼叫 execute 或 undo；LightOnCommand 實作 Command，持有接收者 Light 的參照並呼叫 light.on；Client 建立命令並把它接上接收者。](assets/columns/dp-atlas/command.svg)](assets/columns/dp-atlas/command.svg)

- **意圖**：把一個請求包成一個物件，於是可以把它當參數傳、排進佇列、記錄下來、撤銷。
- **什麼情境用**：GUI 的按鈕與選單（Palace 的 `CommandPattern.py`：遙控器的每顆按鈕對應一個命令物件）；撤銷／重做；工作佇列（把要做的事序列化，交給背景 worker）；巨集（一個命令裡有一串命令——這是 Command 加 Composite）。我在 ACA 裡用 Command 讓畫面能被一份 JSON 腳本驅動：十六種 Command、一個字典當工廠，經過寫在[讓畫面被一份 JSON 開](post:col-aca-3-command)。
- **治什麼味道**：發出請求的一方直接呼叫接收者的具體方法，導致沒辦法延後執行、沒辦法記錄做過什麼、沒辦法撤銷。
- **什麼時候不要**：只需要「延後呼叫一個函式」——函式本身、`lambda`、`functools.partial` 都已經是命令；存一個 `(函式, 參數)` 就能排隊。需要 `undo()`、需要序列化、需要描述（日誌、權限檢查）時，才需要命令物件。
- **注意**：Palace 第 6 課的 `Invoker` 示範了撤銷堆疊，`Increment` 的 `undo()` 是反向操作（減回去），這只在操作可逆時成立。另一種寫法是命令在 `execute()` 時把舊值存在自己身上，這時同一個命令物件不能重複使用：文字原本是 A，`SetText('B')` 第一次執行存下 A，同一個物件再執行一次存下的是 B，A 就被蓋掉，撤銷回不到 A。所以撤銷堆疊裡每次要放新的命令實例。操作不可逆時，改用 Memento 存快照（[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇的組合段）。

## Chain of Responsibility（責任鏈）

[![Chain of Responsibility 類別圖：Client 把請求交給第一個 Handler；Handler 是抽象類別，透過指向自己型別的關聯持有下一個處理者，零或一個；HandlerA 與 HandlerB 若能處理就處理，否則交給下一個。](assets/columns/dp-atlas/chain.svg)](assets/columns/dp-atlas/chain.svg)

- **意圖**：讓多個物件都有機會處理一個請求，把它們串成一條鏈，請求沿著鏈傳，直到有人處理。發送者不需要知道最後是誰處理的。
- **什麼情境用**：客服或審批分級（金額小的組長批、大的經理批）；事件冒泡（UI 事件從子元件往父元件傳，直到有人攔下）；依序嘗試好幾個解析器、好幾個認證方式。Palace 的 `BehavioralPatterns - ChainOfResponsibilityPattern.py` 就是 GoF 的原型：`ConcreteHandlerA` 處理 `"A"`，其他交給 successor。
- **語言裡就有一條**：例外處理本身就是責任鏈——例外沿著呼叫堆疊往上拋，直到某一層的 `except` 處理它。
- **治什麼味道**：發送者裡有一個巨大的 `if` 決定該交給誰，而且處理者的清單會變。
- **什麼時候不要**：處理者固定、順序固定——一個函式清單加一個迴圈（`for h in handlers: if h(req): break`）就夠了。另外要想清楚**沒有人處理**時怎麼辦，否則請求會無聲無息地掉到鏈的尾端。
- **注意**：GoF 的版本是「一個處理者處理了就停」。Web 框架的 middleware 是另一種變體：**每一層都處理**，再呼叫下一層，回程還能再做事——那更接近 Decorator。[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇把這三者放在一起比。

## Observer（觀察者）

[![Observer 類別圖：Subject 以聚合持有零到多個 Observer，提供 attach、detach、notify；Observer 是只有 update 的介面；Thermostat 繼承 Subject 並擁有狀態；Display 實作 Observer，在拉取模式下持有主題的參照，被通知時自己去讀狀態。](assets/columns/dp-atlas/observer.svg)](assets/columns/dp-atlas/observer.svg)

- **意圖**：定義一對多的依賴：一個物件改變時，所有依賴它的物件都會被通知。
- **什麼情境用**：資料改變要更新好幾個畫面；設定改變要通知好幾個模組；試算表的儲存格。
- **治什麼味道**：被觀察的物件裡寫死了 `display.refresh(); logger.log(); cache.invalidate()`，每加一個關心這件事的人，就要改被觀察的物件。
- **什麼時候不要**：只有一個、固定的接收者——直接呼叫它。Python 裡，觀察者不必是類別，一串 callback 就是觀察者清單（Palace 第 5 課的 11 個檔，就是同一個 Observer 從類別一路演進到 callback 與 DSL，過程寫在[一個函式、一個字典](post:col-dpp-4-drivers)）。
- **推 vs 拉**：推模式把變化的資料放在 `update(data)` 的參數裡；拉模式只通知「變了」，觀察者自己回頭讀（圖上 `Display` 持有 `subject`）。推模式簡單但介面會隨資料長大；拉模式讓觀察者讀自己要的，但要持有主題的參照。
- **生命週期是 Observer 最容易出事的地方**，而且每個語言出事的方式不同：
  - **Python／C#（有 GC）**：主題持有觀察者的強參照，觀察者就不會被回收——忘了取消訂閱就是記憶體洩漏（lapsed listener）。C# 的 `event` 是最常見的來源；Python 可以用 `weakref`，但要注意**綁定方法**（`obj.method`）每次取用都是新物件，放進 `WeakSet` 會立刻消失，要用 `weakref.WeakMethod`。
  - **C++（沒有 GC）**：方向反過來——觀察者被釋放了，主題手上還有它的指標，下一次通知就是懸空指標。常見解法是主題持有 `std::weak_ptr`，通知時 `lock()`，拿不到就移除。
  - **通知當中修改清單**：觀察者在 `update()` 裡取消自己的訂閱，會在走訪清單時改到清單。Palace 的 `ObserverPattern2 - SmartUnregistry.py` 用 `self._observers[:]` 先複製一份再走訪，正是這個問題的標準解法。
- **注意**：通知的順序通常不該被依賴；觀察者在 `update()` 裡再改主題會造成連鎖通知，甚至無窮迴圈。

## Mediator（中介者）

[![Mediator 類別圖：同事物件彼此不互相參照；每個同事持有 Mediator 介面的參照，呼叫 notify 回報事件；ChatRoom 實作 Mediator，以聚合認識所有成員，決定誰收到什麼。](assets/columns/dp-atlas/mediator.svg)](assets/columns/dp-atlas/mediator.svg)

- **意圖**：用一個物件封裝一群物件之間的互動，讓它們不必互相參照；多對多變成多對一。
- **什麼情境用**：對話框裡的元件連動（勾了這個，那個要變灰、另一個要清空）；聊天室（Palace 的 `MediatorPattern.py`：使用者不直接傳訊息給別人，交給中介者轉發）；塔台與飛機的比喻。
- **治什麼味道**：n 個元件彼此持有參照，連線數接近 n²；改一個元件的行為要去看其他所有元件。
- **什麼時候不要**：互動很簡單，或只是一對多的廣播（那是 Observer）。最大的風險是中介者本身長成**上帝物件**：所有規則都搬進它，它就成了最難改的那一個。
- **注意**：跟 Facade 比，方向不同（見[結構型](post:col-dpa-3-structural)那篇）；跟 Event Bus 比，Mediator **懂業務規則**、知道每個同事是誰，Event Bus 只是照主題轉送、不懂內容。我在 ACA 犯過名字取錯的例子：主視窗的按鈕解鎖規則集中在一個叫 Proxy 的類別裡，做的其實是 Mediator 的事，見[四個區塊怎麼知道彼此變了](post:col-aca-2-fsm-bus)。

## Memento（備忘錄）

[![Memento 類別圖：Originator 建立一個保存自身狀態快照的 Memento，也能用它還原；Caretaker 以聚合保存零到多個 Memento 的歷史，但從不讀取其內容，只有 Originator 會看裡面。](assets/columns/dp-atlas/memento.svg)](assets/columns/dp-atlas/memento.svg)

- **意圖**：在不破壞封裝的前提下，捕捉一個物件的內部狀態並保存在外面，之後可以還原。
- **什麼情境用**：編輯器的撤銷、遊戲存檔與回放、交易前的檢查點、表單的「取消修改」。
- **治什麼味道**：為了能撤銷，把原本私有的欄位全部公開，讓外部的撤銷管理器去讀寫。
- **什麼時候不要**：狀態很大、變化很頻繁（每一步都存完整快照會吃光記憶體，考慮存差異，或改用可逆的 Command）；狀態本來就是不可變資料——直接留著舊的參照就是快照。
- **注意**：GoF 強調兩個介面：對 Caretaker 是**窄**的（只能保存、不能看內容），對 Originator 是**寬**的。Python 沒有存取控制，通常靠慣例（底線開頭）或讓 Memento 是不透明的物件。Palace 的 `Unpopular - MementoPattern.py` 把 `Caretaker` 放在 `Originator` 裡面；GoF 的形狀是 Caretaker 在**外面**（例如編輯器的撤銷管理器），Originator 不知道、也不管自己的歷史存在哪裡——這樣同一個物件才能被不同的撤銷策略管理。

## Iterator（迭代器）

[![Iterator 類別圖，用 Python 協定的名稱：Iterable 宣告 __iter__ 回傳 Iterator；Iterator 宣告 __next__，走完時丟出 StopIteration；BookCollection 實作 Iterable 並建立 BookIterator；BookIterator 實作 Iterator，持有集合的參照與自己的位置。](assets/columns/dp-atlas/iterator.svg)](assets/columns/dp-atlas/iterator.svg)

- **意圖**：依序存取一個集合裡的元素，而不暴露它的內部結構。
- **它已經長在語言裡了**：Python 的 `for` 背後就是 `__iter__`／`__next__`（Palace 的 `Unpopular - IteratorPattern.py` 正是手寫這個協定）；C# 的 `IEnumerable` 與 `yield return`；C++ STL 的迭代器。今天幾乎不會「實作 Iterator pattern」，而是**實作語言的迭代協定**。
- **什麼情境用**：自訂的資料結構（樹、圖、分頁的 API 結果）要能被 `for` 走訪；要提供不同的走訪順序（前序、後序、廣度優先）。
- **什麼時候不要**：手寫一整個迭代器類別。Python 的產生器函式幾乎總是更短：

```python
def __iter__(self):
    yield from self.books          # 取代整個 BookIterator 類別
```

- **注意**：走訪時修改集合。Python 的 dict 會直接報 `RuntimeError: dictionary changed size during iteration`；list 不會報錯，但會跳過或重複元素。C++ 則可能讓迭代器失效，變成未定義行為。

## Visitor（訪問者）

[![Visitor 類別圖：Element 宣告 accept(v: Visitor)；Car 與 Bike 實作它，分別呼叫屬於自己型別的 visit_car(self) 或 visit_bike(self)；Visitor 對每一種元素各宣告一個 visit 方法，Mechanic 與 Insurance 實作 Visitor。加一種運算就是加一個訪問者；加一種元素就要改每一個訪問者。](assets/columns/dp-atlas/visitor.svg)](assets/columns/dp-atlas/visitor.svg)

- **意圖**：在不修改元素類別的情況下，替一個穩定的型別階層加上新的運算。
- **核心是雙重分派**：要執行的程式碼同時取決於**元素的型別**和**訪問者的型別**。單一分派的語言（Python、Java、C#、C++）一次呼叫只能依一個物件的型別選方法，所以要呼叫兩次：

[![Visitor 雙重分派的 UML 時序圖：client 呼叫 car.accept(m)；在 accept 裡，car 呼叫 m.visit_car(self)，所以實際執行的方法同時取決於元素型別（第一次分派，在 accept）與訪問者型別（第二次分派，在 visit_car）；訪問者回傳後 accept 回傳。](assets/columns/dp-atlas/visitor-seq.svg)](assets/columns/dp-atlas/visitor-seq.svg)

- **什麼情境用**：編譯器與直譯器的語法樹（型別檢查、最佳化、輸出程式碼，都是對同一棵樹的不同運算）；文件模型的匯出（同一份文件輸出 HTML、PDF、純文字）。
- **治什麼味道**：每加一種運算，就要在十幾個節點類別裡各加一個方法；或者一個巨大的 `if isinstance(node, A) … elif isinstance(node, B) …`。
- **什麼時候不要**：元素的種類還在增加。這就是所謂的 **expression problem**：用類別階層時，加型別容易、加運算難；用 Visitor 時反過來，加運算容易、加型別要改每一個訪問者。先想清楚哪一邊比較穩定。
- **Python 的輕量替代**：`functools.singledispatch` 依第一個參數的型別分派；3.10 之後的 `match` 敘述可以直接比對型別。標準函式庫的 `ast.NodeVisitor` 則是另一種做法：用 `getattr(self, "visit_" + 類別名稱)` 找方法——靠反射，不是雙重分派。
- **注意**：Palace 的 `VisitorPattern.py` 裡所有元素都呼叫同一個 `visit(element)`，訪問者再看 `element.__class__.__name__`——這是單一分派，少了 Visitor 最關鍵的那一步。GoF 的形狀是 `Car.accept(v)` 呼叫 `v.visit_car(self)`，型別資訊在第一次分派時就決定了。

## Interpreter（直譯器）

[![Interpreter 類別圖：Client 建立一棵由 Expression 組成的抽象語法樹，帶著 Context 呼叫 interpret；Literal 是終端運算式；And 是非終端運算式，以組合擁有一到多個運算元並合併它們的結果。](assets/columns/dp-atlas/interpreter.svg)](assets/columns/dp-atlas/interpreter.svg)

- **意圖**：替一個簡單的語言定義文法的表示法，並用這個表示法來解釋句子：文法的每一條規則對應一個類別。
- **什麼情境用**：權限規則、篩選條件、告警規則這類「使用者可以組合的小語言」；計算機、簡單的查詢語法。結構上它就是一棵 Composite，每個節點多了 `interpret(ctx)`。[GoF 之外](post:col-dpa-5-beyond)那篇的 Specification 可以看成它在業務規則上的特化。
- **治什麼味道**：規則寫死在程式裡，每次業務想改一條條件組合就要改程式、重新部署。
- **什麼時候不要**：文法一複雜（運算子優先順序、括號、錯誤訊息），一個類別一條規則會失控——改用解析器（parser generator 或現成的運算式函式庫）。也**不要**用 `eval()` 執行使用者輸入當作捷徑，那等於把整個 Python 交給對方。

## 這一篇的總表

| Pattern | 一句話分辨 | Python 的輕量寫法 |
|:--|:--|:--|
| Strategy | 呼叫端挑一個演算法 | 傳函式；函式 dict |
| State | 物件依自己的狀態換行為 | 轉移表 dict |
| Template Method | 父類別定骨架，子類別填步驟 | 把步驟當參數 |
| Command | 請求變成物件 | 函式、`partial`、`(函式, 參數)` |
| Chain of Responsibility | 沿鏈傳，有人處理就停 | 函式清單＋迴圈 |
| Observer | 一對多通知 | callback 清單 |
| Mediator | 多對多變成多對一 | 一個協調函式 |
| Memento | 不破壞封裝的快照 | 保留不可變資料的舊參照 |
| Iterator | 走訪而不暴露結構 | 產生器 `yield` |
| Visitor | 雙重分派，替穩定階層加運算 | `singledispatch`、`match` |
| Interpreter | 一條文法規則一個類別 | 小 dict 規則或現成解析器 |

下一篇離開 GoF：在真實的應用程式邊界（資料庫、事件、外部服務），最常出現的是另一批 pattern。

**參考**：Gamma 等, *Design Patterns*（1994），第 5 章；Philip Wadler, "The Expression Problem"（1998，郵件論壇文章）；Python 文件 `functools.singledispatch`、`weakref`、`ast.NodeVisitor`。
