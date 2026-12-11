這篇接著[最好的實作不是最完美的](post:tradeoff-not-perfection)。那篇在講「要不要用某個 pattern」；這篇想講另一個我做反了很久的決定：一件事該先往下做穿，還是先往旁邊鋪平。也就是垂直切片和水平切片，誰先誰後。

## 兩種切法

**水平切片(horizontal slice)**： 是一層一層蓋。先把架構畫好，資料存取層、商業邏輯層、介面層各自設計完整、彼此解耦，再把功能一個一個放進去。

**垂直切片(vertical slice)**： 是一個功能一刀切到底。從畫面、API、邏輯到資料庫，只做這個功能需要的那一條路，做完就能用。

## 我原本以為

很長一段時間，我的習慣是水平切片。拿到需求先排架構、先建抽象層、先解耦，從設計模式的角度把每一層的責任想清楚，最後才開始實作。我真心相信這是最好的工程做法。

業界很多人、還有大部分初學者，做的是垂直切片，直接把功能從頭寫到尾，不太管之後好不好維護、別的程式能不能共用。老實說，那時候我覺得這是菜鳥的做法，也覺得這是「技術債」與「代碼臭味」的來源，所以絕對要避免。

## 後來發現

問題不在`水平切片`與`垂直切片`作法本身，而是在於他們何時被正確的使用。

還沒做出任何一個功能時，我設計的抽象層其實是用猜的：猜哪些東西會共用、猜之後會怎麼變。猜中的不多，猜錯的那幾層卻要一直扛著。而且整套架構蓋完之前，沒有任何東西能拿去給人用、拿去驗證。而反觀常聽到的「MVP 階段」，往往在新任務進來時，可以很快驗證一個想法或者一次的更動是否成功，無疑也增加了不少實務上的好處，卻也就是之前所看不上的水平切片作法。

因此在這接經驗中漸漸的掌握了一個尺度，在一開始處理一個開發任務的時候，應採取在現有的架構上（或從零開始）先快速做出垂直切片，快速上線，先得到一個能驗證的東西。等同樣的事重複了兩三次，穩定的模式或壞味道（code smell）出現了，才考慮重構，做第一輪水平切片的抽象。
這跟上一篇說的「重複到第三次再抽象」是同一個想法，只是從一個 pattern 放大到整個架構的節奏。

## 一個簡化的例子

假設後台要加「匯出訂單 CSV」。垂直切片的做法是一個 handler 從頭寫到尾：

```python
def export_orders(request):
    start, end = request.args["start"], request.args["end"]
    rows = db.query(
        "SELECT id, customer, total, paid_at FROM orders "
        "WHERE paid_at BETWEEN ? AND ?", start, end)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["訂單編號", "客戶", "金額", "付款時間"])
    writer.writerows(rows)
    return Response(buf.getvalue(), headers={
        "Content-Type": "text/csv",
        "Content-Disposition": "attachment; filename=orders.csv",
    })
```

過幾週要匯出會員，再過幾週是庫存。三個 handler 放在一起，會看到它們幾乎一樣：都在讀日期區間、都在把資料列寫成 CSV、都在設下載用的 header；不一樣的只有查什麼、輸出哪些欄位。這時候才是抽的時機：

```python
def csv_export(request, filename, header, query):
    start, end = request.args["start"], request.args["end"]
    if start > end:
        raise BadRequest("start must not be after end")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    writer.writerows(db.query(query, start, end))
    return Response(buf.getvalue(), headers={
        "Content-Type": "text/csv",
        "Content-Disposition": f"attachment; filename={filename}",
    })


def export_orders(request):
    return csv_export(
        request, "orders.csv",
        ["訂單編號", "客戶", "金額", "付款時間"],
        "SELECT id, customer, total, paid_at FROM orders "
        "WHERE paid_at BETWEEN ? AND ?")
```

抽的過程也是整理。假如訂單那支當初多做了金額的格式化，那是它自己的事，不該進共用的那一層；會員那支有檢查日期區間、另外兩支忘了，抽出來之後大家都有。之後第四個匯出，只要寫查詢和欄位，就是一個很薄的垂直切片。

反過來，如果第一天就先設計一個「通用匯出框架」，我大概會先猜它要支援 Excel、要能排程、要有權限設定。三個真的匯出做完之前，我不會知道真正重複的其實只有日期區間、CSV 和下載 header。

## 像蓋房子

我後來習慣用蓋房子來想這件事。

先在地面上蓋。立起承重的柱子，讓實作快速站起來。每根柱子就是一個垂直切片，長短不一很正常。

要蓋一樓的時候，抽象層定的是一樓的水平：多的削掉，少的補上。這就是對第一階段那些垂直切片的重構。柱子要一樣高，樓板才放得平。

一樓蓋好之後（垂直和水平都做過一輪），下一批 MVP 就站在更新過的結構上，又是快速的垂直切片。等它們也重複了兩三次，再蓋下一層。

[![先垂直、再水平的循環：先在地面立起長短不一的垂直切片；重複兩三次後重構出一樓樓板，多的削掉、少的補上；再在樓板上疊下一批垂直切片，累積後蓋下一層](assets/posts/vertical-then-horizontal/ink-cycle.zh.svg)](assets/posts/vertical-then-horizontal/ink-cycle.zh.svg)

## 該垂直，還是該水平？

因此對於現在的我來說，單純定義一個最佳工作流應該用**的垂直切片mvp**或者**的水平切片架構**，都屬於兩種過於片面的極端。
也讓我深信資深工程師的差別在於懂得取捨，讓垂直和水平彼此讓步。什麼時候做哪一個，是一個重複的循環；每到一個決策點，就判斷現在該往下做穿，還是該停下來整平。也根據更多的條件進行好的 trade-off 也許才是相對更加成熟的一種工程實務。

這個判斷也自然包括：哪些情況可以先留一點技術債，甚至刻意留下醜code，交給之後處理。以上面的例子來說，第二支匯出寫好時已經看得到重複，但只有兩個樣本，我寧可讓它先重複，把整理留到第三支。技術債這件事我目前只碰到這一層，還沒有更深的體會，這裡就不多說。

## 我現在怎麼做

- 新功能、新任務進來，先在現有結構上做一個「垂直切片」，目標是**盡快有一個能驗證的東西**。
- 做的時候留意重複和壞味道，但先記著，不急著抽。
- 同樣的事出現第二、三次，模式穩定了，才重構出一層「水平抽象」：**多的削掉，少的補上**。
- 重構完，下一批功能站在新的那一層上，再回到垂直切片。

## 結語

 - 你呢，現在的你是喜歡「水平切片」還是「垂直切片」？
 - 對於下一次的時誤開發你打算使用那一種思維來面對呢？
