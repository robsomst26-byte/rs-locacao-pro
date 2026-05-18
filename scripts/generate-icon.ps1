$ErrorActionPreference = "Stop"

Set-Location (Split-Path -Parent $PSScriptRoot)

$sourcePng = Join-Path (Get-Location) "assets\logo.png"
$destIco = Join-Path (Get-Location) "assets\app.ico"

if (!(Test-Path $sourcePng)) {
  throw "PNG de origem nao encontrado: $sourcePng"
}

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destIco) | Out-Null

Add-Type -AssemblyName System.Drawing

function New-SquarePngBytes {
  param(
    [Parameter(Mandatory = $true)][string]$PngPath,
    [int]$Size = 256
  )

  $img = [System.Drawing.Image]::FromFile($PngPath)
  try {
    $bmp = New-Object System.Drawing.Bitmap $Size, $Size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try {
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.Clear([System.Drawing.Color]::Transparent)
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

        $scale = [Math]::Min($Size / $img.Width, $Size / $img.Height)
        $w = [int][Math]::Round($img.Width * $scale)
        $h = [int][Math]::Round($img.Height * $scale)
        if ($w -le 0) { $w = 1 }
        if ($h -le 0) { $h = 1 }
        $x = [int][Math]::Floor(($Size - $w) / 2)
        $y = [int][Math]::Floor(($Size - $h) / 2)
        $g.DrawImage($img, $x, $y, $w, $h)

        $ms = New-Object System.IO.MemoryStream
        try {
          $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
          return ,$ms.ToArray()
        } finally {
          $ms.Dispose()
        }
      } finally {
        $g.Dispose()
      }
    } finally {
      $bmp.Dispose()
    }
  } finally {
    $img.Dispose()
  }
}

function Write-IcoFromPngBytes {
  param(
    [Parameter(Mandatory = $true)][byte[]]$PngBytes,
    [Parameter(Mandatory = $true)][string]$IcoPath
  )

  $fs = [System.IO.File]::Open($IcoPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
  try {
    $bw = New-Object System.IO.BinaryWriter($fs)
    try {
      # ICONDIR
      $bw.Write([UInt16]0)   # reserved
      $bw.Write([UInt16]1)   # type = 1 (icon)
      $bw.Write([UInt16]1)   # count

      # ICONDIRENTRY (single image)
      $bw.Write([Byte]0)     # width  = 0 -> 256
      $bw.Write([Byte]0)     # height = 0 -> 256
      $bw.Write([Byte]0)     # color count
      $bw.Write([Byte]0)     # reserved
      $bw.Write([UInt16]1)   # planes
      $bw.Write([UInt16]32)  # bitcount
      $bw.Write([UInt32]$PngBytes.Length) # bytes in resource
      $bw.Write([UInt32]22)  # image offset = 6 + 16*1

      $bw.Write($PngBytes)
    } finally {
      $bw.Dispose()
    }
  } finally {
    $fs.Dispose()
  }
}

$pngBytes = New-SquarePngBytes -PngPath $sourcePng -Size 256
Write-IcoFromPngBytes -PngBytes $pngBytes -IcoPath $destIco

Write-Host "OK: gerado $destIco"

