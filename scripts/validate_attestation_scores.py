"""Check that the public makeup table contains concrete scores."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys


class MakeupTable(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_section = False
        self.in_table = False
        self.in_row = False
        self.in_cell = False
        self.rows = []
        self.row = []
        self.cell = []

    def handle_starttag(self, tag, attrs):
        if tag == "section" and dict(attrs).get("id") == "makeup-assignments":
            self.in_section = True
        if not self.in_section:
            return
        if tag == "table":
            self.in_table = True
        elif self.in_table and tag == "tr":
            self.in_row = True
            self.row = []
        elif self.in_row and tag in ("td", "th"):
            self.in_cell = True
            self.cell = []

    def handle_data(self, data):
        if self.in_cell:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if self.in_cell and tag in ("td", "th"):
            self.row.append(" ".join(" ".join(self.cell).split()))
            self.in_cell = False
        elif self.in_row and tag == "tr":
            self.rows.append(self.row)
            self.in_row = False
        elif tag == "table":
            self.in_table = False
        elif tag == "section" and self.in_section:
            self.in_section = False


def validate(html):
    parser = MakeupTable()
    parser.feed(html)
    if len(parser.rows) < 2:
        return ["Таблица добора отсутствует или пуста"]
    errors = []
    for row in parser.rows[1:]:
        if len(row) != 3:
            errors.append("Ожидалось три столбца в строке добора")
            continue
        task, score, _ = row
        if not re.search(r"\d+(?:[,.]\d+)?\s*балл", score, re.I):
            errors.append(f"{task} — не указаны конкретные баллы")
        if re.search(r"устанавлива|назнача|определя|согласовыва", score, re.I):
            errors.append(f"{task} — вместо баллов указана заглушка")
    return errors


if __name__ == "__main__":
    page = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[1] / "Аттестация.html"
    errors = validate(page.read_text(encoding="utf-8"))
    if errors:
        print("\n".join(errors), file=sys.stderr)
        sys.exit(1)
    print("Баллы в таблице добора указаны")
