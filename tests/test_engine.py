"""Unit tests for battle determinism, payout math, and settlement.

Run:  python3 -m unittest discover -s tests -v
"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
os.environ["CHATCLASH_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")

import db                      # noqa: E402
import game                    # noqa: E402


class TestBattle(unittest.TestCase):
    def test_deterministic_with_seed(self):
        red, blue = game.CHAMPIONS["red"][0], game.CHAMPIONS["blue"][0]
        e1, w1 = game.simulate_battle(red, blue, 12345)
        e2, w2 = game.simulate_battle(red, blue, 12345)
        self.assertEqual(e1, e2)
        self.assertEqual(w1, w2)

    def test_battle_terminates_with_winner(self):
        for red in game.CHAMPIONS["red"]:
            for blue in game.CHAMPIONS["blue"]:
                events, winner = game.simulate_battle(red, blue, 777)
                self.assertIn(winner, ("red", "blue"))
                self.assertLess(len(events), 120)
                loser_hp = events[-1]["hp"]["blue" if winner == "red" else "red"]
                self.assertEqual(loser_hp, 0)

    def test_skills_occur(self):
        red, blue = game.CHAMPIONS["red"][0], game.CHAMPIONS["blue"][3]
        events, _ = game.simulate_battle(red, blue, 42)
        self.assertTrue(any(e["kind"] == "skill" for e in events))


class TestPayoutMath(unittest.TestCase):
    def test_parimutuel_preview(self):
        # red pool 1000 (incl. our 100), blue pool 1000, rake 5%
        self.assertEqual(game.payout_preview(100, "red", 1000, 1000), 190)

    def test_underdog_pays_more(self):
        fav = game.payout_preview(100, "red", 900, 100)
        dog = game.payout_preview(100, "blue", 900, 100)
        self.assertGreater(dog, fav)

    def test_odds(self):
        self.assertAlmostEqual(game.implied_odds("red", 750, 250), 1.333, places=2)
        self.assertAlmostEqual(game.implied_odds("blue", 750, 250), 4.0, places=2)


class TestSettlement(unittest.TestCase):
    def setUp(self):
        db.init_db()
        self.alice = db.upsert_user("alice_test")
        self.bob = db.upsert_user("bob_test")
        self.carol = db.upsert_user("carol_test")

    def test_settle_pays_winners_with_rake(self):
        rid = db.create_round("RED", "BLUE")
        db.place_bet(rid, self.alice["id"], "red", 100)
        db.place_bet(rid, self.bob["id"], "blue", 300)
        db.place_bet(rid, self.carol["id"], "red", 100)
        before = {u["id"]: db.get_user_by_id(u["id"])["points"]
                  for u in (self.alice, self.bob, self.carol)}
        result = db.settle_bets(rid, "red", 0.05)
        # pool 500, rake 25, distributable 475, red winners stake 200 -> 237 each
        self.assertEqual(result["rake"], 25)
        self.assertEqual(db.get_user_by_id(self.alice["id"])["points"], before[self.alice["id"]] + 237)
        self.assertEqual(db.get_user_by_id(self.bob["id"])["points"], before[self.bob["id"]])
        self.assertEqual(db.get_user_by_id(self.carol["id"])["wins"], 1)
        self.assertEqual(db.get_user_by_id(self.bob["id"])["losses"], 1)

    def test_no_winners_refunds_everyone(self):
        rid = db.create_round("RED", "BLUE")
        db.place_bet(rid, self.alice["id"], "blue", 200)
        bal = db.get_user_by_id(self.alice["id"])["points"]
        db.settle_bets(rid, "red", 0.05)   # nobody backed red
        self.assertEqual(db.get_user_by_id(self.alice["id"])["points"], bal + 200)

    def test_replace_bet_refunds_old_stake(self):
        rid = db.create_round("RED", "BLUE")
        db.place_bet(rid, self.alice["id"], "red", 100)
        mid = db.get_user_by_id(self.alice["id"])["points"]
        db.place_bet(rid, self.alice["id"], "blue", 150)
        after = db.get_user_by_id(self.alice["id"])["points"]
        self.assertEqual(after, mid - 50)  # only the 50 difference left the balance

    def test_insufficient_points_rejected(self):
        rid = db.create_round("RED", "BLUE")
        with self.assertRaises(ValueError):
            db.place_bet(rid, self.alice["id"], "red", 10 ** 9)

    def test_daily_cooldown(self):
        ok, _ = db.claim_daily(self.alice["id"], cooldown=3600, amount=500)
        self.assertTrue(ok)
        ok2, remaining = db.claim_daily(self.alice["id"], cooldown=3600, amount=500)
        self.assertFalse(ok2)
        self.assertGreater(remaining, 0)


if __name__ == "__main__":
    unittest.main()
