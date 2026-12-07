#!/usr/bin/env bash
# Tải sẵn 8 file Three.js r128 vào thư mục vendor/ để chạy 100% OFFLINE bằng index-offline.html
set -e
cd "$(dirname "$0")/.."
mkdir -p vendor
curl -fsSL "https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js" -o vendor/three.min.js
BASE="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js"
curl -fsSL "$BASE/controls/OrbitControls.js" -o vendor/OrbitControls.js
curl -fsSL "$BASE/shaders/CopyShader.js" -o vendor/CopyShader.js
curl -fsSL "$BASE/shaders/LuminosityHighPassShader.js" -o vendor/LuminosityHighPassShader.js
curl -fsSL "$BASE/postprocessing/EffectComposer.js" -o vendor/EffectComposer.js
curl -fsSL "$BASE/postprocessing/RenderPass.js" -o vendor/RenderPass.js
curl -fsSL "$BASE/postprocessing/ShaderPass.js" -o vendor/ShaderPass.js
curl -fsSL "$BASE/postprocessing/UnrealBloomPass.js" -o vendor/UnrealBloomPass.js
echo "XONG! Mở index-offline.html để chạy hoàn toàn không cần mạng."
