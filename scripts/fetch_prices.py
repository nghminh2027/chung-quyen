import json
import os
from datetime import datetime, timezone, timedelta

# Danh sách mã cần lấy giá (bạn có thể bổ sung mã cổ phiếu hoặc chứng quyền tại đây)
SYMBOLS = ["ACB", "TCB", "FPT", "VPB"]
OUTPUT_PATH = os.path.join("data", "prices.json")
VN_TZ = timezone(timedelta(hours=7))


def is_vn_market_open(now_vn: datetime) -> bool:
    if now_vn.weekday() >= 5:  # Thứ 7, Chủ nhật
        return False
    hhmm = now_vn.hour * 100 + now_vn.minute
    morning = 900 <= hhmm <= 1130
    afternoon = 1300 <= hhmm <= 1445
    return morning or afternoon


def load_previous_data() -> dict:
    if os.path.exists(OUTPUT_PATH):
        try:
            with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"items": {}}


def fetch_from_vnstock(symbols: list[str]) -> dict:
    """
    Lấy bảng giá thông qua thư viện vnstock.
    Nếu bạn dùng Open API của CTCK (như DNSE) hoặc nguồn khác,
    hãy thay thế logic bên trong hàm này và giữ nguyên cấu trúc dict trả về.
    """
    from vnstock import Trading

    trading = Trading(source="VCI")
    df = trading.price_board(symbols_list=symbols)

    result = {}
    if df is None or df.empty:
        return result

    # Chuẩn hóa tên cột (tùy phiên bản vnstock có thể là MultiIndex hoặc cột phẳng)
    if hasattr(df.columns, "levels"):
        df.columns = ["_".join([str(c) for c in col if c]).strip("_") for col in df.columns.values]

    for _, row in df.iterrows():
        symbol = str(row.get("listing_symbol") or row.get("symbol") or "").strip().upper()
        if not symbol:
            continue

        def to_thousand(val):
            try:
                num = float(val)
                if num <= 0:
                    return None
                # Nếu nguồn trả về đồng nguyên (VD: 25400) thì chia 1000 về nghìn đồng (25.4)
                return round(num / 1000.0, 3) if num >= 1000 else round(num, 3)
            except (TypeError, ValueError):
                return None

        ref = to_thousand(row.get("listing_ref_price") or row.get("ref_price"))
        ceiling = to_thousand(row.get("listing_ceiling") or row.get("ceiling"))
        floor = to_thousand(row.get("listing_floor") or row.get("floor"))
        last = to_thousand(row.get("match_match_price") or row.get("match_price") or ref)

        try:
            vol = int(float(row.get("match_accumulated_volume") or row.get("total_volume") or 0))
        except (TypeError, ValueError):
            vol = 0

        if last is not None:
            result[symbol] = {
                "ref": ref if ref is not None else last,
                "ceiling": ceiling,
                "floor": floor,
                "last": last,
                "vol": vol,
            }
    return result


def main():
    now_vn = datetime.now(VN_TZ)
    prev = load_previous_data()
    items = prev.get("items", {})

    try:
        fresh_items = fetch_from_vnstock(SYMBOLS)
        if fresh_items:
            items.update(fresh_items)
    except Exception as exc:
        print(f"[WARN] Không lấy được dữ liệu mới, giữ nguyên giá cũ: {exc}")

    payload = {
        "updated_at": now_vn.isoformat(timespec="seconds"),
        "market_status": "open" if is_vn_market_open(now_vn) else "closed",
        "items": items,
    }

    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    print(f"Đã cập nhật {OUTPUT_PATH} lúc {payload['updated_at']} ({len(items)} mã).")


if __name__ == "__main__":
    main()
