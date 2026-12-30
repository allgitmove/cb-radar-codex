"""Collect a verified market snapshot, enrich it and atomically update daily files."""
from __future__ import annotations
import argparse
import concurrent.futures as futures
import datetime as dt
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36"
INSTITUTION = re.compile("公募|基金|ETF|社保|香港中央结算|证券|券商|资管|资产管理|保险|信托|银行|理财|私募|QFII|养老金|年金计划|投资组合", re.I)
CENTRE = "https://datacenter-web.eastmoney.com/api/data/v1/get"
KLINE = "https://push2his.eastmoney.com/api/qt/stock/kline/get"
BOND, EQUITY = "RPT_BOND_CB_HOLDER", "RPT_F10_EH_HOLDERS"


def get_json(url, params):
    query = Request(url + "?" + urlencode(params), headers={"User-Agent": UA, "Referer": "https://data.eastmoney.com/"})
    for trial in range(2):
        try:
            with urlopen(query, timeout=9) as response:
                return json.load(response)
        except (OSError, ValueError):
            if trial:
                raise
            time.sleep(0.5)


def fetch_holders(job):
    report, codes, cutoff = job
    key = "SECUCODE" if report == BOND else "SECURITY_CODE"
    fields = "SECUCODE,END_DATE,HOLDER_NAME,HOLD_NUM,HOLD_RATIO,TYPE" if report == BOND else "SECURITY_CODE,END_DATE,HOLDER_NAME,HOLDER_RANK"
    query = '(' + key + ' in ("' + '","'.join(codes) + '"))' + "(END_DATE>='" + cutoff + "')"
    if report == EQUITY:
        query += "(HOLDER_RANK<=10)"
    result = []
    for page in range(1, 14):
        response = get_json(CENTRE, dict(reportName=report, columns=fields, filter=query, pageNumber=page,
                                         pageSize=500, sortColumns="END_DATE," + key,
                                         sortTypes="-1,1", source="WEB", client="WEB"))
        data = response.get("result")
        if not data:
            if response.get("code") == 9201:
                break
            raise ValueError(str(response.get("message", ""))[:100])
        result.extend(data["data"])
        if data["pages"] <= page:
            break
        time.sleep(0.10)
    else:
        raise ValueError("too many holder pages")
    return report, result


def groups(rows, key, day):
    by_code = {}
    for row in rows:
        end = row["END_DATE"][:10]
        if end > day:
            continue
        code = row[key][:6]
        by_code.setdefault(code, {}).setdefault(end, []).append(row)
    return by_code


def matching(bond_periods, equity_periods):
    """Amounts are face value in CNY 100 million. Only exact, non-institutional names count."""
    if not bond_periods:
        return None
    date = max(bond_periods)
    records = bond_periods[date]
    # A page boundary can repeat a row. Prefer the stated type-2 total and check completeness.
    detail = {r["HOLDER_NAME"].strip(): r for r in records if str(r["TYPE"]) == "1" and r.get("HOLD_NUM") is not None}
    stated = next((r["HOLD_NUM"] for r in records if str(r["TYPE"]) == "2"), None)
    count = sum(int(r["HOLD_NUM"]) for r in detail.values())
    complete = (count == stated if stated is not None else len(detail) == 10) and bool(detail)
    top = stated if stated is not None else (count if complete else None)
    # Interim shareholder changes often contain only one name. Use the latest complete top ten.
    stock_date = max((d for d, rows in equity_periods.items()
                      if len({r["HOLDER_NAME"].strip() for r in rows if int(r["HOLDER_RANK"]) <= 10}) >= 10), default=None)
    names = {r["HOLDER_NAME"].strip() for r in equity_periods.get(stock_date, []) if int(r["HOLDER_RANK"]) <= 10}
    matched = []
    if complete and len(names) >= 10:
        for name, r in detail.items():
            if name in names and not INSTITUTION.search(name):
                matched.append({"name": name, "amount": round(int(r["HOLD_NUM"])/1_000_000, 6), "pct": r.get("HOLD_RATIO")})
    major = round(sum(d["amount"] for d in matched), 6) if complete and len(names) >= 10 else None
    return {"date": date, "stockDate": stock_date, "top": round(top/1_000_000, 6) if top is not None else None,
            "major": major, "names": sorted(matched, key=lambda d: -d["amount"])}


def enrich_holders(snapshot):
    bonds, day = snapshot["bonds"], snapshot["day"]
    cutoff = (dt.date.fromisoformat(day) - dt.timedelta(days=370)).isoformat()
    symbols = [b["code"] + (".SH" if b["code"].startswith("11") else ".SZ") for b in bonds]
    stocks = sorted({b["stockCode"] for b in bonds if re.fullmatch(r"\d{6}", str(b.get("stockCode")))})
    jobs = [(report, codes[i:i+36], cutoff) for report, codes in [(BOND, symbols), (EQUITY, stocks)]
            for i in range(0, len(codes), 36)]
    tables = {BOND: [], EQUITY: []}
    with futures.ThreadPoolExecutor(max_workers=4) as pool:
        for task in futures.as_completed([pool.submit(fetch_holders, x) for x in jobs]):
            try:
                report, records = task.result()
                tables[report].extend(records)
            except Exception as error:
                print("Holder batch unavailable:", str(error)[:130], file=sys.stderr)
    holds, shares = groups(tables[BOND], "SECUCODE", day), groups(tables[EQUITY], "SECURITY_CODE", day)
    for b in bonds:
        info = matching(holds.get(b["code"], {}), shares.get(b.get("stockCode"), {}))
        if info is not None:
            b["holders"] = info
    print("Holder coverage:", len(holds), len(shares), "matched tables:",
          sum((b.get("holders") or {}).get("major") is not None for b in bonds), flush=True)


def estimate(b, bars, market_day):
    if not bars or bars[-1][0] != market_day:
        return
    for key in ("redeem", "adjust"):
        term = b[key]
        if term["status"] != "unknown" or not term.get("price"):
            continue
        if key == "redeem" and not b.get("convert"):
            continue
        since = max(b["convert"], term.get("recount") or "") if key == "redeem" else (b.get("listed") or "")
        history = [close for date, close in bars[-term["window"]:] if date >= since]
        if not history or (len(bars) < term["window"] and bars[0][0] > since):
            continue
        target = term["price"]
        count = sum((x >= target if key == "redeem" else x < target) for x in history)
        term.update(count=count, status="met" if count >= term["need"] else "count", source="K 线估算", estimated=True)


def kline(job, provider="east"):
    b, day = job
    code = b["stockCode"]
    market = "1" if code.startswith("6") else "0"
    n = max(b["redeem"]["window"], b["adjust"]["window"], 30)
    if provider == "east":
        obj = get_json(KLINE, dict(secid=market+"."+code, fields1="f1,f2,f3,f4,f5,f6", fields2="f51,f52,f53",
                                   klt=101, fqt=0, lmt=n, end=day.replace("-", "")))
        bars = [(line.split(",")[0], float(line.split(",")[2])) for line in obj["data"]["klines"]]
    else:
        symbol = ("sh" if market == "1" else "sz") + code
        result = get_json("https://web.ifzq.gtimg.cn/appstock/app/fqkline/get",
                          dict(param=symbol+",day,,,"+str(n+2)+","))
        raw = result["data"][symbol]["day"]  # No qfq/hfq adjusted prices.
        bars = [(row[0], float(row[2])) for row in raw if row[0] <= day]
    estimate(b, bars, day)
    for key in ("redeem", "adjust"):
        if b[key].get("estimated"):
            b[key]["provider"] = provider
    time.sleep(.13)


def enrich_terms(snapshot, previous):
    old = {b["code"]: b for b in previous.get("bonds", [])}
    market_day = snapshot.get("tradingDay")
    if not market_day:
        return
    jobs = []
    for b in snapshot["bonds"]:
        prev = old.get(b["code"], {})
        for key in ("redeem", "adjust"):
            term = b[key]
            if term.get("asOf") and term.get("estimated"):
                term.update(status="unknown", count=None)
                term.pop("asOf", None)
                term.pop("estimated", None)
                term["source"] = None
            if term["status"] != "unknown":
                continue
            # Do not invent an 85% threshold. Reuse a disclosed ratio only against a known current strike.
            prior = prev.get(key, {})
            if term.get("assumed") and not prior.get("assumed", True):
                term.update(need=prior["need"], window=prior["window"], assumed=False)
            if not term.get("price") and prior.get("ratio") and b.get("strike"):
                term.update(price=round(b["strike"]*prior["ratio"]/100, 4), ratio=prior["ratio"])
        if b.get("stockCode") and any(b[k]["status"] == "unknown" and b[k].get("price") for k in ("redeem", "adjust")):
            jobs.append((b, market_day))
    remaining = jobs[:]
    for provider in ("east", "tencent"):
        if not remaining:
            break
        # Stop after one failed probe when the upstream is unavailable.
        try:
            kline(remaining[0], provider)
        except (OSError, TypeError, KeyError, ValueError):
            continue
        with futures.ThreadPoolExecutor(max_workers=3) as pool:
            tasks = [pool.submit(kline, job, provider) for job in remaining[1:]]
            futures.wait(tasks)
        remaining = [(b, date) for b, date in remaining if any(
            b[k]["status"] == "unknown" and b[k].get("price") for k in ("redeem", "adjust"))]
    for b, _ in remaining:
        prior = old.get(b["code"], {})
        if previous.get("day") == snapshot["day"]:
            for key in ("redeem", "adjust"):
                if b[key]["status"] == "unknown" and prior.get(key, {}).get("estimated"):
                    b[key] = {**prior[key], "asOf": prior[key].get("asOf", previous["fetched"])}
    print("K-line fallback:", len(jobs), "unresolved:", len(remaining), flush=True)


def write_json(file, obj):
    file.parent.mkdir(parents=True, exist_ok=True)
    temp = file.with_suffix(".tmp")
    temp.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    os.replace(temp, file)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=ROOT/"public"/"data")
    args = parser.parse_args()
    folder = args.out.resolve()
    latest = folder/"latest.json"
    prior_file = latest if latest.exists() else ROOT/"public"/"data"/"latest.json"
    prior = json.loads(prior_file.read_text(encoding="utf-8")) if prior_file.exists() else {}
    cmd = ["node", str(ROOT/"scripts"/"collect.mjs"), "--archive"]
    if prior:
        cmd.extend(["--base", str(prior_file)])
    data = json.loads(subprocess.check_output(cmd, cwd=ROOT, timeout=280))
    if len(data["bonds"]) < max(100, len(prior.get("bonds", []))*0.95):
        raise ValueError("Coverage fell unexpectedly. Original archive preserved.")
    if prior and prior["fetched"] > data["fetched"]:
        raise ValueError("Stale response. Original archive preserved.")
    print(data["fetched"], len(data["bonds"]), "bonds,", len(data["news"]), "announcements", flush=True)
    enrich_holders(data)
    enrich_terms(data, prior)
    data["archived"] = True
    day = data["day"]
    if data.get("tradingDay") == day:
        write_json(folder/"history"/(day+".json"), data)
    dates = sorted([p.stem for p in (folder/"history").glob("????-??-??.json")], reverse=True)
    write_json(latest, data)
    write_json(folder/"index.json", {"dates": dates, "fetched": data["fetched"]})
    print("Saved", latest, flush=True)


if __name__ == "__main__":
    main()

