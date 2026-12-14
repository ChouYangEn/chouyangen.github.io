這篇是反思，不是教學。我想記下自己對「好架構」的看法是怎麼變的：從追求完美，到承認工程其實是取捨（trade-off）。寫給幾年前的自己，也寫給剛開始學設計模式的人。

## 我原本以為

當了幾年工程師、開始有能力自己規劃架構的那段時間，我很執著一件事：把程式寫「對」。每一層都要解耦，每個會變的地方都要留擴充點，看到 `if/else` 就想換成 Strategy，模組之間要通知彼此就想到 Observer 或 event bus。我花了不少時間練這些，[DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace) 就是那時候一個一個 pattern 記下來的筆記。

那時我心裡的標準是：用到的 pattern 越正確、越完整，架構就越好。如果有人看不懂，那是他還沒學到。

## 實際上

這個標準後來一條一條站不住。

第一，完美很貴。為了還沒出現的需求先留的擴充點，多數到最後都沒用上，但每一個都要有人寫、有人測、有人讀懂。時間花在這裡，就沒有花在真正要交的東西上。

第二，別人接不了。這點我花最久才承認。我寫了一套自己覺得很漂亮的東西，同事要改一個小行為，卻得先搞懂三層抽象才敢動手。最後不是他們來問我，就是繞過我的設計另外寫一份。**一份只有作者改得動的程式，不管設計多漂亮，對團隊來說都是負債。**

第三，我解錯了問題。我在意的是「這樣寫對不對」，但真正的問題是「這件事要在什麼時間內、用多少成本、由這群人做出來，而且之後還維護得下去」。對不對只是其中一個條件。

## 一個 function、一個 dictionary

最讓我改觀的是很小的例子。需求是：某件事發生時，要通知幾個地方做事。我以前會直接寫一個 event bus：

```python
class EventBus:
    def __init__(self):
        self._subscribers = {}

    def subscribe(self, event_type, handler):
        self._subscribers.setdefault(event_type, []).append(handler)

    def unsubscribe(self, event_type, handler):
        self._subscribers[event_type].remove(handler)

    def publish(self, event):
        for handler in self._subscribers.get(type(event), []):
            handler(event)


class OrderPaid:
    def __init__(self, order_id):
        self.order_id = order_id


bus = EventBus()
bus.subscribe(OrderPaid, send_receipt)
bus.subscribe(OrderPaid, update_stock)
bus.publish(OrderPaid(order_id=42))
```

這沒有寫錯。但如果整個系統只有三四種事件，處理的人在程式啟動時就固定了，那下面這樣就夠：

```python
HANDLERS = {
    "order_paid": [send_receipt, update_stock],
    "order_cancelled": [refund, restore_stock],
}

def dispatch(event, **data):
    for handler in HANDLERS.get(event, []):
        handler(**data)

dispatch("order_paid", order_id=42)
```

一個 dictionary、一個 function。誰會被通知，打開檔案一眼看完；新人要加一個處理，在清單裡加一行。它做的事跟 event bus 是同一件：發出事件的人不必知道誰在聽。

少掉的東西也要說清楚：不能在執行中訂閱或取消、事件沒有型別、沒有順序或錯誤隔離的保證。重點是，**這些是不是你現在需要的？**需要，就寫 event bus，那是對的選擇；不需要，class 版本多出來的每一行都是團隊要多讀、多維護的成本。而且等到真的需要，把 dictionary 換成 class 只要一個下午，因為呼叫的地方只認得 `dispatch`。

我以前把 pattern 當成答案。現在我把它當成一個有名字的取捨：它用一些複雜度，換某一種彈性。先問那個彈性值不值得，再決定要不要付。

[![呼叫端只認得 dispatch：底下今天是字典，明天可以是 event bus](assets/posts/tradeoff-not-perfection/ink-dispatch-seam.zh.svg)](assets/posts/tradeoff-not-perfection/ink-dispatch-seam.zh.svg)

## 取捨的四個面

我現在做設計決定時，會同時看四件事：

- **技術。**這個做法解決問題了嗎？已知的風險在哪裡？
- **時間。**什麼時候要交？晚交的代價是什麼？
- **成本。**不只是寫的成本，還有之後每一次讀、改、除錯的成本。
- **團隊能力。**現在這群人接得住嗎？接不住的話，是花時間帶大家學，還是換一個簡單一點的做法？

最後一項是我以前完全沒算進去的。同一個設計，放在熟悉它的團隊是資產，放在還沒準備好的團隊是障礙。如果團隊吸收不了，我會選一個比較簡單、大家跟得上的 pattern，把原本的版本留在筆記裡，等團隊和需求都到了再拿出來。這不是降低標準，是把「團隊能不能維護」算進標準裡。

這四項很少能同時滿分，所以才叫取捨。**最好的實作不是最完美的那一個，是當下這個團隊最需要、取捨重點放對的那一個。**

## 給剛起步的工程師

設計模式還是要學。不認得它們，你連自己放棄了什麼都不知道；而且「簡單」和「隨便」是兩回事，簡單的寫法也要有清楚的邊界。我想提醒的只是：學會之後，伸手去拿之前先問幾個問題。

1. 我現在要解的問題，一句話說得出來嗎？說不出來，先不要選 pattern。
2. 這個變化已經發生了，還是我猜它會發生？已經重複到第三次再抽象，通常不嫌晚。
3. 最簡單、做得到的寫法是什麼？一個 function、一個 dictionary、一個 `if` 夠不夠？
4. 用了這個 pattern，我得到哪一種彈性？付出什麼？多幾個檔案、多幾層間接、除錯時多跳幾次。
5. 明天換隊友來改，他要先懂多少東西才敢動手？
6. 如果我猜錯了，之後換掉要花多少力氣？容易換的決定，不用現在就做到最好。

如果答完之後 pattern 還是合理，就放心用，而且用完整。這些問題不是要你不用，是要你知道自己為什麼用。

## 我現在怎麼做

- 先寫最簡單、能說清楚的版本，把邊界留好（像上面的 `dispatch`），之後換實作不必動到呼叫的地方。
- 需求真的重複出現、痛點看得見了，再往上加結構。
- 設計時把「誰要接手」當成需求的一部分，而不是事後的文件問題。
- 做了取捨就寫下來：選了什麼、放棄什麼、什麼情況下該重新考慮。

我還是喜歡漂亮的架構，也還是會在筆記裡把一個 pattern 寫到完整。只是我不再用「夠不夠完美」評價自己的設計，改問：問題解決了嗎？團隊接得住嗎？這次的取捨，重點放對了嗎？
