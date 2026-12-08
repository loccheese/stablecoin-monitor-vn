"""Test E2E bằng Playwright: chạy app thật (backend phục vụ luôn giao diện đã build) ở chế độ OFFLINE.

Chuẩn bị một lần:
    pip install pytest pytest-playwright && playwright install chromium
    cd frontend && npm run build
Chạy:
    pytest tests/e2e
"""
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="session")
def base_url():
    """Khởi động uvicorn ở một cổng trống; pytest-playwright dùng fixture này cho page.goto('/...')."""
    if not (ROOT / "frontend" / "dist" / "index.html").exists():
        pytest.skip("Chưa build giao diện: chạy `npm run build` trong thư mục frontend trước")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    # OFFLINE: chỉ dùng dữ liệu USDC có sẵn, không gọi DefiLlama/CoinGecko/Vietcombank → test không phụ thuộc mạng
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "api:app", "--port", str(port)], cwd=ROOT,
                            env={**os.environ, "OFFLINE": "1"}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    for _ in range(120):
        try:
            urllib.request.urlopen(f"{url}/api/coins", timeout=1)
            break
        except OSError:
            time.sleep(0.5)  # chờ máy chủ khởi động, không phải chờ giao diện
    else:
        proc.kill()
        pytest.fail("Backend không khởi động được trong 60 giây")
    yield url
    proc.terminate()
    proc.wait(timeout=10)


@pytest.fixture
def phone(browser, playwright):
    """Trang mở trên iPhone 12 giả lập (màn hình nhỏ, cảm ứng) bằng Chromium."""
    device = {k: v for k, v in playwright.devices["iPhone 12"].items() if k != "default_browser_type"}
    context = browser.new_context(**device)
    yield context.new_page()
    context.close()
