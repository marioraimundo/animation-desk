param(
  [string]$OutDir = (Join-Path $PSScriptRoot "frames"),
  [int]$Count = 24,
  [int]$Width = 1280,
  [int]$Height = 720
)

Add-Type -AssemblyName System.Drawing

if (!(Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir | Out-Null
}

$ink = [System.Drawing.ColorTranslator]::FromHtml("#1b1f2a")
$inkSoft = [System.Drawing.ColorTranslator]::FromHtml("#4a5263")
$accent = [System.Drawing.ColorTranslator]::FromHtml("#ff6b4a")

for ($i = 1; $i -le $Count; $i++) {
  $bmp = New-Object System.Drawing.Bitmap -ArgumentList $Width, $Height, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::Transparent)

  $t = ($i - 1) / [double]$Count
  $cx = [int]($Width * (0.18 + 0.64 * $t))
  $cy = [int]($Height * (0.52 + 0.22 * [Math]::Sin($t * 2 * [Math]::PI)))
  $r = [int]($Height * 0.10)

  # Soft ground shadow (flattened ellipse)
  $shadowBrush = New-Object System.Drawing.SolidBrush -ArgumentList ([System.Drawing.Color]::FromArgb(28, 0, 0, 0))
  $g.FillEllipse($shadowBrush, ($cx - $r * 1.2), ($Height * 0.77), ($r * 2.4), ($r * 0.35))

  # Main ball
  $ballBrush = New-Object System.Drawing.SolidBrush -ArgumentList $accent
  $g.FillEllipse($ballBrush, ($cx - $r), ($cy - $r), ($r * 2), ($r * 2))

  # Ball outline
  $pen = New-Object System.Drawing.Pen -ArgumentList $ink, 6
  $g.DrawEllipse($pen, ($cx - $r), ($cy - $r), ($r * 2), ($r * 2))

  # Motion trail
  $trailPen = New-Object System.Drawing.Pen -ArgumentList ([System.Drawing.Color]::FromArgb(90, 27, 31, 42)), 4
  $g.DrawArc($trailPen, ($cx - $r * 2.4), ($cy - $r * 0.6), ($r * 2.2), ($r * 1.2), 200, 110)

  # Frame label
  $font = New-Object System.Drawing.Font -ArgumentList "Arial", 44, ([System.Drawing.FontStyle]::Bold)
  $smallFont = New-Object System.Drawing.Font -ArgumentList "Arial", 18
  $textBrush = New-Object System.Drawing.SolidBrush -ArgumentList $inkSoft

  $text = "FRAME {0:D4}" -f $i
  $g.DrawString($text, $font, $textBrush, 48, 48)
  $g.DrawString("Animation Desk - onion skin test", $smallFont, $textBrush, 52, 108)

  $path = Join-Path $OutDir ("frame_{0:D4}.png" -f $i)
  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)

  $g.Dispose()
  $bmp.Dispose()
  $shadowBrush.Dispose()
  $ballBrush.Dispose()
  $pen.Dispose()
  $trailPen.Dispose()
  $font.Dispose()
  $smallFont.Dispose()
  $textBrush.Dispose()
}

# Copy into the CEP extension so the "Load example" button works
$exampleDir = Join-Path (Split-Path $PSScriptRoot -Parent) "cep-canvas\example-frames"
if (!(Test-Path $exampleDir)) {
  New-Item -ItemType Directory -Path $exampleDir | Out-Null
}
Copy-Item (Join-Path $OutDir "*.png") $exampleDir -Force

"Generated $Count frames in $OutDir"
"Copied to $exampleDir"
