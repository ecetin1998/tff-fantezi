import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from collect_tff_weekly_fixtures import collect


def page(week=15, season="2026-2027", number=9):
    rows = []
    for i in range(number):
        goals = ("2", "0") if i == 0 else ("", "")
        rows.append(f"""
        <tr class="haftaninMaclariTr"><td><span id="a_lblTarih">11.12.2026</span>
        <span id="a_lblSaat">20:00</span></td>
        <td class="haftaninMaclariEv"><a href="Default.aspx?pageId=28&amp;kulupID={2*i+1}">Çorum {i}</a></td>
        <td class="haftaninMaclariSkor"><a href="Default.aspx?pageId=29&amp;macId={100+i}">
           <span id="a_Label5">{goals[0]}</span>-<span id="a_Label6">{goals[1]}</span></a></td>
        <td class="haftaninMaclariDeplasman"><a href="Default.aspx?pageId=28&amp;kulupID={2*i+2}">Göztepe {i}</a></td>
        </tr>""")
    return f"""<div class="moduleTitle">Trendyol Süper Lig {season} Sezonu Fikstürü</div>
    <div class="haftaninMaclariModul"><a id="a_hs_Tab2">{week}.Hafta</a></div>
    <table id="a_dtlHaftaninMaclari">{''.join(rows)}</table>"""


class FixtureTests(unittest.TestCase):
    def test_cp1254_and_istanbul_timezone_no_finality(self):
        result = collect(15, page().encode("cp1254"))
        f = result["fixtures"]
        self.assertEqual(len(f), 9)
        self.assertEqual(f[0]["home_name"], "Çorum 0")
        self.assertEqual(f[0]["kickoff_utc"], "2026-12-11T17:00:00+00:00")
        self.assertEqual((f[0]["reported_home_goals"], f[0]["reported_away_goals"]), (2, 0))
        self.assertIsNone(f[1]["reported_home_goals"])
        self.assertTrue(result["read_only"])
        self.assertEqual(result["score_finality"], "unverified")

    def test_rejects_wrong_round_or_season(self):
        for html in (page(week=14), page(season="2025-2026")):
            with self.assertRaisesRegex(ValueError, "gameweek|season"):
                collect(15, html.encode())

    def test_rejects_missing_matches_duplicate_clubs_and_duplicate_fixtures(self):
        for html in (page(number=8), page().replace("kulupID=18", "kulupID=17"),
                     page().replace("macId=108", "macId=107")):
            with self.assertRaisesRegex(ValueError, "unique matches"):
                collect(15, html.encode())

    def test_rejects_half_scores(self):
        with self.assertRaisesRegex(ValueError, "score"):
            collect(15, page().replace('id="a_Label6">0<', 'id="a_Label6"><').encode())

    def test_placeholder_time_stays_unknown(self):
        value = collect(15, page().replace('id="a_lblSaat">20:00<', 'id="a_lblSaat"><').encode())
        self.assertIsNone(value["fixtures"][0]["kickoff_utc"])
