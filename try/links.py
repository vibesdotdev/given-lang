"""Does every link on the site to something of its own lead somewhere, to the heading it names too, and is all code coloured?  python3 -I try/links.py site"""
import pathlib, re, sys
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit

root = pathlib.Path(sys.argv[1])


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.links, self.ids = [], set()
        self.feed(file.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name == "id":
                self.ids.add(value)
            if name in ("href", "src") and value and not (tag == "link" and "preconnect" in str(attrs)):
                self.links.append(value)


pages = {f: Page(f) for f in root.rglob("*.html")}
bad, seen = [], 0
for file, page in pages.items():
    here = "/" + file.relative_to(root).as_posix()
    for link in page.links:
        to = urlsplit(urljoin("https://given.vibes.dev" + here, link))
        if to.netloc != "given.vibes.dev":
            continue
        seen += 1
        at = root / unquote(to.path).lstrip("/")
        at = at / "index.html" if at.is_dir() else at
        if not at.is_file():
            bad.append(f"{here} links to {link}, which isn't there")
        elif at.suffix == ".md":
            bad.append(f"{here} links to {link}, which is not a page but the text it is made from")
        elif to.fragment and at in pages and unquote(to.fragment) not in pages[at].ids:
            bad.append(f"{here} links to {link}, and there is no such heading")
for file in pages:
    for name, inside in re.findall(r'<div class="bar"><b>([^<]*)</b>(?:<span>[^<]*</span>)?</div><pre><code>(.*?)</code></pre>', file.read_text(encoding="utf-8"), re.S):
        if "<span" not in inside:
            bad.append(f"{name} on {file.relative_to(root)} has no colours: try/paint.mjs gives it some")
    for inside in re.findall(r'<pre[^>]*data-code=[^>]*><code>(.*?)</code>', file.read_text(encoding="utf-8"), re.S):
        if '<span class="line' not in inside:
            bad.append(f"{inside[:40]!r} on {file.relative_to(root)} has no colours: try/paint.mjs gives it some")
print("\n".join(bad) or f"All {seen} links between {len(pages)} pages lead somewhere")
sys.exit(bool(bad) or seen == 0)
