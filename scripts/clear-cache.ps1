# Borra claves de la caché KV (STREAM_CACHE). Sin -Prefix borra TODAS.
# Uso:
#   powershell -File scripts/clear-cache.ps1                          # todo, en local
#   powershell -File scripts/clear-cache.ps1 -Target remote            # todo, en producción
#   powershell -File scripts/clear-cache.ps1 -Prefix stream: -Target local
param(
  [string]$Prefix = "",
  [ValidateSet("local", "remote")] [string]$Target = "local"
)

$ErrorActionPreference = "Continue"
$env:npm_config_loglevel = "error"
$flag = if ($Target -eq "local") { "--local" } else { "--remote" }
$listArgs = @("wrangler", "kv", "key", "list", "--binding", "STREAM_CACHE", $flag)
if ($Prefix) { $listArgs += @("--prefix", $Prefix) }

$raw = (& npx @listArgs 2>$null) -join "`n"
$start = $raw.IndexOf("[")
if ($start -lt 0) { throw "wrangler no devolvió una lista de claves: $raw" }
$keys = @(($raw.Substring($start) | ConvertFrom-Json) | ForEach-Object { $_.name })

foreach ($k in $keys) {
  & npx wrangler kv key delete --binding STREAM_CACHE $k $flag 2>$null | Out-Null
}

$label = if ($Prefix) { "prefijo '$Prefix'" } else { "todas" }
Write-Host "Borradas $($keys.Count) claves ($label, $Target)"
