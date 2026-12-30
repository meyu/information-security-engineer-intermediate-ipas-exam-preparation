# iPAS 資安中級每日備考（GitHub Pages 版）

網站：https://meyu.github.io/information-security-engineer-intermediate-ipas-exam-preparation/
（儲存庫：`meyu/information-security-engineer-intermediate-ipas-exam-preparation`）

iPAS 資訊安全工程師中級（116 年度第一次，2027-04-24）每日備考網站：
資訊安全規劃實務（早場）與資訊安全防護實務（晚場）課程講解，
每課附五題模擬題與五題官方考古題（官方題目用完後改以額外模擬題或錯題回收標示）。

## 進度如何保存

- **不用帳號、進度不上傳**：閱讀狀態、閱讀位置、每題作答與得分，
  只保存在你這台裝置瀏覽器的 localStorage（key 以 `ipas-exam-prep.` 開頭，
  與同網域其他專案隔開）。
- **跨裝置**：到網站的「進度搬運」頁產生進度碼（`IPAS1-` 開頭，含校驗碼）
  或 QR Code，在另一台裝置貼上／掃描匯入。匯入時逐課、逐題依更新時間合併，
  兩邊較新的紀錄都會保留，不會整包覆蓋。另可下載 JSON 備份檔搬運。
- QR Code 在你的裝置本機產生（打包的開源函式庫，見 `vendor/qrcode.js`
  檔頭授權標示），進度碼不會送到任何外部服務。
- 清除瀏覽器網站資料、換瀏覽器或換裝置，進度不會自動跟著走；
  重要進度請先匯出進度碼或 JSON 備份。
- 共用同一台電腦、同一個瀏覽器的人會共用同一份進度。

## 內容公開提醒

這是公開網站：課程講解、題目、正確答案與解析都在公開儲存庫裡，
任何人都能查看與複製。個人的答題紀錄不在儲存庫裡，只留在各自裝置。

## 每日新增課程

課程資料與程式分離：每日新課只需在 `data/lessons.json` 的 `lessons`
陣列新增（或更新）一筆，不需修改程式。格式如下：

```json
{
  "id": "2026-12-31-am",
  "date": "2026-12-31",
  "slot": "am",
  "subject": "planning",
  "code": "P9",
  "topic": "課程主題",
  "syllabusRef": "對應評鑑主題",
  "lectureMd": "講解 Markdown 全文",
  "questions": [
    {
      "id": "q1",
      "kind": "mock",
      "stem": "題幹",
      "options": ["選項 A", "選項 B", "選項 C", "選項 D"],
      "figureText": "附圖內容（顯示於全部選項下方，沒有就空字串）",
      "answer": "B",
      "explanation": "解析",
      "source": "出處（考古題標年度梯次、科目、題號）"
    }
  ]
}
```

注意：

- 課程 `id`（日期＋早晚場）與題目序號是進度對應的穩定鍵，
  已發布的課程不要改 id、不要調換題目順序，否則使用者本機進度會對錯題。
- 新增課程不會影響既有進度：新課在使用者裝置上會以「未讀、未作答」出現。
- 更新既有課程內容（例如修正講解）可以直接改該筆資料，進度保留。

## 檔案結構

- `index.html`、`styles.css`、`app.js`：網站程式（手機優先）。
- `progress.js`：本機進度保存、進度碼編解碼與合併邏輯（無網路請求）。
- `vendor/qrcode.js`：QR Code Generator for JavaScript
  （Copyright (c) 2009 Kazuhiko Arase，MIT License，授權標示保留於檔頭）。
- `data/lessons.json`：全部課程與題目資料。
- `.nojekyll`：讓 GitHub Pages 直接發布靜態檔案。

## 本機預覽

```bash
python3 -m http.server 8000
# 開啟 http://localhost:8000
```
