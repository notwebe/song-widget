# Persistent Windows SMTC (System Media Transport Controls) Bridge
# Communicates via single-line UTF-8 JSON over stdin/stdout.

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
[Console]::InputEncoding  = [System.Text.UTF8Encoding]::new($false)

Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await-WinRt {
  param($WinRtTask, [Type]$ResultType)
  if ($null -eq $WinRtTask) { return $null }
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null

function Emit-Json {
  param($Obj)
  try {
    $json = $Obj | ConvertTo-Json -Compress -Depth 4
    [Console]::Out.WriteLine($json)
    [Console]::Out.Flush()
  } catch {
    # Ignore transient serialization failures
  }
}

function Get-BestSession {
  param($Manager)
  if ($null -eq $Manager) { return $null }
  $current = $null
  try { $current = $Manager.GetCurrentSession() } catch {}

  if ($null -ne $current) {
    try {
      $pb = $current.GetPlaybackInfo()
      if ($null -ne $pb -and $pb.PlaybackStatus.ToString() -eq 'Playing') {
        return $current
      }
    } catch {}
  }

  $allSessions = @()
  try { $allSessions = @($Manager.GetSessions()) } catch {}

  foreach ($s in $allSessions) {
    if ($null -eq $s) { continue }
    try {
      $pb = $s.GetPlaybackInfo()
      if ($null -ne $pb -and $pb.PlaybackStatus.ToString() -eq 'Playing') {
        return $s
      }
    } catch {}
  }

  if ($null -ne $current) { return $current }
  if ($allSessions.Count -gt 0) { return $allSessions[0] }
  return $null
}

function Read-ThumbnailDataUrl {
  param($ThumbRef)
  if ($null -eq $ThumbRef) { return '' }
  $stream = $null
  $netStream = $null
  $ms = $null
  try {
    $stream = Await-WinRt ($ThumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if ($null -eq $stream) { return '' }
    $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
    $ms = New-Object System.IO.MemoryStream
    $netStream.CopyTo($ms)
    $bytes = $ms.ToArray()
    if ($bytes.Length -gt 0 -and $bytes.Length -lt 2097152) {
      $ct = $stream.ContentType
      if ([string]::IsNullOrWhiteSpace($ct)) { $ct = 'image/png' }
      return ('data:' + $ct + ';base64,' + [Convert]::ToBase64String($bytes))
    }
  } catch {
    return ''
  } finally {
    if ($null -ne $ms) { try { $ms.Dispose() } catch {} }
    if ($null -ne $netStream) { try { $netStream.Dispose() } catch {} }
    if ($null -ne $stream) { try { $stream.Dispose() } catch {} }
  }
  return ''
}

$mgr = $null
try {
  $mgr = Await-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
} catch {
  Emit-Json ([ordered]@{ type = 'error'; message = 'Failed to initialize SMTC manager' })
  exit 1
}

Emit-Json ([ordered]@{ type = 'ready' })

$lastStateKey = '__INIT__'
$lastThumbKey = ''
$lastThumbUrl = ''

function Emit-CurrentState {
  param([bool]$Force = $false)
  $session = Get-BestSession -Manager $mgr
  if ($null -eq $session) {
    $stateKey = 'NONE'
    if ($Force -or $stateKey -ne $script:lastStateKey) {
      $script:lastStateKey = $stateKey
      $script:lastThumbKey = ''
      $script:lastThumbUrl = ''
      Emit-Json ([ordered]@{
        type       = 'state'
        hasSession = $false
        app        = ''
        status     = 'Closed'
        title      = ''
        artist     = ''
        album      = ''
        genres     = ''
        thumbnail  = ''
      })
    }
    return
  }

  $app = ''
  $status = 'Closed'
  $title = ''
  $artist = ''
  $album = ''
  $genresStr = ''
  $thumbRef = $null

  try { $app = [string]$session.SourceAppUserModelId } catch {}
  try {
    $pb = $session.GetPlaybackInfo()
    if ($null -ne $pb) { $status = $pb.PlaybackStatus.ToString() }
  } catch {}

  try {
    $props = Await-WinRt ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    if ($null -ne $props) {
      if ($null -ne $props.Title) { $title = [string]$props.Title }
      if ($null -ne $props.Artist) { $artist = [string]$props.Artist }
      if ($null -ne $props.AlbumTitle) { $album = [string]$props.AlbumTitle }
      if ($null -ne $props.Genres) {
        $gList = @($props.Genres | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
        if ($gList.Count -gt 0) { $genresStr = ($gList -join ', ') }
      }
      $thumbRef = $props.Thumbnail
    }
  } catch {}

  $trackKey = "$app|$title|$artist|$album"
  $stateKey = "$trackKey|$status|$genresStr"

  if ($Force -or $stateKey -ne $script:lastStateKey) {
    $script:lastStateKey = $stateKey
    if ($trackKey -ne $script:lastThumbKey) {
      $script:lastThumbKey = $trackKey
      $script:lastThumbUrl = Read-ThumbnailDataUrl -ThumbRef $thumbRef
    }
    Emit-Json ([ordered]@{
      type       = 'state'
      hasSession = $true
      app        = $app
      status     = $status
      title      = $title
      artist     = $artist
      album      = $album
      genres     = $genresStr
      thumbnail  = $script:lastThumbUrl
    })
  }
}

Emit-CurrentState -Force $true

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$readTask = [Console]::In.ReadLineAsync()

while ($true) {
  if ($readTask.IsCompleted) {
    $cmd = $null
    try { $cmd = $readTask.Result } catch { break }
    if ($null -eq $cmd) {
      break
    }
    $cmd = $cmd.Trim().ToLowerInvariant()
    if ($cmd -eq 'quit' -or $cmd -eq 'exit') {
      break
    } elseif ($cmd -eq 'refresh') {
      Emit-CurrentState -Force $true
      $sw.Restart()
    } elseif ($cmd -eq 'toggle' -or $cmd -eq 'next' -or $cmd -eq 'prev') {
      $session = Get-BestSession -Manager $mgr
      if ($null -ne $session) {
        try {
          if ($cmd -eq 'toggle') {
            [void](Await-WinRt ($session.TryTogglePlayPauseAsync()) ([bool]))
          } elseif ($cmd -eq 'next') {
            [void](Await-WinRt ($session.TrySkipNextAsync()) ([bool]))
          } elseif ($cmd -eq 'prev') {
            [void](Await-WinRt ($session.TrySkipPreviousAsync()) ([bool]))
          }
        } catch {}
        Start-Sleep -Milliseconds 120
        Emit-CurrentState -Force $true
        $sw.Restart()
      }
    }
    $readTask = [Console]::In.ReadLineAsync()
  }

  if ($sw.ElapsedMilliseconds -ge 450) {
    Emit-CurrentState -Force $false
    $sw.Restart()
  }

  Start-Sleep -Milliseconds 40
}
