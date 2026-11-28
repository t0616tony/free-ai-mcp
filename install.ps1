# free-ai MCP 安裝程式（Windows）
# 做的事：複製 server.js → 開啟各家 API key 申請頁 → 開記事本讓你貼 key → 寫入 Claude 桌面版設定檔

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$installDir = Join-Path $env:USERPROFILE 'free-ai-mcp'
$keysFile = Join-Path $installDir 'keys.txt'

function Say($msg, $color = 'White') { Write-Host $msg -ForegroundColor $color }

Say "`n=== free-ai MCP 安裝程式 ===`n" 'Cyan'

# 1. 檢查 Node.js（需 18 以上）
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Say '找不到 Node.js。即將開啟下載頁，請安裝 LTS 版後重新執行本程式。' 'Yellow'
    Start-Process 'https://nodejs.org/zh-tw/download'
    Read-Host '按 Enter 結束'
    exit 1
}
$nodeMajor = [int]((& node -v).TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 18) {
    Say "Node.js 版本太舊（$(& node -v)），需要 18 以上。即將開啟下載頁。" 'Yellow'
    Start-Process 'https://nodejs.org/zh-tw/download'
    Read-Host '按 Enter 結束'
    exit 1
}
Say "[1/5] Node.js $(& node -v) OK" 'Green'

# 2. 複製 server.js
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
Copy-Item (Join-Path $here 'server.js') (Join-Path $installDir 'server.js') -Force
if (Test-Path (Join-Path $here 'rules.txt')) { Copy-Item (Join-Path $here 'rules.txt') (Join-Path $installDir 'rules.txt') -Force }
Say "[2/5] 已安裝到 $installDir" 'Green'

# 3. 找 Claude 桌面版的設定檔位置（找有 'Local State' 的資料夾，取最近使用的）
$candidates = @()
$candidates += Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Claude-Data') -Directory -Filter 'claude_*' -ErrorAction SilentlyContinue | ForEach-Object { $_.FullName }
$candidates += Get-ChildItem (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter 'Claude_*' -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'LocalCache\Roaming\Claude' }
$candidates += Join-Path $env:APPDATA 'Claude'
$active = $candidates |
    Where-Object { Test-Path (Join-Path $_ 'Local State') } |
    Sort-Object { (Get-Item (Join-Path $_ 'Local State')).LastWriteTime } -Descending |
    Select-Object -First 1
if (-not $active) {
    Say '找不到 Claude 桌面版的資料夾。請先安裝並開啟過一次 Claude 桌面版，再重新執行本程式。' 'Red'
    Read-Host '按 Enter 結束'
    exit 1
}
$configPath = Join-Path $active 'claude_desktop_config.json'
Say "[3/5] Claude 設定檔：$configPath" 'Green'

# 讀現有設定（保留已填過的 key，方便重跑）
$cfg = $null
if (Test-Path $configPath) {
    $raw = Get-Content $configPath -Raw -Encoding UTF8
    if ($raw.Trim()) { $cfg = $raw | ConvertFrom-Json }
}
if (-not $cfg) { $cfg = [pscustomobject]@{} }
$oldEnv = @{}
if ($cfg.mcpServers -and $cfg.mcpServers.'free-ai' -and $cfg.mcpServers.'free-ai'.env) {
    $cfg.mcpServers.'free-ai'.env.PSObject.Properties | ForEach-Object { $oldEnv[$_.Name] = $_.Value }
}

# 4. 開 key 申請頁＋記事本
$keyNames = 'GEMINI_API_KEY', 'GROQ_API_KEY', 'ZAI_API_KEY', 'OPENROUTER_API_KEY', 'CEREBRAS_API_KEY'
$template = @"
# ===== free-ai API key 填寫表 =====
# 瀏覽器已開好各家 key 頁面。登入後建立 key，複製貼到下面等號右邊，填好按 Ctrl+S 存檔。
# 不想用的留空就好，至少填一個。已經填過的（重新安裝時）留空會沿用舊的。
#
# Gemini     https://aistudio.google.com/apikey        （翻譯、摘要）
# Groq       https://console.groq.com/keys             （短問答，速度最快）
# Z.ai GLM   https://z.ai/manage-apikey/apikey-list    （中文寫作）
# OpenRouter https://openrouter.ai/settings/keys       （備援）
# Cerebras   https://cloud.cerebras.ai                 （選填：要綁信用卡才能開通，頁面不會自動開）
#
# 注意：key 只會顯示一次，建立後馬上複製。這個檔案安裝完會自動刪除。

GEMINI_API_KEY=
GROQ_API_KEY=
ZAI_API_KEY=
OPENROUTER_API_KEY=
CEREBRAS_API_KEY=
"@
[IO.File]::WriteAllText($keysFile, $template, (New-Object Text.UTF8Encoding($false)))

Say "`n[4/5] 開啟 API key 申請頁面與填寫表..." 'Cyan'
'https://aistudio.google.com/apikey',
'https://console.groq.com/keys',
'https://z.ai/manage-apikey/apikey-list',
'https://openrouter.ai/settings/keys' | ForEach-Object { Start-Process $_; Start-Sleep -Milliseconds 400 }
Start-Process notepad.exe -ArgumentList "`"$keysFile`""

Say "`n請在瀏覽器登入各網站、建立 key，貼到記事本並按 Ctrl+S 存檔。" 'Yellow'
Read-Host '全部存好後，回到這個視窗按 Enter 繼續'

# 讀 key
$newEnv = [ordered]@{}
foreach ($line in Get-Content $keysFile -Encoding UTF8) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.*?)\s*$') {
        $name = $Matches[1]; $val = $Matches[2].Trim('"', "'", ' ')
        if ($keyNames -contains $name) {
            if ($val) { $newEnv[$name] = $val }
            elseif ($oldEnv[$name] -and -not $oldEnv[$name].StartsWith('PASTE_')) { $newEnv[$name] = $oldEnv[$name] }
        }
    }
}
if ($newEnv.Count -eq 0) {
    Say '一個 key 都沒有讀到。請確認有存檔（Ctrl+S），再重新執行本程式。' 'Red'
    Read-Host '按 Enter 結束'
    exit 1
}

# 5. 寫入設定檔（先備份）
if (Test-Path $configPath) { Copy-Item $configPath "$configPath.bak" -Force }
if (-not $cfg.mcpServers) { $cfg | Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) -Force }
$entry = [pscustomobject]@{
    command = $node.Source
    args    = @((Join-Path $installDir 'server.js'))
    env     = [pscustomobject]$newEnv
}
$cfg.mcpServers | Add-Member -NotePropertyName 'free-ai' -NotePropertyValue $entry -Force
$json = $cfg | ConvertTo-Json -Depth 32
[IO.File]::WriteAllText($configPath, $json, (New-Object Text.UTF8Encoding($false)))
Remove-Item $keysFile -Force

Say "[5/5] 已寫入設定，啟用：$((@($newEnv.Keys) | ForEach-Object { $_ -replace '_API_KEY','' }) -join '、')" 'Green'
Say "      原設定已備份為 claude_desktop_config.json.bak；keys.txt 已刪除。" 'Gray'
Say "`n最後一步：在右下角系統匣的 Claude 圖示按右鍵 →「結束」，再重新開啟 Claude。" 'Cyan'
Say "之後跟 Claude 說「用 Gemini 翻譯……」就會用到免費額度。`n" 'Cyan'
Read-Host '按 Enter 結束'
