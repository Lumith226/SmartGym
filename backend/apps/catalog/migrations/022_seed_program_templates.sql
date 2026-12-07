-- Seed 2 additional program categories and 6 realistic workout program templates
INSERT INTO program_categories (id, name_vi, description_vi, sort_order, is_active)
VALUES
  ('lower_body_glutes', 'Thân dưới & Vóc dáng', 'Tập trung săn chắc mông, đùi và cân đối vóc dáng.', 4, true),
  ('core_recovery', 'Core & Phục hồi', 'Tăng sức mạnh lõi bụng, cải thiện tư thế và độ linh hoạt khớp.', 5, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO program_templates (
  id, title, subtitle, level, days_per_week, duration_weeks, focus,
  schedule, lifecycle, sort_order, equipment_summary, is_featured
)
VALUES
  (
    'dumbbell_beginner_3d',
    'Khởi đầu với Tạ đơn (3 ngày / tuần)',
    'Lộ trình toàn thân chỉ cần một cặp tạ đơn, lý tưởng cho người mới bắt đầu tập kháng lực tại nhà hoặc phòng gym.',
    'Người mới', 3, 6, 'Toàn thân & Nền tảng',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "Toàn thân A — Ngực, Chân & Tay trước", "durationMin": 40, "isRest": false,
        "exercises": [
          {"exerciseId": "dumbbell_goblet_squat", "slug": "goblet-squat-ta-don", "nameVi": "Goblet Squat với tạ đơn", "sets": 3, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "incline_dumbbell_press", "slug": "day-nguc-tren-ta-don", "nameVi": "Đẩy ngực trên với tạ đơn (Incline DB Press)", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "one_arm_dumbbell_row", "slug": "cheo-ta-don-mot-tay", "nameVi": "Chèo tạ đơn một tay (One-Arm DB Row)", "sets": 3, "targetReps": 10, "restSeconds": 75},
          {"exerciseId": "dumbbell_bicep_curl", "slug": "cuon-ta-don-tay-truoc", "nameVi": "Cuốn tạ đơn tay trước", "sets": 3, "targetReps": 12, "restSeconds": 60}
        ]
      },
      {"dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
        "title": "Toàn thân B — Vai, Đùi sau & Tay sau", "durationMin": 40, "isRest": false,
        "exercises": [
          {"exerciseId": "romanian_deadlift", "slug": "romanian-deadlift-dui-sau", "nameVi": "Romanian Deadlift (RDL)", "sets": 3, "targetReps": 12, "restSeconds": 90},
          {"exerciseId": "dumbbell_shoulder_press", "slug": "day-vai-ta-don", "nameVi": "Đẩy vai với tạ đơn (Dumbbell Shoulder Press)", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "overhead_dumbbell_tricep_ext", "slug": "duoi-tay-sau-qua-dau-ta-don", "nameVi": "Duỗi tay sau qua đầu với tạ đơn", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "russian_twist", "slug": "xoay-eo-russian-twist", "nameVi": "Xoay eo Russian Twist", "sets": 3, "targetReps": 16, "restSeconds": 45}
        ]
      },
      {"dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
        "title": "Toàn thân C — Mông, Vai ngang & Core", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "bulgarian_split_squat", "slug": "bulgarian-split-squat-ta-don", "nameVi": "Bulgarian Split Squat", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "dumbbell_chest_fly", "slug": "ep-nguc-ta-don-nam", "nameVi": "Ép ngực với tạ đơn nằm ghế (Dumbbell Fly)", "sets": 3, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "dumbbell_lateral_raise", "slug": "bay-vai-ngang-ta-don", "nameVi": "Bay vai ngang với tạ đơn (Lateral Raise)", "sets": 3, "targetReps": 15, "restSeconds": 60},
          {"exerciseId": "dumbbell_hammer_curl", "slug": "cuon-ta-bua-tay-truoc", "nameVi": "Cuốn tạ búa (Hammer Curl)", "sets": 3, "targetReps": 12, "restSeconds": 60}
        ]
      },
      {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 5, 'Tạ đơn · Ghế tập', false
  ),
  (
    'phul_4d',
    'PHUL 4 ngày (Sức mạnh & Phì đại)',
    'Giáo án kinh điển kết hợp 2 ngày tập Sức mạnh (Power) và 2 ngày Tăng cơ (Hypertrophy) cho thân trên và thân dưới.',
    'Trung bình', 4, 8, 'Sức mạnh & Tăng cơ',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "Upper Power — Thân trên Sức mạnh", "durationMin": 55, "isRest": false,
        "exercises": [
          {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 5, "restSeconds": 150},
          {"exerciseId": "barbell_bent_over_row", "slug": "cheo-thanh-don-gap-nguoi", "nameVi": "Chèo thanh đòn gập người (Barbell Row)", "sets": 4, "targetReps": 6, "restSeconds": 120},
          {"exerciseId": "dumbbell_shoulder_press", "slug": "day-vai-ta-don", "nameVi": "Đẩy vai với tạ đơn (Dumbbell Shoulder Press)", "sets": 3, "targetReps": 8, "restSeconds": 90},
          {"exerciseId": "barbell_bicep_curl", "slug": "cuon-thanh-don-tay-truoc", "nameVi": "Cuốn thanh đòn tay trước", "sets": 3, "targetReps": 8, "restSeconds": 75},
          {"exerciseId": "cable_tricep_pushdown", "slug": "day-cap-tay-sau", "nameVi": "Đẩy cáp tay sau (Rope Pushdown)", "sets": 3, "targetReps": 10, "restSeconds": 60}
        ]
      },
      {
        "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
        "title": "Lower Power — Thân dưới Sức mạnh", "durationMin": 55, "isRest": false,
        "exercises": [
          {"exerciseId": "barbell_back_squat", "slug": "squat-ganh-ta-don", "nameVi": "Squat gánh thanh đòn (Barbell Back Squat)", "sets": 4, "targetReps": 5, "restSeconds": 150},
          {"exerciseId": "romanian_deadlift", "slug": "romanian-deadlift-dui-sau", "nameVi": "Romanian Deadlift (RDL)", "sets": 4, "targetReps": 6, "restSeconds": 120},
          {"exerciseId": "leg_press_machine", "slug": "dap-dui-may-leg-press", "nameVi": "Đạp đùi máy (Leg Press)", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "standing_calf_raise", "slug": "nhon-bap-chan-dung", "nameVi": "Nhón bắp chân đứng (Standing Calf Raise)", "sets": 4, "targetReps": 12, "restSeconds": 60}
        ]
      },
      {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
        "title": "Upper Hypertrophy — Thân trên Phì đại", "durationMin": 55, "isRest": false,
        "exercises": [
          {"exerciseId": "incline_dumbbell_press", "slug": "day-nguc-tren-ta-don", "nameVi": "Đẩy ngực trên với tạ đơn (Incline DB Press)", "sets": 4, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "lat_pulldown", "slug": "keo-xo-may-lat-pulldown", "nameVi": "Kéo xô máy (Lat Pulldown)", "sets": 4, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "cable_chest_crossover", "slug": "keo-cap-ep-nguc", "nameVi": "Kéo cáp ép ngực (Cable Crossover)", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "seated_cable_row", "slug": "keo-cap-ngoi-lung-giua", "nameVi": "Kéo cáp ngồi (Seated Cable Row)", "sets": 3, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "dumbbell_lateral_raise", "slug": "bay-vai-ngang-ta-don", "nameVi": "Bay vai ngang với tạ đơn (Lateral Raise)", "sets": 4, "targetReps": 15, "restSeconds": 60}
        ]
      },
      {
        "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
        "title": "Lower Hypertrophy — Thân dưới Phì đại", "durationMin": 50, "isRest": false,
        "exercises": [
          {"exerciseId": "bulgarian_split_squat", "slug": "bulgarian-split-squat-ta-don", "nameVi": "Bulgarian Split Squat", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "leg_extension_machine", "slug": "da-dui-truoc-may", "nameVi": "Đá đùi trước với máy (Leg Extension)", "sets": 4, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "lying_leg_curl_machine", "slug": "moc-dui-sau-may", "nameVi": "Móc đùi sau với máy (Leg Curl)", "sets": 4, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "hanging_leg_raise", "slug": "treo-xa-nang-chan", "nameVi": "Treo xà nâng chân (Hanging Leg Raise)", "sets": 3, "targetReps": 12, "restSeconds": 60}
        ]
      },
      {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 6, 'Phòng gym đầy đủ', true
  ),
  (
    'bro_split_5d',
    'Chuyên sâu từng nhóm cơ (5 ngày / tuần)',
    'Mỗi buổi tập trung tối đa khối lượng cho 1 nhóm cơ riêng biệt: Ngực, Lưng, Vai, Chân và Tay.',
    'Nâng cao', 5, 8, 'Phì đại chuyên sâu',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "Ngày Ngực (Chest Day)", "durationMin": 50, "isRest": false,
        "exercises": [
          {"exerciseId": "barbell_bench_press", "slug": "barbell-bench-press", "nameVi": "Đẩy ngực nằm với thanh tạ", "sets": 4, "targetReps": 8, "restSeconds": 120},
          {"exerciseId": "incline_dumbbell_press", "slug": "day-nguc-tren-ta-don", "nameVi": "Đẩy ngực trên với tạ đơn (Incline DB Press)", "sets": 4, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "dumbbell_chest_fly", "slug": "ep-nguc-ta-don-nam", "nameVi": "Ép ngực với tạ đơn nằm ghế (Dumbbell Fly)", "sets": 3, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "cable_chest_crossover", "slug": "keo-cap-ep-nguc", "nameVi": "Kéo cáp ép ngực (Cable Crossover)", "sets": 3, "targetReps": 15, "restSeconds": 60}
        ]
      },
      {
        "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
        "title": "Ngày Lưng Xô (Back Day)", "durationMin": 50, "isRest": false,
        "exercises": [
          {"exerciseId": "pull_up", "slug": "pull-up", "nameVi": "Hít xà đơn", "sets": 4, "targetReps": 8, "restSeconds": 120},
          {"exerciseId": "barbell_bent_over_row", "slug": "cheo-thanh-don-gap-nguoi", "nameVi": "Chèo thanh đòn gập người (Barbell Row)", "sets": 4, "targetReps": 8, "restSeconds": 120},
          {"exerciseId": "lat_pulldown", "slug": "keo-xo-may-lat-pulldown", "nameVi": "Kéo xô máy (Lat Pulldown)", "sets": 3, "targetReps": 12, "restSeconds": 90},
          {"exerciseId": "seated_cable_row", "slug": "keo-cap-ngoi-lung-giua", "nameVi": "Kéo cáp ngồi (Seated Cable Row)", "sets": 3, "targetReps": 12, "restSeconds": 75}
        ]
      },
      {
        "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
        "title": "Ngày Vai (Shoulder Day)", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "dumbbell_shoulder_press", "slug": "day-vai-ta-don", "nameVi": "Đẩy vai với tạ đơn (Dumbbell Shoulder Press)", "sets": 4, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "dumbbell_lateral_raise", "slug": "bay-vai-ngang-ta-don", "nameVi": "Bay vai ngang với tạ đơn (Lateral Raise)", "sets": 4, "targetReps": 15, "restSeconds": 60},
          {"exerciseId": "dumbbell_rear_delt_fly", "slug": "bay-vai-sau-ta-don", "nameVi": "Bay vai sau với tạ đơn (Rear Delt Fly)", "sets": 4, "targetReps": 15, "restSeconds": 60},
          {"exerciseId": "cable_face_pull", "slug": "keo-cap-ve-mat-face-pull", "nameVi": "Kéo cáp về mặt (Face Pull)", "sets": 3, "targetReps": 15, "restSeconds": 60}
        ]
      },
      {
        "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
        "title": "Ngày Chân (Leg Day)", "durationMin": 55, "isRest": false,
        "exercises": [
          {"exerciseId": "barbell_back_squat", "slug": "squat-ganh-ta-don", "nameVi": "Squat gánh thanh đòn (Barbell Back Squat)", "sets": 4, "targetReps": 8, "restSeconds": 150},
          {"exerciseId": "romanian_deadlift", "slug": "romanian-deadlift-dui-sau", "nameVi": "Romanian Deadlift (RDL)", "sets": 4, "targetReps": 10, "restSeconds": 120},
          {"exerciseId": "leg_extension_machine", "slug": "da-dui-truoc-may", "nameVi": "Đá đùi trước với máy (Leg Extension)", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "lying_leg_curl_machine", "slug": "moc-dui-sau-may", "nameVi": "Móc đùi sau với máy (Leg Curl)", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "standing_calf_raise", "slug": "nhon-bap-chan-dung", "nameVi": "Nhón bắp chân đứng (Standing Calf Raise)", "sets": 4, "targetReps": 15, "restSeconds": 45}
        ]
      },
      {
        "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
        "title": "Ngày Tay & Bụng (Arms & Abs)", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "barbell_bicep_curl", "slug": "cuon-thanh-don-tay-truoc", "nameVi": "Cuốn thanh đòn tay trước", "sets": 4, "targetReps": 10, "restSeconds": 75},
          {"exerciseId": "cable_tricep_pushdown", "slug": "day-cap-tay-sau", "nameVi": "Đẩy cáp tay sau (Rope Pushdown)", "sets": 4, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "dumbbell_hammer_curl", "slug": "cuon-ta-bua-tay-truoc", "nameVi": "Cuốn tạ búa (Hammer Curl)", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "overhead_dumbbell_tricep_ext", "slug": "duoi-tay-sau-qua-dau-ta-don", "nameVi": "Duỗi tay sau qua đầu với tạ đơn", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "wrist_curl_dumbbell", "slug": "cuon-co-tay-ta-don", "nameVi": "Cuốn cổ tay với tạ đơn", "sets": 3, "targetReps": 15, "restSeconds": 45}
        ]
      },
      {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 7, 'Phòng gym đầy đủ', false
  ),
  (
    'hiit_fat_burn_4d',
    'HIIT Đốt mỡ 20 phút tại nhà (4 ngày)',
    'Các buổi tập cường độ cao ngắt quãng giúp đốt calo tối đa trong thời gian ngắn mà không cần dụng cụ.',
    'Mọi cấp độ', 4, 4, 'Đốt mỡ & Tim mạch',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "HIIT Toàn thân A", "durationMin": 20, "isRest": false,
        "exercises": [
          {"exerciseId": "jumping_jacks", "slug": "jumping-jacks", "nameVi": "Bật nhảy dang tay chân", "sets": 4, "targetDurationSeconds": 40, "restSeconds": 20},
          {"exerciseId": "squat_jump", "slug": "squat-jump", "nameVi": "Squat bật nhảy", "sets": 4, "targetReps": 12, "restSeconds": 30},
          {"exerciseId": "mountain_climbers", "slug": "leo-nui-mountain-climbers", "nameVi": "Leo núi tại chỗ (Mountain Climbers)", "sets": 4, "targetDurationSeconds": 35, "restSeconds": 25},
          {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 3, "targetReps": 12, "restSeconds": 30}
        ]
      },
      {
        "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
        "title": "HIIT Core & Eo", "durationMin": 20, "isRest": false,
        "exercises": [
          {"exerciseId": "mountain_climbers", "slug": "leo-nui-mountain-climbers", "nameVi": "Leo núi tại chỗ (Mountain Climbers)", "sets": 4, "targetDurationSeconds": 40, "restSeconds": 20},
          {"exerciseId": "russian_twist", "slug": "xoay-eo-russian-twist", "nameVi": "Xoay eo Russian Twist", "sets": 4, "targetReps": 20, "restSeconds": 30},
          {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 30},
          {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 30}
        ]
      },
      {"dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
        "title": "HIIT Thân dưới & Sức bền", "durationMin": 25, "isRest": false,
        "exercises": [
          {"exerciseId": "bodyweight_squat", "slug": "squat-khong-ta", "nameVi": "Squat không tạ", "sets": 4, "targetReps": 20, "restSeconds": 30},
          {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 4, "targetReps": 16, "restSeconds": 30},
          {"exerciseId": "squat_jump", "slug": "squat-jump", "nameVi": "Squat bật nhảy", "sets": 3, "targetReps": 12, "restSeconds": 35},
          {"exerciseId": "jumping_jacks", "slug": "jumping-jacks", "nameVi": "Bật nhảy dang tay chân", "sets": 4, "targetDurationSeconds": 45, "restSeconds": 20}
        ]
      },
      {"dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6,
        "title": "HIIT Tổng hợp cuối tuần", "durationMin": 25, "isRest": false,
        "exercises": [
          {"exerciseId": "jumping_jacks", "slug": "jumping-jacks", "nameVi": "Bật nhảy dang tay chân", "sets": 4, "targetDurationSeconds": 45, "restSeconds": 20},
          {"exerciseId": "push_up", "slug": "push-up", "nameVi": "Chống đẩy tiêu chuẩn", "sets": 4, "targetReps": 12, "restSeconds": 30},
          {"exerciseId": "mountain_climbers", "slug": "leo-nui-mountain-climbers", "nameVi": "Leo núi tại chỗ (Mountain Climbers)", "sets": 4, "targetDurationSeconds": 40, "restSeconds": 20},
          {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 30}
        ]
      },
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 8, 'Không cần tạ (Bodyweight)', false
  ),
  (
    'glutes_legs_3d',
    'Tập trung Mông & Đùi (3 ngày / tuần)',
    'Chuyên sâu vòng 3 săn chắc, đùi thon khỏe kết hợp giữ dáng thân trên hài hòa.',
    'Mọi cấp độ', 3, 6, 'Mông & Thân dưới',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "Mông & Đùi trước", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "dumbbell_goblet_squat", "slug": "goblet-squat-ta-don", "nameVi": "Goblet Squat với tạ đơn", "sets": 4, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "bulgarian_split_squat", "slug": "bulgarian-split-squat-ta-don", "nameVi": "Bulgarian Split Squat", "sets": 3, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60},
          {"exerciseId": "leg_extension_machine", "slug": "da-dui-truoc-may", "nameVi": "Đá đùi trước với máy (Leg Extension)", "sets": 3, "targetReps": 15, "restSeconds": 60}
        ]
      },
      {"dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
        "title": "Mông & Đùi sau", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "romanian_deadlift", "slug": "romanian-deadlift-dui-sau", "nameVi": "Romanian Deadlift (RDL)", "sets": 4, "targetReps": 10, "restSeconds": 90},
          {"exerciseId": "lying_leg_curl_machine", "slug": "moc-dui-sau-may", "nameVi": "Móc đùi sau với máy (Leg Curl)", "sets": 4, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "alternating_single_leg_glute_bridge", "slug": "alternating-single-leg-glute-bridge", "nameVi": "Nâng hông một chân luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 60},
          {"exerciseId": "standing_calf_raise", "slug": "nhon-bap-chan-dung", "nameVi": "Nhón bắp chân đứng (Standing Calf Raise)", "sets": 3, "targetReps": 15, "restSeconds": 45}
        ]
      },
      {"dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {
        "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
        "title": "Thân dưới tổng hợp & Eo", "durationMin": 45, "isRest": false,
        "exercises": [
          {"exerciseId": "leg_press_machine", "slug": "dap-dui-may-leg-press", "nameVi": "Đạp đùi máy (Leg Press)", "sets": 4, "targetReps": 12, "restSeconds": 90},
          {"exerciseId": "alternating_forward_lunges", "slug": "alternating-forward-lunges", "nameVi": "Chùng chân về trước luân phiên", "sets": 3, "targetReps": 12, "restSeconds": 75},
          {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 4, "targetReps": 15, "restSeconds": 60},
          {"exerciseId": "russian_twist", "slug": "xoay-eo-russian-twist", "nameVi": "Xoay eo Russian Twist", "sets": 3, "targetReps": 16, "restSeconds": 45}
        ]
      },
      {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 9, 'Tạ đơn · Máy tập · Ghế', true
  ),
  (
    'core_mobility_daily',
    'Core & Phục hồi tư thế (5 ngày / tuần)',
    'Chuỗi bài 15 phút tăng sức mạnh bụng, giảm đau mỏi vai gáy và cải thiện tư thế cho dân văn phòng.',
    'Mọi cấp độ', 5, 4, 'Core & Linh hoạt',
    '[
      {
        "dayIndex": 0, "shortLabel": "T2", "fullLabel": "Thứ Hai", "weekday": 1,
        "title": "Ổn định Core & Mở vai", "durationMin": 15, "isRest": false,
        "exercises": [
          {"exerciseId": "dead_bug", "slug": "dead-bug", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 45},
          {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45},
          {"exerciseId": "resistance_band_pull_apart", "slug": "keo-day-khang-luc-mo-vai", "nameVi": "Kéo dây kháng lực mở vai (Band Pull-Apart)", "sets": 3, "targetReps": 15, "restSeconds": 45}
        ]
      },
      {
        "dayIndex": 1, "shortLabel": "T3", "fullLabel": "Thứ Ba", "weekday": 2,
        "title": "Eo thon & Bụng dưới", "durationMin": 15, "isRest": false,
        "exercises": [
          {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 45},
          {"exerciseId": "russian_twist", "slug": "xoay-eo-russian-twist", "nameVi": "Xoay eo Russian Twist", "sets": 3, "targetReps": 20, "restSeconds": 45},
          {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 45}
        ]
      },
      {
        "dayIndex": 2, "shortLabel": "T4", "fullLabel": "Thứ Tư", "weekday": 3,
        "title": "Phục hồi lưng & Hông", "durationMin": 15, "isRest": false,
        "exercises": [
          {"exerciseId": "glute_bridge", "slug": "glute-bridge", "nameVi": "Nâng hông cây cầu", "sets": 3, "targetReps": 15, "restSeconds": 45},
          {"exerciseId": "resistance_band_pull_apart", "slug": "keo-day-khang-luc-mo-vai", "nameVi": "Kéo dây kháng lực mở vai (Band Pull-Apart)", "sets": 3, "targetReps": 15, "restSeconds": 45},
          {"exerciseId": "high_plank", "slug": "high-plank", "nameVi": "Plank chống thẳng tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45}
        ]
      },
      {
        "dayIndex": 3, "shortLabel": "T5", "fullLabel": "Thứ Năm", "weekday": 4,
        "title": "Core toàn diện", "durationMin": 15, "isRest": false,
        "exercises": [
          {"exerciseId": "dead_bug", "slug": "dead-bug", "nameVi": "Dead Bug duỗi chéo tay chân", "sets": 3, "targetReps": 12, "restSeconds": 45},
          {"exerciseId": "mountain_climbers", "slug": "leo-nui-mountain-climbers", "nameVi": "Leo núi tại chỗ (Mountain Climbers)", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 45},
          {"exerciseId": "elbow_plank", "slug": "elbow-plank", "nameVi": "Plank chống khuỷu tay", "sets": 3, "targetDurationSeconds": 45, "restSeconds": 45}
        ]
      },
      {
        "dayIndex": 4, "shortLabel": "T6", "fullLabel": "Thứ Sáu", "weekday": 5,
        "title": "Thả lỏng vai & Bụng", "durationMin": 15, "isRest": false,
        "exercises": [
          {"exerciseId": "resistance_band_pull_apart", "slug": "keo-day-khang-luc-mo-vai", "nameVi": "Kéo dây kháng lực mở vai (Band Pull-Apart)", "sets": 3, "targetReps": 15, "restSeconds": 45},
          {"exerciseId": "side_plank", "slug": "side-plank", "nameVi": "Plank nghiêng chống khuỷu", "sets": 3, "targetDurationSeconds": 35, "restSeconds": 45},
          {"exerciseId": "reverse_crunch", "slug": "reverse-crunch", "nameVi": "Gập bụng ngược", "sets": 3, "targetReps": 15, "restSeconds": 45}
        ]
      },
      {"dayIndex": 5, "shortLabel": "T7", "fullLabel": "Thứ Bảy", "weekday": 6, "title": "Nghỉ phục hồi", "durationMin": 0, "isRest": true, "exercises": []},
      {"dayIndex": 6, "shortLabel": "CN", "fullLabel": "Chủ Nhật", "weekday": 7, "title": "Nghỉ hoàn toàn", "durationMin": 0, "isRest": true, "exercises": []}
    ]'::jsonb,
    'PUBLISHED', 10, 'Thảm tập · Dây kháng lực', false
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO program_template_categories (template_id, category_id)
SELECT t.id, c.id
FROM (VALUES
  ('dumbbell_beginner_3d', 'for_beginners'),
  ('dumbbell_beginner_3d', 'home_fitness'),
  ('phul_4d', 'muscle_strength'),
  ('bro_split_5d', 'muscle_strength'),
  ('hiit_fat_burn_4d', 'home_fitness'),
  ('hiit_fat_burn_4d', 'for_beginners'),
  ('glutes_legs_3d', 'lower_body_glutes'),
  ('glutes_legs_3d', 'for_beginners'),
  ('core_mobility_daily', 'core_recovery'),
  ('core_mobility_daily', 'home_fitness')
) AS v(tid, cid)
JOIN program_templates t ON t.id = v.tid
JOIN program_categories c ON c.id = v.cid
ON CONFLICT DO NOTHING;
