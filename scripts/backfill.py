"""Fill delayed Eastmoney fund flow only in matching, already closed daily snapshots."""
from __future__ import annotations

import datetime as dt
import json
import math
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

FLOW = "https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get"
CST = dt.timezone(dt.timedelta(hours=8))


def get_daily(code):
    args = dict(secid=("1." if code.startswith("11") else "0.") + code, klt=101, lmt=8,
                fields1="f1,f2,f3,f7", fields2="f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63")
    request = Request(FLOW + "?" + urlencode(args), headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36",
        "Referer": "https://quote.eastmoney.com/"})
    with urlopen(request, timeout=5) as response:
        data = json.load(response).get("data") or {}
    if data.get("code") != code:
        return {}
    return {s.partition(",")[0]: s.split(",") for s in data.get("klines") or [] if isinstance(s, str)}


def apply_daily(bond, day, row, checked_at):
    if not row or row[0] != day or len(row) < 12 or not (bond.get("amount_wan") or 0) > 0:
        return False
    if bond.get("flow") is not None and not bond.get("flowAsOf"):
        return False
    try:
        flow, pct, close = float(row[1])/10000, float(row[6]), float(row[11])
        if not all(math.isfinite(x) for x in (flow, pct, close)) or abs(close - float(bond["price"])) > 0.0011:
            return False
        if abs(pct) > 100 or abs(100 * flow/bond["amount_wan"] - pct) > 0.08:
            return False
    except (TypeError, ValueError, KeyError):
        return False
    bond.update(flow=round(flow, 4), flowPct=pct, flowDaily=True, flowCheckedAt=checked_at)
    bond.pop("flowAsOf", None)
    return True


def fill(folder, seconds=175, fetch=get_daily):
    folder = Path(folder)
    started = time.monotonic()
    stamp = dt.datetime.now(CST).strftime("%Y-%m-%d %H:%M:%S")
    targets = {}
    snapshots = {}
    history = sorted((folder/"history").glob("????-??-??.json"), reverse=True)[:5]
    for file in history:
        snap = json.loads(file.read_text(encoding="utf-8"))
        day = file.stem
        if snap.get("day") != day or snap.get("tradingDay") != day or snap["fetched"] < day+" 15:00:00":
            continue
        snapshots[day] = snap
        for b in snap["bonds"]:
            if (b.get("flow") is None or b.get("flowAsOf")) and (b.get("amount_wan") or 0) > 0 and re.fullmatch(r"\d{6}", b["code"]):
                targets.setdefault(b["code"], {})[day] = b
    if not targets:
        return
    counts = {}
    def update(code, rows):
        for day, bond in targets[code].items():
            if apply_daily(bond, day, rows.get(day), stamp):
                counts[day] = counts.get(day, 0) + 1
    # Confirm that the source has a missing session before requesting other securities.
    codes = list(targets)
    last_call = 0

    def read_daily(code):
        nonlocal last_call
        time.sleep(max(0, last_call + 1.18 - time.monotonic()))
        last_call = time.monotonic()
        return fetch(code)

    active = set()
    for i, code in enumerate(codes[:3]):
        try:
            rows = read_daily(code)
        except (OSError, ValueError, TypeError):
            return
        update(code, rows)
        active.update(set(rows) & set(snapshots))
        if counts:
            break
    if not counts:
        print("No matching daily flows published yet.", flush=True)
        return
    # Resume from the next missing code on the next run. Do not retry rate-limited requests.
    for code in codes[i+1:]:
        if time.monotonic() - started > seconds:
            break
        if not active.intersection(targets[code]):
            continue
        try:
            update(code, read_daily(code))
        except (OSError, ValueError, TypeError):
            print("Daily source interrupted, keeping verified rows.", flush=True)
            break
    latest_file = folder/"latest.json"
    latest = json.loads(latest_file.read_text(encoding="utf-8")) if latest_file.exists() else {}
    for day, count in counts.items():
        snap = snapshots[day]
        files = [folder/"history"/(day+".json")]
        if (latest.get("day"), latest.get("fetched")) == (day, snap["fetched"]):
            files.append(latest_file)
        for dest in files:
            tmp = dest.with_suffix(".flow.tmp")
            tmp.write_text(json.dumps(snap, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
            os.replace(tmp, dest)
        print("Confirmed delayed fund flows:", day, count, "of", len(snap["bonds"]), flush=True)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    fill(parser.parse_args().out)
