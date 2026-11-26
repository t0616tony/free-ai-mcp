# 取得各家 API key

安裝程式會自動開啟下面這些網頁。每家都**至少需要登入一次**，用 Google 帳號最快。

> **key 通常只會顯示一次。** 建立後立刻複製，貼進記事本的 `keys.txt`。如果不小心關掉了，就刪掉那把再建一把新的。

---

## 1. Gemini（Google AI Studio）

網址：https://aistudio.google.com/apikey

1. 用 Google 帳號登入。
2. 按右上角「**Create API key**」。
3. 在「Choose an imported project」選單選「**Create project**」，取一個名字（例如 `claude-free-ai`）再建立。
   - 建議**另外開一個新專案**。Gemini 的免費額度是按專案計算的，如果你有其他程式在用 Gemini，用不同專案可以避免互相搶額度。
4. Key 名稱可以隨便取，按「**Create key**」。
5. 跳出「API key details」視窗後，按「**Copy key**」。
6. 貼到 `keys.txt` 的 `GEMINI_API_KEY=` 後面。

---

## 2. Groq

網址：https://console.groq.com/keys

1. 登入（可以用 Google）。
2. 按「**Create API Key**」。
3. Display Name 隨便取，Expiration 選「No expiration」。
4. 下方會出現 Cloudflare 的「**確認您是真人**」勾選框，自己勾一下。
5. 按下建立按鈕，畫面會顯示 key（`gsk_` 開頭），**馬上複製**。
6. 貼到 `GROQ_API_KEY=` 後面。

---

## 3. 智譜 GLM（Z.ai）

網址：https://z.ai/manage-apikey/apikey-list

1. 登入（可以用 Google）。
2. 按「**Add API Key**」。
3. 名稱隨便取，按「**Create**」。
4. 跳出「Save Your API Key」視窗後按「**Copy**」。這把**只會顯示一次**。
5. 貼到 `ZAI_API_KEY=` 後面。

---

## 4. OpenRouter

網址：https://openrouter.ai/settings/keys

1. 登入或註冊（可以用 Google）。
   - 如果出現「Verifying your request」並顯示失敗，按「**Try again**」。這是防機器人驗證。
2. 第一次使用會出現歡迎畫面，選「**Individual**」→「**Next**」。
3. 完成註冊流程後，通常會**自動產生一把 key** 並顯示出來，按「**Copy API key to clipboard**」。
   - 如果沒有自動產生，就按「**New key**」自己建一把。
4. 貼到 `OPENROUTER_API_KEY=` 後面。

> OpenRouter 的免費模型每天大約 50 次。帳號累計儲值 US$10 以上後會提高到每天約 1,000 次，但這不是必要的。

---

## 5. Cerebras（選填）

網址：https://cloud.cerebras.ai

安裝程式**不會**自動開這個網站，因為 Cerebras 要先**綁信用卡**才會開通 API。即使只用免費額度也一樣。

如果你願意綁卡：

1. 登入後填寫基本資料（姓名等）。
2. 頁面會顯示「API access isn't active yet」，按「**Add payment method**」綁卡。
3. 開通後按「**Copy API Key**」（`csk-` 開頭）。
4. 貼到 `CEREBRAS_API_KEY=` 後面。

不綁卡的話，這欄留空就好，其他工具照樣能用。

---

## 填好的 keys.txt 長這樣

```
GEMINI_API_KEY=AQ.Ab8RN...（你的 key）
GROQ_API_KEY=gsk_...（你的 key）
ZAI_API_KEY=7c07...（你的 key）
OPENROUTER_API_KEY=sk-or-v1-...（你的 key）
CEREBRAS_API_KEY=
```

- 等號左邊不要改。
- 不要加引號或空格。
- 存檔（Ctrl+S）之後，回到安裝程式按 Enter。
