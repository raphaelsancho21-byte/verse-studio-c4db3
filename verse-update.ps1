param([switch]$Publish)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$repo = 'https://github.com/raphaelsancho21-byte/verse-studio-c4db3.git'
$branch = 'verse-local-stable'
$work = Join-Path ([IO.Path]::GetTempPath()) ('verse-update-' + [guid]::NewGuid().ToString('N'))
function GitRun { & git @args; if ($LASTEXITCODE -ne 0) { throw 'Git falhou. Confira a mensagem acima.' } }
try {
 if (!(Get-Command git -ErrorAction SilentlyContinue)) { throw 'Instale Git for Windows: https://git-scm.com/download/win' }
 if ($Publish) {
  Write-Host 'Esta operacao publica somente os arquivos do programa em uma branch PUBLICA separada. Nao envia projetos, midias ou chaves.'
  if ((Read-Host 'Digite PUBLICAR para continuar') -ne 'PUBLICAR') { exit 0 }
  $existing = & git ls-remote --heads $repo "refs/heads/$branch"
  if ($LASTEXITCODE -ne 0) { throw 'Nao foi possivel consultar o repositorio.' }
  if ($existing) { throw 'A branch ja existe. Use ATUALIZAR-VERSE.bat; nenhuma versao foi sobrescrita.' }
  New-Item -ItemType Directory -Path $work | Out-Null
  $manifest = Get-Content (Join-Path $root 'update-files.txt')
  foreach ($file in $manifest) { if (!$file) {continue}; $dest=Join-Path $work $file; New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null; Copy-Item -LiteralPath (Join-Path $root $file) -Destination $dest }
  Push-Location $work
  try { GitRun init -b $branch; GitRun add --all; GitRun -c user.name='VERSE Updater' -c user.email='verse-updater@users.noreply.github.com' commit -m 'VERSE V45 - base local'; GitRun push $repo "HEAD:refs/heads/$branch"; $sha = (& git rev-parse HEAD).Trim() } finally { Pop-Location }
  Set-Content -Path (Join-Path $root '.verse-installed') -Value $sha
  Write-Host 'Configuracao concluida. Nas proximas versoes use ATUALIZAR-VERSE.bat.' -ForegroundColor Green
 } else {
  $remote = & git ls-remote --heads $repo "refs/heads/$branch"
  if ($LASTEXITCODE -ne 0 -or !$remote) { throw 'Branch de atualizacao indisponivel. Execute CONFIGURAR-ATUALIZACOES.bat uma vez.' }
  $sha = ($remote -split '\s+')[0]
  $marker = Join-Path $root '.verse-installed'
  if ((Test-Path $marker) -and ((Get-Content $marker -Raw).Trim() -eq $sha)) { Write-Host 'VERSE ja esta atualizado.'; exit 0 }
  GitRun clone --depth 1 --single-branch --branch $branch $repo $work
  $actual = (& git -C $work rev-parse HEAD).Trim()
  if ($actual -ne $sha) { throw 'A versao mudou durante a consulta. Execute novamente.' }
  if (!(Test-Path (Join-Path $work 'update-files.txt')) -or !(Test-Path (Join-Path $work 'package.json'))) { throw 'Pacote remoto invalido.' }
  $files = @(& git -C $work ls-files); if ($LASTEXITCODE -ne 0) { throw 'Falha ao listar arquivos.' }
  $backup = Join-Path $root ('.verse-backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
  $installed = @(); $lockChanged = $false
  try {
   foreach ($file in $files) {
    if ($file -match '(^|/)(\.git|node_modules|\.env[^/]*|\.verse[^/]*)($|/)' -or $file -match '(^|/)\.\.(/|$)' -or $file -match '[:\\]') { throw 'Caminho remoto invalido.' }
    $src = Join-Path $work $file; $dst = Join-Path $root $file
    if (!(Test-Path -LiteralPath $src -PathType Leaf)) { throw 'Arquivo remoto invalido.' }
    if (Test-Path -LiteralPath $dst -PathType Leaf) { $old=Join-Path $backup $file; New-Item -ItemType Directory -Force -Path (Split-Path $old) | Out-Null; Copy-Item -LiteralPath $dst -Destination $old; if ($file -in @('package.json','package-lock.json') -and (Get-FileHash $src).Hash -ne (Get-FileHash $dst).Hash) {$lockChanged=$true} }
    $installed += $file
    New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null; Copy-Item -LiteralPath $src -Destination $dst -Force
   }
   if ($lockChanged) { Push-Location $root; try { & npm.cmd install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) {throw 'Falha ao atualizar dependencias.'} } finally { Pop-Location } }
   Set-Content -Path $marker -Value $sha
  } catch {
   foreach ($file in $installed) { $old=Join-Path $backup $file; $dst=Join-Path $root $file; if (Test-Path -LiteralPath $old) { Copy-Item -LiteralPath $old -Destination $dst -Force } else { Remove-Item -LiteralPath $dst -Force -ErrorAction SilentlyContinue } }
   throw
  }
  Write-Host 'Atualizacao instalada. Abra INICIAR-VERSE.bat.' -ForegroundColor Green
 }
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 } finally { if (Test-Path $work) { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue } }
