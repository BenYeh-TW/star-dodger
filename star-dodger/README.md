# 星際閃避 · STAR DODGER

駕駛太空船收集星星、閃避隕石，在 60 秒內挑戰高分。每局有 3 格護盾，護盾耗盡就會結束。

使用原生 HTML、CSS 與 JavaScript 製作，不需安裝套件。

## 啟動遊戲

在專案根目錄 `Vibe Codeing` 開啟終端，執行：

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory star-dodger
```

用瀏覽器開啟 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。伺服器只提供遊戲資料夾內容。遊戲使用 JavaScript 模組，請透過這個網址遊玩，直接雙擊 HTML 檔可能無法載入。關閉伺服器可在終端按 `Ctrl + C`。

## 操作方式

- **方向鍵 / WASD**：移動太空船。
- **滑鼠 / 觸控**：在遊戲畫面中移動或拖曳。
- **P / Escape**：暫停或繼續。
- 收集星星加分，碰到隕石會失去護盾。

## 用這個遊戲練習 Git

遊戲的第一筆提交訊息為 `Add Star Dodger game`。以下指令都在專案根目錄執行。

先查看提交紀錄，再查看最新一筆提交包含哪些檔案：

```powershell
git log --oneline --decorate
git show --stat HEAD
```

`git log` 每行會顯示提交的短雜湊值與訊息；`HEAD -> main` 表示目前在 `main` 分支的這筆提交。若進入分頁畫面，按 `q` 離開。想查看完整提交內容，可執行 `git show HEAD`。

接著開啟 `star-dodger/config.js`，例如把 `durationSeconds` 從 `60` 改為 `45`，或調整 `starPoints`。儲存後查看差異，再只加入這個設定檔，建立第二筆紀錄：

```powershell
git diff -- star-dodger/config.js
git add star-dodger/config.js
git commit -m "Tune game settings"
git log --oneline
```

GitHub CLI 登入與 Git 提交者資料是分開設定的。本機就能完成這些練習，無需先推送到 GitHub。`git status --short -- star-dodger` 可檢查遊戲是否還有尚未提交的變更。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 遊戲頁面與操作介面 |
| `styles.css` | 顏色、版面與響應式樣式 |
| `config.js` | 遊戲時間、星星分數等可調設定 |
| `game.js` | 太空船移動、隕石、星星與碰撞判定 |
| `app.js` | 按鈕、分數顯示與遊戲狀態整合 |
