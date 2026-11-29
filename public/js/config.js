// =====================================================================
//  CẤU HÌNH APP – cô chỉ cần sửa file này
// =====================================================================
//  1) Chưa điền FIREBASE_CONFIG  -> app chạy CHẾ ĐỘ THỬ trên máy này
//     (dữ liệu lưu trong trình duyệt, chỉ máy này thấy).
//  2) Điền FIREBASE_CONFIG (lấy ở Firebase Console > Project settings >
//     Your apps > Web app > SDK setup and configuration > Config)
//     -> app dùng chung dữ liệu cho cả trường, GV xem được bài của mọi HS.
// =====================================================================

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB5TC_EZnfjsw5U2HnwguTSjXCcrvvjz7M",
  authDomain: "mspro-app-speaking-789da.firebaseapp.com",
  projectId: "mspro-app-speaking-789da",
  storageBucket: "mspro-app-speaking-789da.firebasestorage.app",
  messagingSenderId: "175223551694",
  appId: "1:175223551694:web:ebb19b5d6339ddd622829f"
};

// Giáo viên QUẢN TRỊ: được thêm / xoá giáo viên khác trong mục Cài đặt.
export const ADMIN_EMAILS = ["phamngakt1982@gmail.com"];

// Giáo viên được vào trang Giáo viên (đăng nhập bằng email + mật khẩu 6 số tự đặt).
// Giáo viên thêm sau trong mục Cài đặt KHÔNG cần ghi vào đây.
// Phải trùng với danh sách email trong file firestore.rules (hàm isTeacher).
export const TEACHER_EMAILS = ["phamngakt1982@gmail.com", "duongtoquyen@gmail.com"];

// true = lưu cả file âm thanh lên Firebase Storage (cần gói Blaze).
// false = chỉ lưu điểm, nhận xét và lời HS nói (miễn phí).
export const SAVE_AUDIO_TO_CLOUD = false;

export const APP_INFO = {
  brand: "Tổ Ngoại ngữ",
  appName: "App Speaking",
  tagline: "Tiếng Anh Global Success 6–9",
  schoolName: "Trường THCS Kiến Minh"
};
