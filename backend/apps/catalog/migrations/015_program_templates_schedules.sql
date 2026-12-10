UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Toàn thân A — Đùi, Ngực & Core", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "bodyweight_squat", "slug": "squat-khong-ta", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 12, "restSeconds": 90},
      {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 60}
    ]
  },
  {"dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2, "title": "Nghỉ phục hồi chủ động", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
    "title": "Toàn thân B — Lưng xô, Mông & Bụng", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "alternating_single_leg_glute_bridge", "slug": "alternating-single-leg-glute-bridge", "nameVi": "Nâng hông một chân luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "yoga_push_up", "slug": "yoga-push-up", "nameVi": "Chống đẩy Yoga", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {"dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4, "title": "Nghỉ phục hồi chủ động", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Toàn thân C — Sức mạnh & Sức bền", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "bodyweight_good_morning", "slug": "bodyweight-good-morning", "nameVi": "Good Morning không tạ", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "squat_jump", "slug": "squat-jump", "nameVi": "Squat bật nhảy", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 60}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ ngơi & Giãn cơ nhẹ", "durationMin": 20, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'full_body' AND schedule = '[]'::jsonb;

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Thân trên A — Đẩy ngực & Kéo xà", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 3, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "high_plank", "slug": "high-plank", "nameVi": "Plank chống thẳng tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Thân dưới A — Đùi trước & Mông", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "bodyweight_squat", "slug": "squat-khong-ta", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 90},
      {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "dead_bug", "slug": "dead-bug", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 60}
    ]
  },
  {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ phục hồi", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "Thân trên B — Vai, Ngực & Core", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "yoga_push_up", "slug": "yoga-push-up", "nameVi": "Chống đẩy Yoga", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "spiderman_push_up", "slug": "spiderman-push-up", "nameVi": "Chống đẩy Người Nhện", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 3, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "alternating_v_ups", "slug": "alternating-v-ups", "nameVi": "Gập bụng chữ V luân phiên", "sets": 3, "targetReps": 14, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Thân dưới B — Đùi sau & Bùng nổ", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "bodyweight_good_morning", "slug": "bodyweight-good-morning", "nameVi": "Good Morning không tạ", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "glute_hamstring_walkout", "slug": "glute-hamstring-walkout", "nameVi": "Bước chân từ tư thế cây cầu", "sets": 3, "targetReps": 10, "restSeconds": 75},
      {"exerciseId": "alternating_lateral_lunge", "slug": "alternating-lateral-lunge", "nameVi": "Chùng chân sang ngang luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 60}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ ngơi & Giãn cơ", "durationMin": 20, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'upper_lower' AND schedule = '[]'::jsonb;

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Push A — Ngực, Vai & Tay sau", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "yoga_push_up", "slug": "yoga-push-up", "nameVi": "Chống đẩy Yoga", "sets": 3, "targetReps": 10, "restSeconds": 75}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Pull A — Lưng xô & Core", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "inchworm", "slug": "inchworm", "nameVi": "Động tác bò sâu đo", "sets": 3, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
    "title": "Legs A — Đùi & Mông", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "bodyweight_squat", "slug": "squat-khong-ta", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 90},
      {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "Push B — Sức bền thân trên", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "spiderman_push_up", "slug": "spiderman-push-up", "nameVi": "Chống đẩy Người Nhện", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 10, "restSeconds": 120},
      {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 50, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Pull B — Xô & Ổn định thân", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 4, "targetReps": 8, "restSeconds": 120},
      {"exerciseId": "bodyweight_good_morning", "slug": "bodyweight-good-morning", "nameVi": "Good Morning không tạ", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "dead_bug", "slug": "dead-bug", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6,
    "title": "Legs B — Đùi sau & Bùng nổ", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "squat_jump", "slug": "squat-jump", "nameVi": "Squat bật nhảy", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "alternating_lateral_lunge", "slug": "alternating-lateral-lunge", "nameVi": "Chùng chân sang ngang luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "glute_hamstring_walkout", "slug": "glute-hamstring-walkout", "nameVi": "Bước chân từ tư thế cây cầu", "sets": 3, "targetReps": 10, "restSeconds": 75}
    ]
  },
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'push_pull_legs' AND schedule = '[]'::jsonb;

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Đốt mỡ toàn thân A — Không cần tạ", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "jumping_jacks", "slug": "jumping-jacks", "nameVi": "Nhảy dang tay chân", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
      {"exerciseId": "bodyweight_squat", "slug": "squat-khong-ta", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "knee_push_up", "slug": "knee-push-up", "nameVi": "Chống đẩy quỳ gối", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "mountain_climbers", "slug": "mountain-climbers", "nameVi": "Leo núi tại chỗ", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Core & Mông tại nhà", "durationMin": 30, "isRest": false,
    "exercises": [
      {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 45},
      {"exerciseId": "fire_hydrant", "slug": "fire-hydrant", "nameVi": "Quỳ nâng gối sang ngang", "sets": 3, "targetReps": 15, "restSeconds": 45},
      {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
      {"exerciseId": "dead_bug", "slug": "dead-bug", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 45}
    ]
  },
  {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ & Giãn cơ nhẹ", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "HIIT Tim mạch & Sức bền", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "high_knees", "slug": "high-knees", "nameVi": "Chạy nâng cao đùi tại chỗ", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45},
      {"exerciseId": "burpee", "slug": "burpee", "nameVi": "Burpee có chống đẩy", "sets": 3, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "jumping_lunges", "slug": "jumping-lunges", "nameVi": "Nhảy đổi chân chùng gối", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 45}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Toàn thân B — Thân trên & Chân", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "alternating_single_leg_glute_bridge", "slug": "alternating-single-leg-glute-bridge", "nameVi": "Nâng hông một chân luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 45},
      {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 45}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 15, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'home_no_equip' AND schedule = '[]'::jsonb;
