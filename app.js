import "./style.css";
import poem from "./sonnet.json";
import { $, writer, user, inspect, query, notice, short } from "./wallet";
let number = 18,
  lines = poem[0].lines.map((x) => x.trim()),
  key = "",
  turns = [],
  row = -1,
  picks = [];
const url = (n) => "https://poetrydb.org/title/Sonnet%20" + n;
function render() {
  const t = turns.length;
  $("source").hidden = !!key;
  $("original").href = url(number);
  $("share").hidden = !key;
  $("share").textContent = t === 4 ? "Copy edition link" : "Copy invitation";
  $("hint").textContent =
    t === 4
      ? "Original text · Sonnet " + number
      : "Select 2–4 words from one line. Grey lines are reserved or past.";
  $("rows").replaceChildren();
  lines.forEach((line, i) => {
    const p = document.createElement("div");
    p.dataset.n = String(i + 1).padStart(2, "0");
    const off = t === 4 || i <= (turns.at(-1)?.row ?? -1) || i > 10 + t;
    if (off) p.className = "off";
    line.split(/\s+/).forEach((word, j) => {
      const b = document.createElement("button");
      b.textContent = word;
      b.disabled = off;
      b.setAttribute("aria-pressed", row === i && picks.includes(j));
      b.onclick = () => {
        if (row !== i) {
          row = i;
          picks = [];
        }
        if (picks.includes(j)) picks = picks.filter((x) => x !== j);
        else if (picks.length < 4) picks.push(j);
        picks.sort((a, b) => a - b);
        render();
      };
      p.append(b);
    });
    $("rows").append(p);
  });
  $("print").replaceChildren();
  for (let i = 0; i < 4; i++) {
    const p = document.createElement("p"),
      s = document.createElement("small");
    p.textContent =
      turns[i]?.fragment ||
      (i === t && picks.length
        ? picks.map((j) => lines[row].split(/\s+/)[j]).join(" ")
        : "· · ·");
    s.textContent = turns[i]
      ? short(turns[i].by) + " / L" + (turns[i].row + 1)
      : i === t
        ? "YOUR CUT"
        : "";
    p.append(s);
    $("print").append(p);
  }
  $("send").hidden = t === 4;
  $("send").disabled =
    (!key && Number($("num").value) !== number) ||
    picks.length < 2 ||
    picks.length >= lines[row]?.split(/\s+/).length;
  $("send").textContent = t ? "Sign fold " + (t + 1) : "Sign first line";
  $("next").textContent = [
    "Start with any available line",
    "A second wallet can join now",
    "Back to the first writer",
    "Second writer binds the edition",
    "Bound forever · both writers credited",
  ][t];
  if (t && t < 4 && user.toLowerCase() === turns.at(-1).by)
    $("next").textContent = "Pass the page · switch wallets to continue";
}
async function open(id) {
  const data = await inspect(id);
  key = id;
  number = data.number;
  lines = data.lines;
  turns = data.turns;
  row = -1;
  picks = [];
  history.replaceState(null, "", "?sheet=" + key);
  $("edition").textContent =
    "#" + key + " / SONNET " + number + " / " + data.status;
  render();
}
$("num").oninput = () => {
  $("send").disabled = true;
  notice("Load the new poem before signing.");
};
const send = writer(({ result }) => open(JSON.parse(result)));
$("send").onclick = () =>
  send(
    key ? "fold" : "begin",
    key ? [key, turns.length, row, picks] : [number, row, picks],
  );
$("share").onclick = () =>
  navigator.clipboard
    .writeText(location.href)
    .then(() => notice("Link copied"))
    .catch(() => notice(location.href));
$("load").onclick = async () => {
  try {
    const n = Number($("num").value);
    if (!Number.isInteger(n) || n < 1 || n > 154) throw Error();
    const data = await (await fetch(url(n))).json();
    const v = data.find(
      (x) =>
        x.author === "William Shakespeare" &&
        x.title.startsWith("Sonnet " + n + ":"),
    );
    const next = v.lines.map((x) => x.trim()).filter(Boolean);
    if (next.length !== 14 || key) throw Error();
    lines = next;
    number = n;
    row = -1;
    picks = [];
    render();
    notice("Preview · Sonnet " + n);
  } catch {
    $("num").value = number;
    notice("Unavailable · still showing Sonnet " + number);
  }
};
$("recent").onclick = async () => {
  try {
    const id = await query("latest");
    if (id === "0") return notice("No sheets yet");
    await open(id);
  } catch (e) {
    notice(e.message);
  }
};
window.addEventListener("signer", render);
render();
const id = new URLSearchParams(location.search).get("sheet");
if (id && /^\d+$/.test(id))
  open(id).catch(() =>
    notice("Cannot read this sheet. Retry or start a new page."),
  );
