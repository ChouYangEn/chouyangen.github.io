結構型 pattern 處理的是已經存在的東西：一個介面不合的函式庫、一個太複雜的子系統、一棵樹、一個想加功能又不能改的類別。它們回答的是**物件怎麼接、怎麼包、怎麼組**。最直觀的例子是出國用的電源轉接頭：插座不改、電器不改，中間加一個轉接頭。

這一家族最容易混淆，因為好幾個的類別圖幾乎一樣——Adapter、Decorator、Proxy 都是「一個物件包住另一個物件」。分辨它們不能看圖，要看**意圖**：包起來之後，對外的介面變了沒有？目的是轉換、加功能，還是控制存取？這個問題在[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇會用一張流程圖專門處理；這一篇先把每一個講清楚。

## 決策流程

[![結構型決策流程圖：從「要把現有的東西接起來或包起來」開始依序問七題。現成類別的介面對不上選 Adapter；想給整個子系統一個簡單入口選 Facade；介面不變、要控制存取選 Proxy；介面不變、要疊加可自由組合的功能選 Decorator；部分與整體的樹要一視同仁處理選 Composite；兩個維度各自會變、繼承會長成 m 乘 n 個類別選 Bridge；大量相似小物件吃記憶體選 Flyweight；都不是就持有一個欄位、直接委派。](assets/columns/dp-atlas/flow-structural.zh.svg)](assets/columns/dp-atlas/flow-structural.zh.svg)

## Adapter（轉接器）

[![Adapter（物件轉接器）類別圖：Client 使用 Target 介面；Adapter 實作 Target，並持有一個 Adaptee 的參照，它的 request 把呼叫轉成 adaptee.specificRequest；Adaptee 本身不用改。](assets/columns/dp-atlas/adapter.svg)](assets/columns/dp-atlas/adapter.svg)

- **意圖**：把一個類別的介面轉成呼叫端期待的另一個介面，讓原本接不上的兩邊可以合作。
- **什麼情境用**：接第三方 SDK、舊系統、另一個團隊的模組，而你不能（或不該）改它們；把好幾個供應商（金流、簡訊、雲端儲存）統一成你自己定義的一個介面。
- **治什麼味道**：第三方的型別和命名散落在整個專案；換一個供應商要改幾十個檔案。在領域驅動設計（Domain-Driven Design，DDD，一套照業務概念切分程式的方法）裡，這種「在邊界上把外部模型翻譯成自己的模型」放大成一整層，叫做 anti-corruption layer（防腐層），裡面就是一組 Adapter。
- **什麼時候不要**：只有一個地方用、介面差異只是參數順序——一個轉換函式就好。Python 是鴨子型別，很多時候不需要宣告 Target 介面，寫一個有正確方法名的小類別或一個 lambda 即可。
- **兩種形式**：圖上是**物件轉接器**（持有 adaptee，用組合）。另一種是**類別轉接器**，同時繼承 Target 和 Adaptee（C++ 常用私有繼承 Adaptee），它是 GoF 裡少數靠繼承的形式。我的筆記 Palace（學 pattern 時寫的 Python 練習，見[總流程那篇](post:col-dpa-1-map)）裡的 `CatAdapter(Dog)` 容易看錯：它繼承的是 Target（這裡的 Target 剛好是具體類別 `Dog`），內部持有一隻 `Cat` 並把 `speak()` 轉成 `meow()`，沒有繼承 Adaptee，所以仍是物件轉接器。第 6 課把新版 API 轉成舊介面的 `NewToOldAdapter` 也是同一個形狀。

## Bridge（橋接）

[![Bridge 類別圖：抽象類別 Shape 以聚合持有實作介面 DrawingAPI 的參照；Circle 繼承 Shape；DrawingAPI1 與 DrawingAPI2 實作 DrawingAPI。兩邊的階層可以各自變化。](assets/columns/dp-atlas/bridge.svg)](assets/columns/dp-atlas/bridge.svg)

- **意圖**：把「抽象」和「實作」拆成兩個獨立的階層，用組合連起來，讓兩邊各自擴充。
- **什麼情境用**：兩個維度會各自長大。形狀 × 繪圖後端（Palace 的 `BridgePattern.py` 正是這個例子：`Circle` 持有一個 `DrawingAPI`）；通知的種類（一般、緊急）× 管道（Email、簡訊、推播）；遊戲的角色行為 × 平台的渲染器。
- **治什麼味道**：子類別數量照乘法長：`EmailUrgentNotification`、`SmsUrgentNotification`、`EmailNormalNotification`……加一個管道就要加 n 個類別。
- **什麼時候不要**：只有一個維度會變（那就是一般的介面＋實作）。也不要把每一個「持有一個介面」都叫做 Bridge——它的重點是**兩邊都是階層、都會長**。
- **跟 Adapter 的差別**：時間點。Bridge 是**事先設計**的，為了讓兩邊能獨立變化；Adapter 是**事後補救**，讓已經存在、介面不合的東西接上。結構上跟 Strategy 也很像（都持有一個介面），差別在 Strategy 換的是一個演算法、通常可以在執行時換；Bridge 的實作端是一整套長期存在的平台或後端。

## Composite（組合）

[![Composite 類別圖：Client 只使用 Component 介面；Leaf 與 Composite 都實作 Component；Composite 以組合持有零到多個子 Component，它的 operation 會轉給每一個子節點。](assets/columns/dp-atlas/composite.svg)](assets/columns/dp-atlas/composite.svg)

- **意圖**：把物件組成樹狀結構表示「部分—整體」，讓呼叫端用同一個介面處理單一物件和一整組物件。
- **什麼情境用**：檔案系統（檔案與資料夾）、UI 元件樹、組織圖、繪圖軟體的群組、語法樹、選單與子選單。我在 ACA（一個把雜亂機構名稱對到標準名稱的桌面工具）裡的比對規則就是一棵 Composite：任意巢狀的 AND／OR，葉子是「某兩欄用某演算法比」，經過寫在[規則是一棵樹](post:col-aca-4-rule-tree)。
- **治什麼味道**：走訪樹的程式碼到處是 `if isinstance(node, Folder): for child in node.children: … else: …`，每加一種運算就複製一次這段判斷。
- **什麼時候不要**：資料是平的；或層數固定（永遠只有「分類 → 商品」兩層），兩層迴圈比一套介面清楚。
- **兩個取捨**：
  - **透明 vs 安全**：`add()`／`remove()` 要宣告在 Component（透明：葉子和節點介面完全一樣，但對葉子呼叫 `add()` 只能在執行時失敗），還是只放在 Composite（安全：型別上就擋住，但呼叫端有時要先判斷型別）？GoF 偏向透明，圖上畫的是安全版——Palace 的 `Unpopular - CompositePattern.py` 也是把 `add()` 只放在 `Composite`。
  - **聚合還是組合**：GoF 原書在 Composite 到 Component 畫的是聚合（空心菱形）；如果子節點的生命週期由父節點管理（刪掉資料夾，裡面的檔案一起刪），用實心菱形的組合更精確，圖上採用這個。如果同一個子節點可以同時掛在兩個父節點下，那就不是樹了，要小心循環。

## Decorator（裝飾者）

[![Decorator 類別圖：Component 是介面，由 ConcreteComponent 和抽象的 Decorator 實作；Decorator 同時以聚合持有剛好一個被包住的 Component，並把 operation 轉給它；DecoratorA 和 DecoratorB 繼承 Decorator，在轉交前後加上自己的行為。裝飾者既是一個 Component，也持有一個 Component。](assets/columns/dp-atlas/decorator.svg)](assets/columns/dp-atlas/decorator.svg)

- **意圖**：在不改原類別的情況下，動態地替一個物件加上職責；可以一層包一層。
- **結構的關鍵**：Decorator **既是**一個 Component（實作同一個介面），**又持有**一個 Component。所以包過的物件可以再被包，呼叫端分不出差別。
- **什麼情境用**：橫切的功能要自由組合：記錄、快取、重試、壓縮、加密、權限檢查。經典例子是 Java 的 I/O：`new BufferedInputStream(new GZIPInputStream(new FileInputStream(f)))`，每一層都是 `InputStream`。
- **治什麼味道**：用繼承疊功能，子類別數量變成組合數：`LoggedCachedService`、`CachedRetriedService`……m 個功能最多有 2^m 種組合。
- **什麼時候不要**：功能固定、不需要組合（直接寫在類別裡）；層數很深時除錯會很痛苦（stack trace 裡一長串包裝）；需要依賴物件身份時要小心——包過的物件不是原本那個物件，`isinstance(x, ConcreteComponent)` 會失敗。另外**順序有意義**：先快取再重試，跟先重試再快取，行為不同。
- **Python 的 `@decorator` 不等於 Decorator pattern**：`@deco` 是語法，意思是在**定義時**執行 `f = deco(f)`。它很適合用來做 Decorator pattern 的效果（同樣的呼叫介面、外面加功能，記得用 `functools.wraps` 保留原函式的名字和說明），但它也能用來註冊函式（完全不包裝）、改簽名、回傳別的東西。我在筆記裡用 `@add_greeting` 示範，當時寫的是「Python 的裝飾器本質上就是裝飾器模式的應用」；更精確的說法是：**它常被用來實作**這個 pattern，而 pattern 本身講的是物件在執行時一層層包裝。

## Facade（外觀）

[![Facade 類別圖：Client 只跟外觀 Computer 溝通，Computer 的 start 依序呼叫子系統套件裡的 CPU、Memory、HardDrive；子系統類別不知道外觀的存在，也仍然可以被直接使用。](assets/columns/dp-atlas/facade.svg)](assets/columns/dp-atlas/facade.svg)

- **意圖**：替一個複雜的子系統提供一個簡單的統一入口。
- **什麼情境用**：一件常做的事要依序呼叫好幾個子系統（Palace 的 `FacadePattern.py`：`Computer.start_computer()` 依序叫 CPU、記憶體、硬碟）；把一個難用的函式庫包成你們團隊常用的三個函式；給一個模組一個公開的入口檔（Python 套件的 `__init__.py` 只匯出幾個名字，就是一種輕量的 Facade）。
- **治什麼味道**：每個呼叫端都複製同一串「先 A、再 B、然後 C」，而且順序寫錯就出 bug。
- **什麼時候不要**：子系統本來就簡單。另外要防止它長成**上帝物件**：Facade 應該只是委派，業務邏輯不該住在裡面。
- **注意**：Facade **不阻止**別人直接用子系統，它只是提供一條方便的路。它跟 Mediator 的差別是方向：Facade 是單向的，子系統不知道 Facade 存在；Mediator 是雙向的，同事物件知道中介者、會主動通知它（GoF 自己就這樣比較）。

## Flyweight（享元）

[![Flyweight 類別圖：FlyweightFactory 用 dict 保存一池以內在狀態為鍵的 Flyweight，get 回傳共享的實例；ConcreteFlyweight 只存可共享的內在狀態；Client 自己保存外在狀態，在呼叫 operation 時傳進去。](assets/columns/dp-atlas/flyweight.svg)](assets/columns/dp-atlas/flyweight.svg)

- **意圖**：大量相似的細粒度物件共享它們相同的部分，以節省記憶體。
- **關鍵是拆狀態**：**內在狀態**（intrinsic）可以共享、而且必須不可變——字形的外觀、樹的模型與貼圖；**外在狀態**（extrinsic）每個實例不同，由呼叫端保存並在使用時傳入——字在頁面上的位置、樹在地圖上的座標。
- **什麼情境用**：GoF 的例子是文字編輯器，每一個字元不是一個完整物件，同一個字母共用同一個字形物件；遊戲裡一萬棵樹共用幾個模型；地圖圖磚。
- **治什麼味道**：記憶體被數十萬個「內容幾乎一樣」的小物件吃掉。
- **什麼時候不要**：物件數量不多；或共享的部分會被修改（共享可變狀態會讓一個地方的修改出現在所有地方）。先量測再做。
- **日常裡看得到的享元**：Python 的 `sys.intern()` 讓相同字串共用一個物件。`__slots__` 是另一種省記憶體的方法（去掉每個實例的 `__dict__`），不算 Flyweight。

## Proxy（代理）

[![Proxy 類別圖：Client 依賴 Subject 介面；RealSubject 與 Proxy 都實作 Subject；Proxy 持有 RealSubject 的參照並控制對它的存取：可以延遲建立、檢查權限或快取結果，再轉交 request。](assets/columns/dp-atlas/proxy.svg)](assets/columns/dp-atlas/proxy.svg)

- **意圖**：提供一個替身，用同樣的介面控制對另一個物件的存取。
- **GoF 列出的四種**：**遠端代理**（本地物件代表遠端的服務，例如 RPC 的 stub）、**虛擬代理**（真正需要時才建立昂貴的物件，ORM 的延遲載入就是）、**保護代理**（檢查呼叫者有沒有權限）、**智慧參照**（存取時順便計數、上鎖、載入）。實務上再加一個最常見的：**快取代理**。
- **什麼情境用**：Palace 第 6 課的 `CachingProxy` 在轉交前查快取；圖片在捲到可視範圍才載入；對外部 API 的呼叫加上速率限制。
- **治什麼味道**：「先檢查權限／先看快取／先確定已載入」這種前置邏輯，被複製在每一個呼叫端。
- **什麼時候不要**：只是要快取一個純函式的結果——`functools.cache`／`lru_cache` 一行就好。
- **Python 的動態代理**：用 `__getattr__` 把沒定義的屬性全部轉給被代理的物件，可以少寫很多轉交方法（Palace 的 `SmartAdapter` 就這樣做）。代價是介面變得不明確：代理把被包的物件**整個**介面都開放出去了，型別檢查器也看不懂。
- **跟 Decorator 的差別**：結構幾乎一樣，差在意圖和由誰組裝。Proxy 通常**自己管理**真實物件（自己決定何時建立），呼叫端常常不知道拿到的是代理；Decorator 由**組裝的人**決定疊哪幾層、什麼順序，而且是為了加功能。[長得像的 pattern](post:col-dpa-6-lookalikes) 那篇有完整比較。

## 這一篇的總表

| Pattern | 對外介面 | 包住的是 | 目的 |
|:--|:--|:--|:--|
| Adapter | **不同**於被包的 | 一個物件 | 轉換介面 |
| Facade | 新的、更簡單的 | 一整個子系統 | 簡化使用 |
| Proxy | **相同** | 一個物件 | 控制存取 |
| Decorator | **相同** | 一個物件（可多層） | 疊加功能 |
| Composite | 相同（葉子與節點） | 零到多個子節點 | 一視同仁處理樹 |
| Bridge | 抽象端自己的 | 一個實作端 | 兩個維度各自變化 |
| Flyweight | 相同，但外在狀態由呼叫端傳 | — | 共享以省記憶體 |

下一篇是行為型，GoF 裡最大的一族：11 個 pattern，處理「誰來做、怎麼換、怎麼溝通」。

**參考**：Gamma 等, *Design Patterns*（1994），第 4 章；Eric Evans, *Domain-Driven Design*（2003）（anti-corruption layer）；Python 文件 `functools`、`sys.intern`。
