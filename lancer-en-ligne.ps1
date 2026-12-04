# Démarre Binomage avec zrok par défaut et Cloudflare en secours.
param(
  [switch]$Dub,
  [ValidatePattern('^[a-z0-9][a-z0-9-]{1,39}$')]
  [string]$DubSlug = "binomage-ise",
  [string]$DubUrl,
  [switch]$Zrok,
  [switch]$Cloudflare,
  [ValidatePattern('^[a-z0-9][a-z0-9-]{2,30}[a-z0-9]$')]
  [string]$ZrokName = "binomage-ise"
)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Get-LauncherPort {
  $occupied = @(Get-NetTCPConnection -State Listen | Select-Object -ExpandProperty LocalPort)
  if ($env:PORT) {
    $port = 0
    if (-not [int]::TryParse($env:PORT, [ref]$port) -or $port -lt 1 -or $port -gt 65535) {
      throw "PORT doit être un numéro entre 1 et 65535."
    }
    if ($occupied -contains $port) { throw "Le port $port est déjà occupé. Choisis un autre PORT ou retire cette variable." }
    return $port
  }
  foreach ($candidate in 3001..3010) {
    if ($occupied -notcontains $candidate) { return $candidate }
  }
  throw "Les ports 3001 à 3010 sont occupés. Choisis un port libre avec la variable PORT."
}

function Test-Binomage($url) {
  try {
    $reply = Invoke-RestMethod "$url/api/game" -UseBasicParsing -TimeoutSec 3 -MaximumRedirection 0
    return $reply.game -in @("classic", "double")
  } catch {
    return $false
  }
}

function Test-PublicBinomage($url) {
  if (Test-Binomage $url) { return $true }
  # Certains réseaux ne résolvent pas trycloudflare.com avec le DNS par défaut.
  if (-not $curl) { return $false }
  try {
    $body = & $curl --silent --fail --max-time 6 --doh-url https://cloudflare-dns.com/dns-query "$url/api/game"
    if ($LASTEXITCODE -ne 0) { return $false }
    return ($body | ConvertFrom-Json).game -in @("classic", "double")
  } catch {
    return $false
  }
}

function Set-DubLink([string]$url, [string]$slug, [securestring]$secret) {
  $token = [System.Net.NetworkCredential]::new("", $secret).Password.Trim()
  if ($token -cnotmatch '^dub_[A-Za-z0-9_-]{20,}$') {
    throw "Clé Dub incomplète. Colle la clé API entière, qui commence par dub_."
  }
  $id = "binomage-" + $slug
  $options = @{
    UseBasicParsing = $true
    TimeoutSec = 8
    MaximumRedirection = 0
    Headers = @{ Authorization = "Bearer " + $token }
    ContentType = "application/json"
  }
  $token = $null
  try {
    try {
      $link = Invoke-RestMethod @options -Method Patch -Uri "https://api.dub.co/links/ext_$id" -Body (@{ url = $url } | ConvertTo-Json -Compress)
    } catch {
      if ($null -eq $_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 404) { throw }
      $body = @{ url = $url; domain = "dub.sh"; key = $slug; externalId = $id } | ConvertTo-Json -Compress
      $link = Invoke-RestMethod @options -Method Post -Uri "https://api.dub.co/links" -Body $body
    }
    $expected = "https://dub.sh/$slug"
    if ($link.shortLink -ne $expected -or $link.url.TrimEnd('/') -ne $url.TrimEnd('/')) {
      throw "Lien Dub inattendu."
    }
    return $expected
  } catch {
    $status = if ($null -ne $_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    switch ($status) {
      401 { throw "Dub a refusé la clé API." }
      403 { throw "Cette clé Dub doit pouvoir écrire des liens dans ton espace." }
      400 { throw "Dub a refusé la demande (HTTP 400). Vérifie que dub.sh est activé dans les domaines de ton espace." }
      409 { throw "dub.sh/$slug est déjà pris. Choisis un autre nom avec -DubSlug." }
      422 {
        if ($_.ErrorDetails.Message -match 'Malicious URL detected') {
          throw "Dub a signalé cette adresse Cloudflare comme potentiellement malveillante et refuse de la raccourcir."
        }
        throw "Dub refuse de raccourcir cette adresse (HTTP 422)."
      }
      429 { throw "Dub limite les demandes pour le moment. Réessaie dans quelques minutes." }
      0 { throw "Dub n'a pas confirmé le lien court. Vérifie ta connexion ou ouvre le tableau de bord Dub." }
      default { throw "Dub n'a pas confirmé le lien court (HTTP $status)." }
    }
  } finally {
    $options.Headers.Clear()
  }
}

function Request-DubLink([string]$url, [string]$slug) {
  $secret = Read-Host "Colle la clé API Dub entière (Entrée pour ignorer)" -AsSecureString
  try {
    if ($secret.Length) { return Set-DubLink $url $slug $secret }
  } finally {
    $secret.Dispose()
  }
}

function Install-ZrokClient([string]$destination) {
  $tar = (Get-Command tar.exe -ErrorAction SilentlyContinue).Source
  if (-not $tar) { throw "tar.exe est nécessaire pour installer zrok automatiquement." }

  $directory = Split-Path -Parent $destination
  New-Item -ItemType Directory -Force -Path $directory | Out-Null
  $archive = Join-Path $directory ("zrok-" + [guid]::NewGuid().ToString("N") + ".tar.gz")
  # Version officielle Windows x64 et empreinte SHA-256 de l’archive publiée.
  $releaseUrl = "https://github.com/openziti/zrok/releases/download/v2.0.11/zrok_2.0.11_windows_amd64.tar.gz"
  $expectedHash = "463b83f6d50a631af7ccd9e85eeb8206f7dea62e95f441dd5691590a0a8fb834"
  Write-Host "Installation de zrok dans tools…"
  try {
    $ProgressPreference = "SilentlyContinue"
    Invoke-WebRequest -Uri $releaseUrl -OutFile $archive -UseBasicParsing -TimeoutSec 60
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $expectedHash) {
      throw "L'archive zrok reçue ne correspond pas à la version officielle attendue."
    }
    & $tar -xkzf $archive -C $directory zrok2.exe
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $destination -PathType Leaf)) {
      throw "L'extraction de zrok2.exe a échoué."
    }
  } finally {
    Remove-Item -LiteralPath $archive -ErrorAction SilentlyContinue
  }
}

function Get-CloudflareClient {
  $client = (Get-Command cloudflared.exe -ErrorAction SilentlyContinue).Source
  if ($client) { return $client }
  $client = Join-Path $PSScriptRoot "tools\cloudflared.exe"
  if (Test-Path -LiteralPath $client) { return $client }

  Write-Host "Téléchargement de cloudflared…"
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $client) | Out-Null
  $download = "$client.download"
  try {
    Invoke-WebRequest "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe" -OutFile $download -UseBasicParsing -TimeoutSec 60
    Move-Item -LiteralPath $download -Destination $client
  } catch {
    Remove-Item -LiteralPath $download -ErrorAction SilentlyContinue
    throw "Téléchargement de cloudflared impossible. $($_.Exception.Message)"
  }
  return $client
}

function Get-ZrokActivationToken([string]$clipboardText) {
  $value = $clipboardText.Trim()
  if ($value -cmatch '\A[A-Za-z0-9_-]{8,}\z') { return $value }

  $command = '\A(?:\$[ \t]*)?zrok2(?:\.exe)?[ \t]+enable[ \t]+(?<quote>["'']?)(?<token>[A-Za-z0-9_-]{8,})\k<quote>(?:[ \t]+--headless)?\z'
  if ($value -match $command) { return $Matches['token'] }
}

function Enable-ZrokClient([string]$client) {
  Write-Host "Sur https://myzrok.io/, ouvre la console zrok et copie le jeton d'activation ou la commande zrok2 enable complète."
  if (-not $env:NO_BROWSER) {
    try { Start-Process "https://myzrok.io/" } catch { Write-Host "Ouvre https://myzrok.io/ dans ton navigateur." }
  }
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    $choice = Read-Host "Une fois copié, appuie sur Entrée (C pour Cloudflare)"
    if ($null -eq $choice -or $choice -eq 'C') { throw "Activation zrok ignorée." }
    if ($choice) {
      Write-Warning "Copie le jeton depuis zrok, puis valide avec Entrée."
      continue
    }

    try {
      $token = Get-ZrokActivationToken (Get-Clipboard -Raw -ErrorAction Stop)
    } catch {
      Write-Warning "Le presse-papiers est indisponible. Réessaie ou choisis Cloudflare."
      continue
    }
    if (-not $token) {
      Write-Warning "Aucun jeton zrok reconnu. Recopie le jeton ou la commande depuis la console."
      continue
    }

    try {
      & $client enable $token --headless *> $null
      if ($LASTEXITCODE -eq 0) {
        Write-Host "Zrok est activé sur ce PC."
        return
      }
    } catch {
      # La sortie du client pourrait contenir le jeton.
    } finally {
      $token = $null
    }
    Write-Warning "Zrok n'a pas confirmé l'activation. Recopie le jeton depuis ton compte ou choisis Cloudflare."
  }
  throw "Activation zrok impossible après trois tentatives."
}

function Get-ZrokClient {
  # Le client HTTP de zrok peut inclure ses en-têtes d'authentification en mode debug.
  Remove-Item Env:DEBUG, Env:SWAGGER_DEBUG -ErrorAction SilentlyContinue
  $client = (Get-Command zrok2.exe -ErrorAction SilentlyContinue).Source
  if (-not $client) { $client = Join-Path $PSScriptRoot "tools\zrok2.exe" }
  if (-not (Test-Path -LiteralPath $client -PathType Leaf)) { Install-ZrokClient $client }
  $status = (& $client status | Out-String)
  if ($LASTEXITCODE -ne 0 -or $status -notmatch 'https://api-v2\.zrok\.io') {
    throw "zrok doit être configuré avec le service hébergé api-v2.zrok.io."
  }
  if ($status -notmatch 'EnvZId[^\r\n]*<<SET>>') { Enable-ZrokClient $client }
  return $client
}

function Reserve-ZrokName([string]$client, [string]$name) {
  $raw = & $client list names -n public --json
  if ($LASTEXITCODE -ne 0) { throw "Impossible de vérifier les noms réservés sur zrok." }
  $names = ($raw | Out-String) | ConvertFrom-Json
  $existing = $names | Where-Object { $_.name -eq $name }
  if ($existing.shareToken) {
    Write-Host "Fermeture de l'ancien partage zrok $name…" -ForegroundColor Yellow
    $shareToken = [string]$existing.shareToken
    & $client delete share $shareToken *> $null
    if ($LASTEXITCODE -ne 0) { throw "Impossible de fermer l'ancien partage zrok $name. Vérifie qu'il répond encore, puis relance." }

    $deadline = (Get-Date).AddSeconds(15)
    do {
      Start-Sleep -Milliseconds 500
      $raw = & $client list names -n public --json
      if ($LASTEXITCODE -ne 0) { throw "Impossible de vérifier la fermeture du partage zrok $name." }
      $names = ($raw | Out-String) | ConvertFrom-Json
      $existing = $names | Where-Object { $_.name -eq $name }
    } while ($existing.shareToken -and (Get-Date) -lt $deadline)
    if ($existing.shareToken) { throw "L'ancien partage zrok $name n'est pas encore fermé. Attends quelques secondes puis relance." }
    Write-Host "Ancien partage fermé. Le lanceur reprend le même nom." -ForegroundColor Green
  }
  if ($existing.reserved) { return $name }
  if ($existing) {
    & $client modify name -n public $name -r | Out-Host
  } else {
    & $client create name -n public $name | Out-Host
  }
  if ($LASTEXITCODE -ne 0) {
    throw "Impossible de réserver $name. Si le nom est pris, relance avec -ZrokName suivi d'un autre nom."
  }
  return $name
}

function Wait-ZrokUrl($server, $tunnel, [string[]]$logs, [string]$name) {
  $pattern = '(?<![a-z0-9.-])' + [regex]::Escape($name) + '\.(?:shares?\.)?zrok\.io(?![a-z0-9.-])'
  $deadline = (Get-Date).AddSeconds(45)
  $url = $null
  do {
    Start-Sleep -Milliseconds 500
    if ($server.HasExited -or $tunnel.HasExited) {
      throw "Le tunnel zrok ou le serveur s'est arrêté. Voir les journaux zrok."
    }
    if (-not $url) {
      $found = Select-String -LiteralPath $logs -Pattern $pattern -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($found) { $url = "https://" + $found.Matches[0].Value }
    }
    if ($url -and (Test-PublicBinomage $url)) { return $url }
  } while ((Get-Date) -lt $deadline)
  throw "Le lien zrok n'a pas répondu. Voir les journaux zrok."
}

function Stop-Child($process) {
  if ($process -and -not $process.HasExited) {
    Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
  }
}

$server = $null
$tunnel = $null
$logDir = $null
$zrokShareToken = $null
try {
  $curl = (Get-Command curl.exe -ErrorAction SilentlyContinue).Source
  $cloudflareRequested = $Cloudflare -or $Dub -or $DubUrl
  if ($Zrok -and $cloudflareRequested) { throw "Choisis zrok ou Cloudflare. Le mode Dub utilise Cloudflare." }
  $useZrok = -not $cloudflareRequested -and ($Zrok -or -not $PSBoundParameters.ContainsKey("Zrok"))
  if ($DubUrl) {
    $DubUrl = $DubUrl.Trim().TrimEnd('/')
    if ($DubUrl -notmatch '^https://[a-z0-9-]+\.trycloudflare\.com$') {
      throw "Indique l'adresse HTTPS .trycloudflare.com affichée par le lanceur."
    }
    if (-not (Test-PublicBinomage $DubUrl)) {
      throw "Ce tunnel ne répond plus. Vérifie que la fenêtre de la partie est encore ouverte."
    }
    $shortUrl = Request-DubLink $DubUrl $DubSlug
    if ($shortUrl) { Write-Host "Lien joueurs : $shortUrl" -ForegroundColor Green }
    exit 0
  }

  $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
  $npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
  if (-not $node -or -not $npm) { throw "Node.js et npm sont requis. Installe Node 22.13 ou plus depuis https://nodejs.org." }
  & $node --no-warnings -e "require('node:sqlite')" 2>$null
  if ($LASTEXITCODE -ne 0) { throw "Cette version de Node ne prend pas en charge SQLite. Installe Node 22.13 ou plus." }

  $port = Get-LauncherPort
  if (-not $env:PORT -and $port -ne 3001) { Write-Host "Le port 3001 est occupé. Binomage utilisera le port $port." }

  $password = $env:ADMIN_PASSWORD
  if (-not $password) {
    $secure = Read-Host "Mot de passe administrateur pour cette soirée (8 caractères minimum)" -AsSecureString
    $password = [System.Net.NetworkCredential]::new("", $secure).Password
  }
  if ($password.Length -lt 8) { throw "Mot de passe trop court. Il faut au moins 8 caractères." }

  $lock = Get-Item "package-lock.json"
  $installedLock = Get-Item "node_modules\.package-lock.json" -ErrorAction SilentlyContinue
  if (-not (Test-Path "node_modules\.bin\react-scripts.cmd") -or -not $installedLock -or $lock.LastWriteTime -gt $installedLock.LastWriteTime) {
    Write-Host "Installation des dépendances…"
    & $npm ci --include=dev
    if ($LASTEXITCODE -ne 0) { throw "npm ci a échoué." }
  }
  $build = Get-Item "build\index.html" -ErrorAction SilentlyContinue
  if (-not $build -or (Get-ChildItem "src", "public", "package.json", "package-lock.json" -Recurse -File | Where-Object LastWriteTime -GT $build.LastWriteTime | Select-Object -First 1)) {
    Write-Host "Construction du site…"
    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw "La construction du site a échoué." }
  }

  $dataDir = if ($env:DATA_DIR) { $env:DATA_DIR } else { Join-Path $PSScriptRoot "data" }
  if (-not (Test-Path (Join-Path $dataDir "binomage.db"))) {
    & $npm run seed
    if ($LASTEXITCODE -ne 0) { throw "L'initialisation de la base a échoué." }
  }

  $logDir = Join-Path $dataDir ("lanceur\" + (Get-Date -Format "yyyyMMdd-HHmmss") + "-" + $PID)
  New-Item -ItemType Directory -Force $logDir | Out-Null
  $serverLog = Join-Path $logDir "server.log"
  $tunnelLog = Join-Path $logDir "tunnel.log"
  $localUrl = "http://127.0.0.1:$port"
  $env:PORT = [string]$port
  $env:ADMIN_PASSWORD = $password
  $env:PUBLIC = "1"
  $env:BINOMAGE_PUBLIC_URL_FILE = Join-Path $logDir "public-url.txt"
  $server = Start-Process $node -ArgumentList "server/index.js" -PassThru -WindowStyle Hidden -RedirectStandardOutput $serverLog -RedirectStandardError "$serverLog.err"

  $deadline = (Get-Date).AddSeconds(18)
  $ready = $false
  do {
    Start-Sleep -Milliseconds 300
    if ($server.HasExited) { throw "Le serveur s'est arrêté au démarrage (code $($server.ExitCode)). Voir server.log.err." }
    $ready = Test-Binomage $localUrl
  } while (-not $ready -and (Get-Date) -lt $deadline)
  if (-not $ready) { throw "Le serveur ne répond pas sur $localUrl. Voir server.log.err." }
  $listener = Get-NetTCPConnection -State Listen -LocalPort $port -OwningProcess $server.Id -ErrorAction SilentlyContinue
  if (-not $listener) { throw "Le port $port ne correspond pas au serveur lancé par Binomage." }
  Write-Host "Serveur local prêt. Connexion du tunnel…"

  $url = $null
  if ($useZrok) {
    try {
      $zrokClient = Get-ZrokClient
      $activeZrokName = Reserve-ZrokName $zrokClient $ZrokName
      $zrokOut = Join-Path $logDir "zrok.log"
      $tunnel = Start-Process $zrokClient -ArgumentList "share", "public", $localUrl, "-n", "public:${activeZrokName}", "--headless", "--force-local" -PassThru -WindowStyle Hidden -RedirectStandardOutput $zrokOut -RedirectStandardError "$zrokOut.err"
      $url = Wait-ZrokUrl $server $tunnel @($zrokOut, "$zrokOut.err") $activeZrokName
    } catch {
      Stop-Child $tunnel
      $tunnel = $null
      if ($server.HasExited) { throw "Le serveur Binomage s'est arrêté. Voir server.log.err." }
      Write-Warning "$($_.Exception.Message) Tentative avec Cloudflare."
    }
  }
  if ($url) {
    try {
      $zrokNames = ((& $zrokClient list names -n public --json 2>$null) | Out-String) | ConvertFrom-Json
      $zrokShareToken = ($zrokNames | Where-Object name -eq $activeZrokName | Select-Object -First 1).shareToken
    } catch {
      Write-Warning "Le lien répond, mais zrok n'a pas confirmé son identifiant de fermeture."
    }
  } else {
    $cloudflared = Get-CloudflareClient
    # Essaie d'abord TCP, puis UDP si la connexion ne fonctionne pas.
    foreach ($protocol in @("http2", "quic")) {
      $attemptLog = "$tunnelLog.$protocol"
      $env:TUNNEL_TRANSPORT_PROTOCOL = $protocol
      $tunnel = Start-Process $cloudflared -ArgumentList "tunnel", "--url", $localUrl, "--no-autoupdate" -PassThru -WindowStyle Hidden -RedirectStandardError $attemptLog
      $deadline = (Get-Date).AddSeconds(42)
      $candidateUrl = $null
      do {
        Start-Sleep -Milliseconds 500
        if ($server.HasExited) { throw "Le serveur Binomage s'est arrêté. Voir server.log.err." }
        if ($tunnel.HasExited) { break }
        if (-not $candidateUrl) {
          $found = Select-String -LiteralPath $attemptLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com\b' -ErrorAction SilentlyContinue | Select-Object -First 1
          if ($found) { $candidateUrl = $found.Matches[0].Value }
        }
        if ($candidateUrl -and (Test-PublicBinomage $candidateUrl)) { $url = $candidateUrl; break }
      } while ((Get-Date) -lt $deadline)
      if ($url) { break }
      Stop-Child $tunnel
      if (-not $tunnel.HasExited) { $null = $tunnel.WaitForExit(3000) }
      Write-Host "Tunnel $protocol indisponible. Voir $attemptLog." -ForegroundColor Yellow
    }
    if (-not $url) { throw "Le lien public n'a pas répondu. Voir tunnel.log.http2 et tunnel.log.quic." }
  }
  Set-Content -LiteralPath $env:BINOMAGE_PUBLIC_URL_FILE -Value $url -Encoding Ascii

  $playerUrl = $url
  if ($Dub) {
    try {
      $shortUrl = Request-DubLink $url $DubSlug
      if ($shortUrl) { $playerUrl = $shortUrl }
    } catch {
      Write-Warning "$($_.Exception.Message) Le lien Cloudflare reste disponible."
    }
  }

  $email = if ($env:ADMIN_EMAIL) { $env:ADMIN_EMAIL } else { "admin@binomage.local" }
  Write-Host ""
  Write-Host "BINOMAGE EST EN LIGNE" -ForegroundColor Green
  Write-Host "Lien joueurs : $playerUrl" -ForegroundColor Green
  Write-Host "Régie (sur ce PC) : $localUrl/regie/tables" -ForegroundColor Green
  Write-Host "Email admin : $email"
  Write-Host "Laisse cette fenêtre ouverte pendant la partie. Ctrl+C pour arrêter."
  if (-not $env:NO_BROWSER) {
    try { Start-Process "$localUrl/regie/tables" } catch { Write-Host "Ouvre le lien de la régie dans ton navigateur." }
  }
  while (-not $server.HasExited -and -not $tunnel.HasExited) { Start-Sleep -Seconds 1 }
  if ($tunnel.HasExited) { throw "Le tunnel a été coupé. Relance le lanceur pour le rouvrir." }
  throw "Le serveur Binomage s'est arrêté. Voir server.log.err."
} catch {
  Write-Host $_.Exception.Message -ForegroundColor Red
  if ($logDir) { Write-Host "Journaux : $logDir" }
  exit 1
} finally {
  Stop-Child $tunnel
  if ($zrokShareToken) { & $zrokClient delete share $zrokShareToken *> $null }
  Stop-Child $server
}
