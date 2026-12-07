-- Seed 4 standard gym equipment items and 30 real gym exercises covering all 16 muscle groups
INSERT INTO equipment (id, label_vi, slug, lifecycle)
VALUES
  ('dumbbell', 'Tạ đơn', 'ta-don', 'PUBLISHED'),
  ('cable', 'Máy kéo cáp', 'may-keo-cap', 'PUBLISHED'),
  ('machine', 'Máy tập khối', 'may-tap-khoi', 'PUBLISHED'),
  ('resistance_band', 'Dây kháng lực', 'day-khang-luc', 'PUBLISHED')
ON CONFLICT (id) DO NOTHING;

DO $$
DECLARE
  items jsonb := '[
    {
      "id": "dumbbell_bicep_curl",
      "slug": "cuon-ta-don-tay-truoc",
      "nameVi": "Cuốn tạ đơn tay trước",
      "nameEn": "Dumbbell Bicep Curl",
      "summary": "Bài tập cô lập cơ nhị đầu (tay trước) bằng tạ đơn giúp phát triển độ dày và sức mạnh cánh tay.",
      "primaryMuscleIds": ["biceps"],
      "secondaryMuscleIds": ["forearms"],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Đứng thẳng, hai chân rộng bằng vai, mỗi tay cầm một quả tạ đơn để xuôi theo thân, lòng bàn tay hướng về phía trước.",
        "Giữ cố định khuỷu tay sát hai bên sườn, siết cơ tay trước và cuốn tạ lên ngang vai.",
        "Dừng lại 1 giây ở đỉnh để siết chặt cơ nhị đầu, thở ra.",
        "Hạ tạ xuống từ từ có kiểm soát về vị trí ban đầu, hít vào."
      ],
      "commonMistakes": ["Đung đưa lưng lấy đà khi cuốn tạ", "Đưa khuỷu tay ra trước quá xa", "Thả rơi tạ quá nhanh ở pha hạ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "barbell"
    },
    {
      "id": "dumbbell_hammer_curl",
      "slug": "cuon-ta-bua-tay-truoc",
      "nameVi": "Cuốn tạ búa (Hammer Curl)",
      "nameEn": "Dumbbell Hammer Curl",
      "summary": "Biến thể cuốn tạ với lòng bàn tay hướng vào nhau, tác động sâu vào cơ cánh tay (brachialis) và cẳng tay.",
      "primaryMuscleIds": ["biceps", "forearms"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Đứng thẳng, mỗi tay cầm một tạ đơn với lòng bàn tay hướng vào thân người (tư thế cầm búa).",
        "Cố định cánh tay trên, gập khuỷu tay đưa tạ lên phía trước vai.",
        "Siết chặt cơ cánh tay và cẳng tay tại đỉnh 1 giây.",
        "Hạ tạ chậm rãi về tư thế thẳng tay."
      ],
      "commonMistakes": ["Nhún vai lấy đà", "Vặn cổ tay khi đang cuốn", "Chùng lưng dưới"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "barbell"
    },
    {
      "id": "barbell_bicep_curl",
      "slug": "cuon-thanh-don-tay-truoc",
      "nameVi": "Cuốn thanh đòn tay trước",
      "nameEn": "Barbell Bicep Curl",
      "summary": "Bài tập nền tảng tăng khối lượng và sức mạnh tối đa cho cả hai tay trước với thanh đòn.",
      "primaryMuscleIds": ["biceps"],
      "secondaryMuscleIds": ["forearms"],
      "equipmentIds": ["barbell"],
      "instructions": [
        "Đứng thẳng, hai tay nắm thanh đòn rộng bằng vai, lòng bàn tay ngửa lên.",
        "Siết core, giữ khuỷu tay sát thân và cuốn thanh đòn lên gần ngực trên.",
        "Dừng 1 nhịp ở đỉnh, siết cơ tay trước.",
        "Hạ thanh đòn từ từ xuống gần thẳng tay nhưng giữ lực căng nhẹ."
      ],
      "commonMistakes": ["Ngả người ra sau dùng lưng dưới kéo tạ", "Bẻ cổ tay về sau", "Chọn mức tạ quá nặng làm mất biên độ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 75, "poseStyle": "barbell"
    },
    {
      "id": "cable_tricep_pushdown",
      "slug": "day-cap-tay-sau",
      "nameVi": "Đẩy cáp tay sau (Rope Pushdown)",
      "nameEn": "Cable Tricep Rope Pushdown",
      "summary": "Bài tập cô lập cơ tam đầu (tay sau) cực hiệu quả bằng dây thừng kéo cáp, giữ lực căng liên tục.",
      "primaryMuscleIds": ["triceps"],
      "secondaryMuscleIds": ["forearms"],
      "equipmentIds": ["cable"],
      "instructions": [
        "Gắn dây thừng vào ròng rọc trên cao, đứng hơi đổ nhẹ thân trên về trước, hai tay nắm hai đầu dây.",
        "Khép chặt khuỷu tay sát hai bên sườn.",
        "Đẩy dây thẳng xuống dưới và tách nhẹ hai đầu dây sang hai bên ở cuối chuyển động để siết cơ tay sau.",
        "Từ từ đưa cẳng tay lên lại góc khoảng 90 độ, giữ nguyên vị trí khuỷu tay."
      ],
      "commonMistakes": ["Mở khuỷu tay sang hai bên", "Dùng trọng lượng cơ thể đè xuống", "Nhấc khuỷu tay lên quá cao khi trả tạ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "pull"
    },
    {
      "id": "overhead_dumbbell_tricep_ext",
      "slug": "duoi-tay-sau-qua-dau-ta-don",
      "nameVi": "Duỗi tay sau qua đầu với tạ đơn",
      "nameEn": "Overhead Dumbbell Tricep Extension",
      "summary": "Kéo giãn tối đa đầu dài cơ tay sau giúp cánh tay đầy đặn và khỏe hơn trong các bài đẩy.",
      "primaryMuscleIds": ["triceps"],
      "secondaryMuscleIds": ["core"],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Ngồi hoặc đứng thẳng, hai tay ôm giữ một đầu tạ đơn đưa thẳng lên trên đầu.",
        "Giữ hai khuỷu tay hướng về phía trước và sát đầu.",
        "Hạ tạ ra sau đầu có kiểm soát cho đến khi cảm nhận cơ tay sau căng sâu.",
        "Siết cơ tay sau đẩy tạ thẳng trở lại trên đầu, thở ra."
      ],
      "commonMistakes": ["Mở khuỷu tay quá rộng sang hai bên", "Võng lưng dưới quá mức", "Hạ tạ quá nông"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "barbell"
    },
    {
      "id": "bench_tricep_dip",
      "slug": "nhun-tay-sau-tren-ghe",
      "nameVi": "Nhún tay sau trên ghế (Bench Dip)",
      "nameEn": "Bench Tricep Dip",
      "summary": "Bài tập trọng lượng cơ thể tác động trực tiếp vào cơ tay sau và vai trước, dễ tập tại nhà hoặc phòng gym.",
      "primaryMuscleIds": ["triceps"],
      "secondaryMuscleIds": ["chest", "shoulders"],
      "equipmentIds": ["bench", "bodyweight"],
      "instructions": [
        "Đặt hai lòng bàn tay lên mép ghế phía sau lưng, các ngón tay hướng về trước, hai chân duỗi thẳng hoặc co nhẹ.",
        "Hạ hông thẳng xuống gần mặt sàn bằng cách gập khuỷu tay về phía sau tới khoảng 90 độ.",
        "Đẩy mạnh lòng bàn tay xuống ghế để nâng thân người lên vị trí ban đầu, siết cơ tay sau."
      ],
      "commonMistakes": ["Đẩy hông quá xa ghế gây áp lực lên khớp vai", "Hạ quá sâu làm đau vai trước", "Nhún vai về phía tai"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "pushup"
    },
    {
      "id": "wrist_curl_dumbbell",
      "slug": "cuon-co-tay-ta-don",
      "nameVi": "Cuốn cổ tay với tạ đơn",
      "nameEn": "Dumbbell Wrist Curl",
      "summary": "Bài tập chuyên biệt phát triển cơ cẳng tay và tăng lực nắm (grip strength) cho các bài kéo nặng.",
      "primaryMuscleIds": ["forearms"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Ngồi trên ghế, đặt hai cẳng tay lên đùi hoặc mặt ghế sao cho cổ tay thò ra ngoài, lòng bàn tay ngửa cầm tạ đơn.",
        "Hạ cổ tay xuống hết biên độ để kéo giãn cẳng tay.",
        "Cuốn cổ tay lên cao hết mức, siết cơ cẳng tay 1 giây rồi hạ chậm."
      ],
      "commonMistakes": ["Nhấc cả cẳng tay lên khỏi điểm tựa", "Dùng tạ quá nặng gây đau khớp cổ tay"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 4], "restSeconds": 45, "poseStyle": "barbell"
    },
    {
      "id": "lat_pulldown",
      "slug": "keo-xo-may-lat-pulldown",
      "nameVi": "Kéo xô máy (Lat Pulldown)",
      "nameEn": "Lat Pulldown",
      "summary": "Bài tập chủ lực mở rộng lưng xô hình chữ V, phù hợp cho cả người mới chưa hít được xà đơn.",
      "primaryMuscleIds": ["lats"],
      "secondaryMuscleIds": ["upper_back", "biceps", "forearms"],
      "equipmentIds": ["cable", "machine"],
      "instructions": [
        "Ngồi vào máy kéo xô, cố định đùi dưới đệm mút, nắm thanh kéo rộng hơn vai một chút.",
        "Ưỡn ngực nhẹ, hạ vai xuống và kéo khuỷu tay hướng xuống hông để đưa thanh kéo chạm vùng ngực trên.",
        "Giữ 1 giây siết chặt hai bên lưng xô.",
        "Trả thanh kéo lên chậm rãi có kiểm soát đến khi hai tay gần thẳng."
      ],
      "commonMistakes": ["Ngả người ra sau quá sâu như chèo thuyền", "Kéo bằng lực tay mà không hạ bả vai", "Thả tạ bật ngược quá nhanh"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 90, "poseStyle": "pull"
    },
    {
      "id": "seated_cable_row",
      "slug": "keo-cap-ngoi-lung-giua",
      "nameVi": "Kéo cáp ngồi (Seated Cable Row)",
      "nameEn": "Seated Cable Row",
      "summary": "Bài tập kéo ngang tăng độ dày cho lưng giữa, cơ trám và lưng xô, cải thiện tư thế gù lưng.",
      "primaryMuscleIds": ["upper_back", "lats"],
      "secondaryMuscleIds": ["biceps", "lower_back"],
      "equipmentIds": ["cable"],
      "instructions": [
        "Ngồi thẳng lưng trên máy kéo cáp, đặt hai chân lên bàn đạp, gối hơi chùng nhẹ.",
        "Nắm tay cầm chữ V, ưỡn ngực, kéo tay cầm về phía bụng dưới đồng thời ép sát hai bả vai vào nhau.",
        "Dừng 1 giây siết chặt lưng giữa.",
        "Duỗi tay về trước từ từ, giữ lưng thẳng không gù."
      ],
      "commonMistakes": ["Gù lưng dưới khi vươn tay ra trước", "Đung đưa thân người qua lại để giật tạ", "Nhún vai lên cao"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 90, "poseStyle": "pull"
    },
    {
      "id": "one_arm_dumbbell_row",
      "slug": "cheo-ta-don-mot-tay",
      "nameVi": "Chèo tạ đơn một tay (One-Arm DB Row)",
      "nameEn": "One-Arm Dumbbell Row",
      "summary": "Bài tập kéo từng bên giúp sửa lệch cơ lưng xô và xây dựng lưng dày, khỏe mà không gây áp lực lên cột sống.",
      "primaryMuscleIds": ["lats", "upper_back"],
      "secondaryMuscleIds": ["biceps", "forearms"],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Đặt một đầu gối và tay cùng bên lên ghế phẳng, lưng giữ song song với mặt sàn.",
        "Tay còn lại cầm tạ đơn thả thẳng xuống dưới.",
        "Kéo khuỷu tay hướng lên về phía hông (không kéo thẳng lên vai), siết chặt cơ xô ở đỉnh.",
        "Hạ tạ xuống chậm rãi có kiểm soát, hoàn thành đủ rep rồi đổi bên."
      ],
      "commonMistakes": ["Xoay vặn cột sống để giật tạ lên", "Gù lưng trên", "Kéo tạ thẳng lên ngực thay vì về phía hông"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 75, "poseStyle": "pull"
    },
    {
      "id": "barbell_bent_over_row",
      "slug": "cheo-thanh-don-gap-nguoi",
      "nameVi": "Chèo thanh đòn gập người (Barbell Row)",
      "nameEn": "Barbell Bent-Over Row",
      "summary": "Bài tập compound nặng xây dựng sức mạnh toàn diện cho lưng xô, lưng trên và lưng dưới.",
      "primaryMuscleIds": ["upper_back", "lats"],
      "secondaryMuscleIds": ["lower_back", "biceps", "forearms"],
      "equipmentIds": ["barbell"],
      "instructions": [
        "Đứng hai chân rộng bằng vai, gập hông nghiêng thân trên khoảng 45 độ, giữ lưng thẳng và siết chặt bụng.",
        "Nắm thanh đòn rộng hơn vai một chút, tay thả thẳng dưới vai.",
        "Kéo thanh đòn hướng về phía rốn, ép hai bả vai lại với nhau.",
        "Hạ thanh đòn chậm rãi về vị trí ban đầu, giữ góc lưng cố định."
      ],
      "commonMistakes": ["Cong tròn lưng dưới dễ chấn thương", "Đứng quá thẳng biến thành bài nhún vai", "Giật tạ bằng đà hông"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 3, "levelSets": [4, 5, 5], "restSeconds": 120, "poseStyle": "barbell"
    },
    {
      "id": "cable_face_pull",
      "slug": "keo-cap-ve-mat-face-pull",
      "nameVi": "Kéo cáp về mặt (Face Pull)",
      "nameEn": "Cable Face Pull",
      "summary": "Bài tập vàng bảo vệ khớp vai, phát triển vai sau và lưng trên, khắc phục tư thế vai tròn.",
      "primaryMuscleIds": ["shoulders", "upper_back"],
      "secondaryMuscleIds": ["biceps"],
      "equipmentIds": ["cable"],
      "instructions": [
        "Đặt ròng rọc ngang tầm mặt, gắn dây thừng, lùi lại 1 bước để dây căng.",
        "Kéo dây thẳng về phía trán đồng thời tách hai tay sang hai bên và xoay ngoài vai.",
        "Giữ 1 giây siết vai sau và giữa hai bả vai.",
        "Trả dây về từ từ có kiểm soát."
      ],
      "commonMistakes": ["Chọn tạ quá nặng khiến người bị kéo về trước", "Hạ khuỷu tay thấp hơn cổ tay", "Kéo về ngực thay vì về tầm mặt"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "pull"
    },
    {
      "id": "dumbbell_shoulder_press",
      "slug": "day-vai-ta-don",
      "nameVi": "Đẩy vai với tạ đơn (Dumbbell Shoulder Press)",
      "nameEn": "Dumbbell Shoulder Press",
      "summary": "Bài tập đẩy dọc chủ lực phát triển toàn diện cơ vai trước, vai giữa và hỗ trợ tay sau.",
      "primaryMuscleIds": ["shoulders"],
      "secondaryMuscleIds": ["triceps", "core"],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Ngồi thẳng lưng trên ghế có tựa (hoặc đứng siết bụng), cầm hai tạ đơn ngang tầm tai, khuỷu tay hơi hướng về trước khoảng 30 độ.",
        "Đẩy hai tạ thẳng lên trên đầu cho tới khi cánh tay gần duỗi thẳng, thở ra.",
        "Hạ tạ xuống từ từ ngang tầm tai, hít vào."
      ],
      "commonMistakes": ["Võng lưng dưới quá mức khi đẩy nặng", "Mở khuỷu tay thẳng ngang 90 độ gây cấn khớp vai", "Đập hai quả tạ vào nhau trên đỉnh"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 90, "poseStyle": "barbell"
    },
    {
      "id": "dumbbell_lateral_raise",
      "slug": "bay-vai-ngang-ta-don",
      "nameVi": "Bay vai ngang với tạ đơn (Lateral Raise)",
      "nameEn": "Dumbbell Lateral Raise",
      "summary": "Bài tập cô lập cơ vai giữa tạo bờ vai rộng và cân đối.",
      "primaryMuscleIds": ["shoulders"],
      "secondaryMuscleIds": ["upper_back"],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Đứng thẳng, hai tay cầm tạ đơn nhẹ ở hai bên đùi, khuỷu tay hơi cong nhẹ.",
        "Nâng hai cánh tay sang hai bên cho đến khi song song với mặt sàn (ngang tầm vai).",
        "Dừng nhẹ ở đỉnh rồi hạ tạ xuống chậm rãi, tránh thả rơi."
      ],
      "commonMistakes": ["Dùng tạ quá nặng và nhún cầu vai", "Vung người lấy đà", "Nâng tạ cao quá đầu gây cấn vai"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 60, "poseStyle": "barbell"
    },
    {
      "id": "dumbbell_rear_delt_fly",
      "slug": "bay-vai-sau-ta-don",
      "nameVi": "Bay vai sau với tạ đơn (Rear Delt Fly)",
      "nameEn": "Dumbbell Rear Delt Fly",
      "summary": "Phát triển nhóm cơ vai sau giúp vai tròn 3D và giữ cân bằng khớp vai.",
      "primaryMuscleIds": ["shoulders", "upper_back"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Gập hông nghiêng thân trên gần song song với sàn, giữ lưng thẳng, hai tay cầm tạ đơn thả lỏng dưới ngực.",
        "Giữ khuỷu tay hơi cong, mở rộng hai cánh tay sang ngang theo hình vòng cung.",
        "Siết chặt cơ vai sau 1 giây ở đỉnh rồi hạ tạ xuống chậm."
      ],
      "commonMistakes": ["Gù lưng khi cúi người", "Vung tạ bằng đà thân trên", "Ép sát bả vai quá mức làm cơ lưng lấy hết lực"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "barbell"
    },
    {
      "id": "incline_dumbbell_press",
      "slug": "day-nguc-tren-ta-don",
      "nameVi": "Đẩy ngực trên với tạ đơn (Incline DB Press)",
      "nameEn": "Incline Dumbbell Bench Press",
      "summary": "Tác động mạnh vào phần ngực trên và vai trước, giúp khuôn ngực dày và cao hơn.",
      "primaryMuscleIds": ["chest"],
      "secondaryMuscleIds": ["shoulders", "triceps"],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Chỉnh ghế nghiêng 30–45 độ, nằm áp lưng và ép nhẹ hai bả vai xuống ghế, hai chân đặt vững trên sàn.",
        "Cầm tạ đơn ngang ngực trên, khuỷu tay tạo góc khoảng 45 độ so với thân.",
        "Đẩy hai tạ thẳng lên phía trên ngực trên, thở ra.",
        "Hạ tạ xuống sâu có kiểm soát tới khi cảm nhận ngực căng nhẹ."
      ],
      "commonMistakes": ["Chỉnh ghế quá dốc (>45 độ) chuyển thành tập vai", "Mở khuỷu tay 90 độ gây đau vai", "Nhấc mông khỏi ghế"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 90, "poseStyle": "barbell"
    },
    {
      "id": "dumbbell_chest_fly",
      "slug": "ep-nguc-ta-don-nam",
      "nameVi": "Ép ngực với tạ đơn nằm ghế (Dumbbell Fly)",
      "nameEn": "Dumbbell Chest Fly",
      "summary": "Kéo giãn sâu và cô lập cơ ngực lớn, giúp tăng cảm nhận cơ ngực tối đa.",
      "primaryMuscleIds": ["chest"],
      "secondaryMuscleIds": ["shoulders"],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Nằm trên ghế phẳng, hai tay giữ tạ đơn thẳng phía trên ngực, lòng bàn tay hướng vào nhau, khuỷu tay hơi cong cố định.",
        "Mở rộng hai cánh tay sang hai bên theo hình vòng cung cho đến khi ngực căng sâu.",
        "Siết cơ ngực khép hai tay trở lại phía trên ngực như động tác ôm một thân cây lớn."
      ],
      "commonMistakes": ["Hạ tay quá sâu gây căng khớp vai trước", "Duỗi thẳng cứng khuỷu tay", "Biến thành động tác đẩy tạ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 4], "restSeconds": 75, "poseStyle": "barbell"
    },
    {
      "id": "cable_chest_crossover",
      "slug": "keo-cap-ep-nguc",
      "nameVi": "Kéo cáp ép ngực (Cable Crossover)",
      "nameEn": "Cable Chest Crossover",
      "summary": "Duy trì lực căng liên tục lên cơ ngực từ đầu đến cuối biên độ, đặc biệt ở điểm siết giữa ngực.",
      "primaryMuscleIds": ["chest"],
      "secondaryMuscleIds": ["shoulders", "core"],
      "equipmentIds": ["cable"],
      "instructions": [
        "Đặt hai ròng rọc ở vị trí cao hoặc ngang vai, đứng bước một chân lên trước, thân hơi đổ nhẹ.",
        "Cầm hai tay cầm, mở rộng cánh tay với khuỷu tay hơi cong.",
        "Ép hai tay về phía trước ngực cho đến khi hai bàn tay chạm nhẹ hoặc đan chéo nhau, siết ngực 1 giây.",
        "Mở tay ra từ từ có kiểm soát."
      ],
      "commonMistakes": ["Gập khuỷu tay đẩy bằng tay sau", "Gù vai về trước quá mức", "Chọn mức tạ nặng làm mất thăng bằng"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "UPPER_BODY", "difficulty": 2, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "pull"
    },
    {
      "id": "barbell_back_squat",
      "slug": "squat-ganh-ta-don",
      "nameVi": "Squat gánh thanh đòn (Barbell Back Squat)",
      "nameEn": "Barbell Back Squat",
      "summary": "Vua của các bài tập thân dưới, phát triển sức mạnh toàn diện cho đùi trước, mông và core.",
      "primaryMuscleIds": ["quadriceps", "glutes"],
      "secondaryMuscleIds": ["hamstrings", "core", "lower_back"],
      "equipmentIds": ["barbell", "rack"],
      "instructions": [
        "Đặt thanh đòn vững trên phần cơ cầu vai sau, hai chân đứng rộng bằng hoặc hơn vai một chút, mũi chân hơi xoay ra ngoài.",
        "Hít sâu gồng chặt bụng (bracing), đẩy hông ra sau và gập gối hạ người xuống cho tới khi đùi song song sàn.",
        "Giữ gối mở theo hướng mũi chân, gót chân bám chặt sàn.",
        "Đạp mạnh cả bàn chân đứng thẳng lên, thở ra ở cuối chuyển động."
      ],
      "commonMistakes": ["Đầu gối chụm vào trong khi đứng lên", "Nhón gót chân", "Cong lưng dưới ở đáy squat"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 4, "levelSets": [4, 5, 5], "restSeconds": 150, "poseStyle": "squat"
    },
    {
      "id": "romanian_deadlift",
      "slug": "romanian-deadlift-dui-sau",
      "nameVi": "Romanian Deadlift (RDL)",
      "nameEn": "Romanian Deadlift",
      "summary": "Bài tập số một phát triển cơ đùi sau (hamstrings), cơ mông và sức mạnh chuỗi cơ sau.",
      "primaryMuscleIds": ["hamstrings", "glutes"],
      "secondaryMuscleIds": ["lower_back", "forearms"],
      "equipmentIds": ["barbell", "dumbbell"],
      "instructions": [
        "Đứng thẳng, hai chân rộng bằng hông, cầm thanh đòn hoặc cặp tạ đơn sát trước đùi.",
        "Giữ gối hơi chùng cố định, đẩy hông thẳng ra phía sau trong khi trượt tạ sát dọc ống chân.",
        "Dừng lại khi thân gần song song sàn hoặc cảm thấy đùi sau căng hết cỡ (thường dưới gối một chút), giữ lưng tuyệt đối thẳng.",
        "Siết cơ mông và đùi sau đẩy hông về trước để đứng thẳng."
      ],
      "commonMistakes": ["Cong lưng dưới khi hạ tạ", "Đưa tạ rời xa cẳng chân", "Gập gối quá nhiều biến thành squat"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 3, "levelSets": [3, 4, 5], "restSeconds": 120, "poseStyle": "barbell"
    },
    {
      "id": "leg_press_machine",
      "slug": "dap-dui-may-leg-press",
      "nameVi": "Đạp đùi máy (Leg Press)",
      "nameEn": "Leg Press Machine",
      "summary": "Tăng tải trọng an toàn cho cơ đùi trước và mông mà không gây áp lực lên cột sống lưng.",
      "primaryMuscleIds": ["quadriceps", "glutes"],
      "secondaryMuscleIds": ["hamstrings"],
      "equipmentIds": ["machine"],
      "instructions": [
        "Ngồi áp sát lưng và mông vào đệm máy, đặt hai bàn chân rộng bằng vai ở giữa bàn đạp.",
        "Mở khóa an toàn, hạ bàn đạp xuống từ từ cho đến khi gối gập khoảng 90 độ (giữ mông không nhấc khỏi ghế).",
        "Đạp mạnh qua cả bàn chân đẩy tạ lên nhưng không khóa cứng khớp gối."
      ],
      "commonMistakes": ["Khóa thẳng cứng khớp gối ở đỉnh", "Hạ quá sâu làm mông cuộn nhấc khỏi đệm", "Đặt tay đè lên gối để đẩy phụ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 90, "poseStyle": "squat"
    },
    {
      "id": "bulgarian_split_squat",
      "slug": "bulgarian-split-squat-ta-don",
      "nameVi": "Bulgarian Split Squat",
      "nameEn": "Bulgarian Split Squat",
      "summary": "Bài tập một chân cường độ cao giúp phát triển cơ mông, đùi trước và cải thiện thăng bằng vượt trội.",
      "primaryMuscleIds": ["quadriceps", "glutes"],
      "secondaryMuscleIds": ["hamstrings", "adductors", "core"],
      "equipmentIds": ["dumbbell", "bench"],
      "instructions": [
        "Đứng quay lưng lại ghế phẳng, đặt mu bàn chân sau lên mặt ghế, chân trước bước lên khoảng 60–80 cm.",
        "Giữ thân người hơi nghiêng nhẹ về trước, hạ thẳng gối sau xuống gần chạm sàn.",
        "Đạp mạnh chân trước để đứng lên, dồn lực vào cơ mông và đùi trước, đủ rep rồi đổi chân."
      ],
      "commonMistakes": ["Đứng quá gần ghế khiến gối trước bị gập quá mức", "Đầu gối chân trước đổ vào trong", "Dồn quá nhiều lực lên chân sau"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 3, "levelSets": [3, 4, 4], "restSeconds": 90, "poseStyle": "lunge"
    },
    {
      "id": "leg_extension_machine",
      "slug": "da-dui-truoc-may",
      "nameVi": "Đá đùi trước với máy (Leg Extension)",
      "nameEn": "Leg Extension Machine",
      "summary": "Bài tập cô lập 100% cơ tứ đầu đùi (đùi trước), giúp tạo nét và sức khỏe khớp gối.",
      "primaryMuscleIds": ["quadriceps"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["machine"],
      "instructions": [
        "Ngồi áp lưng vào đệm, chỉnh đệm lăn nằm ngay trên cổ chân, trục xoay máy thẳng hàng với khớp gối.",
        "Đá thẳng hai chân lên trên, siết chặt cơ đùi trước 1 giây ở đỉnh.",
        "Hạ chân xuống chậm rãi có kiểm soát, không để tạ chạm mạnh."
      ],
      "commonMistakes": ["Giật mạnh lấy đà khi đá lên", "Nhấc mông khỏi ghế", "Thả tạ rơi tự do"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 1, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "squat"
    },
    {
      "id": "lying_leg_curl_machine",
      "slug": "moc-dui-sau-may",
      "nameVi": "Móc đùi sau với máy (Leg Curl)",
      "nameEn": "Leg Curl Machine",
      "summary": "Cô lập cơ đùi sau giúp cân bằng lực giữa đùi trước và đùi sau, giảm nguy cơ chấn thương gối.",
      "primaryMuscleIds": ["hamstrings"],
      "secondaryMuscleIds": ["calves"],
      "equipmentIds": ["machine"],
      "instructions": [
        "Nằm úp hoặc ngồi vào máy móc đùi, chỉnh đệm lăn nằm ngay phía sau gót/cổ chân.",
        "Giữ hông ép chặt xuống ghế, gập gối kéo đệm lăn về phía mông.",
        "Siết đùi sau 1 giây rồi duỗi chân ra từ từ."
      ],
      "commonMistakes": ["Nhấc hông lên khỏi đệm khi kéo nặng", "Chỉ kéo nửa biên độ", "Thả tạ quá nhanh"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 1, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "squat"
    },
    {
      "id": "dumbbell_goblet_squat",
      "slug": "goblet-squat-ta-don",
      "nameVi": "Goblet Squat với tạ đơn",
      "nameEn": "Dumbbell Goblet Squat",
      "summary": "Bài squat dễ học nhất cho người mới, giúp giữ thân trên thẳng tự nhiên và mở hông tốt.",
      "primaryMuscleIds": ["quadriceps", "glutes"],
      "secondaryMuscleIds": ["core", "adductors"],
      "equipmentIds": ["dumbbell"],
      "instructions": [
        "Đứng hai chân rộng hơn vai một chút, hai tay ôm giữ một đầu tạ đơn sát trước ngực.",
        "Hạ hông xuống sâu giữa hai đùi, khuỷu tay hướng xuống phía trong gối, giữ lưng thẳng.",
        "Đẩy gót chân đứng thẳng lên, siết cơ mông ở đỉnh."
      ],
      "commonMistakes": ["Cúi gập người về trước", "Để tạ rơi xa ngực gây mỏi lưng", "Nhón gót chân"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 75, "poseStyle": "squat"
    },
    {
      "id": "standing_calf_raise",
      "slug": "nhon-bap-chan-dung",
      "nameVi": "Nhón bắp chân đứng (Standing Calf Raise)",
      "nameEn": "Standing Calf Raise",
      "summary": "Phát triển độ dày và sức bền cơ bắp chân (gastrocnemius), hỗ trợ bật nhảy và chạy bộ.",
      "primaryMuscleIds": ["calves"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["bodyweight", "dumbbell"],
      "instructions": [
        "Đứng mũi bàn chân trên bậc thềm hoặc mặt phẳng, tay vịn nhẹ hoặc cầm tạ đơn.",
        "Hạ gót chân xuống thấp nhất có thể để kéo giãn bắp chân.",
        "Nhón gót lên cao hết mức, giữ 1 giây siết chặt bắp chân rồi hạ chậm."
      ],
      "commonMistakes": ["Nhún bật quá nhanh dùng độ đàn hồi gân Achilles", "Không hạ hết biên độ"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRENGTH", "focusArea": "LOWER_BODY", "difficulty": 1, "levelSets": [3, 4, 5], "restSeconds": 45, "poseStyle": "squat"
    },
    {
      "id": "hanging_leg_raise",
      "slug": "treo-xa-nang-chan",
      "nameVi": "Treo xà nâng chân (Hanging Leg Raise)",
      "nameEn": "Hanging Leg Raise",
      "summary": "Bài tập bụng dưới và cơ gập hông chuyên sâu, đồng thời rèn luyện lực nắm cẳng tay.",
      "primaryMuscleIds": ["core", "hip_flexors"],
      "secondaryMuscleIds": ["forearms", "obliques"],
      "equipmentIds": ["pull_up_bar"],
      "instructions": [
        "Treo người thẳng trên thanh xà đơn, hai tay nắm rộng bằng vai, siết nhẹ bụng tránh đung đưa.",
        "Cuộn xương chậu và nâng hai chân (gập gối nếu mới tập, thẳng chân nếu nâng cao) lên ngang hông hoặc cao hơn.",
        "Hạ chân xuống từ từ có kiểm soát, không để thân người lắc mạnh."
      ],
      "commonMistakes": ["Đu người lấy đà quá mạnh", "Chỉ đá chân mà không cuộn xương chậu vào bụng"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "CORE", "focusArea": "ABS", "difficulty": 3, "levelSets": [3, 4, 4], "restSeconds": 60, "poseStyle": "core"
    },
    {
      "id": "russian_twist",
      "slug": "xoay-eo-russian-twist",
      "nameVi": "Xoay eo Russian Twist",
      "nameEn": "Russian Twist",
      "summary": "Bài tập xoay thân đốt mỡ và làm săn chắc cơ liên sườn (hai bên eo) cùng toàn bộ vùng core.",
      "primaryMuscleIds": ["obliques", "core"],
      "secondaryMuscleIds": ["hip_flexors"],
      "equipmentIds": ["bodyweight", "dumbbell"],
      "instructions": [
        "Ngồi trên thảm, ngả nhẹ thân trên ra sau khoảng 45 độ, giữ lưng thẳng, nhấc nhẹ gót chân khỏi sàn (hoặc chạm nhẹ gót nếu mới tập).",
        "Hai tay đan trước ngực hoặc cầm 1 tạ đơn nhẹ.",
        "Xoay thân trên và vai sang trái rồi sang phải nhịp nhàng, siết cơ liên sườn."
      ],
      "commonMistakes": ["Chỉ vung hai tay mà vai không xoay", "Cong tròn lưng dưới"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "CORE", "focusArea": "ABS", "difficulty": 2, "levelSets": [3, 4, 4], "restSeconds": 45, "poseStyle": "core"
    },
    {
      "id": "mountain_climbers",
      "slug": "leo-nui-mountain-climbers",
      "nameVi": "Leo núi tại chỗ (Mountain Climbers)",
      "nameEn": "Mountain Climbers",
      "summary": "Bài tập HIIT đốt calo tốc độ cao kết hợp siết cơ bụng, vai và tăng nhịp tim nhanh.",
      "primaryMuscleIds": ["core", "hip_flexors"],
      "secondaryMuscleIds": ["shoulders", "quadriceps"],
      "equipmentIds": ["bodyweight"],
      "instructions": [
        "Bắt đầu ở tư thế Plank cao (chống thẳng hai tay dưới vai), thân người tạo thành một đường thẳng.",
        "Kéo nhanh gối phải về phía ngực rồi đổi chân trái liên tục như động tác chạy tại chỗ.",
        "Giữ hông thấp ổn định và hít thở đều nhịp."
      ],
      "commonMistakes": ["Đẩy hông lên quá cao như hình chữ V", "Võng lưng dưới khi mệt", "Nín thở"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "HIIT", "focusArea": "FULL_BODY", "difficulty": 2, "levelSets": [3, 4, 5], "restSeconds": 45, "poseStyle": "plank"
    },
    {
      "id": "resistance_band_pull_apart",
      "slug": "keo-day-khang-luc-mo-vai",
      "nameVi": "Kéo dây kháng lực mở vai (Band Pull-Apart)",
      "nameEn": "Resistance Band Pull-Apart",
      "summary": "Bài khởi động và phục hồi khớp vai, kích hoạt lưng trên cực tốt trước các buổi tập thân trên.",
      "primaryMuscleIds": ["upper_back", "shoulders"],
      "secondaryMuscleIds": [],
      "equipmentIds": ["resistance_band"],
      "instructions": [
        "Đứng thẳng, hai tay cầm dây kháng lực duỗi thẳng trước ngực rộng bằng vai.",
        "Giữ thẳng cánh tay, kéo căng dây sang hai bên cho tới khi dây chạm nhẹ ngực, ép chặt hai bả vai.",
        "Trả tay về phía trước chậm rãi có kiểm soát."
      ],
      "commonMistakes": ["Nhún vai lên gần tai", "Cong khuỷu tay quá nhiều", "Thả dây giật ngược lại"],
      "media": [], "variants": [], "publishedRevision": "seed-gym-019",
      "workoutType": "STRETCHING", "focusArea": "UPPER_BODY", "difficulty": 1, "levelSets": [2, 3, 4], "restSeconds": 45, "poseStyle": "pull"
    }
  ]'::jsonb;
  ex jsonb;
  ex_id text;
  ex_slug text;
  m_id text;
  eq_id text;
BEGIN
  FOR ex IN SELECT * FROM jsonb_array_elements(items) LOOP
    ex_id := ex->>'id';
    ex_slug := ex->>'slug';

    IF NOT EXISTS (SELECT 1 FROM exercises WHERE id = ex_id) THEN
      INSERT INTO exercises (id, lifecycle, current_published_version)
      VALUES (ex_id, 'PUBLISHED', 1);

      INSERT INTO exercise_revisions (exercise_id, version, document)
      VALUES (ex_id, 1, ex);

      INSERT INTO slug_history (slug, exercise_id, state)
      VALUES (ex_slug, ex_id, 'CANONICAL')
      ON CONFLICT (slug) DO NOTHING;

      FOR m_id IN SELECT jsonb_array_elements_text(ex->'primaryMuscleIds') LOOP
        IF EXISTS (SELECT 1 FROM muscle_groups WHERE id = m_id) THEN
          INSERT INTO revision_muscle_groups (exercise_id, version, group_id, rank)
          VALUES (ex_id, 1, m_id, 'PRIMARY')
          ON CONFLICT DO NOTHING;
        END IF;
      END LOOP;

      FOR m_id IN SELECT jsonb_array_elements_text(ex->'secondaryMuscleIds') LOOP
        IF EXISTS (SELECT 1 FROM muscle_groups WHERE id = m_id) THEN
          INSERT INTO revision_muscle_groups (exercise_id, version, group_id, rank)
          VALUES (ex_id, 1, m_id, 'SECONDARY')
          ON CONFLICT DO NOTHING;
        END IF;
      END LOOP;

      FOR eq_id IN SELECT jsonb_array_elements_text(ex->'equipmentIds') LOOP
        IF EXISTS (SELECT 1 FROM equipment WHERE id = eq_id) THEN
          INSERT INTO revision_equipment (exercise_id, version, equipment_id)
          VALUES (ex_id, 1, eq_id)
          ON CONFLICT DO NOTHING;
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END $$;
