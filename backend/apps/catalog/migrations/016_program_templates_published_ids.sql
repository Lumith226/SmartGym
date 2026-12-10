UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Toàn thân A — Đùi, Ngực & Core", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_bodyweight_squat", "slug": "squat-khong-ta-repdb", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 12, "restSeconds": 90},
      {"exerciseId": "repdb_push_up", "slug": "push-up-repdb", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_jumping_lunges", "slug": "jumping-lunges-repdb", "nameVi": "Nhảy đổi chân chùng gối", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "repdb_elbow_plank", "slug": "elbow-plank-repdb", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 60}
    ]
  },
  {"dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2, "title": "Nghỉ phục hồi chủ động", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
    "title": "Toàn thân B — Mông, Đùi sau & Bụng", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_bodyweight_good_morning", "slug": "bodyweight-good-morning-repdb", "nameVi": "Good Morning không tạ", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "repdb_glute_bridge", "slug": "glute-bridge-repdb", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "repdb_spiderman_push_up", "slug": "spiderman-push-up-repdb", "nameVi": "Chống đẩy Người Nhện", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_reverse_crunch", "slug": "reverse-crunch-repdb", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {"dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4, "title": "Nghỉ phục hồi chủ động", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Toàn thân C — Sức mạnh & Bùng nổ", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_squat_jump", "slug": "squat-jump-repdb", "nameVi": "Squat bật nhảy", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_burpee", "slug": "burpee-repdb", "nameVi": "Burpee có chống đẩy", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_inchworm", "slug": "inchworm-repdb", "nameVi": "Động tác bò sâu đo", "sets": 3, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "repdb_side_plank", "slug": "side-plank-repdb", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 60}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ ngơi & Giãn cơ nhẹ", "durationMin": 20, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'full_body';

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Thân trên A — Đẩy ngực & Ổn định thân", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_push_up", "slug": "push-up-repdb", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 12, "restSeconds": 90},
      {"exerciseId": "repdb_spiderman_push_up", "slug": "spiderman-push-up-repdb", "nameVi": "Chống đẩy Người Nhện", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_inchworm", "slug": "inchworm-repdb", "nameVi": "Động tác bò sâu đo", "sets": 3, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "repdb_high_plank", "slug": "high-plank-repdb", "nameVi": "Plank chống thẳng tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Thân dưới A — Đùi trước & Mông", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_bodyweight_squat", "slug": "squat-khong-ta-repdb", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 90},
      {"exerciseId": "repdb_jumping_lunges", "slug": "jumping-lunges-repdb", "nameVi": "Nhảy đổi chân chùng gối", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "repdb_glute_bridge", "slug": "glute-bridge-repdb", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "repdb_dead_bug", "slug": "dead-bug-repdb", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 60}
    ]
  },
  {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ phục hồi", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "Thân trên B — Vai, Ngực & Core", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_knee_push_up", "slug": "knee-push-up-repdb", "nameVi": "Chống đẩy quỳ gối", "sets": 4, "targetReps": 15, "restSeconds": 75},
      {"exerciseId": "repdb_burpee", "slug": "burpee-repdb", "nameVi": "Burpee có chống đẩy", "sets": 3, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_mountain_climbers", "slug": "mountain-climbers-repdb", "nameVi": "Leo núi tại chỗ", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 60},
      {"exerciseId": "repdb_reverse_crunch", "slug": "reverse-crunch-repdb", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Thân dưới B — Đùi sau & Bùng nổ", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_bodyweight_good_morning", "slug": "bodyweight-good-morning-repdb", "nameVi": "Good Morning không tạ", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "repdb_squat_jump", "slug": "squat-jump-repdb", "nameVi": "Squat bật nhảy", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_fire_hydrant", "slug": "fire-hydrant-repdb", "nameVi": "Quỳ nâng gối sang ngang", "sets": 3, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "repdb_side_plank", "slug": "side-plank-repdb", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 60}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ ngơi & Giãn cơ", "durationMin": 20, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'upper_lower';

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Push A — Ngực, Vai & Tay sau", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_push_up", "slug": "push-up-repdb", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 12, "restSeconds": 90},
      {"exerciseId": "repdb_spiderman_push_up", "slug": "spiderman-push-up-repdb", "nameVi": "Chống đẩy Người Nhện", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_knee_push_up", "slug": "knee-push-up-repdb", "nameVi": "Chống đẩy quỳ gối", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Pull & Core A — Chuỗi sau & Bụng", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_inchworm", "slug": "inchworm-repdb", "nameVi": "Động tác bò sâu đo", "sets": 4, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "repdb_bodyweight_good_morning", "slug": "bodyweight-good-morning-repdb", "nameVi": "Good Morning không tạ", "sets": 4, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "repdb_reverse_crunch", "slug": "reverse-crunch-repdb", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
    "title": "Legs A — Đùi & Mông", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_bodyweight_squat", "slug": "squat-khong-ta-repdb", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 90},
      {"exerciseId": "repdb_jumping_lunges", "slug": "jumping-lunges-repdb", "nameVi": "Nhảy đổi chân chùng gối", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "repdb_glute_bridge", "slug": "glute-bridge-repdb", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "Push B — Sức bền thân trên", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_burpee", "slug": "burpee-repdb", "nameVi": "Burpee có chống đẩy", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_push_up", "slug": "push-up-repdb", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 12, "restSeconds": 75},
      {"exerciseId": "repdb_elbow_plank", "slug": "elbow-plank-repdb", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 50, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Pull & Core B — Ổn định cột sống", "durationMin": 45, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_cobra_pose", "slug": "cobra-pose-repdb", "nameVi": "Tư thế rắn hổ mang", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45},
      {"exerciseId": "repdb_dead_bug", "slug": "dead-bug-repdb", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 4, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "repdb_side_plank", "slug": "side-plank-repdb", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 60}
    ]
  },
  {
    "dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6,
    "title": "Legs B — Đùi sau & Bùng nổ", "durationMin": 50, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_squat_jump", "slug": "squat-jump-repdb", "nameVi": "Squat bật nhảy", "sets": 4, "targetReps": 10, "restSeconds": 90},
      {"exerciseId": "repdb_fire_hydrant", "slug": "fire-hydrant-repdb", "nameVi": "Quỳ nâng gối sang ngang", "sets": 3, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "repdb_glute_bridge", "slug": "glute-bridge-repdb", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60}
    ]
  },
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'push_pull_legs';

UPDATE program_templates
SET schedule = '[
  {
    "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
    "title": "Đốt mỡ toàn thân A — Không cần tạ", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_jumping_jacks", "slug": "jumping-jacks-repdb", "nameVi": "Nhảy dang tay chân", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
      {"exerciseId": "repdb_bodyweight_squat", "slug": "squat-khong-ta-repdb", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 15, "restSeconds": 60},
      {"exerciseId": "repdb_knee_push_up", "slug": "knee-push-up-repdb", "nameVi": "Chống đẩy quỳ gối", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "repdb_mountain_climbers", "slug": "mountain-climbers-repdb", "nameVi": "Leo núi tại chỗ", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45}
    ]
  },
  {
    "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
    "title": "Core & Mông tại nhà", "durationMin": 30, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_glute_bridge", "slug": "glute-bridge-repdb", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 45},
      {"exerciseId": "repdb_fire_hydrant", "slug": "fire-hydrant-repdb", "nameVi": "Quỳ nâng gối sang ngang", "sets": 3, "targetReps": 15, "restSeconds": 45},
      {"exerciseId": "repdb_elbow_plank", "slug": "elbow-plank-repdb", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
      {"exerciseId": "repdb_dead_bug", "slug": "dead-bug-repdb", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 45}
    ]
  },
  {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ & Giãn cơ nhẹ", "durationMin": 15, "isRest": true, "exercises": []},
  {
    "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
    "title": "HIIT Tim mạch & Sức bền", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_high_knees", "slug": "high-knees-repdb", "nameVi": "Chạy nâng cao đùi tại chỗ", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45},
      {"exerciseId": "repdb_burpee", "slug": "burpee-repdb", "nameVi": "Burpee có chống đẩy", "sets": 3, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "repdb_jumping_lunges", "slug": "jumping-lunges-repdb", "nameVi": "Nhảy đổi chân chùng gối", "sets": 3, "targetReps": 12, "restSeconds": 60},
      {"exerciseId": "repdb_side_plank", "slug": "side-plank-repdb", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 45}
    ]
  },
  {
    "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
    "title": "Toàn thân B — Thân trên & Chân", "durationMin": 35, "isRest": false,
    "exercises": [
      {"exerciseId": "repdb_push_up", "slug": "push-up-repdb", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 10, "restSeconds": 60},
      {"exerciseId": "repdb_butt_kicks", "slug": "butt-kicks-repdb", "nameVi": "Chạy gót chạm mông", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
      {"exerciseId": "repdb_downward_dog", "slug": "downward-dog-repdb", "nameVi": "Tư thế chó úp mặt", "sets": 3, "targetDurationSeconds": 40, "restSeconds": 45},
      {"exerciseId": "repdb_reverse_crunch", "slug": "reverse-crunch-repdb", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 45}
    ]
  },
  {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 15, "isRest": true, "exercises": []},
  {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
]'::jsonb, updated_at = now()
WHERE id = 'home_no_equip';
