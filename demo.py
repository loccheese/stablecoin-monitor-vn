"""Demo offline trên dữ liệu USDC thật (DefiLlama, 12/2022–6/2023). Chạy: python demo.py -> in kết quả + lưu demo_usdc_svb.png"""
import matplotlib.pyplot as plt
import pandas as pd

from detect import add_features, isolation_forest_model, zscore_model

raw = pd.read_csv("usdc_2022-12_2023-06.csv", parse_dates=["date"], index_col="date")
raw["price"] = raw["supply_usd"] / raw["supply"]  # giá ngầm định
df = add_features(raw)
df["zscore"] = zscore_model(df)
df["iforest"] = isolation_forest_model(df)

print("Các ngày bị đánh dấu:")
print(df[df.zscore | df.iforest][["price", "deviation_pct", "supply_change_pct", "zscore", "iforest"]].round(4).to_string())

fig, (a1, a2) = plt.subplots(2, 1, figsize=(11, 7), sharex=True)
a1.plot(df.index, df.price, color="#1f77b4", label="Giá USDC")
a1.axhline(1, color="gray", ls="--", lw=0.8)
a1.scatter(df.index[df.zscore], df.price[df.zscore], color="red", s=60, zorder=3, label="Z-score báo")
a1.scatter(df.index[df.iforest], df.price[df.iforest], facecolors="none", edgecolors="orange", s=140, lw=2, zorder=3, label="Isolation Forest báo")
a1.set_ylabel("USD"); a1.legend(); a1.set_title("USDC quanh vụ SVB sập (3/2023) — dữ liệu thật từ DefiLlama")
a2.plot(df.index, df.supply / 1e9, color="#2ca02c")
a2.set_ylabel("Nguồn cung (tỷ USD)")
plt.tight_layout(); plt.savefig("demo_usdc_svb.png", dpi=120)
print("Đã lưu demo_usdc_svb.png")
