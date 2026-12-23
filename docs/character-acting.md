# Diễn xuất cho Huss và avatar Model Factory

## Viết và chỉnh kịch bản

Trong Production Studio, nhập từng câu vào phần kịch bản chi tiết. Đặt tên vai trước lời thoại khi cần xác định người nói. Ví dụ dưới đây dùng nhãn mà bộ sinh nhận diện được.

```text
Vai chính: Điện thoại của mình vừa rung!
Vai phụ: Mình nghe thấy tiếng động ở hành lang.
Người dẫn: Cả hai quay lại nhìn.
Vai chính: Ai vừa nhắn tin vậy?
```

Trong bước 1, mở **Hành động** dưới từng câu của kịch bản UniversalShort. Chỉnh vai, thời điểm theo phần trăm câu, tư thế, biểu cảm, clip, đạo cụ và gợi ý góc máy. Một động tác ở 50% bắt đầu giữa khoảng thoại sau khi tạo giọng. Hai động tác cùng vai trùng thời điểm sẽ lấy động tác cuối. Mỗi lần sửa thủ công, cả câu chuyển sang chế độ tùy chỉnh. Dùng **Tạo lại theo lời thoại** để thay danh sách đó bằng gợi ý mới. Lưu kịch bản rồi phân vai đầy đủ trước khi render.

Bộ sinh dùng từ khóa Anh và Việt. Khi nhân vật chỉ kể về việc đã xảy ra, hãy kiểm tra lại động tác được chọn. Lời dẫn không kích hoạt miệng của hai vai. Miệng cử động theo khoảng thoại, chưa khớp từng âm vị. Các góc máy là gợi ý, hệ thống gộp các lần cắt quá gần nhau. Dòng thời gian `shots` viết tay có ưu tiên về máy và clip. Hai tập có composition riêng dùng chuyển động được biên đạo trong mã nguồn.

## Kiểm tra avatar

Trong Model Factory, kiểm tra loại rig, kiểu mặt và khả năng gắn đạo cụ. Chọn biểu cảm hoặc clip, dừng và kéo thanh thời gian để xem từng frame. Avatar có cơ thể gộp thành một khối cần bản có khớp để diễn riêng tay chân. Các mảng vải liền qua nhiều chi có thể vẫn cần chỉnh trọng số bằng tay.

- `src/animation/acting.ts` tạo động tác và nội suy theo frame. `director.ts` ghép diễn xuất với thời gian thoại.
- `avatarRig.ts` xử lý khớp của model nhập cho cả viewer và Remotion. `handProps.ts` chứa bốn đạo cụ mẫu.
- `face.ts` ưu tiên morph tương thích và có phương án vẽ nét 2D. Khi tóc hoặc mũ in luôn mặt, cấu hình vùng UV trong `faceAtlas.ts` hoặc khai báo `extras.faceAtlas` trên mesh GLB. `patch` là [uMin, vMin, uMax, vMax], `drawing` là [u, v, rộng, cao] theo UV chuẩn hóa, `color` là màu da và `maxY` tùy chọn giới hạn chiều cao cục bộ.
- `garment.ts` dùng chung khi đóng gói và khi đọc GLB cũ có trọng số ước lượng của Model Factory. Đặt `extras.nativeWeights` trên mesh có trọng số riêng để giữ nguyên.

Chạy `admin/node_modules/.bin/tsx.cmd --test admin/tests/acting.test.ts` từ thư mục dự án để kiểm tra nhịp hành động, đổi vai, ghép clip, chuyển mặt và liên kết trang phục.
