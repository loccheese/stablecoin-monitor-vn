import { useRef } from 'react'

const FAQ = [
  ['Stablecoin là gì?', 'Là token được thiết kế để luôn giữ giá 1 đô la (hoặc 1 euro), nhờ tài sản dự trữ phía sau hoặc một cơ chế thuật toán.'],
  ['Depeg là gì?', 'Là khi giá rời xa mức neo. App coi giá lệch từ 1% trở lên, ví dụ dưới $0,99, là depeg.'],
  ['App phát hiện bất thường thế nào?', 'Mỗi ngày app so độ lệch peg và biến động nguồn cung với ngưỡng cố định, đồng thời dùng mô hình Isolation Forest so với lịch sử của chính đồng đó.'],
  ['Theo dõi và Báo động khác nhau thế nào?', 'Theo dõi: một trong hai mô hình thấy ngày đó bất thường. Báo động: cả hai cùng thấy.'],
  ['Báo động có nghĩa là nên bán ngay?', 'Không. Đó là tín hiệu để kiểm tra thêm, như tin tức hay báo cáo dự trữ của bên phát hành. Đây không phải lời khuyên tài chính.'],
  ['Vì sao có sự kiện mô hình không phát hiện?', 'Mô hình chạy trên giá chốt mỗi ngày. Cú rơi bắt đầu và hồi lại trong cùng một ngày có thể không kịp hiện trên dữ liệu ngày.'],
  ['Dữ liệu cập nhật bao lâu một lần?', 'Giá trực tiếp từ CoinGecko mỗi phút. Cảnh báo dựa trên dữ liệu ngày của DefiLlama.'],
]

// Nút "?" mở tấm Hỏi đáp trượt ra từ bên trái. <dialog> lo phần khó: giữ focus bên trong, Esc để đóng, trả focus về nút
export default function Help() {
  const dlg = useRef<HTMLDialogElement>(null)
  const close = () => dlg.current?.close()
  return (
    <>
      <button type="button" className="sm-round" aria-label="Hỏi đáp" title="Hỏi đáp" aria-haspopup="dialog" onClick={() => dlg.current?.showModal()}>
        <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
          <circle cx="10" cy="10" r="7.5" /><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.9c0 1.5-2.2 2-2.2 3.1M10 14.2v.01" />
        </svg>
      </button>
      {/* bấm ra vùng tối bên ngoài thì đóng: vùng đó thuộc chính <dialog>, phần nội dung nằm trong .sm-help-in */}
      <dialog ref={dlg} className="sm-help" aria-labelledby="sm-help-h" onClick={(e) => e.target === dlg.current && close()}>
        <div className="sm-help-in">
          <div className="sm-help-head">
            <h2 id="sm-help-h">Hỏi đáp</h2>
            <button type="button" className="sm-round" aria-label="Đóng" onClick={close}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </div>
          <div className="sm-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}<i aria-hidden="true" /></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </dialog>
    </>
  )
}
