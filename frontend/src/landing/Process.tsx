export default function Process() {
  return (
    <section className="ld-sec">
      <h2>Quy trình giám sát mỗi ngày</h2>
      <ol className="ld-steps">
        <li>
          <h3>Thu thập dữ liệu</h3>
          <p>Giá và khối lượng mỗi phút từ CoinGecko, giá chốt ngày và nguồn cung từ DefiLlama.</p>
        </li>
        <li>
          <h3>Phát hiện bất thường</h3>
          <p>Ngưỡng lệch peg và biến động cung, kết hợp mô hình so với lịch sử của chính đồng đó.</p>
        </li>
        <li>
          <h3>Phân tầng cảnh báo</h3>
          <p className="ld-levels">
            <span data-level="0">Ổn định</span>
            <span data-level="1">Theo dõi</span>
            <span data-level="2">Báo động</span>
          </p>
          <p>Một tín hiệu là Theo dõi, hai tín hiệu cùng lúc là Báo động.</p>
        </li>
        <li className="ld-track" aria-hidden="true"><i /></li>
      </ol>
    </section>
  )
}
