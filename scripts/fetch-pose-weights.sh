#!/usr/bin/env bash
# Downloads the Pose weights (not tracked on this branch) from the branch where they were published.
set -euo pipefail
cd "$(dirname "$0")/.."
commit=539e34b
dir=smart_gym_test_rtmpose_v4/weights
out=backend/apps/pose/engine/source/$dir
git cat-file -e "$commit^{commit}" 2>/dev/null || git fetch origin Tùng
git ls-tree --name-only "$commit" "$dir/" | grep '\.onnx$' | while read -r file; do
  target="$out/${file##*/}"
  if [ ! -f "$target" ] || [ "$(git hash-object --no-filters "$target")" != "$(git rev-parse "$commit:$file")" ]; then
    git cat-file blob "$commit:$file" > "$target.part" && mv "$target.part" "$target"
  fi
done
echo "Pose weights ready in $out"
