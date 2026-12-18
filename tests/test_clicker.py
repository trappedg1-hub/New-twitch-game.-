"""Tests for the Sakura Harem Clicker economy."""
import os
import sys
import tempfile
import time
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ.setdefault("CHATCLASH_DB", os.path.join(tempfile.mkdtemp(), "clicker.db"))

import clicker                 # noqa: E402
import db                      # noqa: E402


class TestClicker(unittest.TestCase):
    def setUp(self):
        db.init_db()
        # unique user per test method so profiles/combos never leak between tests
        self.user = db.upsert_user("clicker_" + self._testMethodName[:22])
        clicker.get_state(self.user["id"])  # create profile row up-front

    def test_first_click_creates_profile_and_sakura(self):
        r = clicker.do_click(self.user["id"])
        self.assertEqual(r["gained"], 1)
        st = clicker.get_state(self.user["id"])
        self.assertEqual(st["clicks"], 1)
        self.assertEqual(st["hearts"], 1)
        sakura = next(h for h in st["heroines"] if h["id"] == "sakura")
        self.assertTrue(sakura["unlocked"])
        self.assertEqual(sakura["affection"], 1)

    def test_combo_multiplier_kicks_in(self):
        for _ in range(20):
            r = clicker.do_click(self.user["id"])
        self.assertEqual(r["multiplier"], 2)
        self.assertEqual(r["gained"], 2)

    def test_buy_and_auto_income(self):
        # fund the user, buy a helper, then verify accrual over elapsed time
        uid = self.user["id"]
        with db._lock, db.connect() as con:
            con.execute("UPDATE clicker_profiles SET hearts=10000 WHERE user_id=?", (uid,))
            con.commit()
        r = clicker.buy_upgrade(uid, "mascot")  # +1/s, base 100
        self.assertTrue(r.get("ok"))
        before = clicker.get_state(uid)["hearts"]
        time.sleep(1.2)
        after = clicker.get_state(uid)["hearts"]
        self.assertGreaterEqual(after, before + 1)

    def test_unlock_heroine_spends_hearts_and_selects(self):
        uid = self.user["id"]
        with db._lock, db.connect() as con:
            con.execute("UPDATE clicker_profiles SET hearts=99999 WHERE user_id=?", (uid,))
            con.commit()
        r = clicker.unlock_heroine(uid, "yuki")
        self.assertTrue(r.get("ok"))
        st = clicker.get_state(uid)
        yuki = next(h for h in st["heroines"] if h["id"] == "yuki")
        self.assertTrue(yuki["unlocked"])
        self.assertEqual(st["current_heroine"], "yuki")
        self.assertEqual(clicker.select_heroine(uid, "sakura"), {"ok": True})

    def test_cant_afford(self):
        r = clicker.buy_upgrade(self.user["id"], "studio")
        self.assertIn("error", r)
        r2 = clicker.unlock_heroine(self.user["id"], "venus")
        self.assertIn("error", r2)

    def test_stage_progression_and_outfits(self):
        self.assertEqual(clicker.stage_for(0), 0)
        self.assertEqual(clicker.stage_for(199), 0)
        self.assertEqual(clicker.stage_for(200), 1)
        self.assertEqual(clicker.stage_for(10 ** 9), 5)
        self.assertEqual(len(clicker.HEROINES[0]["outfits"]), 6)


if __name__ == "__main__":
    unittest.main()
