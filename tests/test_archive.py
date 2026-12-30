import unittest
from scripts.archive import estimate, matching


class ArchiveTests(unittest.TestCase):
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

