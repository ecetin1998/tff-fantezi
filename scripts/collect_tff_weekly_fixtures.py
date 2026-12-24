#!/usr/bin/env python3
"""Collect TFF fixture evidence only. Never marks scores final or writes to Supabase."""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from bs4 import BeautifulSoup

ORIGIN = "https://www.tff.org"
SEASON = "2026-2027"
ISTANBUL = ZoneInfo("Europe/Istanbul")
MAX_BYTES = 2_000_000


def single(parent, selector):
    nodes = parent.select(selector)
    if len(nodes) != 1:
        raise ValueError(f"Expected one TFF element for {selector}, found {len(nodes)}")
    return nodes[0]


def linked_id(cell, parameter, page):
    href = urlsplit(single(cell, "a[href]")["href"])
    query = parse_qs(href.query.lower())
    ids = query.get(parameter, [])
    if (href.scheme or href.netloc or href.path.lstrip("/").lower() != "default.aspx"
        or query.get("pageid") != [str(page)] or len(ids) != 1
        or re.fullmatch(r"[1-9][0-9]*", ids[0]) is None):
        raise ValueError("Unrecognized TFF fixture or club link")
    return int(ids[0])


def parse(content, week):
    soup = BeautifulSoup(content, "html.parser")
    title = f"Trendyol Süper Lig {SEASON} Sezonu Fikstürü"
    if title not in [n.get_text(" ", strip=True) for n in soup.select(".moduleTitle")]:
        raise ValueError("Unexpected league or season")
    selected = single(soup, ".haftaninMaclariModul a[id$='_hs_Tab2']")
    if selected.get_text(strip=True) != f"{week}.Hafta":
        raise ValueError("Unexpected TFF gameweek")
    output = []
    for row in soup.select("table[id$='_dtlHaftaninMaclari'] tr.haftaninMaclariTr"):
        date = single(row, "span[id$='_lblTarih']").get_text(strip=True)
        time = single(row, "span[id$='_lblSaat']").get_text(strip=True)
        if date and not re.fullmatch(r"\d{2}\.\d{2}\.\d{4}", date):
            raise ValueError("Unexpected fixture date")
        if time and not re.fullmatch(r"\d{2}:\d{2}", time):
            raise ValueError("Unexpected fixture time")
        if time and not date:
            raise ValueError("Fixture time without date")
        if date:
            datetime.strptime(date, "%d.%m.%Y")
        kickoff = (datetime.strptime(f"{date} {time}", "%d.%m.%Y %H:%M")
                   .replace(tzinfo=ISTANBUL).astimezone(timezone.utc).isoformat()
                   if date and time else None)
        home, away, score = (single(row, f".haftaninMaclari{x}")
                             for x in ("Ev", "Deplasman", "Skor"))
        fixture_id = linked_id(score, "macid", 29)
        values = [single(score, f"span[id$='_Label{i}']").get_text(strip=True) for i in (5, 6)]
        if values == ["", ""]:
            goals = [None, None]
        elif all(re.fullmatch(r"[0-9]{1,2}", value) for value in values):
            goals = [int(value) for value in values]
        else:
            raise ValueError("Incomplete or unrecognized score")
        output.append({
            "tff_match_id": fixture_id,
            "home_tff_club_id": linked_id(home, "kulupid", 28),
            "away_tff_club_id": linked_id(away, "kulupid", 28),
            "home_name": single(home, "a").get_text(" ", strip=True),
            "away_name": single(away, "a").get_text(" ", strip=True),
            "kickoff_utc": kickoff, "reported_home_goals": goals[0], "reported_away_goals": goals[1],
            "source_url": f"{ORIGIN}/Default.aspx?pageId=29&macId={fixture_id}",
        })
    clubs = [row[key] for row in output for key in ("home_tff_club_id", "away_tff_club_id")]
    if (len(output) != 9 or len({r["tff_match_id"] for r in output}) != 9
        or len(set(clubs)) != 18 or any(not r["home_name"] or not r["away_name"] for r in output)):
        raise ValueError("Expected 9 unique matches and 18 unique clubs")
    return output


def collect(week, html=None):
    if not 1 <= week <= 34:
        raise ValueError("Invalid Süper Lig gameweek")
    url = f"{ORIGIN}/Default.aspx?hafta={week}&pageId=198"
    if html is None:
        with urlopen(Request(url, headers={"Accept": "text/html"}), timeout=20) as response:
            if urlsplit(response.geturl()).netloc != "www.tff.org":
                raise ValueError("Untrusted source redirect")
            html = response.read(MAX_BYTES + 1)
    if len(html) > MAX_BYTES:
        raise ValueError("Oversized TFF response")
    # The Turkish TFF pages currently use Windows-1254, even when other
    # encodings are inferred from ASCII portions of the response.
    try:
        content = html.decode("utf-8-sig")
    except UnicodeDecodeError:
        content = html.decode("cp1254")
    return {"season": SEASON, "gameweek": week, "source": url, "read_only": True,
            "score_finality": "unverified", "fixtures": parse(content, week)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("week", type=int, choices=range(1, 35))
    parser.add_argument("--html", type=Path, help="Use a saved response for replay")
    args = parser.parse_args()
    print(json.dumps(collect(args.week, args.html.read_bytes() if args.html else None),
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
