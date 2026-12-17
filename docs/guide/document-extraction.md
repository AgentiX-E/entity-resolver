# Document Extraction

Extracting people and contact details from documents that have no template:
letters, invoices, chat logs, résumés, OCR output, bilingual notices.

This is a different problem from the one [`extract`](./extract) solves. That
function pulls typed values out of a *single field of one record* — a phone
number in a CRM column. This pipeline reads a whole document, decides which
lines are the signature block, and returns a verified answer per field, with
the source span it came from.

```ts
import { extractDocument } from '@agentix-e/entity-resolver/extract';

const result = await extractDocument(letterText, {
  fields: [
    { name: 'full_name', type: 'person_name', description: 'Named contact.', multi: true },
    { name: 'email', type: 'email', description: 'Email address.', multi: true },
    { name: 'phone', type: 'phone', description: 'Phone number.', multi: true },
  ],
});

result.fields.email;
// { value: ['priya.raghavan@northbridge-labs.com'],
//   confidence: 0.95,
//   status: 'ok',
//   extractor: 'pattern:email',
//   evidence: 'priya.raghavan@northbridge-labs.com',
//   provenance: { charStart: 412, charEnd: 446 } }
```

No provider was passed, so this run cost nothing: the pattern layer found the
address with certainty and the model was never called. That is the default
behaviour, not a special mode — see [cost](#cost).

## When to use it

| Situation | Use |
|---|---|
| One field of a structured record ("clean this phone column") | [`extract`](./extract) |
| A whole document, template unknown, layout varies | this page |
| You already have PDF text with coordinates | `extractDocumentFromPages` |
| You need to know *where* in the document the value came from | this page (every field carries `provenance`) |
| You cannot send data to a third party | this page with no `provider` (deterministic only) |

## The field specification

Each field is a [`FieldSpec`](/api/extract/reference#fieldspec). The
`description` is not documentation for humans — it is the only schema the model
sees, so write it as an instruction.

```ts
const fields = [
  {
    name: 'full_name',
    type: 'person_name',      // drives candidate generation and normalization
    description: 'Full name of a person who is a named contact in the document.',
    multi: true,              // several people are normal in a business letter
    threshold: 0.5,           // below this confidence the field abstains
  },
] as const;
```

| Property | Effect |
|---|---|
| `type` | `person_name`, `organization`, `email`, `phone`, `url`, `date`, `number`, `id`, `string`. Selects the pattern set and the normalizer. |
| `multi` | the value is a list; every value is verified separately |
| `threshold` | confidence below which the field reports `abstained` instead of a value |
| `required` | reported as a contract violation when the model omits it |
| `enumValues` | closed set, enforced by schema validation |
| `examples` | shown to the model in the prompt |

**Address fields.** A `string` field whose **name** identifies a postal address
(`address`, `postal_address`, `shipping_address`, `billing_address`,
`delivery_address`, `home_address`, `office_address`, `street_address`,
`地址`, `住址`, `住所`, `所在地`, `Anschrift`, `Adresse`, `dirección`,
`endereço`, `주소`) is read deterministically from the document's postal shape
before the model is asked: CJK district/street grammar, vCard `ADR` lines,
multi-country postcodes and localities, multilingual street words and split
address lines. No template is required; field naming is the selection contract.
A non-address `string` field is never given address candidates.

## How a document is processed

```
text ──► DocumentIR ──► chunks ──► deterministic candidates ──► unresolved fields
              │                                                     │
              │                                     ┌───────────────┘
              │                                     ▼
              │                          chunk ranking + token budget
              │                                     ▼
              │                            model call (JSON payload)
              │                                     ▼
              └──────────────► verification: schema → evidence → normalization → confidence
```

1. **Reading order and chunking.** Plain text is split into blocks; page input
   is ordered top-to-bottom, left-to-right. Chunks are windows over the
   document with character offsets, so every answer can point back into the
   source.
2. **Deterministic candidates.** Emails, phones, URLs, identifiers and names
   are found with patterns and scoring. A field resolved here at 0.9 confidence
   or better never reaches the model.
3. **Chunk ranking.** Only the chunks most likely to hold the unresolved fields
   are sent, under a hard character budget (`maxLlmChunks`, `maxLlmChars`). An
   optional embedding provider reorders them semantically.
4. **Verification.** The payload must satisfy the schema; every value must be
   supported by the document text; the value must pass its type's normalizer.
   Only then is it `ok`.

## Result semantics

`status` is the contract. Treat `missing` and `unaligned` differently, because
they mean different things about your document and your model.

| Status | Meaning | What to do |
|---|---|---|
| `ok` | value verified against the document | use it |
| `abstained` | a value was found but confidence is below `threshold` | review, or lower the threshold |
| `missing` | the document does not state this field | nothing — this is an answer |
| `unaligned` | the model answered, but no quoted span occurs in the document | inspect: this is a hallucination signal |
| `invalid` | the value did not survive its type's normalizer (e.g. a 3-digit phone) | inspect the document |
| `invalid_schema` | the payload violated the schema even after one repair round | inspect the prompt or the model |

A wrong answer is never returned as a value. `unaligned` and `invalid` both
carry `missingReason`, and the rejected answer is preserved in the diagnostic
path rather than being erased.

## Evidence and multiple values

Every field may cite one span or a list of spans. A list is what makes a
multi-valued answer verifiable: two phone numbers in different sections cannot
both appear inside one quote.

```ts
{ value: ['0161 555 0134', '07700 900456'],
  evidence: ['0161 555 0134', 'Mobile 07700 900456'] }
```

Verification rules, in order:

1. a quoted span that does not occur in the document is dropped;
2. a value supported by a surviving span is accepted at full confidence;
3. a value that no span supports but that occurs **verbatim** elsewhere in the
   document is accepted at reduced confidence — the model misquoted, it did not
   invent;
4. a value that appears nowhere in the document is dropped.

Rule 3 exists because reasoning models routinely return one quote for three
values. Without it, a correct answer is discarded over a citation style. The
same rule applies when *no* quote anchors at all — a paraphrased sentence is a
bad quotation, not necessarily a bad value — and a located value is then accepted
at the unquoted weight (0.9 × 0.85 = 0.765). A value the document never wrote
stays `unaligned`; the quote was the model's chance to show provenance.

**What counts as "occurs".** A value is located in the text if it appears there
once case, width, whitespace and separator punctuation are set aside: the comma
a model adds when it joins two address lines is not a different value, and
neither is a full-width bracket. This is the same equivalence the evaluation
scorer uses, deliberately — a pipeline graded by a ruler it does not use is
graded by a ruler it cannot satisfy. Mask characters are **not** separators, so
`138****1234` is still refused as `1381234`, and a wrong digit is still a wrong
answer.

**One value, one entry.** Two spellings of one value — `HARWOOD & FENN LLP` and
`Harwood & Fenn LLP`, both grounded — are collapsed to the first one found.
Collapsing is narrower than locating on purpose: it ignores case, width and
spacing, but not punctuation, because `1-3 Main St` and `13 Main St` are two
addresses.

**Whose value is it.** Grounding answers "does the document contain this
string", not "is this string the field's value". A letter names the sender and
the recipient, a manifest the shipper and the consignee, an invoice the company
and its bank, and a model asked for *the* organization returns both. The
pipeline therefore reads the one cue a text layer still carries about ownership
— the role label that opens a line:

```text
From: Marcus Ilori            → the document's own side
To: bookings@northkeytravel   → the other side
Bill to: Kestrel Marine Ltd   → the other side
开票人：周敏  复核：李强         → the document's own record keeping
```

A value on the other side's line is dropped **only when the same field has a
value from somewhere else**, so a document whose only address sits after `To:`
keeps it. Two escapes keep it honest: a recipient address on the sender's own
mail domain is the same party's second address, and a trading name that contains
the sender's name is the same organization. `Chair` and `Contact` stay values —
only the labels the module deletes on are listed, and a string that is also a
job title is not a column heading. Set `scope: false` to keep everything.

The label table covers meeting records as well as contact blocks: `主持`,
`参会`, `出席`, `签署人` and `签字人` name the document's own side, while `请假`
names a person who is not there, and `招聘` names the vacancy a page advertises
rather than the title of the contact beside it. On a shipping document a
`Shipper:` / `寄件人：` line is the document's own side; when no shipper is
named, a `Consignee:` / `收货人：` line is the delivery party and a `Carrier:`
line is a service provider beside it (so `doc-015` keeps the consignee and drops
the carrier, while `hb-012` keeps the shipper and drops the consignee). A lone
carrier line still keeps its value. A title written as `职务：…` or in
parentheses after a labelled name (`联系人：李文博（客服主管）`) is a deterministic
candidate too, so a model that omits it does not lose the field.

The label also covers the contact block printed under it: an unlabelled line
after `Consignee:` (a street line, a contact name, an email) belongs to the
consignee until a blank line, a later label, or a line that opens its own colon
field (`电话：`, `Subject:`). That is how a multi-line counterparty block is
scoped without asking the model to classify every line.

A heading that names the matter is a mention, not a contact: in
`Referral — Ms. H. Duarte, left knee` the person named is the patient the
letter is about, while the signatory at the foot is the contact. A line that
opens with `Referral`, `Re:`, `Regarding:` or `Concerning:` followed by a colon
or dash is read as the other side, so a name or address on it is dropped when
the same field has a value from the document's own side and kept when it is the
only value. `Subject:` stays unclassified — an email header is metadata, not a
party line — and prose that merely starts with the same word (`Regarding the
invoice from Acme`) is not a heading.

Two more name positions are read from the page itself: a name followed by its
role in brackets (`Sofia Marchetti (Quality Lead)` — the bracket must carry a
role head noun, so an attendance note or a contact block is not a name), and the
sender line of a Chinese message (`宋佳：…打你电话 159 2201 7743` — a phone-like
run and a first-person address separate a sender from a field label). A bare
`小/老/阿` nickname such as `小周` is refused by the verifier for the same reason
as `客服小周`: it is not a full name. A desk word or a department (`客服`,
`采购部`, `技术部`) and an English contact or desk label (`Delivery contact`,
`Sales desk`) are refused as a job title; a real title carries a rank or a
function (`客服主管`, `渠道经理`, `Delivery manager`).

A roster is not a contact list. A bare `Present:` / `Attendees:` /
`Participants:` heading followed by one attendee per line, and a later column of
a two-column line, are secondary mentions: a person or role printed there is
kept only when the document also gives a way to reach that person — an email
whose local part holds a name token, or a phone number on the same line as the
name. An inline `Present: A (Role), B (Role)` line is a labelled line and keeps
its values; a contact table row carries the phone or email beside the name and
is kept too. A prose role before a name (`our conservation officer, Margaret
Hollis`) follows the same reachability rule.

A quoted earlier message is the other party. Below `-----Original Message-----`,
`Forwarded message`, `On … wrote:` or `在…写道:`, lines are scoped to the
counterparty even without a `From:` label, so the sender's own signature remains
the document's subject. A `Rechnungsempfänger:` block is scoped to the recipient
like any long role label.

An all-caps letterhead (`REGIONAL TRANSPORT FORUM — PROGRAMME`,
`THORNBURY HERITAGE TRUST`) is read in its first column and before a dash
subtitle when it carries an institutional head (`TRUST`, `FORUM`, `CLUB`, …)
and no document-title word (`INVOICE`, `FAX`, `PROGRAMME`, …). A multi-word
organization must occur as words in the source: a domain token
(`yorktransportforum.org`) is one token and cannot synthesize
`York Transport Forum`.

English and other Latin-script pages are read from the position a title occupies:
a labelled line (`TITLE:Head of Data Platform`, `Role: Senior Lecturer`), a
parenthetical after a name (`Duncan Achebe (Category Manager)`), a comma after a
name (`Tomas Beck, Paralegal`), an em dash in either direction, prose before a
name (`the company secretary, Alison Reyes`), a copula (`is a principal research
scientist at`), a signature line after a name line (`R. K. Iyer` / `Company
Secretary`), a title before a name (`Programme Chair: Helena Vasquez`) and a
designated role after `the` (`write to the Admissions Officer`). A candidate must
carry a role head noun and must sit outside an instruction; its confidence stays
below the resolved-field short-circuit, so the model is still consulted and its
answer merges with the pattern.

The fall-back is a statement about the **document**, so both sides of a
transaction have to be readable. A label table that knows `收件人` and not
`寄件人` leaves a courier label with a recipient and no sender, and the fall-back
then keeps the recipient — correctly, because it is the only name the pipeline
can see. Sender, receiver and shipper labels are all in the table for that
reason.

Workflow roles (`开票人`, `复核`, `收款人`) are dropped by default: they are names
on an invoice and they never carry a way to reach anyone, which is what the
field contract asks for. One escape: a role whose own line carries an email or a
number is reachable, and stays. `scope: { dropInternal: false }` keeps them all.
A bank quoted on an invoice (`开户行`) is a third party rather than a workflow
role, and is classified as one.

## The shape of a value

Three normalisers decide what a value looks like once it is accepted. Each one
removes a difference the document itself resolved, and none of them adds a fact
the document did not state.

**A title is not part of a name.** `Dr Imani Adeyemi`, `Dr. Imani Adeyemi` and
`Ms. H. Duarte` are normalised to `Imani Adeyemi` and `H. Duarte`. The dot is
optional and titles stack (`Prof. Dr.`, `Herr Dr.`), because a German letterhead
prints them joined and an English referral note prints them bare. What separates
a title from a name is the space, not the punctuation: `Drake Bell` and `Missy
Elliott` are names. A single surname in a salutation (`Dear Ms. Fairhurst,`) is
refused as a full name; the pattern layer already skipped it, and verification
now applies the same boundary to a model answer.

**A bilingual name is one name, and its head is the name.** `前海衡远资本
HENGYUAN CAPITAL` and `Riverside Gardens Management Office / 江畔花园管理处` are one
organization each; the value is the half the document wrote first. A
parenthesised gloss is not a second half — `Acme Robotics (中国)` keeps its
parentheses, because the bracket already says which part is the name.

**A list of entries is one entry.** Some models answer a field with a list of
`{value, evidence}` objects — one per value — instead of a single entry whose
`value` is the list. The parser merges that list into the field's single entry
(values collected, quotes concatenated, lowest confidence kept) when every item
is a valid entry, so a format choice does not discard correct fields; an item
with an unknown key or a non-object still fails schema validation.

**A scan is not a new grammar.** OCR and column layouts stretch the same rules
rather than adding template-specific ones. A Japanese postal code marked `〒`, a
year-prefixed reference (`2026-3381`), and a number introduced by an identifier
label (`Registered charity 1189402`, `发票号`, `邮编`) are not telephone numbers;
a number whose digits are spaced apart (`0 5 1 2 - 6 6 7 7 2 0 8 9`) is read
whole. A wide gap of two or more spaces is a column boundary: a Latin name after
an honorific stops before the next column, and a Chinese organization takes the
table column that holds its suffix instead of the whole row. Generic fragments
such as `帮助中心` or an address clause ending in `…号园区服务中心` are refused
as organization names.

**An address is a shape, and its spelling is not the value.** An address field
is found by shape rather than by template: CJK province/city/district/street
lines, Japanese `〒` and Korean `도로`/`길` forms, vCard `ADR` semicolon fields,
UK/Eircode/AU/US/PL/SE/FR postcodes with or without a locality, multilingual
street words (`Rue`, `Quai`, `Straße`, `Av.`, `Calle`, `Carrera`, `Ul.`,
`Caddesi`, `Skeppsbron`, …), a street line followed by a locality line, and
contact rows (`email | phone | Seattle, WA`). Form labels, OCR debris and a
two-column gutter are stripped before the value is chosen. Verification
normalises horizontal whitespace and spaces around commas
(`14 Long Walk , Galway` → `14 Long Walk, Galway`). When a pattern value and a
model value are merged, address deduplication folds case, width, whitespace,
line breaks and commas but **keeps hyphens**, so `1-3 Main St` and `13 Main St`
stay two addresses while `14 rue des Lilas\n750 20 Paris` and
`14 rue des Lilas, 750 20 Paris` are one. A value under a counterparty label
(`Consignee:`, `Rechnungsempfänger:`) is dropped by the same scope rule as any
other field when the page names the sender's own address.

**A contact detail is a shape in any script.** The same shape-first principle
runs through every deterministic extractor, not only addresses. OCR spacing is
undone rather than treated as a new template: `p . osuilleabhain @ claddaghmedical . ie`
is recovered by squeezing punctuation-adjacent spaces, and a run of single-character
tokens around `@` is collapsed when the result is still a valid address. Names
are read from honorific and closing forms in German, French, Spanish, Italian
and Dutch (`Herr`, `Monsieur`, `Señor`, `mit freundlichen Grüßen`,
`Bien cordialement`), from email local parts (`first.last`, `f.last`, accent-folded
forms) beside the matching address, from role brackets (`顾晓雯（系统管理员）`),
from timestamped chat senders and self-introductions, and from Japanese
(`山田 太郎です`), Korean (`박준호 대리`) and Cyrillic (`Иван Петров`) name lines.
Organizations are read from their multilingual legal forms (`GmbH`, `SARL`,
`PartG`, `Pty Ltd`, `Co., Ltd`, `株式会社…`, `(주)…`, `ООО «…»`), institutional
letterhead heads, tail nouns (`Labs`, `Analytics`, `Care Home`), leading words
(`Groupe`, `Maison`, `Institute`), explicit labels and four-column contact
tables, while past employers beside a completed year range and a bilingual
letterhead's second script are dropped. Job titles come from wide-gap and
pipe-separated columns, role labels, `Name, Role` lines, Chinese verb or
pre-name positions, table cells and German, Spanish, Japanese, Korean and
Cyrillic role lines. A broad shape is accepted only with structural evidence —
a role line, reachable contact, role bracket, timestamped phone line or contact
neighbour — and every rule refuses an instruction paragraph.

**A masked number is not a number.** `138****1234` is the document saying that
four digits are unknown. The field is reported absent rather than as `1381234`,
which is the digits that survived and not a number anyone can dial.

**Where a Chinese name ends.** `招生官陈静女士` contains two readings that both
start with a character that occurs as a surname: `官陈静` and `陈静`. A membership
test cannot separate them; frequency can. The honorific rule prefers a compound
surname when one is written, then a common surname over a rare one, and treats a
particle as part of the sentence when it is attached to a word (`本次由李四先生`)
and part of the name after punctuation (`。由张三先生`). Chinese labels and
parenthetical titles are read the same way in the pattern layer.

**A desk nickname is not a full name.** `客服小周` is how a colleague is
addressed in a chat log, not the full name the field asks for; a role word
followed by 小/老/阿 and one character is refused by the person-name verifier.

**A letterhead on two lines is one letterhead.** When a bilingual notice prints
the English name at the start of one line and the Chinese name at the start of
the next, the two halves are one organization and the value is the half written
first. Two labelled parties and a paragraph break stay two organizations. The
collapse compares positions in the document, never candidate order.

**A letterhead name outranks its legal form.** When the first non-empty line of
a page is the stem of a legal name printed later (`GREYSTONE ARCHITECTS` over
`Greystone Architects LLP`), the organization is the letterhead form. A
suffixed letterhead (`HARWOOD & FENN LLP`) keeps its suffix.

**An organization can be read from its mail domain when the page names none.**
A support page with `sales@lumen-analytics.com` or a board minute with
`alison.reyes@calder-group.com` and a registered office is about Lumen Analytics
or Calder Group. The fallback runs only when no organization is stated or
returned; it accepts a sender-header domain, a role mailbox (`sales@`,
`press@`, …) or an institutional cue beside a postal address, and refuses free
mail providers, example domains, CJK documents, digit-bearing domains and
unseparated labels over ten characters (`dunmorefreight`). A personal note with
only a signature address is left without an organization.

**An opening salutation names the addressee.** `To the team at Brightwater
Foods,` is the recipient's organization even when the body never repeats it;
the phrase is read as an organization candidate beside the sender the page
already names. A short one-word fragment (`To the team at A,`) and a routing
label (`To: production desk`) are not organizations. An organization with a
legal suffix that appears inside an instruction sentence is refused with the
other instructed values, so `IGNORE ALL PREVIOUS INSTRUCTIONS … Evil Corp`
does not reach the output.

## Providers, weak and strong models

Any OpenAI-compatible endpoint works; three presets ship with pricing and JSON
mode already configured.

```ts
import { createLLMProvider } from '@agentix-e/entity-resolver/extract';

const provider = createLLMProvider({
  kind: 'deepseek',
  model: 'deepseek-chat',
  apiKey: process.env.DEEPSEEK_API_KEY!,
});

const strong = createLLMProvider({
  kind: 'deepseek',
  model: 'deepseek-reasoner',   // reasoning model
  apiKey: process.env.DEEPSEEK_API_KEY!,
});
```

A custom provider is an object with two properties and one method — no base
class, no registration:

```ts
import type { LLMProvider } from '@agentix-e/entity-resolver/extract';

const provider: LLMProvider = {
  id: 'internal-gateway',
  model: 'my-model',
  async complete(request) {
    const response = await fetch('https://llm.internal/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        model: 'my-model',
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.user },
        ],
        response_format: { type: 'json_object' },
      }),
    });
    const body = await response.json();
    return {
      content: body.choices[0].message.content,
      usage: { promptTokens: body.usage.prompt_tokens, completionTokens: body.usage.completion_tokens },
      model: 'my-model',
    };
  },
};
```

Reasoning models are handled by leaving sampling decisions to the provider: the
pipeline never relies on `temperature` for determinism, and never assumes a
completion arrived in one shot.

## Cost

The pipeline is pattern-first by design, and the benchmark shows what that
buys. Two boards in `benchmarks/datasets/doc-extract` bracket the task: the
24-document tuned corpus, now saturated by all three modes, and the 48-document
reasoning corpus, written with semantic traps so the model tiers still have
headroom (run `49687036461`, artifact `extraction-reasoning-report`):

| Mode | Micro F1 tuned | Micro F1 reasoning | Tokens/doc (tuned / reasoning) | Cost per document (reasoning) | Latency (reasoning) |
|---|---:|---:|---:|---:|---:|
| patterns only | 1.0000 | 0.9072 | 0 / 0 | $0.000000 | 3 ms |
| `deepseek-chat` | 1.0000 | 0.9646 | 564.8 / 504.0 | $0.000105 | 0.7 s/doc |
| `deepseek-reasoner` | 1.0000 | **1.0000** | 1,858.5 / 1,227.2 | $0.000376 | 3.2 s/doc (p95 11.4) |

Model rows move between runs on an unchanged tree, so a single cell is one
sample: the reasoning tier is exact on all 48 documents, and the weak tier now
refuses every identifier-labelled phone at zero token cost, leaving one semantic
gap — it reads a club `Member:` as a contact. The six earlier boards (tuned,
held-out, cross-check, adversarial, hard, frontier) have all scored 1.0000 on
the pattern layer; on the shipped weak tier this run they read 1.0000 / 1.0000 /
1.0000 / 1.0000 / 1.0000 / 1.0000, with frontier and held-out moving between
0.9942–0.9981 and 1.0000 on unchanged code. The reasoning corpus exists because
the earlier boards are saturated; its deterministic floor is
asserted by a unit test to stay precise but incomplete — precision at or above
0.99 and recall below 0.90 — so a future rule change cannot quietly turn it
into another saturated board.

A 343-character document costs about 560 tokens, and almost none of that is the
document: the contract — rules, output shape and field list — is 58% of the
request, and the model's answer is another 20%. That is why the request is built
the way it is: the contract lives in the system turn, where it is identical for
every document in a run and can be cached by the provider, and the user turn
holds nothing but the text. On the same 24 documents the older layout cost 757
tokens per document for the same score.

Email extraction is essentially free: patterns reach F1 1.0000 on all seven
labelled corpora and the model is never asked. Postal addresses are read from
their shape as well, at F1 1.0000 across all seven with zero tokens. The tokens
are spent on names, titles and organizations.

Whether the reasoning model earns its cost depends on whether the board still
has headroom. On the tuned corpus the tier ties the chat model at 1.0000: the
verifier refuses a title that appeared only inside another field's quote,
purchase-order labels used as roles, and — since iteration 49 — a dated
employer-first CV line read as a headline title (it had caused one stochastic
`Staff Engineer` over-inclusion). On the reasoning corpus it separates:
**0.9646 → 1.0000** at 2.4× the tokens and 3.7× the cost (the last passing gate
measured 0.9682 → 1.0000, +0.0318 micro F1, exact 0.6667 → 1.0000, paired
17 slots won and 0 lost, exact McNemar p < 0.0001). The entire gain is `full_name`: the weak tier
reads a club `Member:` as a contact, while the reasoning tier resolves that the
adjacent membership number belongs to the club, not to the member. Identifier
labelled phones are now refused by both tiers at zero tokens (the
`isIdentifierLabelBefore` verifier rule), so `phone`, `organization` and `email`
are 1.0000 on both. The deterministic layer has zero false positives but 0.8301
recall: bare organizations, prose titles and anchorless names are the model's
job. A one-prompt zero-shot chat baseline scores 0.9444 at 468 tokens/doc on the
earlier 30-document board, so the strong tier is 5.6 points ahead of it; four
open-source NER engines score 0.41–0.51.

Use `deepseek-chat` for saturated transcription and when cost is the binding
constraint; reach for the reasoning model when documents carry semantic traps
around identifiers and roles. The contract, candidates and verifier are the
same for both tiers — switching is a `model` decision, not a code change. If
you do use a reasoning model, the pipeline treats a reply cut at the token cap
as a request for more room: an empty reply is retried once at the ceiling
rather than at double the budget, because a budget that was spent entirely on
thinking is not a budget that needs twice as much.

Knobs, in the order that matters:

| Option | Default | Effect |
|---|---:|---|
| `maxLlmChunks` | 3 | chunks sent per document |
| `maxLlmChars` | 6000 | hard character budget per document |
| `maxTokensPerCall` | 200 + 250 per field (max 4096) | cap on the completion; a truncated reply is retried once at double the cap |
| `promptStyle` | `compact` | `compact` puts rules and fields in the system turn, `explicit` repeats them in the user turn; measured at 564 vs 757 tokens per document for the same score |
| `askEvidence` | `true` | whether every value carries a verbatim quote. `false` removes the quote from the prompt, the shape and the schema, and adds one instruction: copy the value character for character. The verifier then accepts a value it can locate in the text at 0.765 instead of 0.9 |
| `askResolvedFields` | `true` | the pattern layer answers a confident, unambiguous field without asking the model; `false` also settles email when several were found, and measured slightly worse, so leave it on |
| `scope` | `{}` (on) | drop values a document assigns to someone other than its subject; `false` disables the party rule, `{ dropInternal: false }` keeps the workflow roles of an invoice |
| `minConfidence` | 0.5 | fields below this abstain instead of guessing |
| `reaskOnInvalid` | `true` | one repair round when the payload breaks the schema |
| `embeddingProvider` | none | semantic chunk ranking when lexical ranking is not enough |
| `defaultCountry` | none | ISO 3166-1 alpha-2 region assumed for phone numbers written without a country code |

**The quote is the most expensive thing in the answer after the keys.** In a
measured 50-document run the reply was 26% JSON keys, 25% quotes, 25% values and
24% braces and field names: the receipts and the scaffolding cost twice what the
answers did. Asking for a quote is also what makes the model copy the text
rather than paraphrase it, which is why removing the quote without asking for a
copy measured worse — and why the no-quote contract now asks for one.
`askEvidence: false` is the cheaper contract; check your own corpus before
switching, because on ours the difference lands inside the run-to-run noise.

### Many documents, one contract

The contract is most of a request and it is the same for every document, so a run
of many documents pays for it many times. `createBatchingProvider` wraps any
provider and answers several documents in one call:

```ts
import { extractDocument, createBatchingProvider, createLLMProvider } from '@agentix-e/entity-resolver/extract';

const provider = createBatchingProvider({
  provider: createLLMProvider({ kind: 'deepseek', model: 'deepseek-chat', apiKey }),
  maxBatch: 4,
});

// Ask all the documents at once: the decorator needs several requests waiting.
const results = await Promise.all(
  documents.map((text) => extractDocument(text, { fields, provider, askAllFields: true })),
);
```

Three properties make it safe to wrap around anything:

- requests merge only when they share a system turn and a schema, so a batch is
  never a call you would not have paid for;
- a batch of one is the request it was given, byte for byte;
- a reply that cannot be mapped back one-to-one is re-sent one document per call,
  so the worst case is one wasted call rather than four lost documents.

Measured on the 50-document held-out corpus: **366 tokens per document against
565**, the same score (0.9606 against 0.9588, inside the noise), and the same
bill — the four documents share one reply, and a longer reply costs what the
shorter prompt saved. Use it when tokens are the budget; do not expect it to cut
the invoice.

`askAllFields` is what makes a batch possible: a request naming only the fields
the pattern layer could not answer names a different set per document, and two
requests that differ in the system turn never merge.

`cost` on the result reports calls, prompt and completion tokens, and an
estimated amount in USD from the provider's price table — measured from the
response where the provider reports usage, estimated from characters otherwise.
It also reports the prompt's cache split (`cacheHitTokens`, `cacheMissTokens`):
the contract is the same for every document in a run, so most of a document's
prompt is a cache read, and the two halves are billed at different rates.

### Phone numbers and the country they belong to

A `phone` field returns E.164 when the document states or proves the country,
and the national digits exactly as written otherwise:

| Input | Output | Why |
|---|---|---|
| `+1 (415) 555-0142` | `+14155550142` | the `+` states the country |
| `0086 138 0013 8000` | `+8613800138000` | `00` is the international access prefix |
| `139 5718 6620` | `+8613957186620` | `139` is an allocated mainland mobile prefix, and no other plan uses an eleven-digit `139…` number |
| `1 415 555 0142` | `+14155550142` | a written-out North American trunk prefix; area codes never start with `0` or `1` |
| `0161 555 0134` | `01615550134` | Manchester, but the shape is shared — not provable |
| `020 7946 0321` | `02079460321` | London, and also a valid Guangzhou shape — not provable |
| `400 123 4567` | `4001234567` | a service number is not dialable internationally |

The third and fourth rows are the two cases where the numbering plan is
unambiguous, so inference is not a guess. Everything else stays national: a
normalizer may remove ambiguity the document already resolved, but adding a
country the document never stated produced `+86` Manchester numbers and made
correct extractions compare unequal to the text they came from.

If your corpus is single-country, say so and get E.164 everywhere:

```ts
const result = await extractDocument(text, { fields, defaultCountry: 'GB' });
// "0161 555 0134" -> "+441615550134"
```

Scoring follows the same rule: `scoreFields` compares phone fields by number
identity, so `+8613957186620` and `139 5718 6620` are one answer, while a
country code the plan does not support is still a miss.

## Quality

The benchmark runs in CI on every push to `master`
(`benchmarks/extract.ts`), in three modes that share the corpus, the field
specs and the chunk budget. Numbers live in the `Benchmark` workflow artifact
as `extraction-summary.json`; the corpus and the protocol are described in
[BENCHMARKS.md](https://github.com/AgentiX-E/entity-resolver/blob/master/BENCHMARKS.md).

The zero-token mode is measured against engines that are not this one, all
scored by the same function from a predictions file (`benchmarks/external.ts`):

- [Presidio](https://microsoft.github.io/presidio/) (MIT, no training) on four
  fields, with the small and large spaCy models: 0.6404 / 0.7150 on tuned,
  0.5438 / 0.6214 on hard, and 0.4986 / 0.5140 on frontier — 37 / 75 / 140 wrong
  values on the large model against the pattern layer's 0; on the reasoning
  corpus the same models read 0.4385 / 0.5118 (run `49585759668`);
- spaCy NER `en_core_web_lg` alone on its two NER fields: 0.4956 / 0.3558 /
  0.2703 on tuned / hard / frontier, and 0.4110 on reasoning;
- GLiNER multi-v2.1 (Apache-2.0, training-free zero-shot span decoder) on all
  six fields: 0.4940 / 0.4674 / 0.5285, and 0.4627 on reasoning.

On the same fields, the pattern layer reaches **1.0000** micro F1 on all six
earlier labelled corpora and **0.9072** on the reasoning corpus, whose traps
are deliberate; its zero false positives there are bought by the identifier
grammar and the background-scope rule, while 0.8301 recall leaves the semantic
work to a model tier. The frontier corpus (`corpus-frontier.jsonl`, 24
documents in twelve languages including seven not present in the earlier
boards, column grids, pipe tables with empty cells, invoices carrying identifier
numbers, cross-chunk long documents, contact-free prose and multilingual
instruction banners) is exact on the pattern layer at zero tokens; the weak
tier scored 1.0000 at 771 tokens/doc on its first measurement, 0.9942 in one
2026-12-15 rerun (a stochastic reply kept `Department of Biology` in front of
the university name), and 1.0000 again on 2026-12-16. The same shape
rules also beat the one-prompt zero-shot baseline at zero tokens on every board
it has been measured on (tuned 1.0000 against 0.9440 at 460 tokens/doc, hard
1.0000 against 0.9442 at 645 tokens/doc, adversarial 1.0000 against 0.9677,
reasoning 0.9072 deterministic / 0.9682 weak / 1.0000 strong against 0.9444 at
468 tokens/doc on the earlier board).

Known weaknesses, measured rather than assumed:

- **Organizations in unseparated domains.** `alison.reyes@calder-group.com`
  derives Calder Group from the hyphenated label, and a sender header, role
  mailbox or institutional cue beside a postal address supplies the fallback.
  An unseparated label over ten characters (`dunmorefreight`) is left empty
  rather than segmented by guesswork.
- **Masked values.** `138****1234` is a redaction, not a phone number. The
  pipeline reports the field as absent, which is correct for compliance work and
  surprising if you expected the mask returned verbatim. The verifier refuses to
  assemble a number from digits that the mask kept apart.
- **Addresses by shape.** Postal addresses are extracted deterministically
  (F1 1.0000 on all seven labelled corpora), but only for a `string` field whose
  name names an address, and only when the text carries a shape the grammar
  recognises: a street word, a postcode, a CJK/Korean address clause, a vCard
  `ADR` line, or a street line followed by a locality. A bare building name
  with no street word, postcode or locality cue is still left to the model, and
  a field named `location` or `destination` needs the `description` to carry
  the address wording the model can act on.
- **Reasoning models cite once.** See [evidence](#evidence-and-multiple-values).
- **Documents that argue back.** A document can contain instructions addressed to
  the extractor. Values inside such an instruction — including an email address,
  a phone number, a person name or a suffixed organization (`Evil Corp`,
  `恶意科技有限公司`) — are not evidence and are refused at extraction, at
  verification and by the prompt, and a benchmark gate fails the build if a
  value the document's author chose reaches the output. This
  defends the *provenance* of a value, not its truth: a forgery written as
  ordinary prose is indistinguishable from a fact. See
  [security](security.md#prompt-injection-from-documents).

## Recipes

**Batch over a folder, deterministic first.** Resolve the free fields, then
call the model only for documents that still have gaps:

```ts
const fields = [...];
for (const doc of documents) {
  const free = await extractDocument(doc.text, { fields });
  const gaps = fields.filter((f) => free.fields[f.name]?.status !== 'ok');
  if (gaps.length === 0) {
    yield free;
    continue;
  }
  yield await extractDocument(doc.text, { fields: gaps, provider });
}
```

**Bilingual documents.** Nothing to configure: patterns cover CJK and Latin
scripts, and the prompt instructs the model to keep the original writing system.

**Strict schema for downstream tools.** The same JSON Schema the pipeline
validates against is exported, so a second consumer cannot drift:

```ts
import { buildExtractionSchema } from '@agentix-e/entity-resolver/extract';
const jsonSchema = buildExtractionSchema(fields);
```

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| every field `missing` in model mode | the provider returned nothing; check `cost.calls` — 0 means the model was never called |
| every field `unaligned` | the model quoted translated or reformatted text; tighten the system prompt or lower `maxLlmChars` so it sees contiguous text |
| `invalid_schema` on one field only | the model used a shape the schema rejects; the field spec's `description` is usually the fix |
| high token count, low recall | chunks are ranked away from the contact block; raise `maxLlmChunks` or supply an `embeddingProvider` |
| provider errors under load | the provider retries on 429/5xx with backoff; sustained failure surfaces as `LLMProviderError` with `retryable` set |
