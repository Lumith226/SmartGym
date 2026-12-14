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
# Push-up runs the epoch 27 model, which the model team published under models/v4 (not weights/) at this commit.
# It replaces the weights/ copy fetched above; its hash must match backend/apps/pose/data/models.json.
pushup_commit=08b4eb3275bc3f7bded533715749c14ddc61f24d
pushup_hash=0af90fad5aa993c4d651a5f85d02b20afb79c5350f951c72a948e021b6647a96
pushup_file=best_stgcnpp_pushup_v4_multihead.onnx
git cat-file -e "$pushup_commit^{commit}" 2>/dev/null || git fetch origin Tùng
git cat-file blob "$pushup_commit:models/v4/$pushup_file" > "$out/$pushup_file.part"
if [ "$(sha256sum "$out/$pushup_file.part" | cut -d' ' -f1)" != "$pushup_hash" ]; then
  rm -f "$out/$pushup_file.part"
  echo "Push-up weights hash mismatch; not installed" >&2
  exit 1
fi
mv "$out/$pushup_file.part" "$out/$pushup_file"
echo "Pose weights ready in $out"
