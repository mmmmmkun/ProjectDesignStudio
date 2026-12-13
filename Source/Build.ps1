# 在 Source 目录内构建正式单文件版本。专用对话框替身仅编入验收副本。
param([switch]$Acceptance)
$ErrorActionPreference='Stop'
$base=Split-Path -Parent $PSScriptRoot
$work=Join-Path $base 'Build'
$release=Join-Path $base 'Release'
foreach($folder in @($work,$release)){[void][IO.Directory]::CreateDirectory($folder)}
$vars=@{}
foreach($name in @('TEMP','TMP','CARGO_TARGET_DIR','CARGO_HOME','RUSTUP_HOME','Path')){$vars[$name]=[Environment]::GetEnvironmentVariable($name)}
Push-Location -LiteralPath $PSScriptRoot
try{
 if(-not $env:CARGO_HOME){$env:CARGO_HOME=[Environment]::GetEnvironmentVariable('CARGO_HOME','User')}
 if(-not $env:RUSTUP_HOME){$env:RUSTUP_HOME=[Environment]::GetEnvironmentVariable('RUSTUP_HOME','User')}
 if(-not $env:CARGO_HOME){$env:CARGO_HOME=Join-Path $env:USERPROFILE '.cargo'}
 $env:Path=(Join-Path $env:CARGO_HOME 'bin')+';'+$env:Path
 $env:TEMP=$work
 $env:TMP=$work
 $env:CARGO_TARGET_DIR=Join-Path $work 'target'
 Set-Location -LiteralPath (Join-Path $PSScriptRoot 'web')
 if(-not (Test-Path -LiteralPath 'node_modules\esbuild\package.json')){
  npm ci --ignore-scripts --no-audit --no-fund --cache (Join-Path $work 'npm-cache')
  if($LASTEXITCODE){throw '前端依赖准备失败'}
 }
 node build.cjs
 if($LASTEXITCODE){throw '界面编译失败'}
 Set-Location -LiteralPath $PSScriptRoot
 if($Acceptance){
  cargo build --release --locked -j 8 --features acceptance
  if($LASTEXITCODE){throw '验收程序编译失败'}
  $output=Join-Path $work 'WorkshopCheck.exe'
 }else{
  cargo build --release --locked -j 8
  if($LASTEXITCODE){throw '正式程序编译失败'}
  node notices.cjs
  if($LASTEXITCODE){throw '依赖声明生成失败'}
  Copy-Item -LiteralPath (Join-Path $base 'LICENSE') -Destination (Join-Path $release 'LICENSE') -Force
  $output=Join-Path $release '项目编制工坊.exe'
 }
 if(-not $Acceptance){
  foreach($dir in @('Templates','Examples')){
   $dest=Join-Path $release $dir
   [void][IO.Directory]::CreateDirectory($dest)
   foreach($f in Get-ChildItem -LiteralPath (Join-Path $base $dir) -File){
    if($f.Extension -notin @('.gdesign','.gtemplate')){continue}
    $target=Join-Path $dest $f.Name
    if(-not (Test-Path -LiteralPath $target)){Copy-Item -LiteralPath $f.FullName -Destination $target}
   }
  }
 }
 Copy-Item -LiteralPath (Join-Path $env:CARGO_TARGET_DIR 'release\design-studio.exe') -Destination $output -Force
 Get-Item -LiteralPath $output|Select-Object FullName,Length
}finally{
 Pop-Location
 foreach($name in $vars.Keys){[Environment]::SetEnvironmentVariable($name,$vars[$name])}
}
