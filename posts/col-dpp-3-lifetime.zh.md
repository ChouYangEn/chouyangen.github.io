設計模式的類別圖畫的是「誰認識誰」。它幾乎從來不畫另外兩件事：**誰擁有誰**，以及**誰先死**。

GoF 那本書 1994 年出版，範例用的是 C++ 與 Smalltalk：一個要手動釋放記憶體，一個有垃圾回收。同一張圖在兩個語言裡的實作責任本來就不一樣，但流傳下來的通常只剩那張圖。

這一篇講三個語言：Python、C++、C#。不比語法，比的是物件怎麼被釋放，以及這件事如何讓同一個模式在三個地方壞成三種樣子。[第一篇](post:col-dpp-1-three-levels)的耦合表最後一列是「A 知道 B 什麼時候還活著」，這裡把它攤開。

我的模式筆記全部是 Python。這一篇的 C++ 與 C# 片段是為了對照寫的，文末有說明它們怎麼驗證過。

## 三種釋放模型

| | C++ | C# | Python（CPython） |
|:--|:--|:--|:--|
| 變數裡放的是 | 物件本身、參考、或各種指標，由你選 | 參考型別放參考；`struct` 是值 | 一律是指向物件的參考 |
| 誰決定物件何時釋放 | 擁有者：離開作用域、或擁有它的智慧指標被銷毀 | 垃圾回收器，在它覺得該跑的時候 | 參考計數歸零的那一刻；循環的部分等循環回收器 |
| 釋放時間確定嗎 | 確定 | 不確定 | 沒有循環時確定（這是 CPython 的實作細節，不是語言保證） |
| 非記憶體資源（檔案、連線、鎖） | RAII：解構子裡釋放 | `IDisposable` 加 `using` | context manager 加 `with` |
| 參照指向已經死掉的物件 | 會發生：懸空指標，未定義行為 | 不會：還被參照就不會死 | 不會：同上 |
| 那它的問題是 | 太早死 | 該死的不死（邏輯上的洩漏） | 該死的不死 |
| 循環參照 | `shared_ptr` 互指：永遠不釋放 | 沒問題，追蹤式 GC 處理得了 | 參考計數處理不了，由循環回收器收 |
| 不延長壽命的參照 | `weak_ptr`、裸指標 | `WeakReference<T>` | `weakref` |

三個語言的指標觀：

- **C++** 把所有權寫在型別上。`std::unique_ptr<T>` 是唯一擁有者，不能複製、只能移動；`std::shared_ptr<T>` 是共同擁有，最後一個消失時釋放；`std::weak_ptr<T>` 看得到 `shared_ptr` 管的物件但不延長它的壽命，要用時先 `lock()`，拿不到就代表已經死了。裸指標 `T*` 與參考 `T&` 在現代寫法裡的意思是「我不擁有它，而且我確定它活得比我久」。後半句沒有任何東西替你檢查。
- **C#** 沒有所有權的語法。所有指向類別實例的參考都是平等的強參考，只要從根（靜態欄位、執行中的堆疊、GC handle）走得到，物件就活著。記憶體不用管，但「釋放資源」是另一條獨立的軌道：`Dispose()` 是你呼叫的、確定的；finalizer 是 GC 呼叫的、時間不確定，只能當保險。
- **Python** 的名字都是參考，CPython 用參考計數，所以沒有循環時物件會在最後一個參考消失時立刻釋放。這很方便，也很容易讓人依賴它：`__del__` 不保證在直譯器結束時被呼叫，其他實作（例如 PyPy）也不用參考計數。要確定釋放的資源就用 `with`。

一句話總結差別：**C++ 的風險是參照活得比物件久，GC 語言的風險是物件活得比你以為的久。** 前者當掉，後者慢慢吃記憶體，而且多做了不該做的事。

[![C++ 的風險是參照活得比物件久；GC 語言的風險是物件活得比你以為的久](assets/posts/col-dpp-3-lifetime/ink-release-models.zh.svg)](assets/posts/col-dpp-3-lifetime/ink-release-models.zh.svg)

## Observer：最容易出事的一個

Observer 的結構是「被觀察者手上有一串觀察者」。那一串是什麼樣的參照，決定了它怎麼壞。

### Python：訂閱讓物件死不了

```python
import gc, weakref

class Subject:
    def __init__(self):
        self._callbacks = []
    def subscribe(self, cb):
        self._callbacks.append(cb)
    def emit(self, value):
        for cb in list(self._callbacks):
            cb(value)

class Panel:
    def __init__(self, name):
        self.name = name
    def on_change(self, value):
        print(self.name, "got", value)

subject = Subject()
panel = Panel("A")
subject.subscribe(panel.on_change)   # bound method 強參考著 panel
probe = weakref.ref(panel)
del panel
gc.collect()
print(probe() is not None)           # True：panel 還活著
subject.emit(1)                      # A got 1：沒人要的面板還在收事件
```

`panel.on_change` 是一個 bound method 物件，裡面抓著 `panel`。把它放進清單，`subject` 就擁有了 `panel`。使用者以為關掉的面板還在背景處理每一個事件。

我的筆記裡有同一個問題的放大版。`pack/Course5/BehavioralPatterns - ObserverPattern4 - ObserverDecorator1.py` 把訂閱關係集中到一個模組層級的 `manager = ObserverManager()`，內部是 `self._subscriptions = {}`，用**被觀察的物件本身**當字典的鍵。筆記裡把這點列為優點（「使用主體物件本身（非 ID 字串）作為 key，使得 API 更直觀、易用」），以 API 來說確實是。但從生命週期看：一個活到程式結束的管理器，同時強參考著每一個主體與每一個觀察者。只要沒有人呼叫 `unsubscribe`，兩邊都永遠不會被回收。那份筆記練習的是訂閱介面的設計，沒有處理生命週期；放進會長時間執行的程式，這就是第一個要補的洞。

弱參考的版本：

```python
class WeakSubject:
    def __init__(self):
        self._refs = []
    def subscribe(self, bound_method):
        self._refs.append(weakref.WeakMethod(bound_method))
    def emit(self, value):
        alive = []
        for ref in self._refs:
            cb = ref()
            if cb is not None:
                cb(value)
                alive.append(ref)
        self._refs = alive
```

三個坑：

- 一定要用 `weakref.WeakMethod`。`weakref.ref(panel.on_change)` 弱參考的是那個臨時的 bound method 物件，它下一行就死了，訂閱等於沒訂。
- lambda 與一般函式不能這樣訂。`WeakMethod` 只收 bound method，傳 lambda 會得到 `TypeError`。就算改用 `weakref.ref`，一個沒有其他人抓著的 lambda 也會立刻被回收。
- 弱訂閱是**安靜地消失**的。這是它的功能，也是它的風險：一個本來該活著的觀察者因為沒人抓著而被回收，不會有任何錯誤，只是不再收到事件。

所以弱參考不是預設答案。先問觀察者該不該被主體擁有：如果該（例如一個只為了記錄而存在的 handler），強參考才是對的。

### C++：訂閱的人先死

C++ 的經典寫法是存裸指標 `std::vector<Listener*>`。觀察者被銷毀卻沒退訂，下一次通知就是對已釋放的記憶體呼叫虛擬函式：未定義行為，運氣好當掉，運氣不好繼續跑。

用 `weak_ptr` 把「它還活著嗎」變成可以問的問題：

```cpp
struct Listener {
    virtual ~Listener() = default;
    virtual void on_change(int value) = 0;
};

class Subject {
    std::vector<std::weak_ptr<Listener>> listeners_;
public:
    void subscribe(std::weak_ptr<Listener> l) { listeners_.push_back(std::move(l)); }
    void emit(int value) {
        auto snapshot = listeners_;              // 通知途中有人訂閱也不會讓迭代器失效
        for (auto& weak : snapshot)
            if (auto alive = weak.lock())        // 還活著才拿得到 shared_ptr
                alive->on_change(value);
        listeners_.erase(
            std::remove_if(listeners_.begin(), listeners_.end(),
                           [](const std::weak_ptr<Listener>& w) { return w.expired(); }),
            listeners_.end());
    }
};
```

`lock()` 拿到的 `shared_ptr` 在這次呼叫期間保證物件不會被銷毀，這是它比「先檢查再用裸指標」安全的地方。代價是觀察者必須由 `shared_ptr` 管理，這個要求會擴散到整個設計。

另一條路不改觀察者的擁有方式，改成**把訂閱本身變成一個物件**，它的解構子負責退訂：

```cpp
class Signal {
    struct State {
        int next_id = 0;
        std::unordered_map<int, std::function<void(int)>> slots;
    };
    std::shared_ptr<State> state_ = std::make_shared<State>();
public:
    class Subscription {
        std::weak_ptr<State> state_;
        int id_ = 0;
    public:
        Subscription() = default;
        Subscription(std::weak_ptr<State> s, int id) : state_(std::move(s)), id_(id) {}
        Subscription(Subscription&& o) noexcept : state_(std::move(o.state_)), id_(o.id_) {}
        Subscription& operator=(Subscription&& o) noexcept {
            if (this != &o) { reset(); state_ = std::move(o.state_); id_ = o.id_; }
            return *this;
        }
        Subscription(const Subscription&) = delete;
        Subscription& operator=(const Subscription&) = delete;
        ~Subscription() { reset(); }
        void reset() {
            if (auto s = state_.lock()) s->slots.erase(id_);
            state_.reset();
        }
    };

    [[nodiscard]] Subscription connect(std::function<void(int)> fn) {
        int id = state_->next_id++;
        state_->slots.emplace(id, std::move(fn));
        return Subscription(state_, id);
    }
    void emit(int value) {
        auto snapshot = state_->slots;           // 回呼裡取消訂閱也安全
        for (auto& [id, fn] : snapshot) fn(value);
    }
};
```

觀察者把 `Subscription` 當成員變數，自己被銷毀時訂閱自動消失；`Signal` 先死也沒關係，因為 `Subscription` 只弱參考內部狀態。這是 RAII 用在「關係」而不是「資源」上。它也是[上一篇](post:col-dpp-2-principles)提到的 C++ 版 Rule of Three／Five 的實例：自己寫了解構子，就得決定複製與移動的意思，這裡禁止複製、允許移動。Boost.Signals2 的 `scoped_connection` 是同一個想法的成熟版本。

要注意的是它保護的範圍：回呼裡如果用 `[this]` 或 `[&]` 捕捉了別的東西，那些東西的壽命仍然是你的責任。

### C#：事件是最常見的洩漏來源

```csharp
public sealed class Stock
{
    public event Action<decimal>? PriceChanged;
    public void Set(decimal price) => PriceChanged?.Invoke(price);
}

public sealed class Panel : IDisposable
{
    private readonly Stock _stock;
    private readonly string _name;

    public Panel(Stock stock, string name)
    {
        _stock = stock;
        _name = name;
        _stock.PriceChanged += OnPrice;   // Stock 的委派清單從此強參考這個 Panel
    }

    private void OnPrice(decimal price) => Console.WriteLine($"{_name} got {price}");

    public void Dispose() => _stock.PriceChanged -= OnPrice;   // 不退訂，Stock 活多久 Panel 就活多久
}
```

`+=` 把一個委派加進發布者的清單，委派裡有訂閱者的參考。方向是**發布者抓著訂閱者**。長命的發布者加上短命的訂閱者就是洩漏；發布者如果是 `static event`，訂閱者會活到行程結束。GC 完全正常運作，它只是照規則辦事：走得到的就不收。

跟 Python 一樣的問題，但 C# 的慣用解法不同，是把退訂掛在 `IDisposable` 上。更通用的形狀是讓訂閱回傳一個 token：

```csharp
public sealed class Signal<T>
{
    private readonly List<Action<T>> _handlers = new();

    public IDisposable Subscribe(Action<T> handler)
    {
        _handlers.Add(handler);
        return new Unsubscriber(() => _handlers.Remove(handler));
    }

    public void Emit(T value)
    {
        foreach (var handler in _handlers.ToArray())   // 複製：handler 裡可以退訂
            handler(value);
    }

    private sealed class Unsubscriber : IDisposable
    {
        private Action? _dispose;
        public Unsubscriber(Action dispose) => _dispose = dispose;
        public void Dispose()
        {
            _dispose?.Invoke();
            _dispose = null;                            // Dispose 可以重複呼叫
        }
    }
}
```

用法是 `using (signal.Subscribe(v => …)) { … }`，離開區塊就退訂。.NET 的 `IObservable<T>.Subscribe` 回傳 `IDisposable` 就是這個形狀。跟上面 C++ 的 `Subscription` 是同一個設計，差別在觸發的時機：C++ 的解構子離開作用域必定執行，C# 的 `Dispose` 要有人呼叫（`using` 只是幫你寫好 `try/finally`）。忘了呼叫，不會當掉，只會漏。

這個簡化版不是執行緒安全的。真的要跨執行緒用，清單的讀寫要加鎖或換成不可變的集合。

### 三邊都要處理：通知途中清單被改

三段程式都在通知前複製了一份清單。原因一樣：回呼裡退訂或訂閱會改到正在走訪的容器。我的筆記裡看得到這件事是怎麼被學到的：第一課的 Observer（`pack/Course 1/BehavioralPatterns - ObserverPattern.py`）直接走訪 `self._observers`，第五課的 `pack/Course5/BehavioralPatterns - ObserverPattern2 - SmartUnregistry.py` 改成 `self._observers[:]`，旁邊的註解是「複製清單避免中途修改問題」。

不複製的後果三個語言不同：Python 不報錯，但走訪時從清單移除元素會讓下一個元素被跳過；C# 的 `List<T>` 會丟 `InvalidOperationException`；C++ 的 `vector` 迭代器失效，是未定義行為。同一個邏輯錯誤，一個安靜地做錯、一個大聲地報錯、一個不保證任何事。

## Singleton：它什麼時候出生、什麼時候死

**Python。** 筆記裡的版本（`pack/Course 1/CreationalPatterns - Singleton.py`）是覆寫 `__new__`：

```python
class Singleton:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
```

兩個要知道的地方。第一，如果這個類別有 `__init__`，每一次 `Singleton()` 都會再對同一個實例跑一次 `__init__`，在裡面寫 `self.items = []` 就會把先前的狀態清掉。第二，檢查與指定之間可以被另一個執行緒插進來，要保證只建一次得加鎖。

Python 其實有現成的單例：**模組**。模組在第一次 `import` 時執行一次，之後都從 `sys.modules` 拿同一個。把狀態放在模組層級、提供幾個函式，就是語言本身支援的 Singleton，不用任何技巧。

**C++。**

```cpp
class Config {
public:
    static Config& instance() {
        static Config cfg;       // C++11 起：第一次經過時建構，且保證執行緒安全
        return cfg;
    }
    Config(const Config&) = delete;
    Config& operator=(const Config&) = delete;
    int port = 8080;
private:
    Config() = default;
};
```

出生的問題 C++11 解決了。死亡的問題還在：函式內的靜態物件在 `main` 結束後、照建構的相反順序銷毀。如果另一個靜態物件的解構子在 `Config` 已經被銷毀之後呼叫 `Config::instance()`，拿到的是一個已經解構的物件的參考。這就是 C++ 才有的問題：Singleton 的壽命是有終點的，而且終點的順序不完全由你控制。

**C#。**

```csharp
public sealed class Config
{
    private static readonly Lazy<Config> _instance = new(() => new Config());
    public static Config Instance => _instance.Value;   // Lazy<T> 預設執行緒安全
    public int Port { get; } = 8080;
    private Config() { }
}
```

它不會被回收：靜態欄位是 GC 的根。這帶來一個常被忽略的後果，**Singleton 參考到的所有東西也都不會被回收**。一個單例的快取、一個單例上的事件，就是上一節那種洩漏的最佳起點。

三個語言共通的問題不在生命週期，而在它是全域狀態。那是第五篇的題目。

## Command：抓著的參照

Command 把「一個請求」變成一個可以存起來、晚點執行的物件。「存起來」就是生命週期問題：它執行的時候，當初抓著的東西還在嗎？還該在嗎？

**GC 語言：命令讓東西死不了。** 我筆記裡的復原堆疊（`pack/Course 6/Command + Memento(Undo) Stack/notion.py`）是這樣的：

```python
class Invoker:
    def __init__(self):
        self._stack=[]

    def run(self, cmd:Command):
        cmd.execute()
        self._stack.append(cmd)

    def undo(self):
        self._stack.pop().undo()
```

以展示 Command 加上復原來說，它完整而且正確。放進真的編輯器，要多回答一個問題：`_stack` 只增不減。每個命令抓著它的目標與復原需要的資料，所以復原歷史有多長，那些物件就活多久。實務上的復原堆疊都有上限，就是這個原因。

**C++：命令抓著的東西先死了。**

```cpp
std::function<void()> make_greeter_bad(const std::string& name) {
    return [&name] { std::cout << "hi " << name << "\n"; };   // 危險：捕捉了參數的參考
}

std::function<void()> make_greeter(std::string name) {
    return [name = std::move(name)] { std::cout << "hi " << name << "\n"; };  // 命令擁有自己的資料
}
```

第一個版本編譯得過。呼叫 `make_greeter_bad(std::string("temp"))` 之後，那個暫時字串在整個運算式結束時就銷毀了，回傳的命令抓著一個懸空的參考。規則很簡單：**會活得比當下作用域久的命令，用值捕捉，或捕捉 `shared_ptr`／`weak_ptr`。** `[&]` 只適合當場就執行完的 lambda。

**閉包抓的是變數，不是值。** 這在 C# 與 Python 都成立，也都咬過很多人：

```csharp
var commands = new List<Action>();
for (int i = 0; i < 3; i++)
    commands.Add(() => Console.Write(i));
foreach (var c in commands) c();          // 印出 333

commands.Clear();
for (int i = 0; i < 3; i++)
{
    int copy = i;
    commands.Add(() => Console.Write(copy));
}
foreach (var c in commands) c();          // 印出 012
```

`for` 迴圈的 `i` 是同一個變數，三個命令共用它，執行時它已經是 3。（`foreach` 的迴圈變數從 C# 5 起每一圈是新的，沒有這個問題。）Python 一樣：`[lambda: i for i in range(3)]` 三個都回傳 2，要寫成 `lambda i=i: i` 才會各自記住。

把請求做成物件的時候，要明確決定它存的是**當時的值**還是**之後的狀態**。兩種都有用途，出事的是沒有決定。

## Factory：回傳型別就是所有權的宣告

Factory 把「怎麼建」藏起來。它藏不住、也不該藏的是：**建出來的東西歸誰。**

**C++** 可以把答案寫在型別上：

```cpp
struct Shape {
    virtual ~Shape() = default;      // 透過基底指標刪除，解構子必須是 virtual
    virtual double area() const = 0;
};

std::unique_ptr<Shape> make_shape(const std::string& kind, double size) {
    if (kind == "circle") return std::make_unique<Circle>(size);
    if (kind == "square") return std::make_unique<Square>(size);
    return nullptr;
}
```

回傳 `unique_ptr` 的意思是「給你了，你負責」。呼叫者要共享，可以直接指定給 `shared_ptr`；反過來不行，所以工廠回傳 `unique_ptr` 是比較不綁死呼叫者的選擇。回傳裸指標 `Shape*` 則什麼都沒說：是要我 `delete`，還是它是工廠內部快取的、不准我刪？只能讀文件。另外，基底類別沒有虛擬解構子時，用 `unique_ptr<Shape>` 刪除一個 `Circle` 是未定義行為。

**C#** 的記憶體不用交接，但資源要。工廠回傳的東西如果實作了 `IDisposable`，慣例是呼叫者負責：

```csharp
public static class Exporters
{
    public static TextWriter Open(string path) => new StreamWriter(path);
}

using (var writer = Exporters.Open(path))
{
    writer.WriteLine("id,total");
}   // 這裡關檔
```

這只是慣例，型別系統不會強制，靠的是分析器的警告與 code review。如果工廠回傳的是共用的實例（從池子或快取拿的），呼叫者 `Dispose` 它反而是錯的。所以這種工廠的名字與文件要講清楚是 Create（新的、歸你）還是 Get（共用的、別動）。

**Python** 沒有型別層級的工具，表達所有權的方式是 context manager。筆記裡的物件池（`pack/Course 4/ObjectPoolPattern.py`）提供的是 `get_connection()` 與 `release_connection()` 一對方法，呼叫者要記得還，中間丟了例外就還不回去。把「借」與「還」綁成一個 `with`：

```python
import queue
from contextlib import contextmanager

class ConnectionPool:
    def __init__(self, size):
        self._pool = queue.Queue(maxsize=size)
        for i in range(size):
            self._pool.put(f"conn-{i}")

    @contextmanager
    def connection(self):
        conn = self._pool.get()
        try:
            yield conn
        finally:
            self._pool.put(conn)      # 例外也會還回去
```

這三段是同一個設計決定在三個語言裡的寫法：C++ 用型別，C# 用介面加慣例，Python 用協定加慣例。越往右，編譯器幫的越少，文件與審查要補的越多。

## 一張對照表

| 模式 | C++ 會咬你的 | C# 會咬你的 | Python 會咬你的 |
|:--|:--|:--|:--|
| Observer | 觀察者先死，通知到懸空指標 | 事件讓訂閱者死不了 | bound method 讓訂閱者死不了；弱參考的 lambda 立刻消失 |
| Singleton | 結束時的銷毀順序 | 它與它抓著的一切永不回收 | `__init__` 重跑；模組就是單例 |
| Command | 用參考捕捉的東西先死 | 閉包共用迴圈變數；歷史留住物件 | 閉包晚綁定；歷史留住物件 |
| Factory | 沒寫清楚誰刪；少了虛擬解構子 | 沒寫清楚誰 Dispose | 沒有 `with` 就靠呼叫者記得 |
| 物件池 | 歸還後還拿著指標 | 歸還後還拿著參考 | 同左；忘了還 |

最後一列值得多說一句：物件池是 GC 語言裡少數會出現「用到已經不屬於你的物件」的地方。物件沒死，但已經借給別人了。記憶體安全不等於生命週期正確。

## 所以在畫模式之前

類別圖上的每一條線，補問三件事：

1. 這條線是擁有，還是只是認識？（UML 其實有記號：實心菱形是擁有，一般的關聯只是認識。多數模式教學沒有畫。）
2. 兩端誰先消失？消失的時候另一端怎麼知道？
3. 這個語言裡，「忘了處理」的後果是當掉、洩漏，還是安靜地做錯？

答案會直接改變寫法，如同上面每一節。這也是為什麼把某個語言的模式實作逐行翻譯到另一個語言，常常得到一個形狀正確、行為有洞的東西。

[![畫模式之前，類別圖上每一條線補問三件事](assets/posts/col-dpp-3-lifetime/ink-own-or-know.zh.svg)](assets/posts/col-dpp-3-lifetime/ink-own-or-know.zh.svg)

## 驗證過什麼、沒驗證什麼

- 這一篇的 Python 片段在 CPython 3.13 跑過，註解裡的輸出是實際的輸出。
- C++ 片段用 g++ 13（`-std=c++17 -Wall -Wextra`）加上 AddressSanitizer 與 UndefinedBehaviorSanitizer 編譯並執行過，沒有警告與回報。`make_greeter_bad` 只確認編譯得過，我沒有去執行那個懸空的版本，未定義行為的實際表現不值得當證據。
- C# 片段用 .NET 8 SDK 在開啟 nullable、警告視為錯誤的設定下編譯並執行過。
- 全部是玩具尺寸、單一執行緒。沒有量過任何效能數字，所以這一篇沒有任何關於「哪個比較快」的主張。
- 「CPython 沒有循環時立刻釋放」是實作行為。我沒有在 PyPy 或其他實作上驗證這些片段。

## 資深工程師會問

**全部用 `shared_ptr` 不就沒有懸空問題了？**
換來三個問題。兩個物件互相持有 `shared_ptr` 就永遠不釋放，而且沒有回收器救你。所有權變得不明：誰都擁有，等於沒有人知道它什麼時候死，RAII 的確定性就丟了。還有計數本身是原子操作，在熱路徑上不是免費的。`shared_ptr` 該用在真的有多個擁有者的地方，其餘用 `unique_ptr` 加上不擁有的參考。

**GC 語言是不是就不用想所有權？**
記憶體的所有權不用想，其他的都要：誰負責 `Dispose`、誰負責退訂、一個物件被放進長命的集合之後算誰的。GC 把「釋放記憶體」自動化了，沒有把「這個物件的工作結束了」自動化。

**CPython 既然是參考計數、會立刻釋放，為什麼還要 `with`？**
三個理由。物件在循環裡時，釋放時間就不確定了。例外的 traceback 會抓著堆疊框架，連帶抓著區域變數，物件會活得比你預期的久。而且這是實作細節，換一個直譯器就不成立。`with` 表達的是意圖，參考計數只是剛好幫了忙。

**弱事件是不是該當成預設？**
不該。它把「忘了退訂」從洩漏變成安靜地失效，後者比較難發現。它適合的情況很具體：發布者遠比訂閱者長命，而且訂閱者沒有一個自然的時機可以退訂。有明確結束時機的（視窗關閉、請求結束、`with` 區塊離開），明確退訂比較好除錯。

**Rust 把這些都放進型別系統了，這一篇為什麼不談？**
因為這個系列選來對照的是這三個語言。但方向是一樣的：這一篇每一節最後都落到「把所有權寫在看得見的地方」，Rust 是把這件事交給編譯器強制執行。

## 下一篇

這一篇的修法裡，有一半用的不是類別：一個回呼、一個回傳退訂函式的 `Subscribe`、一個 `with`。[下一篇](post:col-dpp-4-drivers)把這件事當成主題：事件驅動、資料驅動、函式驅動三種組織程式的方式，以及什麼時候一個函式加一個字典就夠了。
