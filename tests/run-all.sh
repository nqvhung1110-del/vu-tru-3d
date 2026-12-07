#!/usr/bin/env bash
# Chạy toàn bộ test (mất ~6-8 phút vì render phần mềm). Cần: node, python3 + playwright, three@0.128.0.
#   THREE_ROOT=/đường/dẫn/node_modules/three/ bash tests/run-all.sh
# Mỗi test có thể chạy riêng; nếu môi trường giới hạn thời gian mỗi lệnh (~300 s) thì chạy từng dòng.
set -u; cd "$(dirname "$0")/.."; export THREE_ROOT="${THREE_ROOT:-/home/claude/vendor/node_modules/three/}"
for f in js/*.js; do node --check "$f" || { echo "LỖI CÚ PHÁP $f"; exit 1; }; done
node tests/verify.js            # công thức: Kerr, Roche, xưởng hành tinh, HZ, va chạm góc
node tests/verify-nbody-fast.js # N-body nhanh == vét cạn; sai số cây Barnes–Hut
node tests/bench-nbody.js       # benchmark N-body ở 100 / 400 / 1000 / 2000 vật thể
python3 tests/browser-full.py   # mọi cảnh, shader, HZ, xưởng, va chạm xiên, kéo thả, điện ảnh (ERRORS [] là sạch)
python3 tests/browser-planetlab.py
python3 tests/browser-undo.py   # hoàn tác/làm lại, tự lưu, ẩn tab, phím tắt, trợ năng (TỔNG: ĐẠT)
# So hai phiên bản có tất định không (dùng sau khi refactor): 
#   python3 tests/snapshot.py <thư_mục_bản_cũ> /tmp/a.json ; python3 tests/snapshot.py . /tmp/b.json ; so sánh hai file JSON
