# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
import json


def require(ok, message):
    if not ok:
        raise ValueError(message)


def pack(data):
    return json.dumps(data, sort_keys=True, separators=(",", ":"))


def agreed(number):
    def observe():
        return source(number)

    def validator(candidate):
        if not isinstance(candidate, gl.vm.Return):
            return False
        try:
            return candidate.calldata == observe()
        except Exception:
            return False

    return json.loads(gl.vm.run_nondet_unsafe(observe, validator))


def fetch(url):
    response = gl.nondet.web.get(url)
    require(response.status == 200 and len(response.body) < 100000, "SOURCE_UNAVAILABLE")
    return json.loads(response.body, parse_float=str)


def actor():
    return str(gl.message.sender_address).lower()


def source(number):
    rows = fetch("https://poetrydb.org/title/Sonnet%20" + str(number))
    matches = [r for r in rows if r["author"] == "William Shakespeare"
               and r["title"].startswith("Sonnet " + str(number) + ":")]
    require(len(matches) == 1, "AMBIGUOUS_EDITION")
    lines = [" ".join(line.split()) for line in matches[0]["lines"] if line.strip()]
    require(len(lines) == 14 and all(3 <= len(s.split()) <= 30 for s in lines), "BAD_EDITION")
    return pack(lines)


def cut(line, positions):
    words = line.split()
    require(2 <= len(positions) <= 4 and len(positions) < len(words), "KEEP_TWO_TO_FOUR")
    last = -1
    chosen = []
    for n in positions:
        require(last < n < len(words), "ORDER_OR_RANGE")
        chosen.append(words[n])
        last = n
    return " ".join(chosen)


class VerseFold(gl.Contract):
    sheets: TreeMap[str, str]
    count: u256

    def __init__(self):
        self.count = u256(0)

    @gl.public.write
    def begin(self, number: int, row: int, positions: list[int]) -> str:
        require(1 <= number <= 154 and 0 <= row <= 10, "BAD_START")
        lines = agreed(number)
        fragment = cut(lines[row], positions)
        self.count = u256(int(self.count) + 1)
        key = str(int(self.count))
        first = dict(row=row, positions=positions, fragment=fragment, by=actor())
        self.sheets[key] = pack(dict(number=number, lines=lines, turns=[first], status="OPEN"))
        return key

    @gl.public.write
    def fold(self, key: str, turn: int, row: int, positions: list[int]) -> str:
        sheet = json.loads(self.inspect(key))
        turns = sheet["turns"]
        require(sheet["status"] != "BOUND", "EDITION_CLOSED")
        require(turn == len(turns), "STALE_TURN")
        require(actor() != turns[-1]["by"], "PASS_THE_PAGE")
        if turn >= 2:
            require(actor() == turns[turn - 2]["by"], "RESERVED_SEAT")
        require(turns[-1]["row"] < row <= 10 + turn, "LEAVE_ROOM")
        fragment = cut(sheet["lines"][row], positions)
        number = sheet["number"]
        require(agreed(number) == sheet["lines"], "EDITION_CHANGED")
        turns.append(dict(row=row, positions=positions, fragment=fragment, by=actor()))
        sheet["status"] = "BOUND" if len(turns) == 4 else "PAIRED"
        self.sheets[key] = pack(sheet)
        return key

    @gl.public.view
    def inspect(self, key: str) -> str:
        require(bool(self.sheets.get(key, "")), "UNKNOWN_SHEET")
        return self.sheets[key]

    @gl.public.view
    def latest(self) -> str:
        return str(int(self.count))
