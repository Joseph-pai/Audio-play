# PulseDeck — 現代化本地音頻播放器 (PWA)

支援桌面電腦、平板與手機瀏覽器的高可讀性本地音頻播放器 Web App，具備虛擬歌單文件夾、單曲獨立音量、歌單平均音量平衡（含防爆音限幅）、即時動態音量表、JSON 備份還原與 PWA 離線安裝功能。

## 核心功能
1. **選擇本地資料夾**：桌面端優先使用 `showDirectoryPicker` 遞迴掃描（支援 MP3、WAV、OGG、FLAC、M4A、AAC 等），並自動相容 `<input webkitdirectory>` 行動端/Safari 備案。
2. **歌單文件夾管理**：建立、重新命名、刪除、支援巢狀子歌單結構，切換檢視不同歌單或全部曲庫。
3. **跨歌單歸類**：支援單首與批次選取曲目，一首歌可同時歸屬多個歌單文件夾。
4. **編輯修改歌名**：僅更新 App 內顯示標題與搜尋索引（不改動硬碟實體檔名），支援一鍵還原為原始檔名。
5. **歌單平均音量平衡**：內建背景響度分析（dBFS），支援「套用平均音量平衡」與「歌單平均音量偏移（-12 ~ +12 dB）」，並透過 `DynamicsCompressorNode` 避免爆音。
6. **動態音量顯示與單曲音量**：透過 `AnalyserNode` 即時繪製頻譜與 dBFS 動態音量表；每首歌皆可獨立調整音量（0%–200%）、靜音或重設。
7. **一鍵備份還原 (JSON) & PWA**：可匯出/匯入歌單與音量設定 JSON，並可安裝為桌面或手機 PWA 離線使用。

## 本地測試步驟
```bash
npm install
npm run dev
```
在瀏覽器開啟終端機顯示的 `http://localhost:5173` 即可測試。

## 建置與手動部署至 Netlify
1. 執行建置指令確認無誤：
   ```bash
   npm run build
   ```
   建置完成後會產出 `dist/` 目錄，且專案根目錄已包含 `netlify.toml`（已設定 SPA 路由 `/* -> /index.html 200` 與 PWA header）。
2. **手動部署方式 A（連結 GitHub 自動/手動觸發）**：
   - 登入 [Netlify](https://app.netlify.com/) → **Add new site** → **Import an existing project** → 選擇 GitHub 倉庫 `Joseph-pai/Audio-play`。
   - Build command：`npm run build`
   - Publish directory：`dist`
   - 點擊 **Deploy site**。
3. **手動部署方式 B（拖曳 `dist` 資料夾）**：
   - 在本機執行 `npm run build` 後，直接將 `dist/` 資料夾拖曳至 Netlify Sites 頁面即可完成部署。
