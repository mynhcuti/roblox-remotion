# Kế hoạch cải thiện diễn xuất và chuyển động của King Arthur

Mục tiêu là để người xem nhận ra Arthur đang chú ý, gắng sức hay nhẹ nhõm ngay cả khi tắt tiếng. Khi nhân vật cử động, các mảng giáp giữ hình, bàn tay và vật thể tiếp xúc đúng lúc, bàn chân có điểm tựa, camera cho thấy được hành động chính.

**Mẫu đối chiếu** · [Bản dựng 15 giây, 450 frame ở 30 fps](../out/king-arthur-sword-draft.mp4) · [12 frame trích trực tiếp từ MP4](../out/king-arthur-review-frames.jpg)

![Các cặp frame đổi mặt, đổi dáng, giáp bị kéo và vị trí tay](../out/king-arthur-review-frames.jpg)

Đọc từ trái qua phải. Số frame bắt đầu từ 0.

| Hàng | Frame | Điểm cần xem |
| --- | --- | --- |
| 1 | 27, 28, 75, 112 | Mặt đổi trong một frame, lộ nền xám. Đạo cụ đổi vị trí cùng lúc. Khi xoay, giáp vai che mặt và có các dải tam giác ở sườn. |
| 2 | 187, 249, 250, 271 | Góc nghiêng lộ lớp mặt phẳng, mảng giáp đùi bị tách. 249 sang 250 đổi hẳn dáng ngay trong cùng cú máy. Khi lộn người, vương miện xuống sát mặt sàn. |
| 3 | 337, 369, 370, 411 | Giáp ngực bị kéo theo hai tay. Đoạn cúi người chuyển ngay sang đứng cười tại điểm cắt máy. Ở cuối, bàn tay và đạo cụ chồng hình khó đọc. |

## Ba quan sát từ HussHero

Đây là những gì nhìn thấy ở các đoạn đã xem. Cách tác giả dựng rig và nội suy bên trong chưa xác định.

- [In this town I say huss backwards](https://www.youtube.com/shorts/3pc0odcwXR8) — Ở cảnh sân bóng ban đêm, chân mày vẫn cau trong khi miệng chuyển từ nghiến răng sang mở rồi khép. Máy chuyển ra rộng khi cần theo dõi bóng. Tách nét miệng khỏi trạng thái cảm xúc, đổi cỡ cảnh khi đối tượng cần nhìn thay đổi.
- [Nobody remembers the kid in red](https://www.youtube.com/shorts/zo8bDLRTDm4) — Sau khi bóng rời tay, nhân vật áo đỏ giữ hai tay ở trên và người hơi nghiêng trong lúc bóng tới rổ. Dành thời gian cho người xem thấy kết quả của hành động trước khi chuyển tư thế.
- [In this town every huss gives you one dollar](https://www.youtube.com/shorts/U1KOLaZXXZg) — Ngay cảnh mở, nét mắt nhân vật đội mũ xanh chuyển từ căng sang vui khi tiền xuất hiện. Tay áo vẫn đọc được như khối riêng. Với Arthur, mũ, mắt, tay và giáp vai cần có đường viền tách bạch tương tự.

## Nguyên nhân và thứ tự sửa

### 1. Dùng cùng một bộ điều khiển nhân vật cho preview và render

Arthur đang đi qua `KingArthurPerformer` riêng, tải một GLB cố định và tự điều khiển khớp. Chuyển vai Arthur đã gán về [CastCharacter](../src/components/CastCharacter.tsx) với dữ liệu avatar từ Model Factory. Tách cấu hình mặt và điểm gắn đồ vật của Arthur khỏi code diễn hoạt dùng chung. Giữ quy tắc chặn render khi vai chưa gán.

Tạo bản kiểm tra với máy cố định, ánh sáng đều, tắt rung và hiệu ứng. Giữ cùng thông số máy để so sánh hai phiên bản. Ghi lại phiên bản GLB và thông tin thật về rig, decal, xương mặt, morph target và clip phát được. Đưa cùng hàm lấy mẫu theo frame vào [viewer](../admin/src/components/Model3DViewer.tsx) và Remotion.

**Đạt khi** tua ngẫu nhiên đến một frame, phát tuần tự đến frame đó và xuất still riêng đều cho cùng tư thế, biểu cảm và vị trí đạo cụ.

### 2. Sửa giáp từ khâu tạo GLB

GLB Arthur dùng một mesh giáp với một skin 10 khớp. [glbBuilder.ts](../admin/server/glbBuilder.ts#L2343) đang ước lượng trọng số theo tọa độ đỉnh và ngưỡng chia thân, tay, chân. Khi một mảng cứng nhận ảnh hưởng từ các xương chuyển động xa nhau, bề mặt bị kéo. Việc cố định xoay thân trên trong [cảnh Arthur](../src/scenes/KingArthurSwordDraft.tsx#L298) chưa giải quyết được hiện tượng này.

Đo trên GLB `mf-craft-1797090608199-ee1e01` bằng cách áp pose hiện tại qua ma trận xương và trọng số của từng đỉnh. So chiều dài cạnh sau biến dạng với chiều dài gốc, tính một lần mỗi cặp chỉ số đỉnh và bỏ cạnh ngắn từ 0,01 đơn vị trở xuống. Đây là phép đo hình học trên model, độc lập với độ phóng đại của camera.

| Mốc | Cạnh dài hơn 2 lần | Cạnh dài hơn 3 lần | Tổng cạnh xét |
| --- | ---: | ---: | ---: |
| Tư thế gốc | 0 | 0 | 11.975 |
| Frame 112 · 3,73 giây | 618 | 299 | 11.975 |
| Frame 337 · 11,23 giây | 495 | 176 | 11.975 |
| Frame 375 · 12,50 giây | 95 | 2 | 11.975 |

1. Hiển thị màu theo xương có ảnh hưởng lớn nhất và tô các tam giác bị kéo. Đối chiếu với đường ráp giáp ở vai, nách, hông và đùi.
2. Ưu tiên trọng số gốc nếu nguồn có dữ liệu phù hợp. Với giáp Arthur, tách theo mảng hình học và đường ráp thật. Cho từng tấm cứng đi theo một xương chính. Chỉ trộn trọng số ở phần mềm hoặc khớp nối. Nếu mesh liền qua nhiều tấm, chỉnh đường ráp và trọng số trong công cụ 3D trước khi đóng gói lại.
3. Xuất GLB phiên bản mới, xác thực ma trận nghỉ và kiểm tra lại đủ 450 frame. Quy tắc cho vải mềm cần bộ thử riêng với áo dài tay.

**Đạt khi** mép tấm cứng giữ chiều dài trong sai số đề xuất 2%, không có dải tam giác nối tay và ngực, không hở mảng đen khi giơ tay và gập chân. Khi đổi topology, so tỉ lệ và hình ảnh trên từng vùng tương ứng.

### 3. Làm nét mặt có diễn biến

[Cảnh hiện tại](../src/scenes/KingArthurSwordDraft.tsx#L40) phủ một mặt phẳng có nền xám lên nụ cười gốc. Hai nhãn `focused` và `angry` dùng cùng nét vẽ. Từ frame 75 đến 369, tương đương 9,83 giây, phần mặt vẽ gần như giữ nguyên. GLB này có đầu Happy_Player1 và thiếu morph target hoặc khớp mặt độc lập.

- Chuẩn bị mặt nền sạch trên đúng đầu Arthur. Kiểm tra UV và tách hoặc thay nét gốc trước khi thêm mắt, mày, miệng. Dùng texture bám bề mặt đầu, giữ tông da và ánh sáng khi xoay. Nếu mặt cười đã nằm trong hình học, cần biến thể đầu trung tính tương thích do Model Factory nhập.
- Điều khiển riêng hướng nhìn, chớp mắt, độ cau mày và độ mở miệng. Với nét 2D, nội suy các điểm điều khiển của từng nét. Với hai ảnh khác bố cục, dùng một nét trung gian hoặc nhịp chớp mắt để tránh bóng đôi.
- Mỗi vai có cue theo frame, cường độ, thời gian chuyển và hướng nhìn. Ưu tiên cue cụ thể, sau đó suy từ hành động và nội dung beat. Giữ trạng thái qua điểm cắt máy. Trong [UniversalShort](../src/scenes/UniversalShort.tsx#L391), đưa cả vai nghe và vai nói qua cùng cơ chế. Truyền dữ liệu đến nhánh avatar nhập của [CastCharacter](../src/components/CastCharacter.tsx#L394).
- Dùng sáu trạng thái hiện có. Thử 3–5 frame cho phản ứng nhanh, 6–10 frame khi thả lỏng. Cho ánh mắt đi trước đầu khoảng 2–3 frame nếu phù hợp. Căn nhịp theo hành động vì bản này chỉ dùng nhạc nền.

**Đạt khi** xem chính diện, góc 3/4 và nghiêng đều không thấy viền miếng dán hoặc hai bộ mắt. Người xem phân biệt được tập trung, gắng sức và vui bằng mắt, mày và miệng trong cùng cỡ cảnh.

### 4. Nối động tác và làm rõ tiếp xúc

[evaluatePoseWithMotion](../src/animation/poses.ts#L379) trả kết quả clip sớm, bỏ qua phần chuyển tư thế phía dưới. Đoạn 75–249 phát clip 2,6 giây ở tốc độ 1,15, tức khoảng 2,58 vòng rồi cắt ngang. Ở frame 408, tư thế trước được đặt là `charge_up` dù đoạn ngay trước đang phát `victory_jump`.

1. Phân biệt hành động một lần và động tác lặp. Đặt điểm chuẩn bị, hành động chính, giữ dáng, hồi phục. Lấy tư thế thoát thực tế của clip trước và hòa sang clip sau trong khoảng 4–8 frame. Giữ quỹ đạo xoay đủ vòng, tránh quay ngược khi nội suy. Kiểm tra cả các mốc 75, 250, 302, 370 và 408.
2. Đặt điểm tiếp đất theo bàn chân, khóa chân trụ trong pha chịu lực và để thân người dịch chuyển bù. Kiểm tra khoảng cách vương miện tới sàn ở đoạn 8,33–10,07 giây. Dùng mốc tiếp đất để bắt đầu nhún gối và ổn định thân.
3. Chuẩn hóa tiếp xúc đồ vật bằng điểm neo trên tay và vật thể, có thời điểm chạm, theo tay và rời tay. Giữ vị trí, tỷ lệ và hướng trong không gian tại thời điểm chuyển điểm neo. Đo trước bằng đạo cụ đơn giản như cốc hoặc bóng. Khi cần, dùng IK hai đoạn để khuỷu và cổ tay tới đúng vị trí. Kiểm tra riêng cổ tay trong góc nghiêng.
4. Ở [frame 28](../src/scenes/KingArthurSwordDraft.tsx#L534), hai phiên bản đạo cụ đổi hiển thị ngay lập tức, một phiên bản có hệ số thu nhỏ 0,62. Thay đổi này cần một đoạn chuyển động liên tục. Kiểm tra thêm quan hệ cha con của phụ kiện lưng vì GLB hiện đặt nó dưới node Head.

**Đạt khi** xem ở tốc độ thường và 0,25× đều không thấy bật tư thế hoặc vật thể đổi kích thước khi tiếp xúc. Mục tiêu thử là độ trượt chân trụ dưới 0,05 đơn vị trong pha đứng yên và sai lệch điểm neo dưới 0,03 đơn vị trong pha giữ. Hiệu chỉnh theo kích thước avatar.

### 5. Hoàn thiện camera, ánh sáng và hiệu ứng

Giữ máy đủ rộng khi nhìn toàn thân, dành cận cảnh cho quyết định hoặc phản ứng. Ở 3,73 giây, vai đã che gần hết mặt. Chọn góc để đọc được hướng đầu trước lúc xoay, giữ trọn dáng và điểm tiếp đất trong đoạn lộn người. Hạ độ sáng vùng bụng ở giây 11 và cho vệt sáng tan trước lúc cần nhìn mặt. [Vệt sáng hiện tại](../src/scenes/KingArthurSwordDraft.tsx#L647) xoay theo chu kỳ riêng nên có thể lệch nhịp diễn. Chỉ thêm lại rung máy và hiệu ứng sau khi chuyển động đọc rõ ở bản máy cố định.

## Thứ tự xuất bản thử

| Bản | Phạm vi | Quyết định sau khi xem |
| --- | --- | --- |
| A | Frame 302–370 với máy cố định, tắt hiệu ứng | Giáp còn kéo ở 337 không, mặt có chuyển từ tập trung qua gắng sức đến thả lỏng không? |
| B | Frame 0–80 và 398–449, xem cả chính diện và góc nghiêng | Tiếp xúc đồ vật, vị trí bàn tay và nét mặt có liên tục khi đổi trạng thái không? |
| C | Frame 235–315 với toàn thân trong hình | Nối clip, quỹ đạo xoay và tiếp đất đã liền mạch chưa? |
| D | Toàn bộ 15 giây ở 1080×1920, 30 fps | So sánh với bản gốc ở cùng 12 mốc, kiểm tra ở tốc độ thật và phát chậm, kiểm tra lại preview sau khi tua. |

Trước khi dùng chung cho các tập khác, chạy lại với Huss và một avatar nhập có cấu trúc khác Arthur. Chỉ liệt kê các biểu cảm và chuyển động đã có dữ liệu điều khiển tương thích trong bộ chọn phát thử. Các con số về thời lượng chuyển và ngưỡng nghiệm thu là mục tiêu đề xuất cho lần thử đầu.
