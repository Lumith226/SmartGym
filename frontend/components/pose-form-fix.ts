/** How to correct each error label, keyed by "<pose exercise id>:<label key>". */
export const FORM_FIX: Record<string, string> = {
  'squat:shallow': 'Hạ hông thấp hơn, tới khi đùi song song sàn',
  'squat:insufficient': 'Gập gối nhiều hơn để đủ biên độ',
  'squat:back_not_straight': 'Giữ lưng thẳng, ưỡn ngực, nhìn thẳng phía trước',
  'push_up:too_deep': 'Dừng khi ngực cách sàn một nắm tay, đừng hạ quá sâu',
  'push_up:shallow': 'Hạ ngực thấp hơn, khuỷu tay gập khoảng 90°',
  'push_up:insufficient': 'Hạ xuống thấp rồi đẩy duỗi thẳng tay hoàn toàn',
  'push_up:very_wide': 'Đặt hai tay hẹp lại, rộng hơn vai một chút',
  'push_up:narrow': 'Đặt hai tay rộng ra, bằng hoặc rộng hơn vai',
  'push_up:elevated_hips': 'Hạ hông xuống, giữ thân thành một đường thẳng',
  'push_up:butt_sinking': 'Siết bụng, nâng hông lên cho thân thẳng',
  'push_up:legs_on_floor': 'Nhấc đầu gối khỏi sàn, chỉ chống bằng mũi chân',
  'push_up:side_to_side': 'Giữ thân cố định, đừng lắc sang hai bên',
  'push_up:child_pose_cheat': 'Đừng ngồi lùi về sau, giữ nguyên tư thế plank',
  'push_up:sloppy': 'Siết bụng và mông, giữ nhịp đều',
  'jump_jack:only_arms': 'Nhảy dang chân cùng lúc với tay',
  'jump_jack:only_legs': 'Giơ tay lên cao qua đầu cùng lúc với chân',
  'jump_jack:not_jumping': 'Bật nhảy khỏi sàn, đừng chỉ bước chân',
  'jump_jack:puppet_dance': 'Đưa tay và chân dang rộng, chuyển động gọn và dứt khoát',
  'jump_jack:opposite': 'Tay lên thì chân dang ra, tay xuống thì chân khép lại',
  'jump_jack:not_synchronized': 'Cho tay và chân chuyển động cùng nhịp',
  'situp:range_below_90': 'Co gối nhiều hơn, tới ít nhất 90°',
  'situp:not_raising_hips': 'Cuộn hông lên khỏi sàn ở cuối mỗi lần',
  'situp:thighs_not_moving': 'Kéo đùi về phía ngực khi nâng hông',
};

export const DEFAULT_FIX = 'Chỉnh lại tư thế theo hướng dẫn của bài tập';
