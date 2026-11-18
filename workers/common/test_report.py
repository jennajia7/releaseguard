import unittest
from datetime import datetime, timedelta, timezone

from common.report import build_report, compute_verdict, is_url_in_scope, normalize_semgrep, normalize_zap


def counts(high=0, medium=0, low=0, info=0):
    return {"HIGH": high, "MEDIUM": medium, "LOW": low, "INFO": info}


class VerdictTest(unittest.TestCase):
    def test_default_threshold(self):
        self.assertEqual(compute_verdict(counts(high=1)), "FAIL")
        self.assertEqual(compute_verdict(counts(medium=2)), "WARNING")
        self.assertEqual(compute_verdict(counts(low=5, info=3)), "PASS")

    def test_medium_threshold(self):
        self.assertEqual(compute_verdict(counts(medium=1), fail_on="MEDIUM"), "FAIL")


class NormalizeTest(unittest.TestCase):
    def test_semgrep(self):
        raw = {"results": [{"check_id": "rules.python-eval", "path": "app.py", "start": {"line": 12},
                            "extra": {"severity": "ERROR", "message": "Use of eval()"}}]}
        self.assertEqual(normalize_semgrep(raw), [
            {"ruleId": "python-eval", "severity": "HIGH", "title": "Use of eval()", "location": "app.py:12"}])

    def test_zap(self):
        raw = {"site": [{"alerts": [{"pluginid": "40018", "riskcode": "3", "name": "SQL Injection",
                                     "instances": [{"uri": "https://api.test/users?id=1"}]}]}]}
        self.assertEqual(normalize_zap(raw)[0]["severity"], "HIGH")


class ReportTest(unittest.TestCase):
    def test_build_report(self):
        start = datetime(2026, 11, 20, 10, 0, tzinfo=timezone.utc)
        report = build_report(job_id="j1", scan_type="SAST", tool="semgrep", tool_version="1.0",
                              findings=[{"ruleId": "r", "severity": "MEDIUM", "title": "t", "location": None}],
                              started_at=start, finished_at=start + timedelta(seconds=4))
        self.assertEqual(report["verdict"], "WARNING")
        self.assertEqual(report["durationMs"], 4000)
        self.assertEqual(report["startedAt"], "2026-11-20T10:00:00Z")


class ScopeTest(unittest.TestCase):
    def test_scope(self):
        target = {"baseUrl": "https://api.test.example"}
        self.assertTrue(is_url_in_scope("https://api.test.example/x", target))
        self.assertFalse(is_url_in_scope("http://api.test.example/x", target))
        self.assertFalse(is_url_in_scope("https://api.test.example.evil.example/", target))


if __name__ == "__main__":
    unittest.main()
