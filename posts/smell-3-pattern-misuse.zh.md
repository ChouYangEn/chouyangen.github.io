這是壞味道系列的最後一篇。系列開篇[壞味道與負面寫法](post:smell-and-debt-tools)講怎麼看到壞味道、刻意的債和爛程式怎麼分，[團隊裡常見的幾種習慣](post:smell-2-team-habits)講工作流程；這一篇換到技術這一側：比較進階的語法、架構，以及被錯用的設計模式。

這類負面寫法有一個特別的地方：它們往往不是不懂才寫出來的，而是**懂了、想用上**才寫出來的。設計模式本身沒有問題，問題在用的時機。每用一個模式，就像在呼叫端和實作之間多放一個轉手的人：呼叫端可以少知道一些事，例如具體用的是哪個類別（模式為什麼存在，我在設計模式系列的開篇[三種「做完」](post:col-dpp-1-three-levels)寫過）。只有那些事之後真的會變，多一個轉手的人才划算。

程式片段是通用的小例子，不來自任何特定專案；第 4、7 項用 C#（依賴注入在 ASP.NET Core 是內建慣例），其餘用 Python。

## 1. 只有一種實作，卻加了 Factory 和 Strategy

```python
class ExporterFactory:
    @staticmethod
    def create(kind):
        if kind == "csv":
            return CsvExporter()
        raise ValueError(kind)

class CsvExporter(Exporter):
    def export(self, rows): ...
```

**為什麼是負面寫法**：它為一個還不存在的需求付了三層成本：多一個類別、多一個間接層、多一個要追的呼叫路徑。讀的人要先搞懂抽象，才發現背後只有一個東西。`Exporter` 就是一個 Strategy 介面，背後也只有一個實作。

**什麼時候合理**：已經有兩種以上實作，而且選擇是在執行時由資料決定（例如使用者選格式）。

**較簡單的做法**：先寫一個函式 `export_csv(rows)`。第二種格式出現時，再用一個字典 `{"csv": export_csv, "json": export_json}` 就夠了。

```python
def export_csv(rows):
    ...

# 第二種格式出現時：
EXPORTERS = {"csv": export_csv, "json": export_json}

def export(kind, rows):
    try:
        exporter = EXPORTERS[kind]
    except KeyError:
        raise ValueError(f"unknown format: {kind}")
    return exporter(rows)
```

新增格式只是在字典裡多一行。字典查函式本身就是一個輕量的 Strategy，只是不用類別；這一項要避免的是用類別去包一個還不存在的選擇。等到每種格式都需要自己的設定、狀態或生命週期，才值得換成類別。

## 2. 把 Singleton 當全域變數用

```python
class Config:
    _instance = None
    @classmethod
    def get(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

def price_with_tax(p):
    return p * (1 + Config.get().tax_rate)
```

**為什麼是負面寫法**：`price_with_tax` 的簽名說它只需要一個數字，但它偷偷依賴了全域狀態。測試要先改全域、測完要記得還原；執行順序一換，結果就可能不一樣。

**什麼時候合理**：真的只能有一個，而且是無狀態或唯讀的資源，例如一個程序一個的記錄器。

**較簡單的做法**：把需要的值當參數傳進去：`price_with_tax(p, tax_rate)`。需要一組設定，就在程式進入點建一次，往下傳。

```python
def price_with_tax(p, tax_rate):
    return p * (1 + tax_rate)

def main():
    config = load_config("config.toml")  # 只在進入點讀一次
    app = App(tax_rate=config.tax_rate)
    app.run()

# 測試不用動全域，直接給值：
assert price_with_tax(100, 0.25) == 125
```

函式需要什麼，簽名上就看得到；測試直接給值，不用先改全域、測完再還原。

## 3. 過深的繼承，和為了重用而繼承

```python
class Base: ...
class Account(Base): ...
class SavingsAccount(Account): ...
class StudentSavingsAccount(SavingsAccount): ...
class StudentSavingsAccountV2(StudentSavingsAccount): ...
```

**為什麼是負面寫法**：要讀懂最底層一個方法，得沿著鏈往上讀四個檔案，而且每一層都能覆寫行為。改最上層，下面所有人都被影響。繼承表達「是一種」，不是「想借它的程式碼」。

**什麼時候合理**：真的是「是一種」的關係，而且層數淺（一到兩層），上層是穩定的。

**較簡單的做法**：用組合：把可變的部分（例如利率規則）做成一個被傳進來的物件或函式。

```python
def flat_rate(rate):
    return lambda balance: balance * rate

def student_rate(balance):
    return balance * (0.02 if balance < 100_000 else 0.01)

class Account:
    def __init__(self, balance, rate_rule):
        self.balance = balance
        self.rate_rule = rate_rule

    def interest(self):
        return self.rate_rule(self.balance)

savings = Account(50_000, flat_rate(0.01))
student = Account(50_000, student_rate)
```

新增一種帳戶，多半只是多寫一條規則函式，不用再往下加一層子類別；要讀懂某個帳戶怎麼算利息，看它傳進去的是哪條規則就好。

## 4. 一層一層包起來的 interface

下面的 `class UserService(IUserRepository repo)` 是 C# 的主要建構式寫法，括號裡就是建構式的參數。

```csharp
public interface IUserService { User? Get(int id); }

public class UserService(IUserRepository repo) : IUserService
{
    public User? Get(int id) => repo.Get(id);
}

public interface IUserRepository { User? Get(int id); }

public class UserRepository(IUserDao dao) : IUserRepository
{
    public User? Get(int id) => dao.Get(id);
}
```

**為什麼是負面寫法**：每一層只是把呼叫轉給下一層，沒有加上任何知識。除錯時要穿過五個檔案，才到真正做事的那一行；新增一個欄位要改每一層。

**什麼時候合理**：某一層真的有可替換的需求，例如測試時要換掉資料來源，或真的有兩種儲存方式。介面應該長在「會變的接縫」上，不是每一個類別旁邊。

**較簡單的做法**：先只留一個真正存取資料的邊界。其他的，直接呼叫就好。

```csharp
// 唯一的邊界：真正碰資料庫的地方
public class UserRepository(DbConnection db)
{
    public Task<User?> GetAsync(int id) =>
        db.QuerySingleOrDefaultAsync<User>("SELECT Id, Name, Email FROM Users WHERE Id = @id", new { id });
}

// 其他地方直接用它，不再包一層 Service 轉手
public static class ProfilePage
{
    public static async Task<string> RenderAsync(UserRepository users, int id) =>
        await users.GetAsync(id) is { } user ? Render(user) : NotFound();  // Render、NotFound 是頁面自己的小函式
}
```

等測試真的需要換掉資料來源，才從 `UserRepository` 抽出一個介面。呼叫端只有一兩個時，到那時要改的也就是那幾行；介面該有哪些方法，看呼叫端實際用了什麼就知道，不用先猜。

## 5. 用 event bus 取代簡單的呼叫

```python
# orders/service.py
def create_order(cart):
    order = save_order(cart)
    bus.publish("order_created", order)   # 之後會發生什麼？從這裡看不出來
    return order

# inventory/handlers.py
@bus.subscribe("order_created")
def reserve_stock(order): ...

# mail/handlers.py
@bus.subscribe("order_created")
def send_mail(order): ...

# points/handlers.py  (半年後有人加的)
@bus.subscribe("order_created")
def add_points(order): ...
```

**為什麼是負面寫法**：建立訂單本來是一串有先後、有輕重的步驟，現在被拆成一群互不知道彼此的處理者。代價有三個：

- **看不到流程。** 從 `create_order` 看不出訂單建立後會發生什麼，只能全專案搜 `"order_created"`；半年後多了一個 `add_points`，寫 `create_order` 的人也不會知道。
- **順序和失敗變成隱含。** 庫存扣不到，訂單還算成立嗎？信要不要照寄？答案取決於 bus 怎麼實作（同步還是非同步、照不照註冊順序、例外會不會被吞掉），而不是寫在任何一行業務程式裡。
- **字串成了介面。** 事件名稱打錯、payload 的欄位改名，發送端和接收端都不會報錯，要到執行時才發現沒人接。

**什麼時候合理**：發送端真的不該知道接收端，例如外掛系統，或跨服務的整合（通常會配上 message queue）。條件是：接收者會增減、各自失敗不影響發送端，而且「發出去就不管」本來就是需求。一個簡單的判斷：如果某個接收者失敗時，發送端也應該跟著失敗或回滾，那它就不該是事件，而是一個呼叫。

**較簡單的做法**：直接呼叫，把步驟、順序和失敗處理寫在同一個函式裡。

```python
def create_order(cart):
    with db.transaction():         # 存訂單和扣庫存在同一個交易裡
        order = save_order(cart)
        reserve_stock(order)       # 扣不到就丟例外，整筆回滾，訂單不會留下
    try:
        send_mail(order)           # 交易成功之後才寄；失敗不影響訂單，記下來晚點重寄
    except MailError:
        log.warning("mail failed for order %s", order.id)
        retry_queue.add(order.id)
    return order
```

訂單建立之後會發生什麼，讀這一個函式就知道；哪一步失敗要整筆回滾、哪一步可以晚點重試，也寫在明處。信放在交易之外，是為了不在訂單還可能回滾的時候先把信寄出去。等到真的有外掛或別的團隊要掛進來，再在流程最後發一個事件，而且只讓它承接不影響訂單成立的事（通知、統計）；核心步驟仍然直接呼叫。

## 6. 過度聰明的語法和 metaprogramming

```python
class Model(metaclass=AutoFields):
    pass

# 欄位是從類別名稱和資料表動態生出來的，
# 編輯器找不到定義，type checker 也看不懂
user.display_name_or_email()
```

或者一行串了五層的推導式、巢狀三元運算、動態 `getattr` 拼方法名。

**為什麼是負面寫法**：寫的人覺得精簡，但讀的人要先反推魔法規則才看得懂。工具（跳到定義、型別檢查、搜尋）也一起失效，錯誤訊息指向的是生成出來的程式碼。

**什麼時候合理**：框架或函式庫層級，被很多地方重複使用，而且有清楚的文件和測試，使用者不需要讀實作。

**較簡單的做法**：寫顯式的程式碼，哪怕多幾行。如果一個語法技巧需要一段註解才看得懂，就是警訊：值得停下來問，這個精簡換到了什麼。

```python
@dataclass
class User:
    id: int
    name: str
    email: str
    display_name: str | None = None

    def display_name_or_email(self) -> str:
        return self.display_name or self.email
```

多寫幾行欄位，換來的是：編輯器跳得到定義、type checker 看得懂、搜尋找得到。`dataclass` 這類語言內建、大家都認得的機制，比自己寫 metaclass 便宜得多。

## 7. Dependency Injection 用得到處都是

先分清楚兩件事。**依賴注入（dependency injection）是一種做法**：類別需要什麼，從建構式傳進來，而不是自己 `new` 或去全域拿（第 2 項的 Singleton 就是反例）。**DI container 是一個工具**：替你記住「要 `IUserRepository` 就給 `UserRepository`」，再自動把一整串物件建好。這一項要講的不是依賴注入不好，而是「什麼都注入」：每個類別都配一個介面、全部丟進 container，結果像這樣：

```csharp
public class ReportService(
    IUserRepository users, IOrderRepository orders, IPricingService pricing,
    ITaxCalculator tax, IExchangeRates rates, IReportFormatter formatter,
    ILogger<ReportService> logger)
{
    // ...
}

// Program.cs：每個類別都配一個介面，再一行一行註冊
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IOrderRepository, OrderRepository>();
builder.Services.AddScoped<IPricingService, PricingService>();
builder.Services.AddScoped<ITaxCalculator, TaxCalculator>();
// ……還有二十幾行
```

**為什麼是負面寫法**：

- **警訊被消音。** 建構式要七個東西，代表這個類別做太多事。如果是自己 `new`，七個參數會讓人痛到想拆；有了 container，多一個依賴只是多一個參數、多一行註冊，沒有人覺得痛，類別就一直長大。
- **依賴關係看不見。** 要知道 `ReportService` 實際拿到哪個實作，得去翻註冊；註冊漏了或生命週期配錯，要到執行時才出錯，而不是編譯時。
- **介面為了注入而生。** `IPricingService`、`ITaxCalculator` 背後都只有一個實作，存在的理由只是「這樣才能註冊」。這跟第 4 項是同一個問題：多一層間接，卻沒有東西真的會換。

**什麼時候合理**：依賴注入這個做法，幾乎永遠值得。container 則適合大型應用：元件多、有些真的要能替換（例如測試時換掉資料來源），而且生命週期（每個請求一份、整個程式一份）需要統一管理。ASP.NET Core 這類框架本來就內建 container，照慣例用就好。

**較簡單的做法**：分兩種情況。

小工具、背景程式這類不需要框架的地方，在進入點自己 `new` 並傳進去。依賴一覽無遺，不需要 container：

```csharp
// Program.cs：整個程式的依賴都在這裡組起來
var connectionString = Environment.GetEnvironmentVariable("DATABASE_URL")
    ?? throw new InvalidOperationException("DATABASE_URL is not set");

await using var db = new SqlConnection(connectionString);
var orders = new SqlOrderRepository(db);
var prices = new PriceCalculator(db);
var report = new MonthlyReport(orders, prices);

await report.BuildAsync(new DateOnly(2026, 11, 1));
```

已經在 ASP.NET Core 裡，container 照用，但要做兩件事：類別大了先拆小，只有真的會換的東西才配介面：

```csharp
// 原本的 ReportService 拆成兩個各做一件事的類別，每個只要兩三個依賴
public class MonthlyReport(IOrderRepository orders, PriceCalculator prices)
{
    public async Task<ReportData> BuildAsync(DateOnly month)
    {
        // ...
    }
}

public class ReportExporter(IReportFormatter formatter, ILogger<ReportExporter> logger)
{
    public async Task ExportAsync(ReportData data, Stream output)
    {
        // ...
    }
}

// 只有一種實作的類別，直接註冊具體型別，不必先配一個介面
builder.Services.AddScoped<PriceCalculator>();
builder.Services.AddScoped<MonthlyReport>();
builder.Services.AddScoped<ReportExporter>();
// 真的會換的才配介面：測試時要換成假的資料來源
builder.Services.AddScoped<IOrderRepository, SqlOrderRepository>();
```

我自己的判斷方式是：拿掉 container，自己用 `new` 把這個類別建起來，會不會覺得很痛？會痛的話，問題在類別本身，不在要不要用 container。

## 小結

先把七項放在一起看：

| 項目 | 付出的代價 | 先問自己 | 比較簡單的方向 |
|---|---|---|---|
| 1. 一種實作配 Factory | 多一個類別、多一層間接 | 現在有幾種實作？ | 函式，之後用字典 |
| 2. Singleton 當全域 | 依賴藏在函式裡，測試要動全域 | 簽名看得出它需要什麼嗎？ | 參數傳進去 |
| 3. 過深的繼承 | 讀一個方法要往上讀四層 | 真的「是一種」嗎？ | 組合，把會變的部分傳進來 |
| 4. 層層包的 interface | 每層只轉手，改欄位要改每層 | 哪一層真的會被換掉？ | 只留一個資料邊界 |
| 5. event bus 取代呼叫 | 流程、順序、失敗都看不見 | 接收端失敗，發送端該不該跟著失敗？ | 直接呼叫，失敗處理寫明 |
| 6. 過度聰明的語法 | 讀的人和工具都要先解魔法 | 不寫註解看得懂嗎？ | 顯式程式碼、語言內建機制 |
| 7. 什麼都注入 | 過大的類別不再痛，依賴看不見 | 自己 `new` 起來會痛嗎？ | 手動組裝，或拆小類別 |

回頭看這七項，大致分成兩類。

**第一類是抽象先於需求**（1、3、4、7）：為了「以後可能會變」，先加了類別、層級和介面，而那個以後常常沒有來。下面這張圖由下往上是直接呼叫、字典、介面加類別、DI container，每往上一階，都要有一個已經出現的需求當理由。

[![抽象先於需求：每往上一階都要有訊號，不是「以後可能會變」](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.zh.svg)](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.zh.svg)

**第二類是把該看得見的東西藏起來**（2、5、6；第 7 項兩類都有：介面是過早的抽象，container 把依賴藏起來）：狀態藏進 Singleton、流程藏進事件、規則藏進 metaprogramming。程式變短了、看起來更鬆耦合，但它依賴什麼、接下來會發生什麼、欄位從哪裡來，都從程式碼裡消失了。

兩類的共同結果是讀的人看不見程式真正在做什麼：下一個打開檔案的人要多跳幾個檔案、多翻一次註冊、多搜一次字串，才知道這一行會跑到哪裡。

所以我自己的判斷方式，是在加任何一層之前問兩個問題：

- **這一層換到了什麼？** 現在有幾個真的不同的實作、哪一件事真的會變？答不出來，就先寫直接的版本，等第二個需求出現，形狀自己會浮出來。
- **它藏起了什麼？** 加了之後，讀的人還看不看得到依賴、流程和失敗處理？如果看不到，就要有一個夠好的理由，例如外掛真的需要鬆耦合，或框架本來就這樣管理。

這也跟系列開篇講的刻意技術債連得起來：直接的版本，是一筆讀得懂、有界線的簡化，之後真的需要時再抽；過早的抽象和藏起來的流程，則是還沒有人要用、卻已經每個人都在付的複雜度。

三篇合起來看同一件事：開篇用工具找出哪裡在變味，團隊習慣那篇看味道怎麼從流程長出來，這一篇看寫法用過頭的樣子。標準都一樣：一個簡化或一層抽象，有沒有人看過、選過、寫下理由，讀的人還看不看得見它在做什麼。
