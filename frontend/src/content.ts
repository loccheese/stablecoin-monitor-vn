import type { Mechanism } from './api'

// Tính năng 2: giải thích cơ chế giữ giá. Phân loại lấy từ trường pegMechanism của DefiLlama.
// Mô tả chung theo nhóm DefiLlama phân loại (dạng thông số ngắn). Thành phần dự trữ cụ thể của từng đồng xem báo cáo của bên phát hành.
export const MECHANISMS: Record<Exclude<Mechanism, ''>, { label: string; vn: string; reserve: string; risk: string }> = {
  'fiat-backed': {
    label: 'Fiat-backed',
    vn: 'Tài sản truyền thống',
    reserve: 'Tiền gửi ngân hàng, trái phiếu ngắn hạn và tài sản khác, giữ ngoài blockchain',
    risk: 'Bên phát hành và ngân hàng giữ dự trữ (vd. SVB với USDC, 2023)',
  },
  'crypto-backed': {
    label: 'Crypto-backed',
    vn: 'Thế chấp crypto',
    reserve: 'Tài sản crypto khóa trong hợp đồng thông minh, thường thế chấp vượt mức',
    risk: 'Tài sản thế chấp mất giá nhanh, hoặc lại là stablecoin khác (vd. DAI với USDC)',
  },
  algorithmic: {
    label: 'Algorithmic',
    vn: 'Thuật toán',
    reserve: 'Không có dự trữ đủ 1:1; giữ giá bằng thuật toán hoặc chiến lược giao dịch',
    risk: 'Mất niềm tin có thể kéo giá xuống rất sâu (vd. UST, 2022)',
  },
}

// Tính năng 3: các vụ để tua lại. Ngày theo dữ liệu DefiLlama (theo ngày, giờ UTC).
export type ReplayEvent = {
  key: string
  coin: number
  symbol: string
  title: string
  from: string
  to: string
  beats: Record<string, string>
  // Từ backtest: app (dữ liệu theo ngày) báo trước khi giá rớt dưới $0,99, báo cùng lúc, hay không thấy gì
  seen?: 'early' | 'same' | 'none'
  low?: string // giá thấp nhất trong dữ liệu theo ngày
}

export const SEEN = {
  early: { label: 'Báo trước', hint: 'Tín hiệu trước ngày giá rớt' },
  same: { label: 'Báo cùng lúc', hint: 'Phát hiện đồng thời' },
  none: { label: 'Không phát hiện', hint: 'Không có tín hiệu trên dữ liệu ngày' },
} as const

export const EVENTS: ReplayEvent[] = [
  {
    key: 'usdc-2023',
    seen: 'early',
    low: '0,9611',
    coin: 2,
    symbol: 'USDC',
    title: 'Kẹt dự trữ ở ngân hàng SVB, 3/2023',
    from: '2023-02-25',
    to: '2023-03-25',
    beats: {
      '2023-03-08': 'Ngân hàng Silvergate, đối tác lớn của giới crypto, tuyên bố tự giải thể.',
      '2023-03-10': 'Ngân hàng Silicon Valley Bank sụp và bị FDIC tiếp quản. Circle, công ty phát hành USDC, có 3,3 tỷ USD gửi ở đây.',
      '2023-03-11': 'USDC rớt dưới 0,99 USD từ khoảng 2h sáng (giờ UTC). Dữ liệu theo ngày chỉ thấy lệch nhẹ: đây là giới hạn của dữ liệu theo ngày.',
      '2023-03-12': 'Điểm thấp nhất trong dữ liệu theo ngày. Tối hôm đó, chính phủ Mỹ tuyên bố bảo đảm toàn bộ tiền gửi tại SVB.',
      '2023-03-13': 'Giá hồi về gần 1 USD, nhưng người dùng vẫn tiếp tục rút: nguồn cung giảm nhiều ngày sau đó.',
    },
  },
  {
    key: 'dai-2023',
    seen: 'early',
    low: '0,9625',
    coin: 5,
    symbol: 'DAI',
    title: 'Depeg lây lan từ USDC, 3/2023',
    from: '2023-02-25',
    to: '2023-03-25',
    beats: {
      '2023-03-10': 'SVB sụp. DAI không gửi tiền ở SVB, nhưng khoảng một nửa tài sản bảo chứng của DAI là USDC.',
      '2023-03-11': 'USDC lung lay kéo DAI lệch theo.',
      '2023-03-12': 'DAI xuống thấp nhất. Nguồn cung lại tăng mạnh vì nhiều người đổi USDC sang DAI qua cơ chế hoán đổi 1:1 của MakerDAO.',
      '2023-03-13': 'USDC hồi phục, DAI hồi theo. Bài học: một stablecoin an toàn cỡ nào cũng chỉ bằng thứ đứng sau nó.',
    },
  },
  {
    key: 'ust-2022',
    seen: 'same',
    low: '0,754',
    coin: 3,
    symbol: 'UST',
    title: 'Sụp đổ cơ chế thuật toán, 5/2022',
    from: '2022-04-15',
    to: '2022-05-13',
    beats: {
      '2022-05-07': 'Một lượng lớn UST bị rút khỏi giao thức Anchor và bán ra.',
      '2022-05-08': 'UST bắt đầu rời khỏi 1 USD.',
      '2022-05-09': 'UST rơi xuống khoảng 0,75 USD. Cơ chế giữ giá bằng thuật toán (đổi UST lấy LUNA) không theo kịp.',
      '2022-05-11': 'Dữ liệu DefiLlama cho stablecoin này dừng ở đây. Sau đó UST mất gần như toàn bộ giá trị.',
    },
  },
  {
    key: 'usdt-2022',
    seen: 'none',
    low: '0,9989',
    coin: 1,
    symbol: 'USDT',
    title: 'Rút tiền ồ ạt sau vụ UST, 5/2022',
    from: '2022-04-28',
    to: '2022-05-25',
    beats: {
      '2022-05-09': 'UST sụp đổ, cả thị trường stablecoin hoảng loạn.',
      '2022-05-12': 'USDT rớt xuống khoảng 0,95 USD trong vài giờ. Tether đáp ứng lượng lớn yêu cầu hoàn tiền và giá hồi lại. Dữ liệu theo ngày gần như không thấy gì: đây là giới hạn của dữ liệu theo ngày.',
    },
  },
  {
    key: 'usdr-2023',
    seen: 'same',
    low: '0,531',
    coin: 85,
    symbol: 'USDR',
    title: 'Dự trữ bất động sản kém thanh khoản, 10/2023',
    from: '2023-09-25',
    to: '2023-10-25',
    beats: {
      '2023-10-11': 'Khoảng 12 triệu USD DAI trong kho dự trữ của USDR bị rút trong thời gian ngắn. Hết DAI để hoàn tiền, người dùng bán tháo.',
      '2023-10-12': 'Dữ liệu theo ngày ghi nhận giá còn khoảng 0,68 USD, nguồn cung giảm 35% trong một ngày.',
      '2023-10-14': 'Điểm thấp nhất trong dữ liệu theo ngày: khoảng 0,53 USD.',
    },
  },
  {
    key: 'fdusd-2025',
    seen: 'same',
    low: '0,9807',
    coin: 119,
    symbol: 'FDUSD',
    title: 'Cáo buộc về dự trữ, 4/2025',
    from: '2025-03-20',
    to: '2025-04-15',
    beats: {
      '2025-04-02': 'Justin Sun công khai cáo buộc First Digital Trust, bên phát hành FDUSD, "thực chất đã mất khả năng thanh toán". FDUSD rớt xuống 0,87 USD trong vài giờ. Dữ liệu theo ngày chỉ thấy khoảng 0,98 USD.',
    },
  },
  {
    key: 'usde-2025',
    seen: 'none',
    low: '0,9976',
    coin: 146,
    symbol: 'USDe',
    title: 'Lệch giá cục bộ trên Binance, 10/2025',
    from: '2025-09-28',
    to: '2025-10-22',
    beats: {
      '2025-10-10': 'Trong đợt thanh lý kỷ lục, USDe rớt dưới 0,66 USD trên Binance, vì sàn này định giá USDe theo sổ lệnh của chính mình. Giá hồi lại ngay trong đêm. Trên chuỗi giá gần như không đổi, nên app không thấy gì.',
    },
  },
  {
    key: 'deusd-2025',
    seen: 'early',
    low: '0,0022',
    coin: 210,
    symbol: 'deUSD',
    title: 'Lây lan từ khoản lỗ của Stream Finance, 11/2025',
    from: '2025-10-20',
    to: '2025-11-15',
    beats: {
      '2025-11-04': 'Tuần Stream Finance công bố khoản lỗ 93 triệu USD. Stream từng vay deUSD, nên nguồn cung deUSD bắt đầu giảm mạnh.',
      '2025-11-05': 'Nguồn cung giảm thêm gần 18% trong một ngày trong khi giá vẫn gần 1 USD: người dùng đang rút tiền trước khi giá sập.',
      '2025-11-06': 'Giá sập còn khoảng 0,01 USD. Elixir cho biết đã hoàn tiền cho 80% người nắm giữ và sẽ ngừng deUSD.',
    },
  },
  {
    key: 'usr-2026',
    seen: 'same',
    low: '0,146',
    coin: 197,
    symbol: 'USR',
    title: 'Lộ khóa, đúc USR không bảo chứng, 3/2026',
    from: '2026-03-10',
    to: '2026-04-05',
    beats: {
      '2026-03-22': 'Khoảng 2h21 sáng UTC, kẻ tấn công dùng một khóa bị lộ để đúc khoảng 80 triệu USR không có tài sản bảo chứng. Chỉ vài phút sau giá đã dưới 0,80 USD. Không có dấu hiệu nào trước đó để báo sớm.',
      '2026-03-30': 'Điểm thấp nhất trong dữ liệu theo ngày: khoảng 0,15 USD.',
    },
  },
]

// Tua lại bất kỳ đồng nào quanh một ngày (từ trang chi tiết). Không có lời kể: giao diện ghi "Chưa ghi nhận lời kể".
export function aroundDay(coin: number, date: string): ReplayEvent {
  const shift = (days: number) => new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10)
  return { key: `coin-${coin}-${date}`, coin, symbol: '', title: `Quanh ngày ${date.split('-').reverse().join('/')}`,
    from: shift(-21), to: shift(14), beats: {} }
}
