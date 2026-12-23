"""Does every link in the built site to something of its own lead somewhere, to the heading it names too?  python3 -I site/links.py _site"""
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


pages = {f: Page(f) for f in root.rglob("*.html") if f.parent.name != "apps"}  # the apps are programs, and not documents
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
print("\n".join(bad) or f"All {seen} links between {len(pages)} pages lead somewhere")
sys.exit(bool(bad) or seen == 0)
