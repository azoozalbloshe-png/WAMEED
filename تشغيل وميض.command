#!/bin/zsh
cd "/Users/3zooz/مشاريع Python/مشاريع 2026" || exit 1
source ".venv/bin/activate"
python scripts/start_local.py

echo
echo "انتهى تشغيل وميض. اضغط أي زر للإغلاق."
read -k 1
