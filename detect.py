"""Hai model phát hiện bất thường cho stablecoin. Không phụ thuộc Streamlit để test được."""
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest


def add_features(df: pd.DataFrame) -> pd.DataFrame:
    """df cần cột price, supply (index = ngày). Thêm: độ lệch giá (%) và % thay đổi nguồn cung/ngày."""
    out = df.copy()
    out["deviation_pct"] = (out["price"] - 1).abs() * 100
    out["supply_change_pct"] = out["supply"].pct_change() * 100
    return out.dropna(subset=["supply_change_pct"])


def supply_z(df: pd.DataFrame, window=30) -> pd.Series:
    """Thay đổi nguồn cung hôm nay lệch bao nhiêu độ lệch chuẩn so với 30 ngày trước đó
    (shift(1) để không lấy chính hôm nay làm chuẩn)."""
    hist = df["supply_change_pct"].rolling(window, min_periods=10)
    return (df["supply_change_pct"] - hist.mean().shift(1)) / hist.std().shift(1)


def zscore_model(df: pd.DataFrame, dev_threshold=0.5, z_threshold=3.0, window=30) -> pd.Series:
    """Bất thường nếu giá lệch > dev_threshold % HOẶC nguồn cung lệch > z_threshold độ lệch chuẩn."""
    return (df["deviation_pct"] > dev_threshold) | (supply_z(df, window).abs() > z_threshold)


def isolation_forest_model(df: pd.DataFrame, contamination=0.02) -> pd.Series:
    """Điểm nào dễ bị 'cô lập' khỏi đám đông nhất -> bất thường. contamination = tỷ lệ ngày nghi bất thường."""
    X = df[["deviation_pct", "supply_change_pct"]].to_numpy()
    model = IsolationForest(contamination=contamination, random_state=42)
    return pd.Series(model.fit_predict(X) == -1, index=df.index)


LEVELS = {0: "🟢 Ổn định", 1: "🟡 Theo dõi", 2: "🔴 Báo động"}


def classify(df: pd.DataFrame, dev_threshold=0.5, z_threshold=3.0, contamination=0.02) -> pd.DataFrame:
    """Gộp 2 model thành 3 mức: 0 = không model nào báo, 1 = một model báo, 2 = cả hai cùng báo.
    Kèm lý do bằng chữ cho từng ngày."""
    z = supply_z(df)
    price_hit = df["deviation_pct"] > dev_threshold
    supply_hit = z.abs() > z_threshold
    iso_hit = isolation_forest_model(df, contamination)
    level = (price_hit | supply_hit).astype(int) + iso_hit.astype(int)

    def vn(x: float, fmt: str) -> str:  # số thập phân kiểu Việt Nam: 3,89 thay vì 3.89
        return format(x, fmt).replace(".", ",")

    reasons = []
    for d in df.index:
        r = []
        if price_hit[d]:
            # có dấu (âm = dưới peg), không ghi "$1" vì đồng neo EUR so với €1
            r.append(f"Lệch peg {vn((df.at[d, 'price'] - 1) * 100, '+.2f')}% (ngưỡng ±{vn(dev_threshold, 'g')}%)")
        if supply_hit[d]:
            r.append(f"Nguồn cung {vn(df.at[d, 'supply_change_pct'], '+.2f')}%/ngày "
                     f"(gấp {vn(abs(z[d]), '.1f')} lần mức thường 30 ngày)")
        if iso_hit[d]:
            r.append("Isolation Forest: bất thường")
        reasons.append(" · ".join(r) or "Không có dấu hiệu bất thường")

    return pd.DataFrame({"level": level, "status": level.map(LEVELS), "reason": reasons,
                         "zscore": price_hit | supply_hit, "iforest": iso_hit}, index=df.index)
