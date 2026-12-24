"""What day it is, and counting in days. A day is a text, 2026-12-23. What is no day, such as the empty one, gives None."""
import datetime, re, zoneinfo

def day(text):
    if not text or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", text): return None
    try: return datetime.date.fromisoformat(text)
    except ValueError: return None
def days_after(text, many):
    d = day(text)
    try: return d and (d + datetime.timedelta(days=many)).isoformat()
    except OverflowError: return None
def months_after(text, many):
    """A month after 31 January is the last day of February, as there is no 31st."""
    d = day(text)
    if d is None: return None
    year, month = divmod(d.year * 12 + d.month - 1 + many, 12)
    if not 1 <= year <= 9999: return None
    for last in range(d.day, 0, -1):
        try: return datetime.date(year, month + 1, last).isoformat()
        except ValueError: pass
def first_of(unit, text):
    """A week starts on Monday."""
    d = day(text)
    if d is None: return None
    if unit == "week": return days_after(text, -d.weekday())
    return d.replace(day=1).isoformat() if unit == "month" else d.replace(month=1, day=1).isoformat()
def days_between(a, b):
    a, b = day(a), day(b)
    return None if a is None or b is None else (b - a).days

def keep_up(app, place):
    """To be called before a change, and when midnight passes in that place. Days go by one at a time, as each can set something off."""
    to = datetime.datetime.now(zoneinfo.ZoneInfo(place)).date().isoformat()
    while (at := app.now.find("today", 1)["day"]) < to:
        next = days_after(at, 1) or to # there was none yet
        app.change(lambda now: now.set("today", 1, day=next))
