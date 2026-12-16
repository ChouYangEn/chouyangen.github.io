agent 框架免費送你一個迴圈：呼叫模型、執行它要的工具、把結果餵回去、重複。自己手寫這個迴圈，程式碼很少。它教會的不是怎麼寫，而是框架默默替你做了多少決定。

它放在這個系列裡，是因為[閘門比 agent 數量重要](post:gates-over-agent-count)講的那些檢查，收到的回覆都是從這個迴圈的某一個出口出來的；知道迴圈為什麼停、停在哪裡，才知道閘門該檢查什麼。下面唯一的程式碼只是示意。

## 一開始以為只是管線

迴圈本身就是經典的 ReAct 形狀（[Yao et al., 2022](https://arxiv.org/abs/2210.03629)）：模型想、做一個動作、看結果、再來一次。我以為手寫版大多是管線，框架大多只是讓人不用寫那些管線。

## 每一行都是一條政策

管線真的很短。去掉細節大概長這樣：

```python
for step in range(MAX_STEPS):
    reply = model(messages)
    if reply.is_final:
        return reply
    result = run_tool(reply.tool_call)   # 可能失敗
    messages.append(observation(result))
return give_up(messages)
```

這段示意的每一行都藏著一條政策。什麼時候算做完？工具失敗怎麼辦？回覆一定要長什麼樣子？模型回答前該想多久？框架用預設值回答了全部這些問題。自己寫迴圈，就是要刻意回答它們。

## 框架替你做的四個決定

[![agent 迴圈很短，藏在裡面的是四個決定](assets/posts/own-agent-loop/ink-loop-decisions.zh.svg)](assets/posts/own-agent-loop/ink-loop-decisions.zh.svg)

### 什麼時候停

「模型說做完了」只是迴圈結束的一種方式。還有步數上限、成本或時間預算、連續幾步沒有進展、不該重試的錯誤。每一種都需要自己的出口，而且每個出口都要說明**為什麼**停，因為「20 步後放棄」和「完成」在讀結果的人眼裡絕對不能長得一樣。

### 錯誤怎麼處理

工具呼叫失敗時，可以讓迴圈停下，也可以把錯誤當成觀察結果還給模型，讓它換個做法。把錯誤餵回去常常正是 agent 有用的原因，但也帶來新的問題：錯誤訊息要給多少、允許重試幾次、哪些錯誤值得讓模型看到，哪些該直接在程式裡處理。

### 回覆一定要長什麼樣子

迴圈要靠解析模型的回覆才能往下走：哪個工具、什麼參數、是不是最後答案。OpenAI 的 Structured Outputs（[公告](https://openai.com/index/introducing-structured-outputs-in-the-api/)）在 strict 模式下保證輸出符合 JSON Schema，但只支援 JSON Schema 的子集，而且有例外，例如模型拒答，或輸出太長被截斷。這消掉了一整類解析失敗，卻不保證內容正確：回覆可以完全符合 schema，卻選錯工具、寫錯檔案。OpenAI 的 Ted Sanders 也提醒過（Simon Willison 的[文章](https://simonwillison.net/2024/Aug/6/openai-structured-outputs/)轉引），這種做法失敗比較少，但一失敗就比較慘：模型可能一直輸出格式合法的內容，直到撞上長度上限，又慢又花錢。所以 schema 檢查是第一道閘門，不是唯一一道。

### 讓模型想多久

推理模型把「思考時間」變成一個旋鈕。OpenAI 介紹 o1 的文章（[連結](https://openai.com/index/learning-to-reason-with-llms/)）提到，推論時花的算力（test-time compute）越多，表現越好。在迴圈裡，這個旋鈕是每一步都可以選的：決定下一個要叫哪個工具，很少需要跟規劃整個任務、判斷是否完成一樣多的力氣。框架通常是一個設定套到底。

## 框架藏了什麼，以及為什麼這沒關係

這些都不是反對用框架的理由。Anthropic〈Building effective agents〉（[連結](https://www.anthropic.com/research/building-effective-agents)）建議先直接呼叫模型 API、用簡單的模式，真的有幫助時才加框架，而且要懂它底下在做什麼。這也是這篇的結論：知道框架對這四個問題選了什麼預設值，用框架就沒問題；不知道的時候才危險。

## 以後會怎麼做

- 每個迴圈都要有明確的結束原因，不只是步數上限，並回報是哪一個觸發的。
- 每個工具分別決定：哪些錯誤還給模型，哪些在程式裡處理。
- schema 驗證當成回覆的第一道檢查，另外保留「內容合不合理」的檢查。
- 多花的推理力氣用在規劃和最後的檢查，不是每一步都用。
- 用框架時，先查清楚它對這四個問題的預設值，再決定要不要相信它。

下一步：迴圈交出回覆之後，派給它的工作說明要怎麼寫、它該看到哪些東西，在[Context engineering 的五個要點](post:curated-context-engineering)。
