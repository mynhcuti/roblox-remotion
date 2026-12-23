# Explainer Studio

Mở [Explainer Studio](http://localhost:5175/?tab=explainer) khi panel đang chạy. Để chạy lại panel, dùng `npm.cmd run dev` từ thư mục `admin`.

## Từ kịch bản đến video

1. Chọn **Tạo mới**. Dán lời kể, mỗi dòng một cảnh. Studio sẽ chia dòng dài tại dấu câu hoặc sau khoảng 16 tiếng. Giới hạn mỗi tập là 100 cảnh và 600 giây.
2. Với **Bài viết**, dùng URL HTTPS công khai. Studio chọn các câu nổi bật từ đoạn văn HTML, giữ nguyên văn và thứ tự. Kiểm tra nguồn, viết lại lời kể, rồi duyệt. Trang yêu cầu đăng nhập hoặc dựng văn bản bằng JavaScript có thể cần dán nội dung.
3. Với **Chủ đề**, Studio dùng mô hình Ollama ở 127.0.0.1 cổng 11434. Biến môi trường `EXPLAINER_OLLAMA_MODEL` chọn mô hình. Nếu bỏ trống, Studio dùng mô hình đầu tiên tìm được trên máy. Khi thiếu mô hình, Studio tạo dàn ý có đánh dấu cần duyệt. Thay các dòng trong ngoặc vuông trước khi duyệt.
4. Nhấn vào thẻ phong cách để mở demo. Với cảnh tự soạn, phong cách quyết định màu, nhạc mặc định và nhóm minh họa. Dùng **Hình ảnh → Trích demo gốc** để phát một đoạn có sẵn, bao gồm chữ và máy quay gốc. Chọn giây bắt đầu và kiểu riêng của cảnh. Studio cho phép tối đa ba demo khác nhau trong mỗi tập để hạn chế bộ nhớ GPU.
5. Chọn giọng, nhạc và hiệu ứng. **Căn âm thanh để xem thử** phối trước lời kể và nhạc. Bấm Phát để nghe. Edge TTS gửi văn bản đến Microsoft. Nếu không muốn gửi lời kể, dùng **Bản thu của tôi** với WAV/MP3 tối đa 40 MB hoặc **Không lời**. Với bản thu, thời lượng mỗi cảnh là trọng số phân chia thời gian, phụ đề ước lượng theo lời kể đã nhập.
6. Chọn **So sánh 15s** để thử ba phong cách cùng lúc. Các cảnh có kiểu riêng vẫn giữ nguyên.
7. Lưu và xuất. Studio kiểm tra bố cục 9:16 và 16:9 trước mỗi MP4. Khi kiểm tra thất bại, xem nhật ký ở **Hàng đợi**. Rút ngắn chữ nhấn, đổi hình hoặc chỉnh thời điểm trích demo, rồi lưu và tạo lượt mới. Mỗi lượt gắn với phiên bản đã lưu.
8. Mở lại tập từ hàng đợi để xem các bản xuất hoặc mở hộp thoại YouTube. Để xuất hàng loạt, vào **Dự án** trong Explainer Studio, đánh dấu các tập rồi xếp hàng. Chỉ các bản đã lưu được đưa vào hàng đợi.

## Kết hợp với Roblox

Trong **Studio → Cảnh quay → Minh họa Explainer**, chọn câu thoại, hình, màu, máy quay và chuyển cảnh. Có thể dùng lại thiết lập từ một cảnh Explainer đã lưu. Chọn câu cuối để kéo dài hình qua nhiều câu. Hai thanh trượt chỉnh phần trăm của câu đầu và câu cuối. Nhấn vào dải tím **Minh họa** để tới cảnh đó.

- Hình thay toàn khung trong khoảng đã chọn. Các động tác Roblox vẫn dựa trên thời gian gốc. Phần lời và phụ đề ShortsHUD tiếp tục chạy. Mở WAV để xem thử hình minh họa theo âm thanh. MP4 đã dựng mới hiển thị cả nhân vật.
- Gợi ý dựa trên từ khóa trong kịch bản. Chỉ khi nhấn **Chèn gợi ý** thì Studio mới thêm hình vào bản nháp. Khi lời kể thay đổi, mốc minh họa đi theo mã câu. Nếu xóa câu làm mốc, gỡ minh họa đó rồi chọn lại phạm vi.
- Tính năng áp dụng cho UniversalShort. Các tập có bố cục riêng vẫn có thể sao chép kịch bản sang Explainer. Tám hình chuyển động dùng chung bảng màu của thư viện. Chữ động và trích demo có chữ chỉ dùng khi dựng Explainer độc lập.

Trong **Explainer Studio → Kết hợp Roblox**, chọn một trong ba luồng.

1. **Chèn vào Roblox** mở trình sửa tập có sẵn. Lưu dự án Explainer nếu muốn lấy thiết lập của từng cảnh từ dự án đó.
2. **Tạo tập Roblox** tạo bản sao dành cho Studio. Để giữ nguyên bản phối, trước tiên chọn **Căn âm thanh để xem thử**, rồi bật **Giữ bản phối Explainer**. Khi bản phối còn khớp, **Chạy toàn bộ** bỏ qua bước tạo giọng. Nút **Tạo giọng** riêng sẽ thay bản phối bằng Kokoro. Kiểm tra lời kể, duyệt và phân vai trước khi dựng.
3. **Nhập từ Roblox** tạo bản sao Explainer theo từng câu. Bản ghi âm đã khớp có thể được sao chép cùng kịch bản đã duyệt. Hình kéo dài qua nhiều câu được gắn cho câu đầu, các câu khác có thể chỉnh trong Explainer.

Hai bản sao độc lập sau khi tạo. Nếu muốn chỉnh một timeline duy nhất, dùng trực tiếp phần **Minh họa Explainer** trong Studio.

## Môi trường

- Dùng bản engine trong `explainer-video`. Cài thư viện Node bằng `npm.cmd ci` trong `admin` và `explainer-video` nếu dựng trên máy mới.
- Cần Chrome hoặc Chromium, FFmpeg và FFprobe. Dùng Python của `.venv` ở thư mục gốc hoặc khai báo `EXPLAINER_PYTHON`. Có thể cài bằng `uv pip install --python .venv/Scripts/python.exe numpy scipy Pillow edge-tts`.
- Dữ liệu lưu ở `admin/data/explainer`, bản xuất ở `admin/data/versions/<slug>`. Âm thanh phối được lưu tạm trong `cache` và dùng lại khi xuất hai tỷ lệ. Các tệp phối quá bảy ngày được dọn khi tạo bản phối mới.
- Chạy kiểm thử từ `admin` bằng `node --import tsx --test tests/explainer.test.ts tests/queue.test.ts tests/publications.test.ts`.
