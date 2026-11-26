# free-ai MCP

讓 **Claude 桌面版** 可以把翻譯、摘要、改寫這類粗活丟給免費 AI（Gemini、Groq、智譜 GLM、OpenRouter、Cerebras），省下 Claude 的用量。

裝好之後，Claude 會多出幾個工具，例如 `ask_gemini`、`ask_groq`。你可以直接說「用 Gemini 翻譯這段」，也可以讓 Claude 自己判斷要交給誰。

## 需求

- Windows 10 / 11
- [Claude 桌面版](https://claude.ai/download)，安裝後至少開過一次
- [Node.js](https://nodejs.org/zh-tw/download) 18 以上。沒有的話安裝程式會幫你開下載頁

## 安裝

1. 在本頁按綠色 **Code** →「**Download ZIP**」，下載後解壓縮。
2. 雙擊 **`install.bat`**。
3. 安裝程式會自動：
   - 把 `server.js` 複製到 `C:\Users\你的帳號\free-ai-mcp\`
   - 在瀏覽器開啟各家 API key 申請頁
   - 用記事本開啟 `keys.txt` 填寫表
4. 在每個網站登入（用 Google 帳號最快），建立 API key，複製後貼到記事本對應的等號右邊，按 **Ctrl+S** 存檔。
   - 至少填一個；不想用的留空。
   - key 通常**只會顯示一次**，建立後馬上複製。
5. 回到安裝視窗按 **Enter**。程式會把 key 寫進 Claude 設定檔，並刪除 `keys.txt`。
6. 在右下角系統匣的 Claude 圖示上按右鍵 →「**結束**」，再重新開啟 Claude。

要新增或更換 key，再執行一次 `install.bat` 就好。留空的欄位會沿用之前填過的 key。

## 各家比較

| 工具 | 適合 | 免費額度（2026-11） | 備註 |
|---|---|---|---|
| `ask_gemini` | 翻譯、長文摘要 | 有每日上限，依模型不同 | 免費版的資料**可能被 Google 拿去訓練** |
| `ask_groq` | 短問答、分類 | 依模型，每日約數百到上千次 | 速度最快 |
| `ask_glm` | 中文寫作、潤稿 | Flash 模型免費 | 忙線時自動改用備援模型 |
| `ask_openrouter` | 備援 | 每天約 50 次 | |
| `ask_cerebras` | 大量批次處理 | 每天約 100 萬 token | **要綁信用卡**才能開通 API |

只有填了 key 的工具才會出現在 Claude 裡。

## 確認有沒有裝好

重開 Claude 後，跟它說：「用 Groq 回我一句測試成功」。有回應就是裝好了。

如果沒出現工具：

- 確認 Claude 是從**系統匣「結束」**再打開，不是只關掉視窗。
- 確認 Node.js 有裝好：開命令提示字元，輸入 `node -v`。
- 設定檔的備份在同一個資料夾，叫做 `claude_desktop_config.json.bak`，出問題可以改回來。

## 注意事項

- **不要把公司機密、個資丟給免費 AI。** 部分免費方案會用你的資料來訓練模型。
- API key 只存在你電腦的 Claude 設定檔裡，不會上傳到其他地方。
- 免費額度和模型名稱各家常常調整，失效時請到該網站確認。

## 移除

1. 刪除 `C:\Users\你的帳號\free-ai-mcp\` 資料夾。
2. 打開 Claude 設定檔，刪掉 `"free-ai": { ... }` 這一段。也可以在 Claude 裡按「設定 → 開發者 → 編輯設定」打開它。
3. 重開 Claude。
