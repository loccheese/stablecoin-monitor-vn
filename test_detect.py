"""Chạy: python test_detect.py — giả lập 1 vụ depeg kiểu USDC/SVB, cả 2 model phải bắt được."""
import numpy as np
import pandas as pd
from detect import add_features, classify, zscore_model, isolation_forest_model

rng = np.random.default_rng(0)
dates = pd.date_range("2023-01-01", periods=120)
price = 1 + rng.normal(0, 0.0005, 120)
supply = 40e9 * np.cumprod(1 + rng.normal(0, 0.002, 120))
crash = dates.get_loc(pd.Timestamp("2023-03-11"))
price[crash] = 0.88          # giá rớt như USDC ngày 11/3/2023
supply[crash:] *= 0.92       # nguồn cung bị rút 8% trong 1 ngày

df = add_features(pd.DataFrame({"price": price, "supply": supply}, index=dates))
z, iso = zscore_model(df), isolation_forest_model(df)

assert z.loc["2023-03-11"], "Z-score bỏ sót vụ depeg"
assert iso.loc["2023-03-11"], "Isolation Forest bỏ sót vụ depeg"
assert z.sum() < 10, f"Z-score báo động quá nhiều ngày: {z.sum()}"
c = classify(df)
assert c.loc["2023-03-11", "level"] == 2 and c.loc["2023-03-11", "status"] == "🔴 Báo động"
assert "Lệch peg -12,00% (ngưỡng ±0,5%)" in c.loc["2023-03-11", "reason"], c.loc["2023-03-11", "reason"]
assert (c.level == 0).sum() > 100, "Ngày yên ả phải đa số là Ổn định"
assert c.loc[c.level == 0, "reason"].eq("Không có dấu hiệu bất thường").all()
print(f"OK — Z-score báo {z.sum()} ngày, Isolation Forest báo {iso.sum()} ngày, cả 2 bắt được 11/3/2023")
