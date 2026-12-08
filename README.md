# Stablecoin Monitor

Web app phát hiện sớm rủi ro **mất giá (depeg)** của stablecoin từ dữ liệu on-chain thật.

> 📸 *(Chèn ảnh chụp dashboard vào đây)* · 🔗 **Live demo:** *(link)*

## Vấn đề
Stablecoin được thiết kế để luôn bằng $1, nhưng không phải lúc nào cũng giữ được. Tháng 3/2023, khi ngân hàng SVB sập, USDC rớt xuống khoảng $0,88 (dữ liệu theo ngày ghi nhận đáy $0,961). App này theo dõi giá và nguồn cung để báo động khi có dấu hiệu bất thường.

## Cách hoạt động
```
DefiLlama API → FastAPI (cache 1h) → đặc trưng → Z-score + Isolation Forest → 3 mức cảnh báo → React
```
| Thành phần | Chi tiết |
|---|---|
| Dữ liệu | DefiLlama Stablecoins API (miễn phí): giá và nguồn cung theo ngày |
| Giá hiện tại | CoinGecko `/simple/price` (miễn phí, không cần key), backend gọi tối đa 1 lần/phút; chỉ để hiển thị, model vẫn dùng dữ liệu ngày |
| Đặc trưng | Độ lệch giá so với $1 (%), % thay đổi nguồn cung theo ngày |
| Model 1: Z-score | Báo khi giá lệch > 0,5%, hoặc nguồn cung biến động > 3σ so với 30 ngày trước |
| Model 2: Isolation Forest | Học không giám sát, đánh dấu các ngày "khác biệt" nhất |
| Kết hợp | 🟢 Ổn định (0 model báo) · 🟡 Theo dõi (1 model) · 🔴 Báo động (cả 2), kèm lý do bằng chữ |
| Depeg | Giá thực tế lệch từ 1% khỏi $1 (dưới $0,99 / trên $1,01). Tín hiệu bất thường (Theo dõi, Báo động) chưa chắc là depeg |

## Tính năng cho người dùng phổ thông
- **Trang giới thiệu (`#/`):** câu hỏi "1 USDT có còn bằng 1 đô la?", biểu đồ thật vụ USDC 3/2023 tự vẽ, kết quả mô hình trên 9 vụ depeg (kể cả vụ bỏ sót). Bảng theo dõi nằm ở `#/tong-quan`.
- **Tổng quan:** 15 stablecoin neo USD lớn nhất theo vốn hóa (số token × giá DefiLlama). Xếp theo vốn hóa chứ không theo số token, để đồng đã sụp hẳn mà token vẫn còn trong ví (như USDX từ 11/2025, DefiLlama ngừng định giá) không chiếm chỗ; đồng đang lệch peg vẫn ở lại để theo dõi.
- **Neo EUR (phần phụ):** 3 đồng neo Euro lớn nhất (EURC, EURCV, EURE), giá và độ lệch tính theo €1. Giá lấy từ CoinGecko tính sẵn bằng EUR vì DefiLlama chỉ quy đổi số token theo tỷ giá EUR/USD làm tròn, không phản ánh lệch peg. Gói miễn phí của CoinGecko giới hạn 365 ngày lịch sử và tần suất gọi, nên kết quả được giữ 6 giờ. Tiền của tôi dùng tỷ giá EUR/VND của Vietcombank.
- **Tín hiệu bất thường:** danh sách ngày bị model đánh dấu, lọc theo mức, sắp xếp, bấm một ngày để xem trên biểu đồ và so với 3 ngày trước và sau.
- **Tiền của tôi:** nhập số lượng đang giữ (hiểu cả "2tr", "1 tỷ 2") và tỷ giá (nhập tay hoặc lấy từ Vietcombank), app quy ra VND số tiền có thể tạm mất nếu đồng rớt như ngày tệ nhất trong lịch sử.
- **Cơ chế bảo chứng:** fiat-backed / crypto-backed / algorithmic theo phân loại của DefiLlama, kèm rủi ro chính của từng nhóm.
- **Dòng thời gian biến động:** phát lại từng ngày 9 vụ có lời kể (UST, USDT 2022; USDC, DAI, USDR 2023; FDUSD, USDe, deUSD 2025; USR 2026), hoặc tua lại bất kỳ đồng nào quanh một ngày chọn trên biểu đồ (khoảng không có lời kể ghi "Chưa ghi nhận lời kể").

## Kết quả (USDC, 12/2022–6/2023)
- **11/3/2023 → 🟡 Theo dõi**: nguồn cung -2,26%/ngày (z = 5,3).
- **12–14/3/2023 → 🔴 Báo động**: cả hai model cùng báo.
- Cả giai đoạn: 198 ngày 🟢, 8 ngày 🟡, 5 ngày 🔴.

**Giới hạn:** USDC rớt dưới $0,99 từ khoảng 2h sáng UTC ngày 11/3/2023, nên mức 🟡 ngày 11/3 **không** phải cảnh báo sớm. Dữ liệu theo ngày chỉ phát hiện được sự cố khi nó đã xảy ra. Muốn cảnh báo trước vài giờ (như nghiên cứu CurveMetrics của Xenophon Labs) cần dữ liệu theo giờ, ví dụ tỷ trọng các đồng trong pool Curve 3pool.

## Chạy thử
Cần Python 3.10+ và Node.js 18+. Mở **2 cửa sổ terminal** trong thư mục này:

```bash
# Terminal 1 — backend (nhà bếp)
python -m pip install -r requirements.txt
python -m uvicorn api:app --reload
```
```bash
# Terminal 2 — giao diện (phòng ăn)
cd frontend
npm install
npm run dev
```
Mở http://localhost:5173

Không có mạng? Chạy backend bằng dữ liệu USDC có sẵn (dòng thời gian chỉ có vụ USDC):
- Windows PowerShell: `$env:OFFLINE="1"; python -m uvicorn api:app`
- macOS/Linux: `OFFLINE=1 python -m uvicorn api:app`

Kiểm tra: `python test_detect.py` và `python test_api.py`.

## Đưa lên mạng (Render, miễn phí)

Backend phục vụ luôn giao diện đã build, nên chỉ cần **một** dịch vụ và một link.
`Dockerfile` build React rồi chạy FastAPI; `render.yaml` khai báo dịch vụ cho Render.

1. Đẩy code lên một repo GitHub (`.gitignore` đã loại `node_modules`, `dist`).
2. Trên [render.com](https://render.com): đăng nhập bằng GitHub → **New → Blueprint** → chọn repo → **Apply**.
3. Đợi build xong (5–10 phút). Link có dạng `https://stablecoin-monitor.onrender.com`.

Lưu ý gói miễn phí: dịch vụ ngủ sau 15 phút không ai vào, lượt mở đầu tiên sau đó mất khoảng 1 phút để thức dậy.
CoinGecko hoặc Vietcombank có thể chặn IP máy chủ nước ngoài; khi đó app tự ẩn giá trực tiếp và cho nhập tỷ giá tay.

## Cấu trúc
| File | Vai trò |
|---|---|
| `detect.py` | 2 model + hàm `classify()` gộp thành 3 mức |
| `data.py` | Lấy dữ liệu DefiLlama, cache 1 giờ, chế độ offline |
| `api.py` | FastAPI: `/api/coins`, `/api/coins/{id}`, `/api/overview`, `/api/live` |
| `frontend/` | React + TypeScript (Vite), style theo template Teal Treasury, font Inter + JetBrains Mono |
| `frontend/src/content.ts` | Lời giải thích cơ chế bảo chứng và diễn biến các vụ trong dòng thời gian |
| `app.py` | Bản Streamlit cũ (bản nháp đầu tiên) |
| `demo.py` | Vẽ biểu đồ PNG từ dữ liệu offline |

## Tech stack
Python · FastAPI · pandas · scikit-learn · React · TypeScript · Vite

Giao diện dựa trên template *Teal Treasury Landing* (MIT, Kedhareswer Naidu).
