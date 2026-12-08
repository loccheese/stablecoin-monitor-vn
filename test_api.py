"""Chạy: OFFLINE=1 python test_api.py — kiểm tra API bằng dữ liệu USDC thật trong file CSV."""
import os

os.environ["OFFLINE"] = "1"
from fastapi.testclient import TestClient  # noqa: E402

from api import app  # noqa: E402

c = TestClient(app)
coins = c.get("/api/coins").json()
assert coins[0]["symbol"] == "USDC" and coins[0]["mechanism"] == "fiat-backed"

r = c.get("/api/coins/2").json()
days = {row["date"]: row for row in r["history"]}
assert days["2023-03-11"]["level"] == 1, days["2023-03-11"]
assert days["2023-03-12"]["level"] == 2 and "Lệch peg -3,89%" in days["2023-03-12"]["reason"]
assert r["latest"]["date"] == "2023-06-30"

assert c.get("/api/coins/999").status_code == 404
assert c.get("/api/coins/2?dev=-1").status_code == 422
ov = c.get("/api/overview").json()
assert ov[0]["symbol"] == "USDC" and ov[0]["level"] == 0 and len(ov[0]["spark"]) == 30, ov[0].keys()

# 1 đồng lỗi thì chỉ hàng đó trống
import api  # noqa: E402

real_history = api.history
api._overview.clear()
api.history = lambda *a: (_ for _ in ()).throw(RuntimeError("mất mạng"))
ov = c.get("/api/overview").json()
assert ov[0]["level"] is None and ov[0]["error"] == "Không tải được dữ liệu" and not api._overview
api.history = real_history

# giá trực tiếp: offline thì rỗng; có dữ liệu thì tính độ lệch; CoinGecko lỗi thì rỗng chứ không 500
assert c.get("/api/live").json() == {}
api.live_prices = lambda ids: {"usd-coin": {"usd": 0.994, "usd_24h_vol": 1.6e10, "last_updated_at": 1796642273}}
api.coin_images = lambda ids: {"usd-coin": "https://coin-images.coingecko.com/coins/images/6319/small/usdc.png"}
assert c.get("/api/live").json() == {"2": {"price": 0.994, "deviation_pct": 0.6, "updated_at": 1796642273, "volume": 1.6e10,
                                           "image": "https://coin-images.coingecko.com/coins/images/6319/small/usdc.png"}}
api.coin_images = lambda ids: (_ for _ in ()).throw(RuntimeError("429"))  # logo lỗi: giá vẫn về, chỉ thiếu logo
assert c.get("/api/live").json()["2"]["image"] is None
api.live_prices = lambda ids: (_ for _ in ()).throw(RuntimeError("429 Too Many Requests"))
rl = c.get("/api/live")
assert rl.status_code == 200 and rl.json() == {}

# all_coins: sửa lỗi chính tả "crytpo"; xếp theo vốn hóa (token × giá) nên đồng đã sụp còn nhiều token
# nhưng mất giá (USDX: 683 triệu token, DefiLlama ngừng định giá) rơi xuống cuối; nhận USD + EUR, bỏ RUB…
import data  # noqa: E402

data.OFFLINE = False
data._get = lambda path, **p: {"peggedAssets": [
    {"id": "3", "symbol": "USTC", "name": "TerraClassicUSD", "pegType": "peggedUSD", "pegMechanism": "algorithmic", "circulating": {}},
    {"id": "214", "symbol": "USDX", "name": "Stables Labs USDX", "pegType": "peggedUSD", "pegMechanism": "algorithmic",
     "price": None, "circulating": {"peggedUSD": 683e6}},
    {"id": "50", "symbol": "EURC", "name": "Euro Coin", "gecko_id": "euro-coin", "pegType": "peggedEUR",
     "pegMechanism": "fiat-backed", "price": 1.085, "circulating": {"peggedEUR": 550e6}},
    {"id": "60", "symbol": "A7A5", "name": "A7A5", "pegType": "peggedRUB", "pegMechanism": "fiat-backed",
     "price": 0.012, "circulating": {"peggedRUB": 574e6}},
    {"id": "9", "symbol": "X", "name": "X", "pegType": "peggedUSD", "pegMechanism": "crytpo-backed", "price": 0.999, "circulating": {"peggedUSD": 5e6}},
    {"id": "7", "symbol": "Y", "name": "Y", "pegType": "peggedUSD", "pegMechanism": "fiat-backed", "price": 0.9, "circulating": {"peggedUSD": 50e6}}]}
ac = data.all_coins()
# Y đang lệch 10% vẫn đứng đầu (45 triệu $): depeg đang diễn ra thì vẫn phải hiện để theo dõi.
# EURC (neo EUR, 550 triệu € × $1,085) có mặt với peg EUR nhưng không lọt vào danh sách USD chính.
assert [c["symbol"] for c in ac] == ["EURC", "Y", "X", "USTC", "USDX"] and ac[2]["mechanism"] == "crypto-backed", ac
assert ac[0]["peg"] == "EUR" and ac[0]["supply"] == 550e6
assert [c["symbol"] for c in data.list_coins()] == ["Y", "X", "USTC", "USDX"]
assert [c["symbol"] for c in data.list_coins(3, "EUR")] == ["EURC"]  # A7A5 neo RUB bị bỏ

# Lịch sử đồng neo EUR từ CoinGecko: chỉ giữ mốc 00:00 UTC, vốn hóa 0 thì mượn nguồn cung ngày trước
D = 86_400_000
data._get = lambda path, **p: {
    "prices": [[i * D, 1 + i / 1000] for i in range(3)] + [[2 * D + 3_600_000, 1.5]],
    "market_caps": [[0, 100.0], [D, 0], [2 * D, 204.0], [2 * D + 3_600_000, 1.0]]}
eh = data.eur_history("euro-coin")
assert list(eh["price"]) == [1.0, 1.001, 1.002] and list(eh["supply"].round(2)) == [100.0, 100.0, 203.59], eh
data.OFFLINE = True

print(f"OK — {len(r['history'])} ngày, 11/3 = Theo dõi, 12/3 = Báo động")

# Tỷ giá VCB: offline → 503 có lời nhắn; XML thật (rút gọn) → đọc đúng số kiểu "26,150.00"
v = c.get("/api/vcb")
assert v.status_code == 503 and "nhập tay" in v.json()["detail"], v.text
import data  # noqa: E402
data.OFFLINE = False
real_get = data._get
data._get = lambda *a, **k: ('<!-- For reference only. Only one request every 5 minutes! --><ExrateList>'
    '<DateTime>12/7/2026 7:29:37 PM</DateTime>'
    '<Exrate CurrencyCode="EUR" CurrencyName="EURO " Buy="27,542.83" Transfer="27,821.04" Sell="28,995.33"/>'
    '<Exrate CurrencyCode="USD" CurrencyName="US DOLLAR " Buy="26,120.00" Transfer="26,150.00" Sell="26,410.00"/>'
    '<Source>Joint Stock Commercial Bank for Foreign Trade of Vietnam - Vietcombank</Source></ExrateList>')
assert c.get("/api/vcb").json() == {"transfer": 26150.0, "sell": 26410.0, "eur_transfer": 27821.04,
                                     "eur_sell": 28995.33, "updated": "19:29 07/12/2026"}
data._get, data.OFFLINE = real_get, True
print("vcb ok")

# Địa chỉ hợp đồng: dạng CoinGecko thật (rút gọn từ /coins/tether), Tron đứng đầu, key rỗng bị bỏ
data.OFFLINE = False
data._get = lambda *a, **k: {"detail_platforms": {
    "ethereum": {"contract_address": "0xdac17f958d2ee523a2206206994597c13d831ec7", "geckoterminal_url": "https://www.geckoterminal.com/eth/tokens/0xdac1"},
    "klay-token": {"contract_address": "0xd077", "geckoterminal_url": None},
    "tron": {"contract_address": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", "geckoterminal_url": "https://www.geckoterminal.com/tron/tokens/TR7N"},
    "": {"contract_address": ""}}}
assert [r["chain"] for r in data.contracts("tether")] == ["Tron (TRC20)", "Ethereum (ERC20)", "Klay Token"]
data._get = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("429"))
assert c.get("/api/coins/2/contracts").json() == []  # CoinGecko lỗi: trả rỗng, không làm hỏng trang
data._get, data.OFFLINE = real_get, True
assert data.contracts("tether") == []  # offline không gọi mạng
print("contracts ok")

# Logo theo id DefiLlama: map sang gecko_id, bỏ đồng không có logo, id rác bị lọc, lỗi nguồn thì rỗng
import api as _api
_api.all_coins = lambda: [{"id": 3, "gecko_id": "terrausd"}, {"id": 210, "gecko_id": "elixir-deusd"}, {"id": 9, "gecko_id": None}]
_api.coin_images = lambda g: {"terrausd": "https://x/ust.png"} if "terrausd" in g else {}
assert c.get("/api/logos?ids=3,210,9,abc").json() == {"3": "https://x/ust.png"}
_api.coin_images = lambda g: (_ for _ in ()).throw(RuntimeError("429"))
assert c.get("/api/logos?ids=3").json() == {}
print("logos ok")
