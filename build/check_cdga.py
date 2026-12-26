#!/usr/bin/env python3
"""CDGA 检查脚本（任何 AI 交付前都要跑，全部"过"才能交）

从 6.0  postG/ 目录运行：
  python3 "0. 学习系统/0.2 Agent设计/CDGA/check_cdga.py" md    <讲解稿或帽子卡.md>
  python3 "0. 学习系统/0.2 Agent设计/CDGA/check_cdga.py" bank  <questions.json>
  python3 "0. 学习系统/0.2 Agent设计/CDGA/check_cdga.py" cover <章号>

规则来源（12-20 起按 v2）：讲解稿规范.md、帽子卡规范.md、题库与刷题器规范.md（同目录）。
"""
import json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]            # 6.0  postG/
CDGA = ROOT / "5. CDGA 数据治理工程师"
HATS = {"定义", "目标", "原则", "业务驱动因素", "基本概念", "输入", "活动", "交付成果",
        "角色", "工具", "方法", "实施指南", "度量指标", "其他"}
STATUS = {"未核", "已核", "有疑", "删除"}
FW = str.maketrans({"(": "（", ")": "）", ",": "，", ":": "：", ";": "；", "?": "？", "!": "！"})
results = []


def report(ok, item, detail=""):
    results.append((ok, item, detail))


def norm(s):
    s = re.sub(r"【PDF页[^】]*】", "", s)
    s = s.translate(FW)
    s = re.sub(r"[\s\"'“”‘’「」*#>`|]", "", s)
    return s


def yuanwen(ch):
    fs = sorted((CDGA / "01 原文").glob(f"第{int(ch):02d}章*.md"))
    return norm(fs[0].read_text(encoding="utf-8")) if fs else None


def in_source(text, src, minlen=2):
    """逐字核对：按"……"分段，每段都要按顺序出现在原文里。"""
    pos = 0
    for seg in re.split(r"……|\.\.\.", text):
        seg = re.sub(r"^[（(]?\d+[）).、]", "", norm(seg))
        if len(seg) < minlen:
            continue
        i = src.find(seg, pos)
        if i < 0:
            return False
        pos = i + len(seg)
    return True


def frontmatter(t):
    m = re.match(r"---\n(.*?)\n---", t, re.S)
    fm = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                fm[k.strip()] = v.strip()
    return fm


def kps(text):
    return re.findall(r"^###\s+(\d{2}-\d{2})\s", text, re.M)


def chapter_of(path, fm):
    if fm.get("章", "").isdigit():
        return int(fm["章"])
    m = re.search(r"第(\d+)章", path.name)
    return int(m.group(1)) if m else None


def strip_code(t):
    return re.sub(r"```.*?```", "", t, flags=re.S)


def check_md(path):
    t = path.read_text(encoding="utf-8")
    fm = frontmatter(t)
    ch = chapter_of(path, fm)
    is_card = "帽子卡" in path.name
    report(ch is not None, "能识别章号", f"第 {ch} 章" if ch else "frontmatter 写 章: N，或文件名含 第NN章")
    src = yuanwen(ch) if ch else None
    report(src is not None, "原文文件存在", f"01 原文/第{ch:02d}章*.md" if ch else "")
    body = strip_code(t)

    # 原文逐字核对
    bad, n = [], 0
    if is_card:
        lines = body.splitlines()
        col = None
        for ln in lines:
            if ln.startswith("|") and "原文" in ln and col is None:
                col = [c.strip() for c in ln.strip("|").split("|")].index(
                    next(c.strip() for c in ln.strip("|").split("|") if "原文" in c))
                continue
            if col is not None and ln.startswith("|") and not re.match(r"^\|[\s\-|:]+\|$", ln):
                cells = [c.strip() for c in ln.strip("|").split("|")]
                if len(cells) > col and cells[col]:
                    for item in re.split(r"[；;]", cells[col]):
                        if item.strip():
                            n += 1
                            if src and not in_source(item, src):
                                bad.append(item.strip()[:30])
            elif not ln.startswith("|"):
                col = None
    else:
        for m in re.finditer(r"^>\s*原文[：:](.*(?:\n>.*)*)", body, re.M):
            block = re.sub(r"^>\s?", "", m.group(1), flags=re.M)
            n += 1
            if not re.search(r"书页\s*\S+\s*[｜|]\s*PDF\s*页\s*\d+", block):
                bad.append("缺页码：" + block.strip()[:24])
            block = re.sub(r"[（(]书页[^）)]*[）)]\s*$", "", block.strip())
            if src and not in_source(block, src):
                bad.append(block.strip()[:30])
    report(n > 0, "有原文引用", f"{n} 处")
    report(not bad, "原文逐字出自 01 原文", "；".join(bad[:8]) + (f" 等 {len(bad)} 处" if len(bad) > 8 else ""))

    # 缩写带英文全称（第一次出现时）
    miss = []
    body_ab = re.sub(r"[（(]书页[^）)]*[）)]|【PDF页[^】]*】|!\[\[[^\]]*\]\]", "", body)
    for ab in dict.fromkeys(re.findall(r"(?<![A-Za-z])([A-Z][A-Za-z0-9]*[A-Z][A-Za-z0-9]*)(?![A-Za-z])", body_ab)):
        if len(ab) > 8 or ab in ("PDF", "AI"):
            continue
        i = body_ab.find(ab)
        after = body_ab[i + len(ab): i + len(ab) + 60]
        if not re.match(r"\s*[（(][^）)]*[A-Za-z]{3,}", after):
            miss.append(ab)
    report(not miss, "缩写第一次出现带英文全称", "、".join(miss[:12]))

    limit = {10: 12000, 8: 8000, 6: 8000}.get(int(fm.get("题量", "0") or 0), 4000)
    if is_card:
        limit = 2000 if fm.get("题量") == "10" else 1000
    size = len(re.findall(r"[\u4e00-\u9fff]", t)) + len(re.findall(r"[A-Za-z]+", t))
    results.append(("提示" if (is_card and size > limit) else True, "篇幅", f"{size} 字" + (f" / 上限 {limit}" if is_card else "（讲解稿不设上限，见规范第三节）")))

    if is_card:
        ids = re.findall(r"^\|\s*🚩?\s*(\d{2}-\d{2})\s*\|", t, re.M)
        report(bool(ids), "表格第一列是知识点编号", f"{len(ids)} 行")
        bad_hat = [h for h in re.findall(r"^##\s+(\S+)", t, re.M) if h not in HATS]
        report(not bad_hat, "二级标题只用帽子词表", "、".join(bad_hat))
        lec = sorted((CDGA / "03 讲解稿").glob(f"第{ch:02d}章*.md")) if ch else []
        if lec:
            lk = set(kps(lec[0].read_text(encoding="utf-8")))
            orphan = sorted(set(ids) - lk)
            report(not orphan, "帽子卡编号在讲解稿里都有", "、".join(orphan))
    else:
        ids = kps(t)
        dup = sorted({k for k in ids if ids.count(k) > 1})
        wrong = [k for k in ids if ch and int(k[:2]) != ch]
        report(bool(ids) and not dup and not wrong, "知识点标题 ### NN-NN",
               f"{len(ids)} 个" + (f"；重复 {dup}" if dup else "") + (f"；章号不对 {wrong}" if wrong else ""))
        need = ["一句话", "这章的主线", "易混对照", "本章缩写", "我的追问"]
        lack = [s for s in need if not re.search(rf"^##\s+{s}", t, re.M)]
        report(not lack, "必备小节", "缺：" + "、".join(lack) if lack else "")
        dw = len(re.findall(r"不能|不等于|不代表|还要|并非|一定", strip_code(t)))
        k = max(size, 1) / 1000
        results.append(("提示" if dw / k > 4 else True, "防御词密度", f"{dw / k:.1f} 个/千字（建议 ≤ 4）"))


def check_bank(path):
    qs = json.loads(path.read_text(encoding="utf-8"))
    report(isinstance(qs, list), "顶层是数组")
    ids = [q.get("id") for q in qs]
    dup = sorted({i for i in ids if ids.count(i) > 1})
    report(not dup, "id 不重复", "、".join(map(str, dup[:10])))
    srcs, lecs, bad, stat = {}, {}, [], {}
    for q in qs:
        qid, ch, st = q.get("id"), q.get("ch"), q.get("status")
        stat.setdefault(ch, {}).setdefault(st, 0)
        stat[ch][st] += 1
        e = []
        if st not in STATUS:
            e.append(f"status={st}")
        if set((q.get("options") or {}).keys()) != set("ABCD"):
            e.append("选项不是 ABCD")
        if q.get("answer") not in "ABCD" or not q.get("answer"):
            e.append("answer")
        if st == "已核":
            if ch not in lecs:
                f = sorted((CDGA / "03 讲解稿").glob(f"第{int(ch):02d}章*.md"))
                lecs[ch] = set(kps(f[0].read_text(encoding="utf-8"))) if f else None
            if lecs[ch] is not None and not re.fullmatch(rf"{int(ch or 0):02d}-\d{{2}}", str(q.get("kp", ""))):
                e.append(f"kp={q.get('kp')}")
            if q.get("hat") not in HATS:
                e.append(f"hat={q.get('hat')}")
            if any(not (q.get("why") or {}).get(k) for k in "ABCD"):
                e.append("why 四项没写全")
            if not isinstance((q.get("page") or {}).get("pdf"), int):
                e.append("page.pdf")
            if ch not in srcs:
                srcs[ch] = yuanwen(ch)
            if not q.get("quote"):
                e.append("quote 空")
            elif srcs[ch] is None:
                if (CDGA / "01 原文").is_dir():  # 只有仓库、没有教材时跳过原文核对
                    e.append("没有原文文件")
            elif not in_source(q["quote"], srcs[ch]):
                e.append("quote 原文里搜不到")
            if ch not in lecs:
                f = sorted((CDGA / "03 讲解稿").glob(f"第{int(ch):02d}章*.md"))
                lecs[ch] = set(kps(f[0].read_text(encoding="utf-8"))) if f else None
            if lecs[ch] is not None and q.get("kp") not in lecs[ch]:
                e.append("kp 在讲解稿里不存在")
        if st in ("有疑", "删除") and not q.get("note"):
            e.append("有疑/删除要写 note")
        if e:
            bad.append(f"{qid}（{'，'.join(e)}）")
    report(not bad, "每道题字段合规", "；".join(bad[:15]) + (f" 等 {len(bad)} 道" if len(bad) > 15 else ""))
    for ch in sorted(stat, key=lambda x: (x is None, x)):
        results.append(("提示", f"第 {ch} 章", "，".join(f"{k} {v}" for k, v in stat[ch].items())))


def check_cover(ch):
    lec = sorted((CDGA / "03 讲解稿").glob(f"第{ch:02d}章*.md"))
    report(bool(lec), "讲解稿存在")
    if not lec:
        return
    lk = kps(lec[0].read_text(encoding="utf-8"))
    qf = CDGA / "05 刷题器" / "data" / "questions.json"
    qs = [q for q in json.loads(qf.read_text(encoding="utf-8")) if q.get("ch") == ch] if qf.exists() else []
    live = [q for q in qs if q.get("status") == "已核"]
    orphan = sorted({q["id"] for q in live if q.get("kp") not in lk})
    report(not orphan, "已核题都挂得上讲解稿知识点", "、".join(orphan[:15]))
    cnt = {k: sum(q.get("kp") == k for q in live) for k in lk}
    empty = [k for k, v in cnt.items() if v == 0]
    results.append(("提示" if empty else True, "没有题的知识点", "、".join(empty)))
    results.append(("提示", "本章题目状态", "，".join(f"{s} {sum(q.get('status') == s for q in qs)}" for s in STATUS)))


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in ("md", "bank", "cover"):
        print(__doc__)
        sys.exit(2)
    cmd, arg = sys.argv[1], sys.argv[2]
    if cmd == "cover":
        check_cover(int(arg))
    else:
        p = Path(arg)
        if not p.is_absolute():
            p = (Path.cwd() / p)
        (check_md if cmd == "md" else check_bank)(p)
    fail = 0
    for ok, item, detail in results:
        tag = "提示" if ok == "提示" else ("过" if ok else "不过")
        fail += tag == "不过"
        print(f"[{tag}] {item}" + (f" · {detail}" if detail else ""))
    print("\n结果：" + ("全部过" if not fail else f"{fail} 项不过，改到过再交"))
    sys.exit(1 if fail else 0)


if __name__ == "__main__":
    main()
