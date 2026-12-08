"""Lấy dữ liệu stablecoin từ DefiLlama (miễn phí, không cần key), cache 1 giờ.
Đặt biến môi trường OFFLINE=1 để chạy bằng file CSV có sẵn (demo khi không có mạng)."""
import os
import time
from datetime import datetime
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
import pandas as pd
import requests

BASE = "https://stablecoins.llama.fi"
TTL = 3600
OFFLINE = os.getenv("OFFLINE") == "1"
# CoinGecko chặn gần hết yêu cầu không có key từ IP máy chủ đám mây (Render…). Key Demo miễn phí:
# coingecko.com/en/api → đặt vào biến môi trường COINGECKO_API_KEY. Chạy ở máy nhà thì không cần.
CG_KEY = os.getenv("COINGECKO_API_KEY", "").strip()
OFFLINE_CSV = Path(__file__).with_name("usdc_2022-12_2023-06.csv")
_cache: dict = {}


def _get(path: str, ttl: int = TTL, base: str = BASE, as_text: bool = False, **params):
    key = (base, path, tuple(sorted(params.items())))
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    headers = {"x-cg-demo-api-key": CG_KEY} if CG_KEY and "coingecko.com" in base else None
    resp = requests.get(f"{base}{path}", params=params, headers=headers, timeout=60)
    resp.raise_for_status()
    data = resp.text if as_text else resp.json()
    _cache[key] = (time.time(), data)
    return data


PEGS = {"peggedUSD": "USD", "peggedEUR": "EUR"}


def all_coins() -> list[dict]:
    """Mọi stablecoin neo USD mà DefiLlama theo dõi, vốn hóa lớn nhất trước. mechanism: fiat-backed / crypto-backed / algorithmic."""
    if OFFLINE:
        last = pd.read_csv(OFFLINE_CSV).iloc[-1]
        return [{"id": 2, "symbol": "USDC", "name": "USD Coin", "gecko_id": "usd-coin", "mechanism": "fiat-backed", "peg": "USD",
                 "price": last.supply_usd / last.supply, "supply": float(last.supply)}]
    assets = _get("/stablecoins", includePrices="true")["peggedAssets"]
    rows = [{"id": int(a["id"]), "symbol": a["symbol"], "name": a["name"], "gecko_id": a.get("gecko_id"),
             # DefiLlama có chỗ viết sai chính tả "crytpo-backed"
             "mechanism": (a.get("pegMechanism") or "").replace("crytpo", "crypto"),
             "peg": PEGS[a["pegType"]], "price": a.get("price"),  # price luôn tính bằng USD
             "supply": (a.get("circulating") or {}).get(a["pegType"], 0) or 0}
            for a in assets if a.get("pegType") in PEGS]  # USD là chính, EUR là phần phụ; RUB, CHF… quá nhỏ
    # Xếp theo giá trị thật (số token × giá), không theo số token: đồng đã sụp như USDX (11/2025) vẫn còn
    # hàng trăm triệu token trong ví nhưng DefiLlama đã ngừng định giá (price = null) nên tự rơi xuống cuối.
    return sorted(rows, key=lambda r: r["supply"] * (r["price"] or 0), reverse=True)


def list_coins(n: int = 15, peg: str = "USD") -> list[dict]:
    """Top n theo vốn hóa của một loại peg. Mặc định: 15 đồng neo USD cho trang Tổng quan."""
    return [c for c in all_coins() if c["peg"] == peg and (peg == "USD" or c["gecko_id"])][:n]


def live_prices(gecko_ids: list[str]) -> dict:
    """Giá ngay lúc này từ CoinGecko, 1 lần gọi cho mọi đồng. Gói miễn phí không cần key, CoinGecko làm mới
    khoảng 60 giây/lần, nên giữ kết quả 60 giây: mở nhiều tab cũng chỉ gọi tối đa 1 lần/phút."""
    if OFFLINE or not gecko_ids:
        return {}
    return _get("/simple/price", ttl=60, base="https://api.coingecko.com/api/v3",
                ids=",".join(sorted(gecko_ids)), vs_currencies="usd,eur", include_last_updated_at="true",
                include_24hr_vol="true")


def coin_images(gecko_ids: list[str]) -> dict:
    """Logo từ CoinGecko /coins/markets, gần như không đổi nên giữ 1 ngày. Bản "small" (~64px) cho nhẹ."""
    if OFFLINE or not gecko_ids:
        return {}
    rows = _get("/coins/markets", ttl=86400, base="https://api.coingecko.com/api/v3",
                vs_currency="usd", ids=",".join(sorted(gecko_ids)))
    return {r["id"]: (r.get("image") or "").replace("/large/", "/small/") for r in rows if r.get("image")}


# Chuỗi phổ biến với người dùng VN đứng trước; chuỗi khác giữ tên CoinGecko
CHAINS = {"tron": "Tron (TRC20)", "ethereum": "Ethereum (ERC20)", "binance-smart-chain": "BNB Chain (BEP20)",
          "solana": "Solana", "the-open-network": "TON", "polygon-pos": "Polygon", "arbitrum-one": "Arbitrum",
          "base": "Base", "avalanche": "Avalanche", "optimistic-ethereum": "Optimism"}


def contracts(gecko_id: str | None) -> list[dict]:
    """Địa chỉ hợp đồng do bên phát hành công nhận, theo CoinGecko. Gần như không đổi nên giữ 1 ngày."""
    if OFFLINE or not gecko_id:
        return []
    d = _get(f"/coins/{gecko_id}", ttl=86400, base="https://api.coingecko.com/api/v3", localization="false",
             tickers="false", market_data="false", community_data="false", developer_data="false")
    rows = [{"chain": CHAINS.get(k, k.replace("-", " ").title()), "address": v["contract_address"],
             "url": v.get("geckoterminal_url")}
            for k, v in (d.get("detail_platforms") or {}).items() if k and v.get("contract_address")]
    order = list(CHAINS.values())
    return sorted(rows, key=lambda r: (order.index(r["chain"]) if r["chain"] in order else len(order), r["chain"]))


def _vn_time(us: str | None) -> str:
    """VCB ghi giờ kiểu Mỹ "12/7/2026 7:29:37 PM" (tháng/ngày) → "19:29 07/12/2026"."""
    try:
        return datetime.strptime(us or "", "%m/%d/%Y %I:%M:%S %p").strftime("%H:%M %d/%m/%Y")
    except ValueError:
        return us or ""


def vcb_usd() -> dict:
    """Tỷ giá USD/VND của Vietcombank. File XML ghi "chỉ 1 lần mỗi 5 phút", nên giữ kết quả 30 phút.
    transfer = VCB mua chuyển khoản (số tiền bạn nhận khi bán USD cho ngân hàng), sell = VCB bán ra."""
    if OFFLINE:
        raise RuntimeError("offline")
    root = ET.fromstring(_get("/Usercontrols/TVPortal.TyGia/pXML.aspx", ttl=1800,
                              base="https://portal.vietcombank.com.vn", as_text=True))
    usd, eur = root.find("Exrate[@CurrencyCode='USD']"), root.find("Exrate[@CurrencyCode='EUR']")
    to_num = lambda v: float(v.replace(",", ""))  # noqa: E731 — VCB viết số kiểu Mỹ: "26,150.00"
    return {"transfer": to_num(usd.get("Transfer")), "sell": to_num(usd.get("Sell")),
            "eur_transfer": to_num(eur.get("Transfer")) if eur is not None else None,
            "eur_sell": to_num(eur.get("Sell")) if eur is not None else None,
            "updated": _vn_time(root.findtext("DateTime"))}


def eur_history(gecko_id: str | None) -> pd.DataFrame:
    """Đồng neo EUR: DefiLlama chỉ nhân số token với tỷ giá EUR/USD làm tròn, nên không thấy được lệch peg.
    Lấy giá thị trường tính sẵn bằng EUR từ CoinGecko (gộp nhiều sàn). Gói miễn phí chỉ cho 365 ngày và giới hạn
    tần suất gọi, nên giữ kết quả 6 giờ. Nguồn cung = vốn hóa / giá, để mỗi đồng chỉ tốn 1 lần gọi."""
    if OFFLINE or not gecko_id:
        raise RuntimeError("Chế độ offline không có dữ liệu đồng neo EUR")
    j = _get(f"/coins/{gecko_id}/market_chart", ttl=21600, base="https://api.coingecko.com/api/v3",
             vs_currency="eur", days="365", interval="daily")
    caps = {int(t): c for t, c in j.get("market_caps", [])}
    df = pd.DataFrame([(int(t), p, caps.get(int(t))) for t, p in j.get("prices", []) if int(t) % 86_400_000 == 0],
                      columns=["ts", "price", "cap"])  # chỉ giữ mốc 00:00 UTC; bỏ điểm "lúc này" ở cuối mảng
    df["supply"] = (df["cap"] / df["price"]).replace(0, np.nan).ffill()  # CoinGecko đôi khi ghi vốn hóa = 0
    df["date"] = pd.to_datetime(df["ts"], unit="ms")
    return df.dropna(subset=["price", "supply"]).set_index("date")[["price", "supply"]]


def history(coin_id: int, gecko_id: str | None = None, peg: str = "USD") -> pd.DataFrame:
    """Trả về DataFrame (index = ngày) với cột price (tính theo đồng được neo: $ hoặc €), supply."""
    if peg == "EUR":
        return eur_history(gecko_id)
    if OFFLINE:
        df = pd.read_csv(OFFLINE_CSV, parse_dates=["date"], index_col="date")
        df["price"] = df["supply_usd"] / df["supply"]
        return df[["price", "supply"]]
    rows = _get("/stablecoincharts/all", stablecoin=coin_id)
    df = pd.DataFrame({
        "date": pd.to_datetime([int(r["date"]) for r in rows], unit="s"),
        "supply": [(r.get("totalCirculating") or {}).get("peggedUSD", np.nan) for r in rows],
        "supply_usd": [(r.get("totalCirculatingUSD") or {}).get("peggedUSD", np.nan) for r in rows],
    })
    df["price"] = df["supply_usd"] / df["supply"]  # giá ngầm định = giá trị USD / số token
    if df["price"].isna().all() and gecko_id:  # dự phòng nếu thiếu totalCirculatingUSD
        prices = _get("/stablecoinprices")
        lookup = {pd.to_datetime(int(r["date"]), unit="s"): r["prices"].get(gecko_id) for r in prices}
        df["price"] = df["date"].map(lookup)
    return df.dropna(subset=["price", "supply"]).set_index("date")[["price", "supply"]]
