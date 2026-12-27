# DLA Plan

CAD 2D chạy trên trình duyệt của Đinh Lê Architects. Mục tiêu: bớt phí bản quyền CAD và vẽ mặt bằng nhanh hơn.
Trả lời bằng tiếng Việt, đơn vị mm và m². Ngắn gọn, ưu tiên bảng và checklist.

## Lệnh
- `node build.mjs`: tạo `dist/DLA-Plan.html` (một file, chạy offline, xuất thẳng .dwg/.dxf) và `dist/web/` (bản nhiều file).
- `node test/io.test.cjs [file.dwg ...]`: kiểm lõi, kèm thống kê file DWG thật nếu truyền vào.
- `python test/ui_test.py`: kiểm giao diện (cần playwright).
Sửa trong `src/`, không sửa `dist/`. Chạy build và test sau mỗi thay đổi.

## Cấu trúc
- `src/index.html`: giao diện, bắt điểm, lệnh, bảng thuộc tính, PDF, lưu trữ.
- `src/pdf.js`: biến toàn cục `DPDF`. `DPDF.Ctx` giả lập Canvas 2D nhưng ghi ra PDF vector, nên `sheet()` dùng lại `drawB()` và `paint()`. Thêm lệnh vẽ canvas mới vào hai hàm đó thì phải có trong `Ctx`. `DPDF.ctb()` đọc file .ctb.
- `src/cad.js`: biến toàn cục `CAD`. Hình học, hatch, tìm vùng kín (`trace`), `trim`/`extend`/`offset`, đọc (`read`, `convert`) và ghi (`write`) DWG/DXF.
- `vendor/acad-ts.js`: @node-projects/acad-ts 3.10.0 (MIT), đóng gói IIFE bằng esbuild, biến `ACAD`. `vendor/polygon-clipping.js` 0.15.7 (MIT).
- `vendor/fonts.js`: font nhúng PDF, Arimo (cùng số đo Arial) và Be Vietnam Pro (OFL), rút gọn bằng `pyftsubset --no-hinting`. Bản nhiều file chỉ tải khi xuất PDF.

## Mô hình dữ liệu (`D`)
- Mặt bằng tham số: `walls` (tim tường, `t` dày), `ops` (cửa theo tường), `items`, `names` (tên phòng), `dims`.
- Nét 2D: `ents` (`t`: l p c a t h i d n s; `L` layer, `c` màu, `k` kiểu nét), `blocks`, `layers`, `lts`. Mô tả đầy đủ ở đầu `cad.js`.
- `ents` và `blocks` KHÔNG sửa tại chỗ, luôn gán mảng/đối tượng mới. Hoàn tác và cache dựa vào tham chiếu.
- `lays`: layout đọc từ file, đã đổi ra mm trên giấy, gốc ở góc dưới trái tờ (mô tả ở đầu `cad.js`). Cũng KHÔNG sửa tại chỗ. Chỉ xem và in: `SP` là không gian đang xem (-1 là model), `lay()` trả layout hiện tại, `goS()` chuyển thẻ. Hàm nào sửa bản vẽ phải chặn khi `lay()` khác null.
- `layers[].np`: layer không in (cả Defpoints), `hideF(fr, 1)` bỏ khi in.
- `flatDoc()` gộp mặt bằng và nét 2D trước khi xuất.
- Khóa lưu trình duyệt: localStorage `dla-plan-v1`, IndexedDB `dla-plan` (bản vẽ lớn, thư viện block). Giữ tương thích, hàm `fix()` bổ sung trường mới.

## Nét in
- `D.set.ctb`: `n` tên bảng, `m` màu in (`k` đen trắng, `o` màu đối tượng, `f` theo file CTB), `p[ACI]` = `{w mm, c, s, g}`. Mặc định ở `CTB0()`, theo bộ nét DLA 0,09 / 0,18 / 0,25 / 0,35.
- Thứ tự ưu tiên trong `pen()`: bề dày theo màu, rồi bề dày layer, rồi 0,18 (hatch 0,1). Màu RGB không tra bảng. Tường, cửa, nội thất, kích thước tra theo màu layer xuất DWG.

## Quy ước
- Lệnh gõ tắt theo AutoCAD (L, REC, C, H, TR, O, M, CO, MI, RO, LE...), khai trong `TOOLS`.
- Trang trên claude.ai không tải được .dwg/.dxf trực tiếp nên `give()` bọc zip; bản một file thì tải thẳng.
- Không dùng LibreDWG trong sản phẩm (GPL-3.0). Chỉ dùng để kiểm chứng.

## Giới hạn hiện tại
- Layout chỉ xem và in, chưa sửa, chưa ghi ra DWG/DXF. Khung nhìn 3D để trống. Chưa đọc màu, nét gán riêng cho layer trong từng khung nhìn. File R12 không có layout. Không giữ xref, ảnh, khối 3D. Thuộc tính block thành chữ thường. MLeader, Leader, Spline, Ellipse đổi thành nét.
- Vì vậy file xuất ra không thay thế nguyên vẹn file gốc.
- PDF từ model chỉ A3 ngang, một trang; từ layout thì đúng khổ giấy trong file, gộp được nhiều trang. Ký tự ngoài font nhúng in thành dấu hỏi và có báo.
- Không đọc bề dày nét gán riêng từng đối tượng, không vẽ bề rộng polyline (`w`). CTB: bỏ qua kiểu nét, đầu nét, STB. CHƯA thử với file .ctb thật của công ty.
- Layout đã kiểm bằng DWG/DXF mẫu của ACadSharp (AutoCAD ghi) và ezdxf, CHƯA thử hồ sơ thật. Độ lệch in (plot offset) khi giấy xoay chưa kiểm được.
- acad-ts ghi DXF sai góc xoay khung nhìn (mã 50, 51), cần sửa nếu làm phần xuất layout.
- Đã kiểm bằng LibreDWG và ezdxf. CHƯA kiểm trên enjiCAD.

## Việc tiếp theo
1. Mở file xuất trên enjiCAD: chữ Việt, kích thước, hatch, layer, block.
2. Nạp `N:\CAD\DLA-CAD\Library\DLA Lib.dxf`, đưa layer chuẩn và khung tên thật của công ty vào mặc định.
3. Thử 10 bản vẽ DWG thật, ghi lại đối tượng bị bỏ qua.
4. Nạp file .ctb thật của công ty, in thử so với enjiCAD.
5. Thử layout trên hồ sơ DWG thật. Sau đó: ghi layout ra DWG/DXF, sửa trên layout.
6. Chỉnh đỉnh bằng grip, fillet, chamfer, array.
