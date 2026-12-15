#!/usr/bin/env python3
"""Generate the Chinese per-field-ambiguity linkage corpus (deterministic).

The board isolates how much each comparison field contributes to a linkage
decision. It contains 100 true pairs in 20 groups of five entities. Inside one
group all entities share four fields and differ only in the fifth; the shared
dimension cycles through name, organization, email, phone and city (four groups
per dimension).

For every group of five entities:
  - the five left-to-right same-entity pairs are the labelled true pairs;
  - the 20 cross pairs differ in exactly one field.

Dropping a comparison from the pipeline therefore leaves the 20 cross pairs
indistinguishable from the true pairs in that group, while a complete scorer
separates them by the one contradictory field. This is the per-field ablation
ruler the earlier generated boards lacked once organisation evidence alone
saturated them.

Run from the repository root:  python3 benchmarks/datasets/chinese-field-ambiguity/generate.py
The script is deterministic (no RNG) and overwrites the three CSV files.
"""
from __future__ import annotations

import csv
from pathlib import Path

OUT = Path(__file__).resolve().parent

SURNAMES = list("张李王刘陈杨黄赵周吴徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤")
GIVENS = [
    "伟", "芳", "娜", "敏", "静", "丽", "强", "磊", "军", "洋",
    "勇", "艳", "杰", "娟", "涛", "明", "超", "秀", "霞", "平",
    "刚", "桂", "英", "华", "建", "国", "文", "辉", "力", "宁",
    "峰", "燕", "晶", "萍", "鹏", "飞", "鑫", "宇", "婷", "雪",
    "琳", "晨", "阳", "凯", "琳", "琪", "博", "瑞", "欣", "悦",
]
BRANDS = [
    "华辰", "远海", "星河", "启明", "云岭", "金桥", "蓝湾", "鼎盛",
    "瑞丰", "恒泰", "博远", "新航", "智汇", "康宁", "嘉禾", "长信",
    "天润", "宏图", "安泰", "卓越", "景行", "和顺", "茂源", "润泽",
    "汇通", "德胜", "万邦", "信达", "东升", "南风",
]
INDUSTRIES = ["科技", "物流", "贸易", "医疗", "教育", "建筑", "食品", "能源"]
CITY_POOL = [
    "北京市", "上海市", "广州市", "深圳市", "杭州市", "成都市", "武汉市",
    "南京市", "西安市", "苏州市", "天津市", "重庆市", "长沙市", "郑州市",
    "青岛市", "宁波市", "厦门市", "大连市", "合肥市", "济南市", "福州市",
    "昆明市", "南昌市", "贵阳市", "太原市",
]
DOMAINS = [
    "huachen.cn", "yuanhai.cn", "xinghe.cn", "qiming.cn", "yunling.cn",
    "jinqiao.cn", "lanwan.cn", "desheng.cn", "ruifeng.cn", "hengtai.cn",
    "boyuan.cn", "xinhang.cn", "zhihui.cn", "kangning.cn", "jiahe.cn",
    "changxin.cn", "tianrun.cn", "hongtu.cn", "antai.cn", "zhuoyue.cn",
    "jingxing.cn", "heshun.cn", "maoyuan.cn", "runze.cn", "huitong.cn",
    "wanbang.cn", "xinda.cn", "dongsheng.cn", "nanfeng.cn", "jinshan.cn",
]
LOCALS = [
    "zhang.wei", "li.na", "wang.fang", "liu.yang", "chen.jing",
    "yang.lei", "huang.min", "zhao.qiang", "zhou.jun", "wu.xia",
    "xu.ming", "sun.hao", "ma.li", "zhu.yu", "hu.tao",
    "guo.xin", "he.lin", "gao.yu", "lin.feng", "luo.bin",
    "li.xin", "wang.li", "zhang.min", "liu.jie", "chen.hui",
    "yang.na", "huang.bo", "zhao.yan", "zhou.tao", "wu.lei",
]
PHONE_PREFIXES = [
    "138", "139", "158", "159", "186", "187", "188", "136", "137", "150",
    "151", "152", "177", "189", "130", "131", "132", "155", "156", "185",
]


def build_unique(pool_len: int, key) -> list:
    seen = set()
    values = []
    candidate = 0
    while len(values) < 100:
        value = key(candidate)
        candidate += 1
        if value not in seen:
            seen.add(value)
            values.append(value)
    return values


def build_names() -> list[str]:
    names: list[str] = []
    seen: set[str] = set()
    candidate = 0
    while len(names) < 100:
        surname = SURNAMES[candidate % len(SURNAMES)]
        given = GIVENS[(candidate * 7 + 3) % len(GIVENS)]
        name = surname + given
        candidate += 1
        if name not in seen:
            seen.add(name)
            names.append(name)
    return names


def build_organizations() -> list[str]:
    return [
        BRANDS[candidate % len(BRANDS)]
        + INDUSTRIES[(candidate // len(BRANDS)) % len(INDUSTRIES)]
        + "有限公司"
        for candidate in range(100)
    ]


def build_emails() -> list[str]:
    emails: list[str] = []
    for candidate in range(100):
        local = LOCALS[candidate % len(LOCALS)]
        domain = DOMAINS[(candidate * 7) % len(DOMAINS)]
        emails.append(f"{local}@{domain}")
    return emails


def build_phones() -> list[str]:
    phones: list[str] = []
    for candidate in range(100):
        prefix = PHONE_PREFIXES[candidate % len(PHONE_PREFIXES)]
        tail = f"{(candidate * 7919 + 104729) % 100000000:08d}"
        phones.append(prefix + tail)
    return phones


def build_cities() -> list[str]:
    cities: list[str] = []
    for index in range(100):
        city = CITY_POOL[index % len(CITY_POOL)]
        cities.append(city)
    return cities


def main() -> None:
    names = build_names()
    organizations = build_organizations()
    emails = build_emails()
    phones = build_phones()
    cities = build_cities()

    dimensions = ["name", "organization", "email", "phone", "city"]
    values = {
        "name": names,
        "organization": organizations,
        "email": emails,
        "phone": phones,
        "city": cities,
    }

    left_rows = []
    right_rows = []
    mapping_rows = []

    for entity_index in range(100):
        dimension = dimensions[entity_index // 20]
        within_dimension = entity_index % 20
        group_index = within_dimension // 5
        member_index = within_dimension % 5
        global_group = (entity_index // 20) * 4 + group_index
        base = global_group * 5

        record = {}
        for field in dimensions:
            if field == dimension:
                record[field] = values[field][base + member_index]
            else:
                record[field] = values[field][base]
        left_id = f"CFA-L{entity_index + 1:03d}"
        right_id = f"CFA-R{entity_index + 1:03d}"
        left_rows.append({"id": left_id, **record})
        right_rows.append({"id": right_id, **record})
        mapping_rows.append({"idLeft": left_id, "idRight": right_id})

    columns = ["id", "name", "organization", "email", "phone", "city"]
    with open(OUT / "left.csv", "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(left_rows)
    with open(OUT / "right.csv", "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns)
        writer.writeheader()
        writer.writerows(right_rows)
    with open(OUT / "perfect_mapping.csv", "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=["idLeft", "idRight"])
        writer.writeheader()
        writer.writerows(mapping_rows)


if __name__ == "__main__":
    main()
