# Chạy trên Windows PowerShell để tải 8 file Three.js r128 vào thư mục vendor/ (chạy 100% offline qua index-offline.html)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$vendor = Join-Path $root "vendor"
New-Item -ItemType Directory -Force -Path $vendor | Out-Null

$files = @{
  "three.min.js" = "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"
  "OrbitControls.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"
  "CopyShader.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/CopyShader.js"
  "LuminosityHighPassShader.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/shaders/LuminosityHighPassShader.js"
  "EffectComposer.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/EffectComposer.js"
  "RenderPass.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/RenderPass.js"
  "ShaderPass.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/ShaderPass.js"
  "UnrealBloomPass.js" = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/postprocessing/UnrealBloomPass.js"
}

foreach ($name in $files.Keys) {
  Write-Host "Dang tai $name..."
  Invoke-WebRequest -Uri $files[$name] -OutFile (Join-Path $vendor $name)
}
Write-Host "XONG! Hay mo index-offline.html de chay 100% khong can mang." -ForegroundColor Green
