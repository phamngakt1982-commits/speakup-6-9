# HƯỚNG DẪN APP "SPEAK UP 6–9"

App luyện nói và chấm bài nói tiếng Anh lớp 6–9 (SGK Global Success). 4 tiêu chí × 0,5 điểm = **tổng 2 điểm**.

## 1. Chạy thử ngay trên máy (không cần mạng Firebase)
1. Bấm đúp file **`CHAY THU APP.bat`**. Một cửa sổ đen hiện ra và Chrome tự mở `http://localhost:5173`. (Giữ cửa sổ đen mở trong lúc dùng.)
2. Chọn **Giáo viên** → mã PIN **1234** → mục **Cài đặt** → **Tạo dữ liệu mẫu**.
3. Đăng xuất → **Em là Học sinh** → nhập mã **`9A1-01-DEMO`** để thử như một học sinh.

Ở chế độ thử, dữ liệu chỉ nằm trong trình duyệt của máy này.

## 2. Bật AI chấm thật (Gemini)
1. Vào **aistudio.google.com** → đăng nhập Google → **Get API key** → **Create API key**.
2. Trong app: **Giáo viên → Cài đặt** → dán khoá → **Lưu cài đặt**.
3. Bấm **🔍 Kiểm tra khoá**: app hỏi thử Gemini. Nếu mô hình đang ghi đã bị Google ngừng, app tự điền mô hình mới → bấm **Lưu cài đặt** lần nữa.
4. Khi chưa có khoá, app chỉ trả **KẾT QUẢ MẪU** (có ghi chú rõ), không phải điểm thật.

Khoá là thông tin riêng của cô: không gửi cho ai, không đăng lên mạng.

**Giới hạn gói miễn phí** (xem tại aistudio.google.com → Rate Limit): mỗi mô hình Gemini Flash chấm khoảng **20 bài/ngày**, mỗi mô hình Flash **Lite** khoảng **500 bài/ngày**. App dùng Flash Lite trước (chấm nhanh, khoảng 5–30 giây, ổn định), nếu lỗi hoặc hết lượt thì tự sang Flash (chấm kĩ hơn nhưng chậm, gói miễn phí hay quá tải). Mọi khoá trong cùng một dự án dùng chung hạn mức này. Nếu cả trường dùng nhiều, cô bấm **Set up billing** trong AI Studio (trả theo mức dùng, mỗi bài tốn rất ít; xem giá tại ai.google.dev/pricing).

Khi chấm, app tự thử lại nếu Gemini bận, và tự đổi sang mô hình Gemini mới nếu mô hình cũ không còn. Nếu vẫn không chấm được (ví dụ hết lượt miễn phí), bài ghi âm của học sinh **được giữ lại** và có nút **🔁 Mark again** để chấm lại, không phải thi lại.

### Giọng đọc thật cho câu hỏi (Gemini đọc)
Mở Terminal trong thư mục app, gõ (app tự lấy khoá Gemini cô đã lưu trong Cài đặt):
```
node tools/make-audio.mjs
```
App tạo file mp3 trong `public/audio/` cho mọi câu hỏi (đề Speaking Test trước, rồi 48 Unit). Gói miễn phí chỉ cho khoảng 10 lượt đọc mỗi ngày cho mỗi mô hình đọc, nên mỗi ngày chỉ tạo được vài chục file; hôm sau chạy lại lệnh đó, app làm tiếp phần còn thiếu. Mỗi file làm xong, app cho Gemini nghe lại và so với câu gốc, đọc sai thì tự đọc lại. Xong thì đưa lên mạng như bình thường. Câu nào chưa có file mp3 thì máy vẫn tự đọc.

## 3. Cho cả trường dùng chung (Firebase)
1. Vào **console.firebase.google.com** → **Add project** (tạo dự án, ví dụ `speakup-kienminh`).
2. **Build → Authentication → Get started** → bật **Anonymous**, **Email/Password** và **Google**.
3. **Build → Firestore Database → Create database** (chọn vùng `asia-southeast1`).
4. **Project settings → Your apps → Web (</>)** → đặt tên → copy đoạn `firebaseConfig`, dán vào file **`public/js/config.js`** (mục `FIREBASE_CONFIG`).
5. Trong `public/js/config.js` sửa `ADMIN_EMAILS` / `TEACHER_EMAILS`; mở **`firestore.rules`** sửa email ở hàm `isAdmin()` / `isTeacher()` cho giống.
6. Mở thư mục app bằng **VS Code** → **Terminal → New Terminal**, gõ lần lượt:
   ```
   firebase login
   firebase use --add
   firebase deploy
   ```
   (`firebase login` mở trang Google để cô tự đăng nhập; `firebase use --add` chọn dự án vừa tạo.)
7. Firebase trả về đường link dạng `https://speakup-kienminh.web.app` → gửi cho học sinh.
8. Vào app bằng link đó → **Giáo viên → Đăng nhập bằng Google** → **Cài đặt** dán khoá Gemini → **Lớp & HS** tạo lớp, dán danh sách → **In mã HS** phát cho học sinh.

Bảo vệ khoá Gemini khi đưa lên mạng: vào **console.cloud.google.com → APIs & Services → Credentials** → chọn khoá → *Application restrictions: Websites* → thêm `https://ten-du-an.web.app/*` → Save.

Lưu file âm thanh lên mạng: cần bật **Storage** và gói **Blaze** (trả theo mức dùng), rồi đổi `SAVE_AUDIO_TO_CLOUD = true` trong `config.js`. Mặc định app chỉ lưu điểm, nhận xét và lời HS nói (miễn phí).

## 4. Các mục trong app
**Học sinh**: 12 Unit của khối (theo SGK Global Success). Mỗi Unit có 3 phần:
- **🎧 Bài thi nói**: app đọc từng câu hỏi, sau 3 tiếng tút HS trả lời, app tự ghi âm. Câu 1–3 khởi động (tối đa 1,5 phút/câu) · Câu 4 nói theo chủ đề (tối đa 5 phút, có 1 phút chuẩn bị) · app nói "Now answer the extra questions." · Câu 5–6 mở rộng (tối đa 1 phút/câu). Nộp xong được chấm ngay /2 điểm (4 tiêu chí × 0,5), có nhận xét chung, chi tiết, nhận xét từng câu, lỗi cần sửa.
- **📤 Nộp video / ghi âm sẵn**: HS tải video (mp4, mov…) hoặc file ghi âm lên, chấm /2 như trên.
- **🤖 AI Speaking**: tự luyện, không vào sổ điểm. AI chấm thang 10 theo chuẩn người bản ngữ, chỉ lỗi, hướng cải thiện, cách nói tự nhiên hơn và bài speaking mẫu có audio; HS bấm "Luyện nói lại theo bài mẫu" để nói theo và được chấm lại.
- **HS xem điểm**: điểm các bài thi/bài nộp và điểm AI Speaking.
**Giáo viên**:
- **Xem điểm**: lọc theo khối, lớp, chủ đề hoặc bài giao, trạng thái; xem học sinh chưa nộp; **Xuất Excel**.
- **Chấm lại / Duyệt**: nghe bài, sửa điểm từng tiêu chí, viết lời phê, in phiếu nhận xét. Điểm cô duyệt là điểm chính thức.
- **Giao bài**: chọn lớp, chủ đề, hạn nộp, số lần được nộp.
- **Lớp & HS**: tạo lớp, dán danh sách từ Excel, in mã học sinh.
- **Thống kê**: điểm trung bình từng tiêu chí, phổ điểm, % đạt mục tiêu CEFR, 5 lỗi phổ biến của lớp.

## 5. Sửa nội dung
- 48 Unit, câu hỏi thi nói, từ vựng: file **`public/js/topics.js`**.
- Audio câu hỏi: mặc định máy tự đọc. Muốn dùng giọng thật, đặt file mp3 vào thư mục **`public/audio/`** theo tên `g6-01-q1.mp3` … `g6-01-q6.mp3` (lớp 6, Unit 1, câu 1–6) và `extra.mp3` cho câu "Now answer the extra questions.".
- Thời gian tối đa từng phần: `EXAM_TIME` trong **`public/js/topics.js`**.
- Tên trường, tên hiển thị (Tổ Ngoại ngữ): file **`public/js/config.js`** (mục `APP_INFO`).

## 6. Thêm giáo viên khác
- GV quản trị vào **Giáo viên → Cài đặt → Giáo viên được vào app** → nhập email → **Thêm giáo viên**.
- Giáo viên mới mở link app → **Giáo viên** → bấm **“Lần đầu vào app? Tạo mật khẩu”** → nhập email của mình, tự đặt mật khẩu 6 chữ số.
- Quên mật khẩu: nhập email → **Quên mật khẩu?** → mở thư Firebase gửi về để đặt lại.
- Tiêu chí chấm: file **`public/js/scorer.js`** (mục `RUBRIC`).

## 7. Speaking Test (thi nói 3 phần)
- Học sinh vào **🎤 Speaking Test** → chọn đề (mỗi khối 4 đề: giữa/cuối học kì I, giữa/cuối học kì II).
- **Part 1** Introduction: 2 câu hỏi về bản thân (tối đa 1 phút/câu) · **Part 2** Topic: chọn 1 trong 2 topic, 1 phút chuẩn bị, nói tối đa 5 phút (hết giờ có tiếng tút + hình "TIME IS UP") · **Part 3** Discussion: 3 câu hỏi về topic đã chọn (tối đa 1 phút/câu). Hết bài có tiếng tút, nhạc chúc mừng và hình "TIME IS UP".
- Chấm /2 điểm (4 tiêu chí × 0,5), có nhận xét từng phần và hướng khắc phục. Xem lại ở **HS xem điểm**.
- GV giao đề ở **Giao bài** (mục "🎤 Speaking Test"), xem điểm ở **GV xem điểm** (lọc Hình thức = Speaking Test).
- Sửa câu hỏi: file **`public/js/tests.js`**. Toàn bộ đề xem nhanh ở file **`DE SPEAKING TEST 6-9.md`**.
- Giọng thật: đặt mp3 vào `public/audio/` theo tên ghi ở đầu file `tests.js`.
