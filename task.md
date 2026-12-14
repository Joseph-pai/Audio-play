# 本地音頻播放器 Web App 開發任務清單 (Tasks)

## 技術架構摘要
- **前端框架**：React + TypeScript + Vite
- **PWA 支援**：`vite-plugin-pwa`（Web App Manifest、Service Worker 離線快取、可安裝至桌面/手機主畫面、自訂 App 圖示）
- **音訊引擎**：Web Audio API（`AudioContext` + `MediaElementAudioSourceNode` + 雙層 `GainNode` + `DynamicsCompressorNode` + `AnalyserNode`）
- **本地檔案與持久化**：File System Access API (`showDirectoryPicker`) + `<input webkitdirectory>` 降級備案 + `IndexedDB`
- **部署與版控**：`netlify.toml` SPA 路由設定 + 推送至 GitHub 供手動部署至 Netlify

---

## 開發任務

### Phase 1：專案初始化與 PWA 基礎建設
- [x] **Task 1.1**：初始化 Vite + React + TypeScript 專案（`package.json`、`tsconfig.json`、`vite.config.ts`、`index.html`）
- [x] **Task 1.2**：設定 PWA 功能（安裝 `vite-plugin-pwa`、製作 SVG/PNG App 圖示、設定 `manifest` 與 Service Worker 離線快取）
- [x] **Task 1.3**：建立 `netlify.toml`（SPA redirect `/* -> /index.html 200` 與建置設定）
- [x] **Task 1.4**：設計高可讀性、放大字體、高對比響應式 CSS 設計系統，並定義核心 TypeScript 資料型別（`Track`、`PlaylistFolder`、`AudioSettings`、`BackupData`）

### Phase 2：IndexedDB 持久化與本地檔案掃描模組
- [x] **Task 2.1**：實作 `IndexedDB` 儲存層（曲庫 metadata、虛擬歌單文件夾樹狀結構、單曲/歌單音量設定、響度快取、`DirectoryHandle`）
- [x] **Task 2.2**：實作本地資料夾掃描器（優先使用 `showDirectoryPicker` 遞迴掃描，搭配 `webkitdirectory` / 多檔選取備案，過濾 MP3/WAV/OGG/FLAC/M4A/AAC 等格式）
- [x] **Task 2.3**：實作重開網頁後的重新授權（`requestPermission`）與「相對路徑 / 檔名+大小」自動重新綁定機制

### Phase 3：Web Audio API 音訊引擎與響度分析
- [x] **Task 3.1**：實作 `AudioEngine`（Autoplay 安全喚醒、單曲 `GainNode`、歌單 `GainNode`、`DynamicsCompressorNode` 防爆音限幅、`AnalyserNode` 即時振幅/頻譜擷取）
- [x] **Task 3.2**：實作播放模式控制（循序播放、單曲循環、隨機播放、上一首/下一首、進度拖曳）
- [x] **Task 3.3**：實作非同步響度分析佇列（計算曲目 RMS / Peak 參考值）與「歌單平均音量平衡」計算邏輯

### Phase 4：核心功能 UI 與操作體驗
- [x] **Task 4.1**：實作歌單文件夾管理面板（建立、重新命名、刪除、巢狀/分組結構、切換檢視，以及歌單平均音量平衡開關與偏移滑桿）
- [x] **Task 4.2**：實作曲目清單與編輯介面（即時搜尋、線上修改歌名與一鍵還原、每首歌獨立音量滑桿/靜音/重設、批次選取與加入/移動/移除歌單）
- [x] **Task 4.3**：實作底部完整播放器控制列（播放/暫停、上下首、進度條、播放模式、即時動態音量表 VU/頻譜視覺化、單曲與歌單音量快捷控制）
- [x] **Task 4.4**：實作 JSON 一鍵匯出/匯入備份功能與重新授權提示橫幅

### Phase 5：建置驗證與 GitHub 推送
- [x] **Task 5.1**：執行 `npm run build` 驗證 TypeScript 編譯與 Vite + PWA 打包零錯誤
- [x] **Task 5.2**：初始化 Git 並推送至 GitHub，提供手動部署至 Netlify 說明

### Phase 6：跨裝置體驗優化與歌單進階操作
- [x] **Task 6.1**：優化響應式排版、安全區域 (`safe-area-inset`) 與手機橫屏翻轉緊湊佈局
- [x] **Task 6.2**：補齊 iPhone Safari「安裝到主畫面」按鈕與引導彈窗，並檢查完善 Android / Windows PWA manifest 與多檔選取備案
- [x] **Task 6.3**：自建歌單支援單曲一鍵移出、拖曳排序與上下移動按鈕排序，並同步更新播放順序與 `IndexedDB`

### Phase 7：iPhone 版面修復與資料夾直接匯入歌單
- [x] **Task 7.1**：修正 iPhone 直屏／橫屏版面佈局與底部播放器遮擋曲目問題（改為整頁自然捲動 + Sticky 播放器 + 橫屏單行緊湊排版）
- [x] **Task 7.2**：自建歌單曲目列表隱藏「歸類」按鈕，保持介面簡潔
- [x] **Task 7.3**：選擇本地資料夾後自動偵測資料夾名稱，提供一鍵直接匯入為同名歌單（支援後續修改名稱）

### Phase 8：跨歌單勾選依序播放與手機端細節修復
- [x] **Task 8.1**：支援跨歌單／全曲庫勾選曲目並保留勾選順序（顯示 `#1`, `#2` 序號），切換歌單不清除已勾選清單
- [x] **Task 8.2**：底部播放器顯示「已選 X 首 • 依序播放」，並嚴格按照用戶勾選順序播放及切換上下首
- [x] **Task 8.3**：修正手機版「歌單平均偏移」直排換行與單曲「100%」音量顯示截斷問題

### Phase 9：清除全部本地曲庫（保留歌單與本地檔案）
- [x] **Task 9.1**：新增「清除全部曲庫」按鈕與安全確認彈窗，將「全部本地曲庫」歸零而不影響本機實體檔案與已建立歌單內歌曲

### Phase 10：平板／桌面曲目資訊寬度修復與側邊欄收合切換
- [x] **Task 10.1**：擴大 `.track-row` 雙層響應式斷點至 `1280px` 並設定寬螢幕 `min-width: 220px`，徹底解決歌名與曲目資訊被右側控制按鈕擠壓遮擋問題
- [x] **Task 10.2**：全裝置新增左側「歌單文件夾」顯示／隱藏切換按鈕，保持桌面、平板、手機直屏／橫屏完整自適應

### Phase 11：歌單響度分析穩定性修復
- [x] **Task 11.1**：改為單一共享 `AudioContext` 進行整批響度解碼，修復 iOS/iPadOS Safari 連續建立 Context 限制問題
- [x] **Task 11.2**：分析寫回時合併最新 `Track` 狀態避免覆蓋並行修改，並補充解碼失敗數提示

### Phase 12：響度設定收合、重新分析與鎖屏/背景播放強化
- [x] **Task 12.1**：將響度分析與歌單平均音量設定收合為「響度與音量設定」切換按鈕，預設不佔用空間
- [x] **Task 12.2**：點擊「分析 / 重新分析響度」支援對當前檢視所有已授權曲目重新分析
- [x] **Task 12.3**：整合 `Media Session API` 鎖屏控制、`AudioContext` 背景切歌容錯與 `Wake Lock` 防熄屏開關

### Phase 13：音訊快取自動恢復與品牌更名 Audio Play
- [x] **Task 13.1**：在 `IndexedDB` 新增 `audioFiles` 快取，重開網頁時自動恢復本地音訊綁定，僅於實際缺少檔案時才顯示重新授權橫幅
- [x] **Task 13.2**：將 App 名稱全面由 `PulseDeck` 更名為 `Audio Play`

### Phase 14：左側歌單名稱完整顯示修復
- [x] **Task 14.1**：調整 `FolderSidebar` 項目為上下兩列排版，歌單名稱與曲目數獨佔上列，操作按鈕移至下方右對齊，避免歌單名稱被截斷

### Phase 15：勾選展開操作、獨立播放清單同步與 iOS 鎖屏有聲模式
- [x] **Task 15.1**：預設隱藏曲目列之改名、順序箭頭與移出按鈕，點擊勾選框後才展開操作並提供「加入播放清單」選項
- [x] **Task 15.2**：新增獨立待播清單（`PlayQueueModal` 與底部播放器「播放清單 (N)」同步），並依序播放清單內曲目
- [x] **Task 15.3**：實作雙音訊管線（「鎖屏有聲模式」原生 `<audio>` 直出，iOS 預設自動啟用），解決關閉螢幕後僅跑進度卻無聲音之問題

### Phase 16：播放清單排版優化與跨裝置拖曳排序
- [x] **Task 16.1**：優化 `PlayQueueModal` 視覺佈局，移除上下順序箭頭，改為 Pointer Events 跨裝置（觸控＋滑鼠）拖曳把手調整順序

### Phase 17：上方區塊按鈕等寬排版與曲庫／歌單跨裝置拖曳排序
- [x] **Task 17.1**：將「播放清單 (N)」按鈕移至上方歌單卡片區塊，並以網格統一該區所有按鈕寬度
- [x] **Task 17.2**：曲目列表改用 Pointer Events 實現手機端／桌面端跨裝置拖曳排序（支援自建歌單與全部本地曲庫），並確保全選加入播放清單時嚴格依列表順序播放

### Phase 18：強化「選擇音樂檔」跨裝置相容與匯入歌單引導
- [x] **Task 18.1**：補齊 `accept` 副檔名清單確保 iOS/Android 皆可單選或多選音檔，並對不支援格式給出明確提示
- [x] **Task 18.2**：選取音樂檔後彈出匯入選項，顯示所有現有歌單供點擊複選保存或新建歌單保存，同時保留既有資料夾路徑並等待 `IndexedDB` 快取寫入完成
- [x] **Task 18.3**：使用 `foldersRef` 確保歌單更新即時同步並明確回報新增數量／已存在提示

### Phase 19：手機版播放器精簡與鎖屏有聲模式動態頻譜
- [x] **Task 19.1**：隱藏手機版底部播放器重複的兩條音量滑桿（`100%` 與 `0 dB`），讓底部控制列更精簡
- [x] **Task 19.2**：為「鎖屏有聲模式」實作背景時間軸能量包絡採樣，在不干擾 iOS 鎖屏發聲的前提下即時驅動動態音量頻譜與 dB 顯示

### Phase 20：多語系（i18n）自動跟隨系統與手動切換
- [x] **Task 20.1**：建立 `src/i18n.ts`（支援繁體中文、簡體中文、English、日本語，預設自動偵測系統語言 `navigator.languages`）
- [x] **Task 20.2**：全面替換 App、側邊欄、曲目列、播放器與所有彈窗文字，並於頂部新增語言切換選單（持久化於 `IndexedDB`）

### Phase 21：鎖屏控制鈕改為上一曲／下一曲
- [x] **Task 21.1**：在 `MediaSession` 明確停用 `seekbackward` / `seekforward` 並於開始播放時重新註冊 `previoustrack` / `nexttrack`，讓 iOS 鎖屏顯示上一曲／下一曲按鈕

### Phase 22：手機端大音頻檔記憶體保護（防止 OOM 閃退）
- [x] **Task 22.1**：超過 `25 MB` 的音頻檔播放時跳過全檔 PCM 包絡解碼，僅用原生串流播放搭配輕量動態脈衝，並細化 `MediaError` 錯誤提示
- [x] **Task 22.2**：`IndexedDB` 音訊快取改為逐檔容錯寫入並限制單檔 `50 MB` 上限；批次響度分析自動略過超過 `80 MB` 的超大音檔

### Phase 23：新選曲目置頂第一首與大音檔重頭播放保護
- [x] **Task 23.1**：選擇音樂檔／加入歌單／加入播放清單時，統一將新曲目置頂於列表第一首（`#1`）
- [x] **Task 23.2**：設定 `preload="auto"`、加入 `lastValidTime` 異常跳回 `0:00` 斷點續播保護與提前 `ended` 誤觸發恢復，並修正單曲循序模式結尾行為

### Phase 24：睡眠定時停止播放功能
- [x] **Task 24.1**：新增「睡眠定時」設定彈窗與按鈕，支援倒數時間（15/30/45/60/90 分鐘）、播完本首停止與指定 24 小時制停止時刻，時間到自動停止音樂並關閉防熄屏讓裝置休眠（支援 4 語系）

### Phase 25：大音頻檔提前中斷防跳下一首與鎖屏穩定性平衡
- [x] **Task 25.1**：記錄 `initialDuration` 真實音檔長度與 `lastValidTime` 斷點防護，恢復 `preload="metadata"` 並改以不破壞鎖屏 MediaSession 的原地續播方式（不呼叫 `el.load()`）
- [x] **Task 25.2**：將 `IndexedDB` 逐檔安全快取上限放寬至 `150 MB`，兼顧大檔案鎖屏持續播放與防跳曲／防重頭播放

## Phase 26：修復超長音頻鎖屏無聲、假動作電平條與快取上限不足問題
- [x] **Task 26.1**：移除 `directAudio` 上的 `crossOrigin = 'anonymous'` 設定（僅 `webAudio` 保留），避免 iOS 鎖屏 `AVPlayer` 對超長 `Blob URL` 異常靜音或卡在 `0:00`
- [x] **Task 26.2**：於 `AudioEngine` 加入 `lastProgressAt`、`isBuffering` 與 `waiting`/`stalled`/`playing` 監聽，`getMeterData()` 僅在時間軸實際前進且未緩衝卡頓時才渲染動態電平條
- [x] **Task 26.3**：將 `IndexedDB` 單檔快取上限由 `150 MB` 提升至 `350 MB`（保留逐檔 `try/catch` 配額保護），支援 3 小時以上超長音頻本地快取

## Phase 27：修復手機端拖曳排序把手長按誤觸選字與捲動後失效問題
- [x] **Task 27.1**：強化 `.drag-handle` 樣式，擴大觸控熱區至 `40×44px`，並加入 `user-select: none`、`-webkit-user-select: none`、`-webkit-touch-callout: none` 與 `touch-action: none`
- [x] **Task 27.2**：在 `TrackList` 與 `PlayQueueModal` 的拖曳把手上攔截 `onPointerDown` 預設行為（`preventDefault` + 清除選取）與 `onContextMenu`，並於拖曳期間透過 `.is-dragging-list` 鎖定整張列表禁止選字
- [x] **Task 27.3**：為 `TrackList` 拖曳把手改採非被動（`{ passive: false }`）原生 `touchstart`／`window` `touchmove` 事件流處理手機觸控拖曳，解決頁面捲動至第 4 首之後 iOS Safari 取消 `PointerEvent` 導致無法拖曳的問題

## Phase 28：實作單曲獨立 15 段均衡器 (EQ) 與匯出／匯入支援
- [x] **Task 28.1**：於 `types.ts` 定義 15 段 EQ 頻段（`20Hz`～`20kHz`）與 `Track`/`BackupTrackMeta` 的 `eqBands`、`eqEnabled` 欄位及安全正規化函式
- [x] **Task 28.2**：於 `AudioEngine` 的 Web Audio 管線串接 15 個 `BiquadFilterNode`（`lowshelf`、`peaking`、`highshelf`），切歌及即時調整時透過 `setTargetAtTime` 平滑套用
- [x] **Task 28.3**：新增 `TrackEqModal`（支援單曲開關、重置歸零、5 種預設曲線與鎖屏有聲模式提示），並於 `TrackList` 加入單曲 `EQ` 按鈕與 `App.tsx` JSON 匯出／匯入同步

## Phase 29：簡化首頁版面佈局與功能分類收合面板
- [x] **Task 29.1**：將頂部欄精簡為 `Audio Play` 標題與互斥展開的「基本設置」、「曲庫設置」按鈕
- [x] **Task 29.2**：「基本設置」收合面板整合語言切換、導出備份、導入還原、響度與音量設置、鎖屏有聲、防熄屏、睡眠定時與安裝引導
- [x] **Task 29.3**：「曲庫設置」收合面板整合選擇本地文件夾、選擇音樂文件、播放列表、搜索輸入框、全選曲庫、清除全部曲庫與歌單文件夾管理；曲目區保持精簡標題、自動浮現的批次操作列及原底部 `PlayerBar`
- [x] **Task 29.4**：修正 `ImportAsPlaylistModal` 在匯入有資料夾名稱的新曲目時誤將當前瀏覽歌單（`activeFolderId`）預設勾選，導致新匯入資料夾歌曲混入舊歌單的問題

## Phase 30：新增莫蘭迪四色主題配置（兩深兩淺）
- [x] **Task 30.1**：於 `types.ts` 與 `index.css` 定義四組莫蘭迪配色主題（深藍暮色、深玫瑰紅、燕麥暖白、鼠尾草灰綠）並支援深淺色按鈕／滑塊對比適配
- [x] **Task 30.2**：於 `DynamicMeter` 改為讀取 CSS 變數並監聽 `themechange` 即時重繪電平條底色與漸層
- [x] **Task 30.3**：於「基本設置」新增「色彩配置」下拉選單並持久化儲存於 `IndexedDB`（含 `<meta name="theme-color">` 同步）
- [x] **Task 30.4**：依用戶回饋調淺「深玫瑰紅」背景底色為柔和莫蘭迪霧玫瑰紅（`#422933` / `#4F333E` / `#5E3E4B` / 主色 `#DE96A4`）
- [x] **Task 30.5**：加深淺色主題下 15 段 EQ 彈窗上方「鎖屏有聲」提示橫幅的文字顏色（`#6E3F00`）以提升對比度

## Phase 31：修復拖曳進度條後總時長縮水與一般歌曲播完誤判中斷停止的問題
- [x] **Task 31.1**：於 `AudioEngine` 新增 `getStableDuration()`（以 `initialDuration` 及 `track.duration` 向上鎖定真實總時長），避免 iOS Safari `seek()` 後回報縮水的 `el.duration` 蓋寫播放器總時長與拖曳上限
- [x] **Task 31.2**：將 `ended` 事件的「大音頻中斷保護」門檻調整為僅對 `>= 600` 秒（10 分鐘以上）的長音頻且落後結尾超過 `15` 秒時才觸發，並於 `seek()` 後同步更新 `lastValidTime`，確保一般歌曲播完正常切換下一首

## Phase 32：新增底部播放器全域 15 段 EQ 功能
- [x] **Task 32.1**：於 `PlayerBar` 控制列右側加入全域 `EQ` 按鈕，啟用時亮主色提示
- [x] **Task 32.2**：擴充 `TrackEqModal` 支援「全域 EQ」模式（15 段頻段、5 種預設、開關、歸零與鎖屏提示），並在單曲 EQ 彈窗提醒全域 EQ 覆蓋狀態
- [x] **Task 32.3**：於 `App.tsx` 實作全域 EQ 優先權切換（關閉時自動恢復單曲 EQ）、`IndexedDB` 持久化與 JSON 備份匯出／匯入同步

## Phase 33：新增階段一桌面端（`.exe` / `.dmg`）Electron 打包與 GitHub Actions 工作流程
- [x] **Task 33.1**：新增 `electron/main.cjs`（以安全 `app://` 協定載入 `dist/`，維持 `IndexedDB` 持久化與零 `src/` 改動）與 `electron-builder.yml`
- [x] **Task 33.2**：新增 `.github/workflows/build-desktop.yml`，支援從 GitHub Actions 網頁手動觸發或推送 `v*` 標籤自動雲端編譯 Windows `.exe` 與 macOS `.dmg`（不影響 Netlify 網頁版建置）
- [x] **Task 33.3**：在 Electron 桌面版（`.dmg` / `.exe`）強制維持 Web Audio 模式並隱藏「鎖屏有聲」開關（`backgroundThrottling: false`），確保桌面端背景播放與 15 段 EQ 同時生效；並將版本號更新為 `V3.0`（`3.0.0`）

## Phase 34：強化 iPhone PWA 鎖屏有聲模式下手動熄屏持續播放穩定性
- [x] **Task 34.1**：將 `webAudio` 與 `directAudio` 隱藏掛載至 `document.body`，避免 iOS PWA 熄屏後回收游離音頻節點
- [x] **Task 34.2**：依檔案大小動態切換 `preload`（`<= 80 MB` 採 `auto` 預讀完整緩衝，`> 80 MB` 維持 `metadata` 防 OOM），並於 `lockscreenDirectMode` 下跳過臨時 `AudioContext` 波形解碼以防止干擾 `AVAudioSession`
- [x] **Task 34.3**：於 `loadAndPlay` 播放後主動同步 `navigator.mediaSession.playbackState = 'playing'` 與進度狀態

## Phase 35：調整首頁播放順序邏輯與歌單上方批次操作列
- [x] **Task 35.1**：新增 `PLAY_QUEUE_ID` 視圖與 `playbackSourceId` 追蹤，選擇「全部曲庫」、「歌單文件夾」或「播放列表」並點擊歌曲後，嚴格依照該列表目前（含拖曳排序後）的順序播放
- [x] **Task 35.2**：於歌單名稱上方新增 `.playlist-top-actions` 操作列，常駐顯示「全選曲目」，勾選歌曲後集中顯示「加入播放列表」、「歸類至歌單」、「從歌單移除」與「清除勾選」
- [x] **Task 35.3**：選擇任何歌單文件夾、全部曲庫或播放列表後自動收合「曲庫設置」，歌單文件夾僅在點擊「曲庫設置」時顯示

