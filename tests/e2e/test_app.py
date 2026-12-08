"""Kiểm thử E2E Stablecoin Monitor: tìm phần tử theo vai trò và chữ người dùng thấy, để Playwright tự chờ."""
import json
import re

from playwright.sync_api import Page, expect

COINS = [{"id": i, "symbol": s, "name": s, "mechanism": "fiat-backed", "price": 1, "supply": 1e10, "peg": "USD"}
         for i, s in ((1, "USDT"), (2, "USDC"), (146, "USDe"))]
VCB = {"transfer": 26150.0, "sell": 26410.0, "eur_transfer": 27821.04, "eur_sell": 28995.33, "updated": "19:29 07/12/2026"}


def json_route(body, status=200):
    return lambda route: route.fulfill(status=status, body=json.dumps(body), content_type="application/json")


def live(**prices):
    """Giá trực tiếp giả lập theo id DefiLlama: live(USDT=1.0003, USDe=0.994)."""
    ids = {c["symbol"]: c["id"] for c in COINS}
    return {str(ids[s]): {"price": p, "deviation_pct": abs(p - 1) * 100, "updated_at": None} for s, p in prices.items()}


# ---------- Trang giới thiệu ----------

def test_landing_cta_opens_overview(page: Page):
    page.goto("/#/")
    expect(page.get_by_role("heading", level=1)).to_have_accessible_name("Peg & Supply Monitor cho stablecoin")
    page.get_by_role("main").get_by_role("link", name="Mở bảng theo dõi").click()
    expect(page).to_have_url(re.compile(r"#/tong-quan$"))
    expect(page.get_by_role("heading", name="Tổng quan")).to_be_visible()


def test_landing_nine_events_link_to_their_timeline(page: Page):
    page.goto("/#/")
    section = page.locator("section", has=page.get_by_role("heading", name="Kiểm thử trên 9 sự kiện depeg lịch sử"))
    expect(section.get_by_role("row")).to_have_count(10)  # tiêu đề + 9 vụ
    section.get_by_role("link", name=re.compile(r"^\S*\s*UST\b")).click()
    expect(page).to_have_url(re.compile(r"#/replay/"))


def test_help_panel_opens_answer_and_closes(page: Page):
    page.goto("/#/tong-quan")
    page.get_by_role("button", name="Hỏi đáp").click()
    panel = page.get_by_role("dialog", name="Hỏi đáp")
    answer = panel.get_by_text("App coi giá lệch từ 1%")
    expect(answer).to_be_hidden()
    panel.get_by_text("Depeg là gì?").click()
    expect(answer).to_be_visible()
    page.keyboard.press("Escape")
    expect(panel).to_be_hidden()
    expect(page.get_by_role("button", name="Hỏi đáp")).to_be_focused()  # focus quay về nút


def test_hero_market_labels_peg_state(page: Page):
    page.route("**/api/coins", json_route(COINS))
    page.route("**/api/live", json_route(live(USDT=1.0003, USDC=0.9998, USDe=0.994)))
    page.goto("/#/")
    market = page.get_by_role("region", name="Giá trực tiếp")
    expect(market.get_by_role("row", name=re.compile("USDT"))).to_contain_text("Giữ peg")
    expect(market.get_by_role("row", name=re.compile("USDe"))).to_contain_text("Lệch peg")  # lệch 0,6% ≥ 0,5%


def test_hero_market_falls_back_to_daily_price(page: Page):
    page.route("**/api/coins", json_route(COINS))
    page.route("**/api/live", json_route({}))
    page.goto("/#/")
    market = page.get_by_role("region", name="Giá chốt ngày")
    expect(market.get_by_role("row", name=re.compile("USDC"))).to_contain_text("Giữ peg")


def test_vnd_calculator_uses_vcb_rate(page: Page):
    page.route("**/api/coins", json_route(COINS))
    page.route("**/api/live", json_route(live(USDC=0.9998)))
    page.route("**/api/vcb", json_route(VCB))
    page.goto("/#/")
    tile = page.locator("article", has=page.get_by_role("heading", name="Quy đổi và ước tính rủi ro"))
    expect(tile).to_contain_text("26.144.770 đ")  # 1.000 × 0,9998 × 26.150
    expect(tile).to_contain_text("19:29 07/12/2026")


def test_vnd_calculator_explains_vcb_failure(page: Page):
    page.route("**/api/vcb", json_route({"detail": "x"}, status=503))
    page.goto("/#/")
    expect(page.get_by_text("Không lấy được tỷ giá Vietcombank lúc này")).to_be_visible()


# ---------- Ứng dụng ----------

def test_coin_page_warns_when_data_is_stale(page: Page):
    page.goto("/#/coin/2")
    expect(page.get_by_role("heading", level=1)).to_contain_text("USDC")
    # dữ liệu offline dừng ở 2023 → phải báo người dùng rằng số liệu đã cũ
    expect(page.get_by_text("DefiLlama ngừng cập nhật đồng này")).to_be_visible(timeout=20_000)


def test_unknown_coin_has_no_pointless_retry(page: Page):
    page.goto("/#/coin/999")
    alert = page.get_by_role("alert")
    expect(alert).to_contain_text("Đường dẫn không đúng.")
    expect(alert.get_by_role("button", name="Thử lại")).to_have_count(0)


def test_backend_down_then_retry_recovers(page: Page):
    page.route("**/api/coins/2", lambda route: route.abort())
    page.goto("/#/coin/2")
    retry = page.get_by_role("alert").get_by_role("button", name="Thử lại")
    expect(retry).to_be_visible()
    page.unroute("**/api/coins/2")
    retry.click()
    expect(page.get_by_text("DefiLlama ngừng cập nhật đồng này")).to_be_visible(timeout=20_000)


def test_timeline_play_and_pause(page: Page):
    page.goto("/#/replay/usdc-2023")
    page.get_by_role("button", name="Phát", exact=True).click()
    expect(page.get_by_role("button", name="Tạm dừng")).to_be_visible()


# ---------- Điện thoại ----------

def test_phone_menu_opens_and_closes(phone: Page, base_url: str):
    phone.goto(f"{base_url}/#/")
    phone.get_by_role("button", name="Mở menu").click()
    expect(phone.get_by_role("navigation", name="Menu").get_by_role("link", name="Bảng theo dõi")).to_be_visible()
    phone.keyboard.press("Escape")
    expect(phone.get_by_role("button", name="Mở menu")).to_have_attribute("aria-expanded", "false")


def test_phone_pages_never_scroll_sideways(phone: Page, base_url: str):
    for path in ("/#/", "/#/tong-quan", "/#/coin/2", "/#/replay"):
        phone.goto(base_url + path)
        expect(phone.get_by_role("heading", level=1)).to_be_visible()
        assert phone.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{path} tràn ngang"
