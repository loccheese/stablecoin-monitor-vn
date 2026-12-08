"""API cho giao diện React. Chạy: python -m uvicorn api:app --reload  (mặc định cổng 8000)"""
import time

import requests
from concurrent.futures import ThreadPoolExecutor

from fastapi import FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from data import OFFLINE, all_coins, coin_images, contracts, history, list_coins, live_prices, vcb_usd
from detect import add_features, classify

app = FastAPI(title="Stablecoin Monitor API")
_overview: dict = {}  # cache kết quả tổng quan 1 giờ, vì phải chạy model cho 15 đồng


def analyze(meta: dict, dev=0.5, z=3.0, contamination=0.02) -> list[dict]:
    """Chạy 2 model trên toàn bộ lịch sử của 1 đồng, trả về từng ngày."""
    raw = history(meta["id"], meta["gecko_id"], meta.get("peg", "USD"))
    if len(raw) < 40:
        raise HTTPException(422, "Không đủ dữ liệu lịch sử cho đồng này")
    df = add_features(raw)
    df = df.join(classify(df, dev, z, contamination))[
        ["price", "supply", "deviation_pct", "supply_change_pct", "level", "reason"]]
    df.index = df.index.strftime("%Y-%m-%d")
    return df.reset_index(names="date").round({"price": 6, "deviation_pct": 4, "supply_change_pct": 4}).to_dict("records")


@app.get("/api/coins")
def coins():
    return list_coins()


def _status_rows(peg: str, coins: list[dict], workers: int) -> list[dict]:
    """Trạng thái hôm nay của từng đồng, giữ 1 giờ. Một đồng lỗi thì chỉ hàng đó trống, không hỏng cả bảng."""
    hit = _overview.get(peg)
    if hit and time.time() - hit["t"] < 3600:
        return hit["rows"]

    def one(meta: dict) -> dict:
        try:
            rows = analyze(meta)
            return {**meta, **rows[-1], "spark": [r["price"] for r in rows[-30:]]}
        except Exception as e:  # noqa: BLE001 — lỗi mạng/dữ liệu của 1 đồng không được làm hỏng cả trang
            return {**meta, "level": None, "error": getattr(e, "detail", None) or "Không tải được dữ liệu"}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        rows = list(pool.map(one, coins))
    if any(r["level"] is not None for r in rows):  # không cache khi hỏng toàn bộ (ví dụ mất mạng)
        _overview[peg] = {"t": time.time(), "rows": rows}
    return rows


@app.get("/api/overview")
def overview():
    """15 đồng neo USD lớn nhất theo vốn hóa: phần chính của app."""
    return _status_rows("USD", list_coins(), workers=6)


@app.get("/api/eur")
def eur():
    """Phần phụ: 3 đồng neo EUR lớn nhất. Gọi CoinGecko lần lượt từng đồng (gói miễn phí giới hạn tần suất)."""
    return _status_rows("EUR", list_coins(3, "EUR"), workers=1)


@app.get("/api/vcb")
def vcb():
    """Tỷ giá USD của Vietcombank cho ô "Tiền của tôi". Lỗi thì 503 kèm lời nhắn: người dùng vẫn nhập tay được."""
    try:
        return vcb_usd()
    except Exception:  # noqa: BLE001 — nguồn phụ
        raise HTTPException(503, "Không lấy được tỷ giá Vietcombank lúc này, bạn nhập tay nhé.")


@app.get("/api/live")
def live():
    """Giá ngay lúc này của 15 đồng, theo id DefiLlama. CoinGecko lỗi hoặc giới hạn tần suất thì trả rỗng:
    giao diện tự ẩn phần giá trực tiếp, phần còn lại vẫn chạy."""
    coins = list_coins() + list_coins(3, "EUR")
    ids = [c["gecko_id"] for c in coins if c["gecko_id"]]
    try:
        raw = live_prices(ids)
    except Exception:  # noqa: BLE001 — nguồn phụ, lỗi không được làm hỏng app
        return {}
    try:
        imgs = coin_images(ids)
    except Exception:  # noqa: BLE001 — không có logo thì giao diện dùng chữ cái thay
        imgs = {}
    out = {}
    for c in coins:
        p = raw.get(c["gecko_id"] or "") or {}
        cur = c.get("peg", "USD").lower()  # đồng neo EUR: giá tính bằng EUR, so với €1
        if isinstance(p.get(cur), (int, float)):
            out[c["id"]] = {"price": p[cur], "deviation_pct": round(abs(p[cur] - 1) * 100, 4),
                            "updated_at": p.get("last_updated_at"), "volume": p.get(f"{cur}_24h_vol"),
                            "image": imgs.get(c["gecko_id"])}
    return out


@app.get("/api/coins/{coin_id}")
def coin(coin_id: int,
         dev: float = Query(0.5, gt=0, le=10, description="Ngưỡng lệch giá (%)"),
         z: float = Query(3.0, gt=0, le=10, description="Ngưỡng z-score nguồn cung"),
         contamination: float = Query(0.02, gt=0, le=0.5, description="Tỷ lệ Isolation Forest")):
    # tìm trong mọi đồng, không chỉ top 15: chế độ tua lại cần cả đồng đã sụp như UST
    meta = next((c for c in all_coins() if c["id"] == coin_id), None)
    if meta is None:
        raise HTTPException(404, "Không có stablecoin này trong danh sách của DefiLlama."
                            + (" Chế độ offline chỉ có USDC." if OFFLINE else ""))
    rows = analyze(meta, dev, z, contamination)
    return {"coin": meta, "latest": rows[-1], "history": rows}


@app.get("/api/coins/{coin_id}/contracts")
def coin_contracts(coin_id: int):
    try:
        meta = next((c for c in all_coins() if c["id"] == coin_id), None)
        return contracts(meta and meta.get("gecko_id"))
    except Exception:  # noqa: BLE001 — nguồn phụ: lỗi thì giao diện ẩn thẻ địa chỉ
        return []



@app.get("/api/logos")
def logos(ids: str = Query("", max_length=500)):
    """Logo theo id DefiLlama, kể cả đồng đã sụp không còn trong top 15 (UST, USDR…). Nguồn phụ: lỗi thì trả rỗng."""
    want = {int(x) for x in ids.split(",") if x.strip().isdigit()}
    try:
        gecko = {c["id"]: c["gecko_id"] for c in all_coins() if c["id"] in want and c.get("gecko_id")}
        imgs = coin_images(list(gecko.values()))
    except Exception:  # noqa: BLE001
        return {}
    return {i: imgs[g] for i, g in gecko.items() if g in imgs}

@app.get("/api/health")
def health():
    """Chẩn đoán nguồn dữ liệu khi deploy: có key CoinGecko không (không in key) và CoinGecko trả lời gì."""
    import data
    try:
        r = requests.get("https://api.coingecko.com/api/v3/ping", timeout=15,
                         headers={"x-cg-demo-api-key": data.CG_KEY} if data.CG_KEY else None)
        gecko = {"status": r.status_code, "body": r.text[:200]}
    except Exception as e:  # noqa: BLE001 — chỉ để báo lỗi ra ngoài
        gecko = {"error": str(e)[:200]}
    return {"coingecko_key_set": bool(data.CG_KEY), "coingecko": gecko}

# Khi deploy: backend phục vụ luôn giao diện đã build (frontend/dist), một địa chỉ cho cả hai.
# Đặt sau mọi route /api để không che API. Lúc phát triển chưa build thì bỏ qua (dùng Vite ở cổng 5173).
_DIST = Path(__file__).parent / "frontend" / "dist"
if _DIST.is_dir():
    app.mount("/", StaticFiles(directory=_DIST, html=True), name="web")
