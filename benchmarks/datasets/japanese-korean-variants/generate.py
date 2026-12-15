#!/usr/bin/env python3
"""Generate the Japanese/Korean variants linkage corpus (deterministic).

The corpus mirrors the Chinese-variants board: 120 records per side with 90
labelled pairs, a script/format variant on the right for every true pair, and
30 extra rows per side that include same-organisation hard negatives.

Variant classes for the 90 true pairs (index % 9, five pairs per class):

  Japanese (rows 1-45)
    0 katakana name/org/city, spaced phone, uppercase email
    1 Hepburn with macron long vowels, romaji org/city, email missing
    2 wapuro long vowels (ou/uu), romaji org/city, phone missing
    3 romaji name in given-surname order, romaji org, hiragana city
    4 halfwidth katakana name/org, romaji city, both contacts missing
    5 kana with inserted spaces, fullwidth phone, lowercase email
    6 lowercase romaji given-surname, lowercase org/city, phone missing
    7 macron long-vowel names, romaji org/city, both contacts present
    8 kana in given-surname order, romaji org, fullwidth phone, email missing

  Korean (rows 46-90)
    0 Hangul name with spaced surname, Hangul org/city, spaced phone,
      uppercase email
    1 conventional Romanized surname (Kim/Lee/Park/Choi/Jung), romaji
      org/city, email missing
    2 Revised Romanization surname, given-surname romaji order, phone missing
    3 Hangul name in given-surname order, romaji org/city, fullwidth phone
    4 uppercase conventional Romanization, uppercase org/city, both missing
    5 Hangul name/org with inserted spaces, fullwidth phone, lowercase email
    6 conventional romaji name with spaces, lowercase org/city, phone missing
    7 conventional hyphenated romaji, hyphenated org, both contacts present
    8 Hangul name with spaces, compact romaji org, email missing

Run from the repository root:  python3 benchmarks/datasets/japanese-korean-variants/generate.py
The script is deterministic (no RNG) and overwrites the three CSV files.
"""
from __future__ import annotations

import csv
import unicodedata
from pathlib import Path

OUT = Path(__file__).resolve().parent

# ── Japanese pools ───────────────────────────────────────────────────────────
# (hiragana, Hepburn plain). Long-vowel entries also carry macron/wapuro
# spellings in JP_LONG where they are used by the long-vowel classes.
JP_SURNAMES = [
    ('さとう', 'Sato'), ('すずき', 'Suzuki'), ('たかはし', 'Takahashi'),
    ('たなか', 'Tanaka'), ('わたなべ', 'Watanabe'), ('やまもと', 'Yamamoto'),
    ('なかむら', 'Nakamura'), ('こばやし', 'Kobayashi'), ('よしだ', 'Yoshida'),
    ('やまだ', 'Yamada'), ('まつもと', 'Matsumoto'), ('いのうえ', 'Inoue'),
    ('おおの', 'Ono'), ('きむら', 'Kimura'), ('はやし', 'Hayashi'),
    ('しみず', 'Shimizu'), ('やまぐち', 'Yamaguchi'), ('もり', 'Mori'),
    ('いけだ', 'Ikeda'), ('はしもと', 'Hashimoto'), ('おがわ', 'Ogawa'),
    ('いとう', 'Ito'), ('こうの', 'Kono'), ('おおた', 'Ota'),
    ('たかだ', 'Takada'), ('なかだ', 'Nakada'), ('ふじた', 'Fujita'),
    ('まえだ', 'Maeda'), ('つじ', 'Tsuji'), ('はら', 'Hara'),
    ('むらた', 'Murata'), ('よこやま', 'Yokoyama'), ('おかだ', 'Okada'),
    ('はやかわ', 'Hayakawa'), ('ながさき', 'Nagasaki'),
]
JP_GIVENS = [
    ('たろう', 'Taro'), ('はなこ', 'Hanako'), ('ゆきこ', 'Yukiko'),
    ('けんじ', 'Kenji'), ('あやか', 'Ayaka'), ('しょうた', 'Shota'),
    ('みさき', 'Misaki'), ('だいき', 'Daiki'), ('ゆい', 'Yui'),
    ('こうき', 'Koki'), ('さくら', 'Sakura'), ('れん', 'Ren'),
    ('ひろし', 'Hiroshi'), ('まい', 'Mai'), ('そら', 'Sora'),
    ('あおい', 'Aoi'), ('りょう', 'Ryo'), ('かずき', 'Kazuki'),
    ('みなみ', 'Minami'), ('なおと', 'Naoto'), ('えみ', 'Emi'),
    ('しんじ', 'Shinji'), ('ともこ', 'Tomoko'), ('ようこ', 'Yoko'),
    ('たけし', 'Takeshi'), ('ゆうき', 'Yuki'),
]
# Long-vowel name material for classes 1, 2 and 7 (15 pairs use distinct
# combinations): (kana, plain, macron, wapuro).
JP_LONG_SURNAMES = [
    ('さとう', 'Sato', 'Satō', 'Satou'),
    ('いとう', 'Ito', 'Itō', 'Itou'),
    ('おおの', 'Ono', 'Ōno', 'Oono'),
    ('こうの', 'Kono', 'Kōno', 'Kouno'),
    ('おおた', 'Ota', 'Ōta', 'Oota'),
]
JP_LONG_GIVENS = [
    ('たろう', 'Taro', 'Tarō', 'Tarou'),
    ('しょうた', 'Shota', 'Shōta', 'Shouta'),
    ('こうき', 'Koki', 'Kōki', 'Kouki'),
    ('りょう', 'Ryo', 'Ryō', 'Ryou'),
    ('ゆうき', 'Yuki', 'Yūki', 'Yuuki'),
]
# (katakana, Hepburn, wapuro)
JP_ORGS = [
    ('ミナトデンキ', 'Minato Denki', 'Minato Denki'),
    ('サクラソフト', 'Sakura Sofuto', 'Sakura Sofuto'),
    ('トーキョーコーポレーション', 'Tōkyō Kōporēshon', 'Tookyoo Kooporeeshon'),
    ('オーサカデンシ', 'Ōsaka Denshi', 'Oosaka Denshi'),
    ('キョートショウジ', 'Kyōto Shōji', 'Kyouto Shouji'),
    ('ナゴヤボウエキ', 'Nagoya Bōeki', 'Nagoya Boueki'),
    ('ハカタコウコク', 'Hakata Kōkoku', 'Hakata Koukoku'),
    ('ヒロシマウンソウ', 'Hiroshima Unsō', 'Hiroshima Unsou'),
    ('サッポロショウジ', 'Sapporo Shōji', 'Sapporo Shouji'),
    ('フクオカフーズ', 'Fukuoka Fūzu', 'Fukuoka Fuuzu'),
    ('マツヤマキカイ', 'Matsuyama Kikai', 'Matsuyama Kikai'),
    ('オキナワリゾート', 'Okinawa Rizōto', 'Okinawa Rizooto'),
    ('コウベボウエキ', 'Kōbe Bōeki', 'Koube Boueki'),
    ('センダイコウギョウ', 'Sendai Kōgyō', 'Sendai Kougyou'),
    ('ナガサキセイサク', 'Nagasaki Seisaku', 'Nagasaki Seisaku'),
    ('ギンザショウジ', 'Ginza Shōji', 'Ginza Shouji'),
    ('シブヤデンキ', 'Shibuya Denki', 'Shibuya Denki'),
    ('アキハバラソフト', 'Akihabara Sofuto', 'Akihabara Sofuto'),
    ('ヨコハマウンソウ', 'Yokohama Unsō', 'Yokohama Unsou'),
    ('キタキュウシュウキカイ', 'Kitakyūshū Kikai', 'Kitakyuushuu Kikai'),
    ('シズオカコウギョウ', 'Shizuoka Kōgyō', 'Shizuoka Kougyou'),
    ('チバデンキ', 'Chiba Denki', 'Chiba Denki'),
    ('カナザワショウジ', 'Kanazawa Shōji', 'Kanazawa Shouji'),
    ('アイチキカイ', 'Aichi Kikai', 'Aichi Kikai'),
    ('トヤマボウエキ', 'Toyama Bōeki', 'Toyama Boueki'),
    ('オオイタデンシ', 'Ōita Denshi', 'Ooita Denshi'),
    ('ミヤザキショウジ', 'Miyazaki Shōji', 'Miyazaki Shouji'),
    ('ワカヤマソフト', 'Wakayama Sofuto', 'Wakayama Sofuto'),
    ('オカヤマキカイ', 'Okayama Kikai', 'Okayama Kikai'),
]
JP_CITIES = [
    ('トーキョー', 'Tokyo', 'Tōkyō', 'Toukyou'),
    ('オーサカ', 'Osaka', 'Ōsaka', 'Oosaka'),
    ('キョート', 'Kyoto', 'Kyōto', 'Kyouto'),
    ('ヨコハマ', 'Yokohama', 'Yokohama', 'Yokohama'),
    ('ナゴヤ', 'Nagoya', 'Nagoya', 'Nagoya'),
    ('サッポロ', 'Sapporo', 'Sapporo', 'Sapporo'),
    ('フクオカ', 'Fukuoka', 'Fukuoka', 'Fukuoka'),
    ('コウベ', 'Kobe', 'Kōbe', 'Koube'),
    ('センダイ', 'Sendai', 'Sendai', 'Sendai'),
    ('ヒロシマ', 'Hiroshima', 'Hiroshima', 'Hiroshima'),
]

# ── Korean pools ────────────────────────────────────────────────────────────
# (Hangul, Revised Romanization, conventional English spelling)
KR_SURNAMES = [
    ('김', 'Gim', 'Kim'), ('이', 'I', 'Lee'), ('박', 'Bak', 'Park'),
    ('최', 'Choe', 'Choi'), ('정', 'Jeong', 'Jung'), ('강', 'Gang', 'Kang'),
    ('조', 'Jo', 'Cho'), ('윤', 'Yun', 'Yoon'), ('장', 'Jang', 'Jang'),
    ('임', 'Im', 'Lim'), ('한', 'Han', 'Han'), ('오', 'O', 'Oh'),
    ('서', 'Seo', 'Seo'), ('신', 'Sin', 'Shin'), ('권', 'Gwon', 'Kwon'),
    ('황', 'Hwang', 'Hwang'), ('안', 'An', 'Ahn'), ('송', 'Song', 'Song'),
    ('류', 'Ryu', 'Ryu'), ('전', 'Jeon', 'Jeon'), ('홍', 'Hong', 'Hong'),
    ('고', 'Go', 'Ko'), ('문', 'Mun', 'Moon'), ('양', 'Yang', 'Yang'),
    ('손', 'Son', 'Son'), ('배', 'Bae', 'Bae'), ('백', 'Baek', 'Baek'),
    ('현', 'Hyeon', 'Hyun'), ('남', 'Nam', 'Nam'), ('심', 'Sim', 'Sim'),
]
# (Hangul, Revised Romanization hyphenated, conventional hyphenated)
KR_GIVENS = [
    ('민수', 'Min-su', 'Min-su'), ('지훈', 'Ji-hun', 'Ji-hoon'),
    ('서연', 'Seo-yeon', 'Seo-yeon'), ('예진', 'Ye-jin', 'Ye-jin'),
    ('도윤', 'Do-yun', 'Do-yoon'), ('하은', 'Ha-eun', 'Ha-eun'),
    ('시우', 'Si-u', 'Si-woo'), ('준서', 'Jun-seo', 'Jun-seo'),
    ('유진', 'Yu-jin', 'Yu-jin'), ('수빈', 'Su-bin', 'Su-bin'),
    ('정우', 'Jeong-u', 'Jeong-woo'), ('태윤', 'Tae-yun', 'Tae-yoon'),
    ('민재', 'Min-jae', 'Min-jae'), ('현우', 'Hyeon-u', 'Hyun-woo'),
    ('지민', 'Ji-min', 'Ji-min'), ('예준', 'Ye-jun', 'Ye-jun'),
    ('은지', 'Eun-ji', 'Eun-ji'), ('성민', 'Seong-min', 'Sung-min'),
    ('영희', 'Yeong-hui', 'Young-hee'), ('철수', 'Cheol-su', 'Chul-soo'),
    ('미영', 'Mi-yeong', 'Mi-young'), ('진호', 'Jin-ho', 'Jin-ho'),
    ('혜진', 'Hye-jin', 'Hye-jin'), ('선우', 'Seon-u', 'Seon-woo'),
    ('우진', 'U-jin', 'Woo-jin'), ('경수', 'Gyeong-su', 'Kyung-soo'),
    ('도현', 'Do-hyeon', 'Do-hyun'), ('연우', 'Yeon-u', 'Yeon-woo'),
    ('소율', 'So-yul', 'So-yul'), ('지아', 'Ji-a', 'Ji-a'),
]
KR_ORGS = [
    ('한빛전자', 'Hanbit Jeonja'), ('다솜물산', 'Dasom Mulsan'),
    ('미래전기', 'Mirae Jeongi'), ('동방해운', 'Dongbang Haeun'),
    ('대성상사', 'Daeseong Sangsa'), ('우주통신', 'Uju Tongsin'),
    ('태양정밀', 'Taeyang Jeongmil'), ('한국기계', 'Hanguk Gigye'),
    ('서울화학', 'Seoul Hwahak'), ('부산식품', 'Busan Sikpum'),
    ('제주관광', 'Jeju Gwangwang'), ('광주전자', 'Gwangju Jeonja'),
    ('인천물산', 'Incheon Mulsan'), ('대전전기', 'Daejeon Jeongi'),
    ('성남소재', 'Seongnam Sojae'), ('청계산업', 'Cheonggye Saneop'),
    ('한강건설', 'Hangang Geonseol'), ('남산무역', 'Namsan Muyeok'),
    ('동해수산', 'Donghae Susan'), ('백두산업', 'Baekdu Saneop'),
    ('금강물류', 'Geumgang Mullyu'), ('한성전자', 'Hanseong Jeonja'),
    ('동명상사', 'Dongmyeong Sangsa'), ('신원물산', 'Sinwon Mulsan'),
    ('명성기계', 'Myeongseong Gigye'), ('동양화학', 'Dongyang Hwahak'),
    ('호남물산', 'Honam Mulsan'), ('영남전기', 'Yeongnam Jeongi'),
    ('경기상사', 'Gyeonggi Sangsa'), ('강원광업', 'Gangwon Gwangeop'),
]
KR_CITIES = [
    ('서울', 'Seoul'), ('부산', 'Busan'), ('제주', 'Jeju'),
    ('인천', 'Incheon'), ('대구', 'Daegu'), ('대전', 'Daejeon'),
    ('광주', 'Gwangju'), ('수원', 'Suwon'), ('울산', 'Ulsan'),
    ('성남', 'Seongnam'),
]


def to_katakana(s: str) -> str:
    return ''.join(
        chr(ord(ch) + 0x60) if 0x3041 <= ord(ch) <= 0x3096 else ch for ch in s
    )


def to_hiragana(s: str) -> str:
    return ''.join(
        chr(ord(ch) - 0x60) if 0x30a1 <= ord(ch) <= 0x30f6 else ch for ch in s
    )


def ascii_fold(s: str) -> str:
    return ''.join(
        ch for ch in unicodedata.normalize('NFD', s) if not unicodedata.combining(ch)
    )


def to_halfwidth(s: str) -> str:
    table = {
        'ア': 'ｱ', 'イ': 'ｲ', 'ウ': 'ｳ', 'エ': 'ｴ', 'オ': 'ｵ', 'カ': 'ｶ',
        'キ': 'ｷ', 'ク': 'ｸ', 'ケ': 'ｹ', 'コ': 'ｺ', 'サ': 'ｻ', 'シ': 'ｼ',
        'ス': 'ｽ', 'セ': 'ｾ', 'ソ': 'ｿ', 'タ': 'ﾀ', 'チ': 'ﾁ', 'ツ': 'ﾂ',
        'テ': 'ﾃ', 'ト': 'ﾄ', 'ナ': 'ﾅ', 'ニ': 'ﾆ', 'ヌ': 'ﾇ', 'ネ': 'ﾈ',
        'ノ': 'ﾉ', 'ハ': 'ﾊ', 'ヒ': 'ﾋ', 'フ': 'ﾌ', 'ヘ': 'ﾍ', 'ホ': 'ﾎ',
        'マ': 'ﾏ', 'ミ': 'ﾐ', 'ム': 'ﾑ', 'メ': 'ﾒ', 'モ': 'ﾓ', 'ヤ': 'ﾔ',
        'ユ': 'ﾕ', 'ヨ': 'ﾖ', 'ラ': 'ﾗ', 'リ': 'ﾘ', 'ル': 'ﾙ', 'レ': 'ﾚ',
        'ロ': 'ﾛ', 'ワ': 'ﾜ', 'ン': 'ﾝ', 'ー': 'ｰ', '・': '･',
        'ガ': 'ｶﾞ', 'ギ': 'ｷﾞ', 'グ': 'ｸﾞ', 'ゲ': 'ｹﾞ', 'ゴ': 'ｺﾞ',
        'ザ': 'ｻﾞ', 'ジ': 'ｼﾞ', 'ズ': 'ｽﾞ', 'ゼ': 'ｾﾞ', 'ゾ': 'ｿﾞ',
        'ダ': 'ﾀﾞ', 'デ': 'ﾃﾞ', 'ド': 'ﾄﾞ', 'バ': 'ﾊﾞ', 'ビ': 'ﾋﾞ',
        'ブ': 'ﾌﾞ', 'ベ': 'ﾍﾞ', 'ボ': 'ﾎﾞ', 'パ': 'ﾊﾟ', 'ピ': 'ﾋﾟ',
        'プ': 'ﾌﾟ', 'ペ': 'ﾍﾟ', 'ポ': 'ﾎﾟ', 'ャ': 'ｬ', 'ュ': 'ｭ',
        'ョ': 'ｮ', 'ッ': 'ｯ',
    }
    return ''.join(table.get(ch, ch) for ch in to_katakana(s))


def to_fullwidth_digits(s: str) -> str:
    return ''.join(
        str.translate(ch, {ord('0'): '０', ord('1'): '１', ord('2'): '２',
                           ord('3'): '３', ord('4'): '４', ord('5'): '５',
                           ord('6'): '６', ord('7'): '７', ord('8'): '８',
                           ord('9'): '９'})
        for ch in s
    )


def spaced_phone(phone: str) -> str:
    return phone.replace('-', ' ')


def upper(email: str) -> str:
    return email.upper()


def build():
    left: list[dict[str, str]] = []
    right: list[dict[str, str]] = []
    mapping: list[dict[str, str]] = []

    jp_names: list[dict[str, str]] = []
    long_counter = 0
    used_jp_names: set[str] = {
        f'{JP_LONG_SURNAMES[lc % 5][0]} {JP_LONG_GIVENS[lc // 5][0]}' for lc in range(15)
    }
    long_names = set(used_jp_names)
    for i in range(45):
        if i % 9 in (1, 2, 7):
            s_kana, s_plain, s_macron, s_wapuro = JP_LONG_SURNAMES[long_counter % 5]
            g_kana, g_plain, g_macron, g_wapuro = JP_LONG_GIVENS[long_counter // 5]
            long_counter += 1
        else:
            s_kana, s_plain = JP_SURNAMES[i % len(JP_SURNAMES)]
            shift = 0  # never pick a long-vowel combination reserved above
            while True:
                g_candidate, g_plain = JP_GIVENS[(i * 7 + shift) % len(JP_GIVENS)]
                if f'{s_kana} {g_candidate}' not in used_jp_names:
                    g_kana = g_candidate
                    break
                shift += 1
            s_macron = s_wapuro = g_macron = g_wapuro = ''
        name = f'{s_kana} {g_kana}'
        used_jp_names.add(name)
        jp_names.append({
            'name': name,
            's_kana': s_kana,
            'g_kana': g_kana,
            's_plain': s_plain,
            'g_plain': g_plain,
            's_macron': s_macron,
            'g_macron': g_macron,
            's_wapuro': s_wapuro,
            'g_wapuro': g_wapuro,
        })

    kr_names: list[dict[str, str]] = []
    for i in range(45):
        s_kr, s_rr, s_conv = KR_SURNAMES[i % len(KR_SURNAMES)]
        # Rows 30..44 reuse a surname from rows 0..29, so their given name is
        # shifted to keep every full name unique.
        given_idx = (i * 7) % 30 if i < 30 else (i * 7 + 13) % 30
        g_kr, g_rr, g_conv = KR_GIVENS[given_idx]
        kr_names.append({
            'name': f'{s_kr}{g_kr}',
            'surname': s_kr,
            'given': g_kr,
            's_rr': s_rr,
            'g_rr': g_rr,
            's_conv': s_conv,
            'g_conv': g_conv,
        })

    assert len({n['name'] for n in jp_names}) == 45, 'JP names must be unique'
    assert len({n['name'] for n in kr_names}) == 45, 'KR names must be unique'

    # ── True pairs 1..90 ────────────────────────────────────────────────────
    for idx in range(90):
        num = idx + 1
        lid, rid = f'jk-l-{num:03d}', f'jk-r-{num:03d}'
        if idx < 45:
            i = idx
            cls = i % 9
            jn = jp_names[i]
            s_kana, g_kana = jn['s_kana'], jn['g_kana']
            s_plain, g_plain = jn['s_plain'], jn['g_plain']
            s_macron, g_macron = jn['s_macron'], jn['g_macron']
            s_wapuro, g_wapuro = jn['s_wapuro'], jn['g_wapuro']
            org_katakana, org_hepburn, org_wapuro = JP_ORGS[i % len(JP_ORGS)]
            city_katakana, city_hepburn, city_macron, city_wapuro = JP_CITIES[i % len(JP_CITIES)]
            phone = f'03-{1000 + 7 * i:04d}-{2000 + 13 * i:04d}'
            domain = ascii_fold(org_hepburn).replace(' ', '').lower()
            email = f'{g_plain.lower()}.{s_plain.lower()}{i}@{domain}.co.jp'
            left_row = {
                'name': f'{s_kana} {g_kana}',
                'organization': org_katakana,
                'phone': phone,
                'email': email,
                'city': city_katakana,
            }
            if cls == 0:
                right_row = {
                    'name': f'{to_katakana(s_kana)} {to_katakana(g_kana)}'.replace(' ', ''),
                    'organization': to_katakana(org_katakana),
                    'phone': spaced_phone(phone),
                    'email': upper(email),
                    'city': to_katakana(city_katakana),
                }
            elif cls == 1:
                right_row = {
                    'name': f'{g_macron} {s_macron}',
                    'organization': org_hepburn,
                    'phone': spaced_phone(phone),
                    'email': '',
                    'city': city_macron,
                }
            elif cls == 2:
                right_row = {
                    'name': f'{g_wapuro} {s_wapuro}',
                    'organization': org_wapuro,
                    'phone': '',
                    'email': upper(email),
                    'city': city_wapuro,
                }
            elif cls == 3:
                right_row = {
                    'name': f'{g_plain} {s_plain}',
                    'organization': org_hepburn,
                    'phone': '',
                    'email': upper(email),
                    'city': to_hiragana(city_katakana),

                }
            elif cls == 4:
                right_row = {
                    'name': to_halfwidth(f'{s_kana} {g_kana}'.replace(' ', '')),
                    'organization': to_halfwidth(to_katakana(org_katakana)),
                    'phone': '',
                    'email': '',
                    'city': city_hepburn,
                }
            elif cls == 5:
                right_row = {
                    'name': f'{s_kana} {g_kana}',
                    'organization': f'{org_katakana[:3]} {org_katakana[3:]}',
                    'phone': to_fullwidth_digits(phone),
                    'email': email.lower(),
                    'city': city_katakana,
                }
            elif cls == 6:
                right_row = {
                    'name': f'{g_plain} {s_plain}'.lower(),
                    'organization': org_hepburn.lower(),
                    'phone': '',
                    'email': upper(email),
                    'city': city_hepburn.lower(),
                }
            elif cls == 7:
                right_row = {
                    'name': f'{g_macron} {s_macron}',
                    'organization': org_hepburn,
                    'phone': spaced_phone(phone),
                    'email': upper(email),
                    'city': city_macron,
                }
            else:  # cls == 8
                right_row = {
                    'name': f'{g_kana} {s_kana}',
                    'organization': org_hepburn,
                    'phone': to_fullwidth_digits(phone),
                    'email': '',
                    'city': city_katakana,
                }
        else:
            i = idx - 45
            cls = i % 9
            kn = kr_names[i]
            s_kr, g_kr = kn['surname'], kn['given']
            s_rr, g_rr = kn['s_rr'], kn['g_rr']
            s_conv, g_conv = kn['s_conv'], kn['g_conv']
            org_kr, org_rr = KR_ORGS[i % len(KR_ORGS)]
            city_kr, city_rr = KR_CITIES[i % len(KR_CITIES)]
            phone = f'010-{3000 + 11 * i:04d}-{4000 + 17 * i:04d}'
            email = f'{g_rr.lower().replace("-", "")}.{s_rr.lower()}{i}@{org_rr.replace(" ", "").lower()}.co.kr'
            left_row = {
                'name': f'{s_kr}{g_kr}',
                'organization': org_kr,
                'phone': phone,
                'email': email,
                'city': city_kr,
            }
            given_conv_cap = g_conv.capitalize() if g_conv.islower() else g_conv
            given_rr_cap = g_rr
            given_conv_words = g_conv.replace('-', ' ').title().replace(' ', ' ')
            if cls == 0:
                right_row = {
                    'name': f'{s_kr} {g_kr}',
                    'organization': org_kr,
                    'phone': spaced_phone(phone),
                    'email': upper(email),
                    'city': city_kr,
                }
            elif cls == 1:
                right_row = {
                    'name': f'{given_conv_cap} {s_conv}',
                    'organization': org_rr,
                    'phone': spaced_phone(phone),
                    'email': '',
                    'city': city_rr,
                }
            elif cls == 2:
                right_row = {
                    'name': f'{given_rr_cap} {s_rr}',
                    'organization': org_rr,
                    'phone': '',
                    'email': upper(email),
                    'city': city_rr,
                }
            elif cls == 3:
                right_row = {
                    'name': f'{g_kr} {s_kr}',
                    'organization': org_rr,
                    'phone': to_fullwidth_digits(phone),
                    'email': upper(email),
                    'city': city_rr,
                }
            elif cls == 4:
                right_row = {
                    'name': f'{s_conv} {given_conv_cap}'.upper(),
                    'organization': org_rr.upper(),
                    'phone': '',
                    'email': '',
                    'city': city_rr.upper(),
                }
            elif cls == 5:
                right_row = {
                    'name': f'{s_kr} {g_kr}',
                    'organization': f'{org_kr[:2]} {org_kr[2:]}',
                    'phone': to_fullwidth_digits(phone),
                    'email': email.lower(),
                    'city': city_kr,
                }
            elif cls == 6:
                right_row = {
                    'name': f'{given_conv_words} {s_conv}',
                    'organization': org_rr.lower(),
                    'phone': '',
                    'email': upper(email),
                    'city': city_rr.lower(),
                }
            elif cls == 7:
                right_row = {
                    'name': f'{given_conv_cap} {s_conv}',
                    'organization': f'{org_rr[:-2]} {org_rr[-2:]}' if len(org_rr) > 4 else org_rr,
                    'phone': spaced_phone(phone),
                    'email': upper(email),
                    'city': city_rr,
                }
            else:  # cls == 8
                right_row = {
                    'name': f'{s_kr} {g_kr}',
                    'organization': org_rr.replace(' ', ''),
                    'phone': to_fullwidth_digits(phone),
                    'email': '',
                    'city': city_rr,
                }
        left_row['id'] = lid
        right_row['id'] = rid
        left.append({'id': lid, **left_row})
        right.append({'id': rid, **right_row})
        mapping.append({'idLeft': lid, 'idRight': rid})

    # ── Extra unmatched left rows 91..120 ───────────────────────────────────
    for n in range(15):
        num = 91 + n
        s_kana, s_plain = JP_SURNAMES[(n * 5 + 2) % len(JP_SURNAMES)]
        g_kana, g_plain = JP_GIVENS[(n * 4 + 11) % len(JP_GIVENS)]
        org, _, _ = JP_ORGS[(n * 7 + 4) % len(JP_ORGS)]
        city = JP_CITIES[(n * 3 + 5) % len(JP_CITIES)][0]
        phone = f'03-{5000 + 7 * n:04d}-{6000 + 13 * n:04d}'
        email = f'extra.jp{n}@example-jp.test'
        left.append({
            'id': f'jk-l-{num:03d}',
            'name': f'{s_kana} {g_kana}',
            'organization': org,
            'phone': phone,
            'email': email,
            'city': city,
        })
    for n in range(15):
        num = 106 + n
        s_kr, s_rr, _ = KR_SURNAMES[(n * 5 + 3) % len(KR_SURNAMES)]
        g_kr, _, _ = KR_GIVENS[(n * 4 + 9) % len(KR_GIVENS)]
        org, _ = KR_ORGS[(n * 7 + 5) % len(KR_ORGS)]
        city = KR_CITIES[(n * 3 + 4) % len(KR_CITIES)][0]
        phone = f'010-{7000 + 7 * n:04d}-{8000 + 13 * n:04d}'
        email = f'extra.kr{n}@example-kr.test'
        left.append({
            'id': f'jk-l-{num:03d}',
            'name': f'{s_kr}{g_kr}',
            'organization': org,
            'phone': phone,
            'email': email,
            'city': city,
        })

    # ── Extra right negatives 91..120 ───────────────────────────────────────
    def jp_name(offset: int) -> tuple[str, str]:
        s_kana, _ = JP_SURNAMES[(offset + 17) % len(JP_SURNAMES)]
        g_kana, _ = JP_GIVENS[(offset * 3 + 2) % len(JP_GIVENS)]
        return s_kana, g_kana

    for n in range(15):
        num = 91 + n
        phone = f'03-{9000 + 7 * n:04d}-{9500 + 13 * n:04d}'
        email = f'neg.jp{n}@example-jp.test'
        if n < 6:
            # Hard negative: same organisation and city as left row n+1, other person.
            org = JP_ORGS[n % len(JP_ORGS)][0]
            city = JP_CITIES[n % len(JP_CITIES)][0]
            base_surname = jp_names[n]['s_kana']
            g_kana = JP_GIVENS[(n * 5 + 11) % len(JP_GIVENS)][0]
            name = f'{base_surname} {g_kana}'
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': name,
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })
        elif n < 10:
            # Same city and surname, different given name and organisation.
            idx = 20 + n
            org = JP_ORGS[(idx + 9) % len(JP_ORGS)][0]
            city = JP_CITIES[(idx - 20) % len(JP_CITIES)][0]
            s_kana = jp_names[idx]['s_kana']
            g_kana = JP_GIVENS[(n * 6 + 5) % len(JP_GIVENS)][0]
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': f'{s_kana} {g_kana}',
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })
        else:
            s_kana, g_kana = jp_name(n)
            org = JP_ORGS[(n * 5 + 12) % len(JP_ORGS)][0]
            city = JP_CITIES[(n * 3 + 7) % len(JP_CITIES)][0]
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': f'{s_kana} {g_kana}',
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })
    for n in range(15):
        num = 106 + n
        phone = f'010-{9100 + 7 * n:04d}-{9600 + 13 * n:04d}'
        email = f'neg.kr{n}@example-kr.test'
        if n < 6:
            # Hard negative: same organisation and city as Korean left row 46+n.
            i = n
            org = KR_ORGS[i % len(KR_ORGS)][0]
            city = KR_CITIES[i % len(KR_CITIES)][0]
            base_surname = kr_names[i]['surname']
            g_kr = KR_GIVENS[(i * 5 + 13) % len(KR_GIVENS)][0]
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': f'{base_surname}{g_kr}',
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })
        elif n < 10:
            idx = 20 + n
            org = KR_ORGS[(idx + 9) % len(KR_ORGS)][0]
            city = KR_CITIES[(idx - 20) % len(KR_CITIES)][0]
            s_kr = kr_names[idx]['surname']
            g_kr = KR_GIVENS[(n * 6 + 6) % len(KR_GIVENS)][0]
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': f'{s_kr}{g_kr}',
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })
        else:
            s_kr = KR_SURNAMES[(n * 4 + 8) % len(KR_SURNAMES)][0]
            g_kr = KR_GIVENS[(n * 5 + 1) % len(KR_GIVENS)][0]
            org = KR_ORGS[(n * 6 + 11) % len(KR_ORGS)][0]
            city = KR_CITIES[(n * 2 + 6) % len(KR_CITIES)][0]
            right.append({
                'id': f'jk-r-{num:03d}',
                'name': f'{s_kr}{g_kr}',
                'organization': org,
                'phone': phone,
                'email': email,
                'city': city,
            })

    # Sanity checks that keep the corpus an exam rather than a list.
    assert len(left) == 120 and len(right) == 120 and len(mapping) == 90
    left_ids = {r['id'] for r in left}
    right_ids = {r['id'] for r in right}
    assert len(left_ids) == 120 and len(right_ids) == 120
    assert {m['idLeft'] for m in mapping} == {f'jk-l-{i:03d}' for i in range(1, 91)}
    assert {m['idRight'] for m in mapping} == {f'jk-r-{i:03d}' for i in range(1, 91)}

    # No negative row may duplicate a true pair's identity fields exactly.
    for r in right[90:]:
        for l in left[:90]:
            same_name = r['name'] == l['name']
            same_phone = r['phone'] != '' and r['phone'] == l['phone']
            same_email = r['email'] != '' and r['email'] == l['email']
            assert not (same_name and (same_phone or same_email)), (l['id'], r['id'])

    columns = ['id', 'name', 'organization', 'phone', 'email', 'city']
    for filename, rows, cols in [
        ('left.csv', left, columns),
        ('right.csv', right, columns),
        ('perfect_mapping.csv', mapping, ['idLeft', 'idRight']),
    ]:
        with (OUT / filename).open('w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=cols)
            writer.writeheader()
            writer.writerows(rows)
    print(f'wrote {len(left)} left, {len(right)} right, {len(mapping)} pairs')


if __name__ == '__main__':
    build()
