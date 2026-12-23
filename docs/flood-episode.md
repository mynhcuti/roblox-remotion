# Tập 01 · The Water Is Rising and My Best Friend Can't Swim

Huss che giấu chuyện mình không biết bơi. Mimi tin cậu, Ethan giữ lời hứa và Ryan tìm cách gọi cứu hộ. Điểm kết của câu chuyện là lúc Huss dám nhờ người khác ở lại bên mình.

## Bản duyệt

- [Bản nháp 11 phút](../out/flood-draft.mp4) dùng 960×540, 2 hình/giây để duyệt thoại, thứ tự cảnh và nhạc. Mở kèm [phụ đề tiếng Anh](../out/flood.en.srt) nếu cần. Mỗi dòng ứng với một lượt thoại.
- [Đoạn thử 60 giây](../out/flood-opening.mp4) dùng 1920×1080, 30 hình/giây. Đây là bản mở đầu sửa sau lần xuất nháp, có thêm cảnh trao phao, Ryan gọi bạn và thanh rèm tuột xuống.
- Trong Remotion Studio chọn **FloodEpisode** để xem 8 đoạn nối tiếp, hoặc **SurvivalChapter** để xem đoạn mở đầu. Studio phát WAV thoại gốc. Bản MP4 ghép qua dòng lệnh có thêm nhạc và hiệu ứng.

| Mốc | Nội dung cần duyệt |
|---|---|
| 00:00 | Huss có lý do đủ rõ để giấu chuyện không biết bơi không? |
| 01:00 | Cách làm bè và vai trò của nút dây |
| 02:30 | Tiếng gõ và quyết định quay lại |
| 04:00 | Ethan lên bè, Huss bước sang bệ cửa |
| 05:30 | Chiếc phao tuột khỏi tầm tay và lời thú nhận |
| 07:00 | Tìm phao thứ hai, lấy dây cột cờ |
| 08:30 | Ethan đổi góc kéo, cả nhóm cứu Huss |
| 10:00 | Đội cứu hộ đến và buổi học bơi đầu tiên |

Bản nháp dùng các tư thế và chuyển động thử. Cần hoàn thiện tương tác tay với dây, sức nổi của bè, cửa phòng nhạc, thuyền cứu hộ và cảnh chuyển từ mái trường sang hồ bơi. Các đoạn giữ máy dài cần thêm hành động hoặc rút gọn. Chưa dùng bản này để đăng.

## Sản xuất từ thư mục gốc trên Windows

```powershell
npm.cmd run flood:check
npm.cmd run dev
npm.cmd run flood:draft
npm.cmd run flood:render -- 7
npm.cmd run flood:render
```

Các lệnh độc lập. Lệnh thứ hai mở Studio. Lệnh thứ tư dựng riêng đoạn 7 có âm thanh vào `out/flood-master/review-7.mp4`. Lệnh cuối xuất `out/flood.mp4`. Chỉ dùng bản đầy đủ sau khi đã xử lý phản hồi bản dựng. Không có lệnh đăng YouTube tự động.

- Danh sách vai và thời lượng ở [episode.json](../stories/longform/flood/episode.json). Sửa thoại, giọng và thời điểm trong tệp 1.json đến 8.json cùng thư mục. Thời gian tính theo giây từ đầu đoạn. Giữ đồng nhất voiceProfiles giữa các đoạn.
- Chuyển động, điểm cắt và góc máy được tính bằng mã trong [SurvivalChapter](../src/scenes/SurvivalChapter.tsx) và [floodStage](../src/animation/floodStage.ts). Các lớp này không kéo thả trực tiếp trong Studio. [FloodedSchool](../src/locations/FloodedSchool.tsx) chứa trường học, nước và phao.
- Lệnh xuất kiểm tra vai, nguồn GLB, thời lượng và needsReview trước TTS. Tệp thoại mới hơn WAV hoặc cues sẽ được tổng hợp lại bằng Kokoro. [Bộ phối âm](../scripts/flood-mix.py) chạy ở 24 kHz, tương ứng 800 mẫu mỗi khung. Phụ đề cụm từ trong phim dùng ước lượng theo năng lượng giọng.
- Các đoạn hình đã xuất nằm trong thư mục draft hoặc master theo mã nội dung. Thay thoại một đoạn sẽ tạo bản mới cho đoạn đó. Thay mã cảnh dùng chung có thể khiến mọi đoạn cần xuất lại. Tệp .part.mp4 chưa hoàn tất sẽ không được tái sử dụng.
- Quy trình dựng hiện viết riêng cho tập lũ lụt, 8 đoạn. Muốn đổi tập cần viết diễn xuất, đạo cụ, góc quay và bản phối mới.

## Gói nội dung dự kiến

**Title** — The Water Is Rising and My Best Friend Can't Swim | Roblox Survival Movie

**Description** — Huss gave Mimi the only life ring in their classroom. He told her he could swim. Now the water is rising, a friend is trapped in the music room, and one promise could keep the rescue team from finding them all.

**Thumbnail A** — Cận mặt Huss trên bệ cửa, phao cam trôi khỏi tay, Mimi nhìn xuống từ mái.

**Thumbnail B** — Cận chiếc phao giữa hai bạn ở đầu phim, nước cuốn sách qua chân bàn. Dùng một hình rõ, không gắn chữ lên nhân vật.

Ghi nhận sau 24 giờ và 7 ngày gồm lượt hiển thị, CTR theo nguồn, tỷ lệ còn xem ở giây 30, thời lượng xem trung bình, điểm tụt theo bảng mốc, số phút người duyệt và giờ máy chạy. Chỉ tính lợi nhuận khi có doanh thu và chi phí thực.
