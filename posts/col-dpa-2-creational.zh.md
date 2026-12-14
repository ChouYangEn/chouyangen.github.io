程式裡常要「生出」一個物件：一張訂單、一條資料庫連線、一個畫面元件；物件照著類別（class，物件的設計圖）建構出來。建立型 pattern 只回答一個問題：**「要產生哪一個具體類別」這個決定，放在誰手上？** 直接 `Foo()` 是把決定寫死在呼叫的地方；建立型 pattern 是把決定搬走：搬到子類別（Factory Method）、搬到一個可替換的工廠物件（Abstract Factory）、搬到一個分步驟的組裝者（Builder）、搬到一個樣本物件（Prototype），或者乾脆收成一個（Singleton）。

搬走的好處是呼叫端不用認識具體類別；代價是多一層間接，以及「這個物件到底是誰生的」變得要追。

## 決策流程

[![建立型決策流程圖：從「需要產生物件」開始依序問六題。要一整組彼此搭配、整組一起換的物件選 Abstract Factory；參數多、步驟多或要分步組裝再驗證選 Builder；要讓子類別或外掛決定具體類別選 Factory Method；複製現成物件比從頭建便宜選 Prototype；建立很貴、要重複使用一批選 Object Pool；整個程式真的只能有一個，用一個實例加依賴注入，不得已才用 Singleton；都不是就直接呼叫建構子或工廠函式。](assets/columns/dp-atlas/flow-creational.zh.svg)](assets/columns/dp-atlas/flow-creational.zh.svg)

Abstract Factory 排在 Factory Method 前面，是因為「一整組要一起換」是比較窄、比較容易確認的訊號；如果只有一種產品要換，就不需要一整個家族。圖上「參數多、步驟多」那一格在 Python 要打個折：參數多但不需要分步組裝時，先試 `dataclass` 加關鍵字參數（見下面 Builder 條目）。

## 先拆開三個名字：Simple Factory、Factory Method、Abstract Factory

這三個最常被混用，差別在**決定放在哪裡**：

| | 決定放在哪 | 擴充一種新產品要改哪裡 | 是不是 GoF 的 23 個之一 |
|:--|:--|:--|:--|
| Simple Factory | 一個函式或靜態方法裡的 `if/elif`（或 dict） | 改那個函式 | 不是，是常見的寫法 |
| Factory Method | 子類別覆寫一個「產生物件」的方法 | 加一個子類別 | 是 |
| Abstract Factory | 一個工廠物件，負責產生一整組相關產品 | 加一個工廠（新家族）；加新的產品種類要改所有工廠 | 是 |

我的筆記 Palace（學 pattern 時寫的 Python 練習，見[總流程那篇](post:col-dpa-1-map)）裡，當時被我叫做 Factory Method 的動物工廠其實是 Simple Factory：`AnimalFactory.get_animal('dog')` 用 `if/elif` 決定回傳 `Dog` 或 `Cat`。這在大多數情況是正確的選擇，只是名字錯了。同一個資料夾的 `AbstractFactoryPattern.py` 有 `create_dog()` 和 `create_cat()` 兩個方法，但只有一個具體工廠、沒有抽象介面；Abstract Factory 的重點是「同一個介面後面有好幾個工廠，換工廠就換掉一整組產品」，下面的條目會畫出差別。

## Factory Method（工廠方法）

[![Factory Method 類別圖：抽象的 Creator 宣告抽象方法 factoryMethod 回傳 Product，並在 someOperation 裡呼叫它；ConcreteCreator 繼承 Creator，覆寫 factoryMethod 並建立 ConcreteProduct；ConcreteProduct 實作 Product 介面。](assets/columns/dp-atlas/factory-method.svg)](assets/columns/dp-atlas/factory-method.svg)

- **意圖**：父類別定義流程、需要一個物件時呼叫一個方法；由子類別決定那個方法產生哪一個具體類別。
- **什麼情境用**：框架寫好了流程，讓使用者的子類別決定要用哪個元件（例如一個文件編輯框架，`Application.create_document()` 由 `DrawingApp`、`TextApp` 各自覆寫）；外掛架構裡，核心程式只認得介面。
- **治什麼味道**：父類別的流程裡寫死了 `ConcreteProduct()`，導致每個變體都要複製整個流程只為了改一行建構。
- **什麼時候不要**：如果沒有「父類別流程 ＋ 子類別變體」這個結構，就不需要它。Python 的類別本身是物件，把類別當參數傳進去（`def run(make=Product)`）通常就夠了；要依字串挑類別，一個 dict 或 Simple Factory 就好。
- **注意**：Python 的 `@classmethod` 替代建構子（例如 `datetime.fromtimestamp()`、`dict.fromkeys()`）常被叫做 factory method，但那是「有名字的建構子」，不是 GoF 的 Factory Method——它沒有讓子類別決定產生什麼。Factory Method 也是 GoF 裡少數靠**繼承**的 pattern，它通常就長在一個 Template Method（父類別定流程、子類別填步驟，見[行為型](post:col-dpa-4-behavioral)那篇）裡，圖中 `someOperation` 就是那個骨架。

## Abstract Factory（抽象工廠）

[![Abstract Factory 類別圖：Client 只依賴 AbstractFactory 介面和 ProductA、ProductB 兩個產品介面；Factory1 建立 A1 與 B1，Factory2 建立 A2 與 B2，所以每個具體工廠產出一組彼此搭配的產品家族。](assets/columns/dp-atlas/abstract-factory.svg)](assets/columns/dp-atlas/abstract-factory.svg)

- **意圖**：提供一個介面，產生一整組相關的物件，而不指定它們的具體類別；換一個工廠就換掉一整組。
- **什麼情境用**：UI 主題（按鈕、捲軸、對話框要同一套風格）；同一個應用程式要支援兩種資料庫或兩個雲端供應商，連線、查詢、交易物件必須成套；測試時整組換成假的。
- **治什麼味道**：程式裡到處是 `if theme == "dark": DarkButton() else: LightButton()`，而且同一個 `if` 在每種元件都出現一次——更糟的是有人漏改一處，畫面上就出現深色按鈕配淺色捲軸。
- **什麼時候不要**：只有一種產品要換（那是 Factory Method 或一個函式）；家族不會在執行時切換，只在部署時決定（一個設定值加一個模組匯入可能就夠了）。
- **代價**：GoF 自己點明的缺點：**加一個新家族很容易，加一種新產品很難**——介面要加一個 `createC()`，每一個具體工廠都要改。如果你的「產品種類」還在變，先別用它。具體工廠通常整個程式只需要一個，這也是它常跟 Singleton 一起出現的原因；在有 DI 的程式裡，讓組裝的地方建一個工廠實例注入即可。

## Builder（生成器）

[![Builder 類別圖：Director 以聚合持有一個 Builder，依固定順序呼叫 buildPartA 和 buildPartB；ConcreteBuilder 實作 Builder 介面，一步步組出 Product，並由 getResult 回傳；getResult 不在 Builder 介面上，因為不同的 builder 可能產出不同型別的產品。](assets/columns/dp-atlas/builder.svg)](assets/columns/dp-atlas/builder.svg)

Builder 有兩個流派，要分清楚：

| | GoF 的 Builder | 「流暢介面」Builder（Bloch, *Effective Java*） |
|:--|:--|:--|
| 解決 | 同一套組裝步驟，產出不同的表示（GoF 的例子：同一份 RTF 讀進來，轉成純文字、TeX 或 UI 元件） | 建構子參數太多、選填一堆（telescoping constructor） |
| 有沒有 Director | 有，Director 決定步驟順序 | 通常沒有，呼叫端自己串 `.set_x().set_y().build()` |
| Python 需不需要 | 偶爾 | 大多不需要：關鍵字參數加預設值就解決了 |

Palace 的 `BuilderPattern.py`（`CarBuilder().set_wheels(4).set_color("Black").build()`）是第二種。

- **意圖**：把一個複雜物件的建構過程跟它的表示分開，讓建構可以分步驟、可以在最後一次驗證。
- **什麼情境用**：要一步步組出來的東西（SQL 查詢、HTTP 請求、文件、測試資料）；物件建好後就不可變，但組裝過程需要很多步；欄位之間有約束，只能在全部設定完時檢查（`build()` 裡驗證）。
- **治什麼味道**：建構子有八個參數、一半是 `None`；或者物件先建一個半成品，再用一連串 setter 補，中間狀態可以被別人拿去用。
- **什麼時候不要**：Python 裡，`@dataclass` 加關鍵字參數、預設值、`__post_init__` 做檢查，已經涵蓋大部分「參數太多」的情況。只有在真的需要分步驟、或同一套步驟產出不同表示時，才值得多一個類別。

```python
@dataclass(frozen=True)
class Car:
    wheels: int = 4
    color: str = "red"
    engine: str = "V6"
    def __post_init__(self):
        if self.wheels not in (3, 4, 6):
            raise ValueError("wheels")

car = Car(color="black", engine="V8")   # 這已經是「具名、可選、會驗證」的建構
```

## Prototype（原型）

[![Prototype 類別圖：Client 持有一個 Prototype 介面的參照並呼叫 clone；ConcretePrototype1 和 ConcretePrototype2 實作 clone，回傳自己的複本，所以 Client 從不需要知道具體類別名稱。](assets/columns/dp-atlas/prototype.svg)](assets/columns/dp-atlas/prototype.svg)

- **意圖**：用一個現成的物件當樣本，複製出新的物件，而不是從類別重新建構。
- **什麼情境用**：建構很貴（要讀檔、解析設定、跑很長的初始化），而大部分欄位相同；要在執行時才決定的「種類」（遊戲裡用設計師調好的怪物樣本生成一大群）；不想為每個產品再維護一個平行的工廠階層。
- **治什麼味道**：一堆「幾乎一樣」的物件，每一個都重新跑完整的初始化，或者複製貼上了一長串欄位設定。
- **什麼時候不要**：建構本來就便宜；或者物件裡有不能被複製的資源。
- **注意**：Palace 的 `PrototypePattern.py` 用 `copy.deepcopy(self)`，這是最快的起點，但要知道它的邊界：深複製會遞迴複製所有東西，包括你其實想共享的部分；遇到不能複製的資源會直接失敗（例如物件裡持有一個 `threading.Lock`，`deepcopy` 會丟 `TypeError`）。要控制複製哪些欄位，實作 `__copy__`／`__deepcopy__`；只想「複製並改幾個欄位」的不可變資料，`dataclasses.replace(obj, color="blue")` 更直接。C++ 的慣用寫法是虛擬函式 `clone()` 回傳 `std::unique_ptr<Base>`，因為只有物件自己知道自己的具體型別。

## Singleton（單例）與依賴注入

[![兩張類別圖對照。(a) Singleton：Config 的建構子是私有的，有一個靜態的 instance 與靜態方法 getInstance 回傳唯一實例，OrderService 與 Report 直接呼叫它。(b) 依賴注入：OrderService 與 Report 都只持有 Config 介面的參照；CompositionRoot 建立一個 AppConfig，並把同一個實例傳給兩者。](assets/columns/dp-atlas/singleton-di.svg)](assets/columns/dp-atlas/singleton-di.svg)

- **意圖**：保證一個類別只有一個實例，並提供一個全域的存取點。
- **代價**：「只有一個實例」常常是合理的需求，麻煩出在「全域存取點」：
  - **依賴被藏起來。** 看 `OrderService` 的建構子看不出它需要設定檔，要讀完所有方法才知道。
  - **測試互相污染。** 單例的狀態跨測試存活，一個測試改了它，下一個測試的結果就變了。
  - **生命週期難控制。** 什麼時候建、什麼時候釋放、多執行緒同時第一次取用怎麼辦。
- **替代**：圖 (b)。在程式的組裝點（composition root，通常就是 `main`）建立**一個**實例，用參數傳給需要的人。「只有一個」由組裝的人保證，而不是由類別自己強制。DI 容器裡的 singleton 生命週期（例如 ASP.NET Core 的 `AddSingleton`）是「這個容器裡只有一個」，不是全域存取點，是兩回事。
- **什麼時候可以接受**：真的只能有一個、而且大家都要用、又沒有狀態會影響測試的東西。Python 裡最常見的是**模組層級的一個實例**：模組只會被匯入執行一次（之後從 `sys.modules` 拿），所以 `config = load_config()` 放在模組裡，本身就是唯一的；至少依賴寫在 `import` 上，看得見。`logging.getLogger(name)` 是另一個例子：同一個名字永遠拿到同一個 logger。
- **注意**：我筆記裡的 Singleton 用 `__new__` 回傳同一個實例，這是 Python 常見寫法，有兩個細節要知道：一是 `__init__` 在每次 `Singleton()` 時都會再跑一次，如果 `__init__` 會重設欄位，第二次呼叫就把狀態洗掉了；二是「檢查 `_instance is None`」和「指派」之間可能被別的執行緒插隊，多執行緒下要加鎖。

## Object Pool（物件池）

不在 GoF 的 23 個裡，但在處理資源時非常常見。

[![Object Pool 類別圖：Client 向 ConnectionPool 取得 Connection 並且必須歸還；ConnectionPool 以聚合持有一組有上限的可重用連線（0 到 max 個），沒有閒置的連線時會等待或失敗。](assets/columns/dp-atlas/object-pool.svg)](assets/columns/dp-atlas/object-pool.svg)

- **意圖**：重複使用一組建立成本高的物件，而不是每次用完就丟、下次再建。
- **什麼情境用**：資料庫連線、執行緒、大型緩衝區、遊戲裡大量生成又消失的子彈與粒子。
- **治什麼味道**：效能分析顯示時間花在反覆建立與銷毀同一種昂貴物件；或者外部資源有數量上限（資料庫只允許 100 條連線）。
- **什麼時候不要**：物件很便宜。在有 GC 的語言裡配置小物件本來就不貴，自己做池還多了「忘記歸還」的 bug；遊戲替子彈、粒子做池，理由通常是避開 GC 停頓，不是配置速度。沒量過就先別做。大部分時候池應該由函式庫提供：資料庫驅動、SQLAlchemy 的 engine、HTTP client 的 session 都自帶連線池，你要做的是設定上限，而不是自己寫一個。
- **注意**：兩個必犯的 bug。**忘記歸還**——一定要用 `try/finally` 或 context manager 包起來（Palace 的 `ObjectPoolPattern.py` 示範了取與還，正式使用時要把歸還放進 `finally`）。**髒物件**——歸還前要重設狀態（交易沒結束的連線、沒清空的緩衝區），否則下一個使用者會拿到上一個人的資料。

## 這一篇的總表

| Pattern | 一句話分辨 | 最常見的替代 |
|:--|:--|:--|
| Simple Factory | 一個函式決定產生誰 | 就是它本身 |
| Factory Method | 子類別決定產生誰 | 把類別當參數傳 |
| Abstract Factory | 換工廠＝換一整組 | 設定值＋模組 |
| Builder | 分步驟組裝、最後驗證 | `dataclass`＋關鍵字參數 |
| Prototype | 從樣本複製 | `dataclasses.replace` |
| Singleton | 類別自己保證只有一個 | 組裝點建一個，注入 |
| Object Pool | 用完歸還、重複使用 | 函式庫內建的池 |

下一篇是結構型：當你手上的東西都已經存在，問題變成怎麼把它們接起來、包起來、組起來。

**參考**：Gamma 等, *Design Patterns*（1994），第 3 章；Joshua Bloch, *Effective Java*（第 3 版, 2018），Item 2；Python 文件 `copy`、`dataclasses`、`logging`。
