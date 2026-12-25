# 星際閃避 · STAR DODGER

駕駛太空船收集星星、發射雷射擊破隕石，在 60 秒內挑戰高分。每局有 3 格護盾，護盾耗盡就會結束。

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
- **按住空白鍵**：連續發射子彈。
- **按住滑鼠左鍵**：一邊移動、一邊連射。
- **射擊鈕**：按住連射，放開停止；手機可一手拖曳移動，另一手按住射擊鈕。鍵盤聚焦按鈕後，按 Enter 可單發。
- **P / Escape**：暫停或繼續。
- 收集一顆星星加 **100 分**，擊破一顆隕石加 **50 分**，存活每秒加 **8 分**。
- 子彈無限量，有固定射擊間隔；碰到隕石仍會失去護盾，暫停後須重新按住才能繼續射擊。

可在 `config.js` 調整 `bulletSpeed`（子彈速度）、`fireIntervalSeconds`（射擊間隔秒數）與 `rockPoints`（擊破分數）。

## 用這個遊戲練習 Git

遊戲的第一筆提交訊息為 `Add Star Dodger game`。以下指令都在專案根目錄執行。

先查看提交紀錄，再查看最新一筆提交包含哪些檔案：

```powershell
git log --oneline --decorate
git show --stat HEAD
```

`git log` 每行會顯示提交的短雜湊值與訊息；`HEAD -> main` 表示目前在 `main` 分支的這筆提交。若進入分頁畫面，按 `q` 離開。想查看完整提交內容，可執行 `git show HEAD`。

接著開啟 `star-dodger/config.js`，例如把 `durationSeconds` 從 `60` 改為 `45`，或調整 `starPoints`。儲存後查看差異，再只加入這個設定檔，建立下一筆紀錄：

```powershell
git diff -- star-dodger/config.js
git add star-dodger/config.js
git commit -m "Tune game settings"
git log --oneline
```

GitHub CLI 登入與 Git 提交者資料是分開設定的。本機就能完成這些練習，無需先推送到 GitHub。`git status --short -- star-dodger` 可檢查遊戲是否還有尚未提交的變更。

## 與 GitHub 同步

公開儲存庫：[BenYeh-TW/star-dodger](https://github.com/BenYeh-TW/star-dodger)。以下指令都在本機專案根目錄 `Vibe Codeing` 執行。

開始修改前，先查看狀態：

```powershell
git status
git status --short -- star-dodger
```

第二行沒有輸出，表示遊戲沒有尚未提交的變更，可以先下載遠端更新：

```powershell
git pull --ff-only
```

專案中其他既有、未追蹤的檔案不影響這個遊戲的同步。若遊戲有未提交的變更，先完成並提交手邊修改；若 `pull` 因本機變更或分支分歧而停止，請先閱讀提示或尋求協助，再繼續操作。

修改並儲存遊戲檔案後，重新整理瀏覽器測試，再查看差異、建立提交並上傳：

```powershell
git diff -- star-dodger
git add -- star-dodger
git commit -m "Update Star Dodger game"
git push
```

`git add -- star-dodger` 只加入遊戲資料夾的變更。`pull` 是把 GitHub 上的提交下載到本機，`push` 是把本機提交上傳到 GitHub。

完成後可用下列指令確認分支狀態與最近五筆紀錄：

```powershell
git status --short --branch
git log --oneline --decorate -5
```

GitHub 儲存庫用來保存程式碼，建立儲存庫不會直接讓遊戲上線；目前仍依上方的本機伺服器方式遊玩。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 遊戲頁面與操作介面 |
| `styles.css` | 顏色、版面與響應式樣式 |
| `config.js` | 遊戲時間、星星分數等可調設定 |
| `game.js` | 太空船移動、子彈、隕石、星星與碰撞判定 |
| `app.js` | 按鈕、分數顯示與遊戲狀態整合 |
| `tests/game.test.mjs` | 射擊、碰撞與暫停等功能的回歸測試 |

## 執行測試

電腦已安裝 Node.js 22 以上版本時，在專案根目錄執行：

```powershell
node --test star-dodger/tests/game.test.mjs
```

遊玩本身不需要 Node.js；這個指令只用於驗證遊戲邏輯。
