這是[壞味道小系列](post:smell-and-debt-tools)的第三篇。前一篇是團隊流程上的習慣；這一篇換到技術這一側：比較進階的語法、架構，以及被錯用的設計模式。

這類負面寫法有一個特別的地方：它們往往不是不懂才寫出來的，而是**懂了、想用上**才寫出來的。設計模式本身沒有問題（我在[設計模式的專欄](post:col-dpp-1-three-levels)寫過它們為什麼存在），問題在於用的時機：每個模式都是拿掉一份知識、換來一層間接，只有那份知識真的會變，才划算。

下面每一項都是同樣的格式：反例、為什麼是負面寫法、什麼情況用才合理、比較簡單的做法。程式片段是通用的小例子，不來自任何特定專案。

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

**為什麼是負面寫法**：它為一個還不存在的需求付了三層成本：多一個類別、多一個間接、多一個要追的呼叫路徑。讀的人要先搞懂抽象，才發現背後只有一個東西。

**什麼時候合理**：已經有兩種以上實作，而且選擇是在執行時由資料決定（例如使用者選格式）。

**較簡單的做法**：先寫一個函式 `export_csv(rows)`。第二種格式出現時，再用一個字典 `{"csv": export_csv, "json": export_json}` 就夠了。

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
class Account:
    def __init__(self, rate_rule): self.rate_rule = rate_rule
```

## 4. 一層一層包起來的 interface

```ts
interface IUserService { get(id: string): User }
class UserService implements IUserService {
  constructor(private repo: IUserRepository) {}
  get(id: string) { return this.repo.get(id); }
}
class UserRepository implements IUserRepository {
  constructor(private dao: IUserDao) {}
  get(id: string) { return this.dao.get(id); }
}
```

**為什麼是負面寫法**：每一層只是把呼叫轉給下一層，沒有加上任何知識。除錯時要穿過五個檔案，才到真正做事的那一行；新增一個欄位要改每一層。

**什麼時候合理**：某一層真的有可替換的需求，例如測試時要換掉資料來源，或真的有兩種儲存方式。介面應該長在「會變的接縫」上，不是每一個類別旁邊。

**較簡單的做法**：先只留一個真正存取資料的邊界。其他的，直接呼叫就好。

## 5. 用 event bus 取代簡單的呼叫

```python
bus.publish("order_created", order)      # 誰會處理？不知道
# 在別的檔案、別的模組：
@bus.subscribe("order_created")
def send_mail(order): ...
```

**為什麼是負面寫法**：本來一個明確的呼叫，變成「發出去，誰接就誰接」。從發送端看不出會發生什麼，從接收端看不出誰會觸發；順序、失敗、重試都變成隱含。要知道訂單建立之後發生什麼，只能全專案搜字串。

**什麼時候合理**：發送端真的不該知道接收端（外掛、跨模組的通知），而且接收的人數和種類會變，同時失敗不影響發送。

**較簡單的做法**：直接呼叫 `send_mail(order)`，順序和錯誤一目了然。事件只留給真的需要鬆耦合的邊界。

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

## 7. DI container 用得到處都是

```ts
@Injectable()
class ReportService {
  constructor(
    @Inject(TOKEN_A) a: A, @Inject(TOKEN_B) b: B,
    @Inject(TOKEN_C) c: C, @Inject(TOKEN_D) d: D,
    @Inject(TOKEN_E) e: E, @Inject(TOKEN_F) f: F,
  ) {}
}
```

**為什麼是負面寫法**：依賴注入這個「做法」很好，但 container 是一個工具：它會讓依賴的關係藏進設定或註解裡。建構式有六七個參數，是類別做太多事的警訊，container 把這個警訊的痛感消掉了，問題就一直留著。

**什麼時候合理**：大型應用、有很多可替換的元件，且生命週期（每次請求一個、全程一個）需要被統一管理。

**較簡單的做法**：先手動注入：在進入點自己 `new` 並傳進去。依賴一覽無遺，不需要 container。參數多到難受時，先把類別拆小。

## 小結

[![抽象先於需求：每往上一階都要有訊號，不是「以後可能會變」](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.zh.svg)](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.zh.svg)

這七項的共通點，是**抽象先於需求**：為了「以後可能會變」先付了成本，而那個以後常常沒有來。我自己判斷的方式很簡單：這一層抽象，現在有幾個真的不同的實作、哪一份知識會變？答不出來，就先寫直接的版本，等第二個需求出現，形狀自己會浮出來。

這也跟系列開頭講的刻意技術債連得起來：直接的版本，是一筆可以讀得懂、有界線的簡化；過早的抽象，是還沒有人要用的複雜度。
