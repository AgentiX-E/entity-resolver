#!/usr/bin/env python3
"""Generate the Chinese glyph-variant linkage corpus (deterministic).

The corpus is the visual-signal exam for `cjk_stroke` and the `stroke`
blocking transform: each true pair is one identity whose name (a person) or
organisation carries an OCR-style glyph error — one character replaced by a
character that looks like it. The look-alike groups are the standard Chinese
glyph-confusion groups (形近字), written out below; the board measures how
well a stroke-based signal recovers them without any label or token.

Layout: 240 left records and 240 right records, 180 true pairs. Each true
pair belongs to one of five classes, assigned round-robin by entity index:

  both   — name and organisation both carry the glyph error
  name   — only the name carries the glyph error
  org    — only the organisation carries the glyph error
  clean  — no glyph error; phone and email only differ in format

The last eight true pairs are opaque: every character of the two-character
name and the two-character organisation is replaced by its look-alike, so
ordinary token blocking shares no key at all; only the `stroke` blocking
transform recovers the pair.

Glyph-class right records carry no phone or email (the scanned side lost
them), so a pair can only be linked through the glyph evidence and the city.

The 60 remaining right records are distractors:
  - 20 share the organisation and city of a left record but are other people;
    half of them also share the surname with a non-look-alike given character
    (a generic string similarity cannot tell a look-alike from any other
    substitution);
  - 20 are glyph twins: the same surname and city and a look-alike given
    name, but a different organisation (visually similar names, different
    people — a name-only match must not override the organisation conflict);
  - 20 are unrelated people in other cities.

Every entity gets a unique name and organisation; cities are assigned so
that two entities with the same glyph group never share a city. Right rows
are permuted deterministically so true partners are not on the diagonal.

Run from the repository root:
  python3 benchmarks/datasets/chinese-glyph-variants/generate.py
The script is deterministic (no RNG) and overwrites the three CSV files.
"""
from __future__ import annotations

import csv
from pathlib import Path

OUT = Path(__file__).resolve().parent

# Standard Chinese glyph-confusion groups (形近字), pairwise disjoint. The
# first character is the left (clean) spelling and the second is the right
# (misread) spelling.
GROUPS = [
    ("侯", "候"),
    ("未", "末"),
    ("己", "已"),
    ("日", "曰"),
    ("土", "士"),
    ("人", "入"),
    ("石", "右"),
    ("大", "太"),
    ("王", "玉"),
    ("戊", "戌"),
    ("吴", "昊"),
    ("免", "兔"),
    ("栗", "粟"),
    ("苟", "荀"),
    ("茶", "荼"),
    ("折", "拆"),
    ("杨", "扬"),
    ("何", "伺"),
    ("林", "材"),
    ("晴", "情"),
    ("拔", "拨"),
    ("乌", "鸟"),
    ("干", "千"),
    ("历", "厉"),
    ("蓝", "篮"),
    ("密", "蜜"),
    ("清", "请"),
    ("资", "咨"),
    ("技", "枝"),
    ("品", "晶"),
    ("业", "亚"),
    ("股", "般"),
    ("建", "健"),
    ("疗", "疔"),
    ("陈", "阵"),
    ("祟", "崇"),
]

# Eight opaque pairs need sixteen disjoint glyph groups whose two characters
# both share a `stroke` blocking token (same stroke sequence, or one is a
# single-stroke deletion) and whose visual similarity is at least 0.8, so an
# opaque true pair reads as strong evidence on stroke similarity alone.
OPAQUE_GROUP_INDICES = [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 13, 14, 15, 20, 21]
OPAQUE_GROUPS = [GROUPS[index] for index in OPAQUE_GROUP_INDICES]

# Given characters deliberately far from the look-alike groups in stroke
# space: the same-surname hard negatives use them so only a genuine visual
# similarity, not any one-character difference, can link a pair.
NON_LOOKALIKE_GIVENS = list("涵宁刚辉雨萍静丽涛峰")

SURNAMES = list(
    "张李王刘陈杨黄赵周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦傅方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤"
)
GIVEN_EXTRA = list(
    "伟芳娜敏静丽强磊军洋勇艳杰娟涛明超秀霞平刚桂英华建国文辉力宁峰燕晶萍鹏飞鑫宇婷雪琳晨阳凯琪博瑞欣悦志家俊乐豪诚"
)
BRAND_TAILS = list("泰丰达华信通盛润源明安成兴利和汇恒德康佳新瑞博")
INDUSTRIES = [
    "科技",
    "贸易",
    "物流",
    "信息",
    "咨询",
    "建筑",
    "医疗",
    "教育",
    "食品",
    "能源",
    "实业",
    "股份",
    "制造",
    "投资",
    "发展",
    "电子",
    "纺织",
    "机械",
    "化工",
    "商贸",
]
CITIES = [
    "北京市",
    "上海市",
    "广州市",
    "深圳市",
    "杭州市",
    "成都市",
    "武汉市",
    "南京市",
    "西安市",
    "苏州市",
    "天津市",
    "重庆市",
    "长沙市",
    "郑州市",
    "青岛市",
    "宁波市",
    "厦门市",
    "大连市",
    "合肥市",
    "济南市",
    "福州市",
    "昆明市",
    "南昌市",
    "贵阳市",
]

LEFT_COUNT = 240
TRUE_COUNT = 180
OPAQUE_START = 172
DISTRACTOR_COUNT = 60


def surname(i: int) -> str:
    return SURNAMES[(i * 7 + 3) % len(SURNAMES)]


def given_extra(i: int) -> str:
    return GIVEN_EXTRA[(i * 11 + 5) % len(GIVEN_EXTRA)]


def brand_tail(i: int) -> str:
    return BRAND_TAILS[i % len(BRAND_TAILS)]


def industry(i: int) -> str:
    return INDUSTRIES[(i // len(BRAND_TAILS)) % len(INDUSTRIES)]


def city(i: int) -> str:
    return CITIES[(i * 11 + 2 + (i // len(GROUPS))) % len(CITIES)]


def phone(i: int) -> str:
    return f"138{i:08d}"


def email(i: int) -> str:
    return f"user{i:03d}@mail{i % 9}.cn"


def classes_for(i: int) -> str:
    if OPAQUE_START <= i < TRUE_COUNT:
        return "opaque"
    return ["both", "name", "org", "clean"][i % 4]


def entity(i: int) -> dict:
    """The clean (left) record and the pair needed to spell its variants."""
    if classes_for(i) == "opaque":
        index = i - OPAQUE_START
        first = OPAQUE_GROUPS[2 * index]
        second = OPAQUE_GROUPS[2 * index + 1]
        return {
            "id": f"cgh-l-{i + 1:03d}",
            "name": f"{first[0]}{second[0]}",
            "organization": f"{second[0]}{first[0]}",
            "phone": phone(i),
            "email": email(i),
            "city": city(i),
            "group": first,
            "second_group": second,
            "surname": surname(i),
            "suffix": "",
            "tail": brand_tail(i),
            "industry": industry(i),
            "city_index": (i * 11 + 2 + (i // len(GROUPS))) % len(CITIES),
        }
    group = GROUPS[i % len(GROUPS)]
    shown = f"{surname(i)}{group[0]}"
    if i % 2 == 1:
        shown += given_extra(i)
    organization = f"{group[0]}{brand_tail(i)}{industry(i)}"
    return {
        "id": f"cgh-l-{i + 1:03d}",
        "name": shown,
        "organization": organization,
        "phone": phone(i),
        "email": email(i),
        "city": city(i),
        "group": group,
        "surname": surname(i),
        "suffix": given_extra(i) if i % 2 == 1 else "",
        "tail": brand_tail(i),
        "industry": industry(i),
        "city_index": (i * 11 + 2 + (i // len(GROUPS))) % len(CITIES),
    }


def make_name(first: str, second: str, fallback: str, used: set[str]) -> str:
    """A name not already used on either side, deterministic."""
    candidate = f"{first}{second}"
    if candidate not in used:
        return candidate
    for offset in range(len(GIVEN_EXTRA)):
        suffix = GIVEN_EXTRA[offset]
        candidate = f"{first}{second}{suffix}"
        if candidate not in used:
            return candidate
    raise ValueError(f"cannot build a unique name for {first}{second}{fallback}")


def main() -> None:
    left_rows: list[dict] = []
    right_rows: list[dict] = []
    mapping_rows: list[dict] = []
    entities = [entity(i) for i in range(LEFT_COUNT)]
    used_names: set[str] = {e["name"] for e in entities}
    used_orgs: set[str] = {e["organization"] for e in entities}

    for i, e in enumerate(entities):
        left_rows.append(
            {
                "id": e["id"],
                "name": e["name"],
                "organization": e["organization"],
                "phone": e["phone"],
                "email": e["email"],
                "city": e["city"],
            }
        )

    for i, e in enumerate(entities[:TRUE_COUNT]):
        kind = classes_for(i)
        look_alike = e["group"][1]
        if kind == "opaque":
            name = f"{e['group'][1]}{e['second_group'][1]}"
            organization = f"{e['second_group'][1]}{e['group'][1]}"
            phone_out = ""
            email_out = ""
        else:
            name = (
                f"{e['surname']}{look_alike}{e['suffix']}"
                if kind in ("both", "name")
                else e["name"]
            )
            organization = (
                f"{look_alike}{e['tail']}{e['industry']}"
                if kind in ("both", "org")
                else e["organization"]
            )
            phone_out = e["phone"] if kind == "clean" else ""
            email_out = e["email"].upper() if kind == "clean" else ""
            if kind == "clean":
                # Same digits with country code and separators.
                phone_out = f"+86-{phone_out[:3]}-{phone_out[3:7]}-{phone_out[7:]}"
        right_rows.append(
            {
                "id": f"cgh-r-{i + 1:03d}",
                "name": name,
                "organization": organization,
                "phone": phone_out,
                "email": email_out,
                "city": e["city"],
            }
        )
        mapping_rows.append({"idLeft": e["id"], "idRight": f"cgh-r-{i + 1:03d}"})

    # Distractors start after the true-pair rows.
    for k in range(DISTRACTOR_COUNT):
        i = TRUE_COUNT + k
        source = entities[k % 60]
        if k < 20:
            # Same organisation and city, a different person. The first half
            # keeps the surname and changes only the given character to a
            # non-look-alike: a generic character similarity scores this pair
            # the same as a glyph pair, stroke similarity does not.
            if k < 10:
                name = make_name(
                    source["surname"],
                    NON_LOOKALIKE_GIVENS[(i * 7 + 1) % len(NON_LOOKALIKE_GIVENS)],
                    "",
                    used_names,
                )
            else:
                first = SURNAMES[(i * 13 + 17) % len(SURNAMES)]
                second = GIVEN_EXTRA[(i * 7 + 1) % len(GIVEN_EXTRA)]
                name = make_name(first, second, "", used_names)
            org = source["organization"]
            city_value = source["city"]
        elif k < 40:
            # Glyph twin: same surname, city and a look-alike given name, but a
            # different organisation (the name-only trap).
            look_alike = source["group"][1]
            sibling_group = GROUPS[(i + 17) % len(GROUPS)]
            name = make_name(source["surname"], look_alike, "", used_names)
            org = (
                f"{sibling_group[0]}"
                f"{BRAND_TAILS[(i + 7) % len(BRAND_TAILS)]}"
                f"{INDUSTRIES[(i + 5) % len(INDUSTRIES)]}"
            )
            if org == source["organization"]:
                org = f"{org}{'公司'}"
            city_value = source["city"]
        else:
            # Unrelated person in another city.
            first = SURNAMES[(i * 13 + 29) % len(SURNAMES)]
            second = GIVEN_EXTRA[(i * 7 + 19) % len(GIVEN_EXTRA)]
            name = make_name(first, second, "", used_names)
            sibling_group = GROUPS[(i + 19) % len(GROUPS)]
            org = (
                f"{sibling_group[0]}"
                f"{BRAND_TAILS[(i + 11) % len(BRAND_TAILS)]}"
                f"{INDUSTRIES[(i + 13) % len(INDUSTRIES)]}"
            )
            if org == source["organization"]:
                org = f"{org}{'公司'}"
            city_value = CITIES[(source["city_index"] + 5 + (i % 7)) % len(CITIES)]
        used_names.add(name)
        used_orgs.add(org)
        right_rows.append(
            {
                "id": f"cgh-r-{i + 1:03d}",
                "name": name,
                "organization": org,
                "phone": "",
                "email": "",
                "city": city_value,
            }
        )

    # Permute the right side deterministically so the true partner is not on
    # the diagonal and the four classes are spread across the row order.
    permuted = [right_rows[(j * 7 + 13) % len(right_rows)] for j in range(len(right_rows))]
    right_rows = permuted

    def write(name: str, rows: list[dict]) -> None:
        with (OUT / name).open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(
                f, fieldnames=list(rows[0].keys()), lineterminator="\n"
            )
            writer.writeheader()
            writer.writerows(rows)

    assert len(left_rows) == LEFT_COUNT
    assert len(right_rows) == LEFT_COUNT
    assert len(mapping_rows) == TRUE_COUNT
    assert len({r["id"] for r in left_rows}) == LEFT_COUNT
    assert len({r["id"] for r in right_rows}) == LEFT_COUNT
    assert len({m["idLeft"] for m in mapping_rows}) == TRUE_COUNT
    assert len({m["idRight"] for m in mapping_rows}) == TRUE_COUNT
    assert len(used_orgs) >= LEFT_COUNT
    assert len({row["name"] for row in left_rows}) == LEFT_COUNT

    write("left.csv", left_rows)
    write("right.csv", right_rows)
    write("perfect_mapping.csv", mapping_rows)
    print(f"left {len(left_rows)} right {len(right_rows)} pairs {len(mapping_rows)}")


if __name__ == "__main__":
    main()
