import unittest
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from scripts.backfill import apply_daily, fill
from scripts.archive import estimate, matching


class ArchiveTests(unittest.TestCase):
    def test_delayed_flow_uses_only_matching_close_and_day(self):
        day = '2026-12-29'
        row = '2026-12-29,82859340,0,0,0,0,1.42,0,0,0,0,162.850,3.52'.split(',')
        b = dict(code='118007', price=162.85, amount_wan=585028.6047, flow=None)
        self.assertFalse(apply_daily(b, '2026-12-30', row, 'now'))
        self.assertFalse(apply_daily(dict(b, price=155), day, row, 'now'))
        self.assertFalse(apply_daily(dict(b, amount_wan=50000), day, row, 'now'))
        self.assertFalse(apply_daily(dict(b, flow=0), day, row, 'now'))
        self.assertTrue(apply_daily(b, day, row, 'now'))
        self.assertEqual(b['flow'], 8285.934)
        self.assertEqual(b['flowPct'], 1.42)

    def test_historical_repair_preserves_latest_and_intraday_data(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder/'history').mkdir()
            b = dict(code='118007', price=150, amount_wan=100, flow=None)
            def write(day, time):
                snap = dict(day=day, tradingDay=day, fetched=day+' '+time, bonds=[b])
                p = folder/'history'/(day+'.json')
                p.write_text(json.dumps(snap))
                return p
            prior = write('2026-12-29','16:01:00')
            current = write('2026-12-30','10:15:00')
            latest = folder/'latest.json'
            latest.write_bytes(current.read_bytes())
            text = current.read_bytes()
            rows = {d: (d+',20000,0,0,0,0,2,0,0,0,0,150').split(',') for d in ['2026-12-29','2026-12-30']}
            fill(folder, fetch=lambda code: rows)
            self.assertEqual(json.loads(prior.read_bytes())['bonds'][0]['flow'], 2)
            self.assertEqual(latest.read_bytes(), text)
            self.assertEqual(current.read_bytes(), text)

    def test_matching_exclusions_tied_and_incomplete_reports(self):
        day = '2026-06-30'
        stock = {day: [{'HOLDER_NAME': name, 'HOLDER_RANK': min(i+1, 8)}
                       for i, name in enumerate(['甲公司', '乙基金', '香港中央结算有限公司']+[str(i) for i in range(7)])],
                 '2026-09-15': [{'HOLDER_NAME': '临时披露', 'HOLDER_RANK': 1}]}
        holds = {day: [dict(TYPE=1, HOLDER_NAME=name, HOLD_NUM=amount) for name, amount in
                       [('甲公司', 2500000), ('甲公司A', 600000), ('乙基金', 1100000), ('香港中央结算有限公司', 800000)]]
                       + [dict(TYPE=2, HOLD_NUM=5000000)]}
        h = matching(holds, stock)
        self.assertEqual(h['stockDate'], day)
        self.assertEqual(h['top'], 5)
        self.assertEqual(h['major'], 2.5)
        self.assertEqual(len(h['names']), 1)
        self.assertIsNone(matching(holds, {})['major'])
        self.assertIsNone(matching({}, stock))
        holds[day].pop(0)
        self.assertIsNone(matching(holds, stock)['major'])

    def test_rolling_window_and_date_boundary(self):
        b = dict(convert='2026-12-03', listed='2026-11-01',
                 redeem=dict(status='unknown', window=4, need=2, price=10),
                 adjust=dict(status='unknown', window=4, need=3, price=10))
        bars = [('2026-12-01', 12), ('2026-12-02', 9), ('2026-12-03', 10), ('2026-12-04', 8)]
        estimate(b, bars, '2026-12-05')
        self.assertEqual(b['adjust']['status'], 'unknown')
        estimate(b, bars, '2026-12-04')
        self.assertEqual(b['adjust']['count'], 2)
        self.assertEqual(b['redeem']['count'], 1)
        self.assertEqual(b['redeem']['source'], 'K 线估算')

