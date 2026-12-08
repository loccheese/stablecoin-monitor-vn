"""Stablecoin Anomaly Monitor — chạy: streamlit run app.py"""
import numpy as np
import pandas as pd
import requests
import streamlit as st

from detect import add_features, classify

BASE = "https://stablecoins.llama.fi"  # API miễn phí, không cần key


@st.cache_data(ttl=3600)
def list_coins() -> pd.DataFrame:
    assets = requests.get(f"{BASE}/stablecoins?includePrices=true", timeout=30).json()["peggedAssets"]
    df = pd.DataFrame(assets).reindex(columns=["id", "symbol", "name", "gecko_id", "price", "circulating"])
    df["supply"] = df["circulating"].apply(lambda c: (c or {}).get("peggedUSD", 0) if isinstance(c, dict) else 0)
    return df.sort_values("supply", ascending=False).head(15)


@st.cache_data(ttl=3600)
def history(coin_id, gecko_id) -> pd.DataFrame:
    rows = requests.get(f"{BASE}/stablecoincharts/all", params={"stablecoin": coin_id}, timeout=30).json()
    df = pd.DataFrame({
        "date": pd.to_datetime([int(r["date"]) for r in rows], unit="s"),
        "supply": [(r.get("totalCirculating") or {}).get("peggedUSD", np.nan) for r in rows],
        "supply_usd": [(r.get("totalCirculatingUSD") or {}).get("peggedUSD", np.nan) for r in rows],
    })
    # Giá ngầm định = giá trị USD / số token
    df["price"] = df["supply_usd"] / df["supply"]
    if df["price"].isna().all():  # dự phòng nếu API không trả totalCirculatingUSD
        prices = requests.get(f"{BASE}/stablecoinprices", timeout=60).json()
        lookup = {pd.to_datetime(int(r["date"]), unit="s"): r["prices"].get(gecko_id) for r in prices}
        df["price"] = df["date"].map(lookup)
    return df.dropna(subset=["price", "supply"]).set_index("date")[["price", "supply"]]


st.set_page_config(page_title="Stablecoin Anomaly Monitor", layout="wide")
st.title("🚨 Stablecoin Anomaly Monitor")
st.caption("Dữ liệu on-chain thật từ DefiLlama · Hai model: Z-score và Isolation Forest")

coins = list_coins()
symbol = st.sidebar.selectbox("Stablecoin", coins["symbol"])
coin = coins[coins["symbol"] == symbol].iloc[0]
st.sidebar.subheader("Ngưỡng Z-score")
dev_thr = st.sidebar.slider("Giá lệch khỏi $1 quá (%)", 0.1, 5.0, 0.5, 0.1)
z_thr = st.sidebar.slider("Nguồn cung lệch quá (độ lệch chuẩn)", 2.0, 6.0, 3.0, 0.5)
st.sidebar.subheader("Isolation Forest")
contamination = st.sidebar.slider("Tỷ lệ ngày nghi bất thường", 0.005, 0.10, 0.02, 0.005)

raw = history(int(coin["id"]), coin["gecko_id"])
if len(raw) < 40:
    st.error("Không đủ dữ liệu lịch sử cho đồng này. Chọn đồng khác.")
    st.stop()

start, end = st.slider("Khoảng thời gian", raw.index.min().date(), raw.index.max().date(),
                       (raw.index.min().date(), raw.index.max().date()))
df = add_features(raw)
df = df.join(classify(df, dev_thr, z_thr, contamination))
view = df.loc[str(start):str(end)]

latest = df.iloc[-1]
c1, c2, c3, c4 = st.columns(4)
c1.metric("Giá hiện tại", f"${latest.price:.4f}", f"{(latest.price - 1) * 100:+.3f}% so với $1")
c2.metric("Nguồn cung", f"${latest.supply / 1e9:,.2f} tỷ", f"{latest.supply_change_pct:+.2f}% /ngày")
c3.metric("Z-score báo", f"{int(view.zscore.sum())} ngày")
c4.metric("Isolation Forest báo", f"{int(view.iforest.sum())} ngày")

box = {0: st.success, 1: st.warning, 2: st.error}[latest.level]
box(f"**Trạng thái hôm nay: {latest.status}**  \n{latest.reason}")
st.caption("🟢 không model nào báo · 🟡 một model báo · 🔴 cả hai model cùng báo")

st.markdown("**Giá (USD)**")
st.line_chart(view["price"])
st.markdown("**Nguồn cung (USD)**")
st.line_chart(view["supply"])

st.subheader("Những ngày bị đánh dấu")
flagged = view[view.level > 0][["status", "price", "deviation_pct", "supply_change_pct", "reason"]]
st.dataframe(flagged.sort_index(ascending=False).style.format(
    {"price": "{:.4f}", "deviation_pct": "{:.3f}%", "supply_change_pct": "{:+.2f}%"}), width="stretch")

both = int((view.zscore & view.iforest).sum())
st.info(f"Hai model cùng đồng ý {both} ngày. Z-score dễ giải thích (quy tắc rõ ràng); "
        "Isolation Forest tự học mẫu hình nhưng luôn đánh dấu đúng tỷ lệ đã chọn, kể cả khi thị trường yên ả.")

if symbol == "USDC":
    svb = df.loc["2023-03-08":"2023-03-15", ["status", "price", "supply_change_pct", "reason"]]
    with st.expander("📉 Kiểm tra lại: vụ USDC mất giá khi ngân hàng SVB sập (3/2023)"):
        st.dataframe(svb)
