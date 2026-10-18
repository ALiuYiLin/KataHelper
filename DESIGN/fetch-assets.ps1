<#
  把设计稿要用的 LoL 素材下载到 DESIGN/kata-helper-assets/。

  用法：
    pwsh -File DESIGN/fetch-assets.ps1              # 默认：按下面的默认范围下载
    pwsh -File DESIGN/fetch-assets.ps1 -AllItems    # 装备改成全量 870 个（含模式专属）
    pwsh -File DESIGN/fetch-assets.ps1 -AllIcons    # 召唤师头像改成全量 5126 个（约 90 MB，慎用）
    pwsh -File DESIGN/fetch-assets.ps1 -Force       # 已存在的也重新下

  已经存在的文件默认跳过，所以可以反复跑来「补图」。
#>
param(
  [switch]$AllItems,
  [switch]$AllIcons,
  [switch]$Force
)

$ErrorActionPreference = 'Continue'
$root = Join-Path $PSScriptRoot 'kata-helper-assets'
$ver = (Invoke-RestMethod 'https://ddragon.leagueoflegends.com/api/versions.json')[0]
$cdn = "https://ddragon.leagueoflegends.com/cdn/$ver"
$cdnNoVer = 'https://ddragon.leagueoflegends.com/cdn'   # 符文图不带版本
$cdragon = 'https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-emblem'
$lang = 'zh_CN'

Write-Output "DDragon $ver  目标目录 $root"

$tasks = New-Object System.Collections.Generic.List[object]
function Add-Task([string]$category, [string]$name, [string]$url, [string]$file, [string]$title = '') {
  $dest = Join-Path $root (Join-Path $category $file)
  $tasks.Add([pscustomobject]@{ category = $category; name = $name; title = $title; url = $url; dest = $dest; file = $file })
}

# ------------------------------------------------------- 英雄头像 + 原画
$champ = Invoke-RestMethod "$cdn/data/$lang/champion.json"
foreach ($p in $champ.data.PSObject.Properties) {
  $c = $p.Value
  # 中文包里 name=称号（九尾妖狐）、title=名字（阿狸）；国服界面两者都会出现，
  # 所以清单里两列都写，方便按「劫 / 影流之主」任一个检索。
  Add-Task 'champions' $c.name "$cdn/img/champion/$($c.id).png" "$($c.id).png" $c.title
  # 1215×717 的大图，做横幅/壁纸用（约 158 KB/张）
  Add-Task 'champion-splash' $c.name "$cdnNoVer/img/champion/splash/$($c.id)_0.jpg" "$($c.id).jpg" $c.title
}

# ------------------------------------------------- 英雄技能图标（Q/W/E/R + 被动）
# ⚠️ 文件名不能用 `{别名}{Q/W/E/R}.png` 推：实测 173 个英雄里只有 111 个符合，
# 老英雄是历史命名（艾尼维亚 Q = FlashFrost.png、机器人 Q = RocketGrab.png），
# 还有 Wrapper 后缀（AzirQWrapper.png、YasuoQ1Wrapper.png），必须读详情 JSON 的 image.full。
# 被动图标的目录也不一样：在 img/passive/，放进 img/spell/ 会 403。
$details = $champ.data.PSObject.Properties.Name | ForEach-Object -Parallel {
  $alias = $_
  $v = $using:ver
  $l = $using:lang
  try {
    $d = Invoke-RestMethod "https://ddragon.leagueoflegends.com/cdn/$v/data/$l/champion/$alias.json" -TimeoutSec 30
    $c = $d.data.$alias
    [pscustomobject]@{
      alias   = $alias
      name    = $c.name
      title   = $c.title
      passive = $c.passive.image.full
      passiveName = $c.passive.name
      spells  = @($c.spells | ForEach-Object { [pscustomobject]@{ file = $_.image.full; name = $_.name } })
    }
  } catch { $null }
} -ThrottleLimit 8
$details = @($details | Where-Object { $_ })
$champCount = @($champ.data.PSObject.Properties).Count
Write-Output "技能详情拉取：$($details.Count) / $champCount 个英雄"
$keys = 'Q', 'W', 'E', 'R'
foreach ($d in $details) {
  for ($i = 0; $i -lt $d.spells.Count -and $i -lt 4; $i++) {
    $s = $d.spells[$i]
    # 目录按英雄分：abilities/Ahri/Q.png —— 设计稿里要的就是 Q/E/W/R 四个方块
    Add-Task "abilities/$($d.alias)" $d.name "$cdn/img/spell/$($s.file)" "$($keys[$i]).png" "$($keys[$i]) $($s.name)"
  }
  Add-Task "abilities/$($d.alias)" $d.name "$cdn/img/passive/$($d.passive)" 'Passive.png' "被动 $($d.passiveName)"
}
$allFour = @($details | Where-Object { $_.spells[0].file -eq "$($_.alias)Q.png" -and $_.spells[1].file -eq "$($_.alias)W.png" -and $_.spells[2].file -eq "$($_.alias)E.png" -and $_.spells[3].file -eq "$($_.alias)R.png" }).Count
Write-Output "  ⚠️ 只有 $allFour / $($details.Count) 个英雄的四张图标都叫 {别名}{QWER}.png —— 剩下的必须靠详情 JSON 的文件名"

# ------------------------------------------------------------------ 装备
$item = Invoke-RestMethod "$cdn/data/$lang/item.json"
foreach ($p in $item.data.PSObject.Properties) {
  $it = $p.Value
  if (-not $it.image.full) { continue }
  if (-not $AllItems) {
    $sr = $it.maps.PSObject.Properties['11']
    if (-not $sr -or $sr.Value -ne $true) { continue }   # 只要召唤师峡谷能买的
  }
  Add-Task 'items' $it.name "$cdn/img/item/$($p.Name).png" "$($p.Name).png"
}

# ------------------------------------------------------------ 召唤师技能
$sum = Invoke-RestMethod "$cdn/data/$lang/summoner.json"
foreach ($p in $sum.data.PSObject.Properties) {
  Add-Task 'spells' $p.Value.name "$cdn/img/spell/$($p.Value.id).png" "$($p.Value.id).png"
}

# ------------------------------------------------------------ 召唤师头像
# profileicon 的 id 很稀疏（0..10005 里只有 5126 个，0-199 段只有 59 个），
# 所以默认取「前 200 个真实存在的 id」，而不是 id 区间。
$prof = Invoke-RestMethod "$cdn/data/$lang/profileicon.json"
$iconIds = @($prof.data.PSObject.Properties.Name | ForEach-Object { [int]$_ } | Sort-Object)
if (-not $AllIcons) { $iconIds = @($iconIds | Select-Object -First 200) }
foreach ($id in $iconIds) {
  Add-Task 'profile-icons' "头像 $id" "$cdn/img/profileicon/$id.png" "$id.png"
}

# ------------------------------------------------------------------ 符文
$runes = Invoke-RestMethod "$cdn/data/$lang/runesReforged.json"
foreach ($style in $runes) {
  $styleSlug = ($style.icon -split '/')[-1]
  Add-Task 'runes/styles' $style.name "$cdnNoVer/img/$($style.icon)" $styleSlug
  foreach ($slot in $style.slots) {
    foreach ($rune in $slot.runes) {
      $slug = ($rune.icon -split '/')[-1]
      Add-Task 'runes/perks' $rune.name "$cdnNoVer/img/$($rune.icon)" $slug
    }
  }
}
# 属性碎片（runesReforged 里没有，路径是固定的）
$statMods = @(
  'StatModsAdaptiveForceIcon.png', 'StatModsAttackSpeedIcon.png', 'StatModsCDRScalingIcon.png',
  'StatModsHealthScalingIcon.png', 'StatModsArmorIcon.png', 'StatModsMagicResIcon.png',
  'StatModsHealthPlusIcon.png', 'StatModsTenacityIcon.png'
)
foreach ($f in $statMods) {
  Add-Task 'runes/statmods' $f "$cdnNoVer/img/perk-images/StatMods/$f" $f
}

# -------------------------------------------------------------- 段位徽章
# DDragon / LCU / 腾讯 CDN 都没有段位徽章，只有 Community Dragon 有
foreach ($tier in 'iron', 'bronze', 'silver', 'gold', 'platinum', 'emerald', 'diamond', 'master', 'grandmaster', 'challenger') {
  Add-Task 'rank' $tier "$cdragon/emblem-$tier.png" "emblem-$tier.png"
}

# ---------------------------------------------------------------- 下载
$pending = if ($Force) { $tasks } else { @($tasks | Where-Object { -not (Test-Path $_.dest) }) }
Write-Output ("共 {0} 个素材，需要下载 {1} 个" -f $tasks.Count, $pending.Count)

$sw = [Diagnostics.Stopwatch]::StartNew()
$results = $pending | ForEach-Object -Parallel {
  $task = $_
  New-Item -ItemType Directory -Force -Path (Split-Path $task.dest) | Out-Null
  for ($i = 1; $i -le 3; $i++) {
    try {
      Invoke-WebRequest -Uri $task.url -OutFile $task.dest -TimeoutSec 40 -ErrorAction Stop
      return [pscustomobject]@{ category = $task.category; file = $task.file; name = $task.name; url = $task.url; ok = $true }
    } catch {
      if ($i -eq 3) {
        Remove-Item $task.dest -ErrorAction SilentlyContinue
        return [pscustomobject]@{ category = $task.category; file = $task.file; name = $task.name; url = $task.url; ok = $false; error = $_.Exception.Message }
      }
      Start-Sleep -Milliseconds (300 * $i)
    }
  }
} -ThrottleLimit 10
$sw.Stop()

$ok = @($results | Where-Object { $_.ok })
$fail = @($results | Where-Object { -not $_.ok })
Write-Output ("下载完成：成功 {0}，失败 {1}，耗时 {2:N1}s" -f $ok.Count, $fail.Count, $sw.Elapsed.TotalSeconds)
if ($fail.Count) { $fail | Select-Object -First 15 | ForEach-Object { "  失败: $($_.url)  ($($_.error))" } }

# ------------------------------------------------------------ 清单文件
$all = @($tasks | Where-Object { Test-Path $_.dest })
$all | Select-Object category, name, title, file, url | ConvertTo-Json -Depth 3 | Set-Content (Join-Path $root 'manifest.json') -Encoding utf8
$all | Select-Object category, name, title, file, url | Export-Csv (Join-Path $root 'manifest.csv') -NoTypeInformation -Encoding utf8

Write-Output ''
Write-Output '分类统计（按一级目录）：'
# abilities/ 下面每个英雄一个子目录，所以这里按一级目录归并，否则会刷 170 多行
$all | Group-Object { ($_.category -split '/')[0] } | Sort-Object Name | ForEach-Object {
  $bytes = ($_.Group | ForEach-Object { (Get-Item $_.dest).Length } | Measure-Object -Sum).Sum
  "{0,-18} {1,5} 个  {2,8:N1} MB" -f $_.Name, $_.Count, ($bytes / 1MB)
}
$totalBytes = ($all | ForEach-Object { (Get-Item $_.dest).Length } | Measure-Object -Sum).Sum
"{0,-18} {1,5} 个  {2,8:N1} MB" -f '合计', $all.Count, ($totalBytes / 1MB)
