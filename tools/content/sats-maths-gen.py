import json
from fractions import Fraction as F

def c(n):  # 12345 -> "12,345"
    if isinstance(n, F):
        n = float(n)
    if float(n).is_integer():
        return f"{int(n):,}"
    s = f"{n:.10f}".rstrip('0').rstrip('.')
    a, b = s.split('.')
    return f"{int(a):,}.{b}"

def plain(n):
    if isinstance(n, F) and n.denominator != 1:
        return f"{n.numerator}/{n.denominator}"
    n = float(n)
    if n.is_integer():
        return str(int(n))
    return f"{n:.10f}".rstrip('0').rstrip('.')

def frac_alts(x):
    x = F(x)
    out = []
    if x.denominator == 1:
        return [str(x.numerator)], []
    simp = f"{x.numerator}/{x.denominator}"
    out.append(simp)
    if x > 1:
        w = x.numerator // x.denominator
        r = x - w
        out.insert(0, f"{w} {r.numerator}/{r.denominator}")
    d = x.denominator
    while d % 2 == 0: d //= 2
    while d % 5 == 0: d //= 5
    if d == 1:
        out.append(plain(float(x)))
    return out[:1], out[1:]

def fill(expr, ans, anyform=False, sentence=None, expl=''):
    q = {"type": "fill", "sentence": sentence or f"{expr} = _____", "marks": 1}
    if isinstance(ans, F) and ans.denominator != 1 and '/' not in (expr or ''):
        q["answer"] = plain(float(ans)); q["alternatives"] = []
    elif isinstance(ans, F) and ans.denominator != 1:
        main, alts = frac_alts(ans)
        q["answer"] = main[0]; q["alternatives"] = alts
    else:
        q["answer"] = c(ans) if float(ans) >= 1000 else plain(ans); q["alternatives"] = []
    if anyform: q["anyForm"] = True
    if expl: q["explanation"] = expl
    return q

def longmult(a, b):
    t, u = divmod(b, 10)
    r1, r2 = a * u, a * t * 10
    assert r1 + r2 == a * b
    return {"type": "method", "question": f"{c(a)} × {b} =", "answer": c(a * b), "alternatives": [], "marks": 2,
            "method": f"{c(a)} × {u} = {c(r1)}\n{c(a)} × {t*10} = {c(r2)}\n{c(r1)} + {c(r2)} = {c(a*b)}",
            "markScheme": f"Long multiplication (or a grid or partitioning method) that is complete, with no more than one arithmetic error: {c(a)} × {u} and {c(a)} × {t*10} (the tens row needs the place-holder zero, or × {t*10}), then added.",
            "explanation": f"Multiply by the ones ({u}), then by the tens ({t*10}), then add the two rows."}

def longdiv(a, b):
    q = a // b
    assert q * b == a
    steps, rem, parts = [], a, []
    for p in (1000, 100, 10, 1):
        k = (rem // (b * p)) * p
        if k:
            steps.append(f"{b} × {c(k)} = {c(b*k)}, and {c(rem)} − {c(b*k)} = {c(rem - b*k)}")
            rem -= b * k; parts.append(k)
    steps.append(" + ".join(c(x) for x in parts) + f" = {c(q)}")
    return {"type": "method", "question": f"{c(a)} ÷ {b} =", "answer": c(q), "alternatives": [], "marks": 2,
            "method": "\n".join(steps),
            "markScheme": f"Long division, short division or chunking that is complete, with no more than one arithmetic error (for example taking away multiples of {b} until nothing is left, then adding up how many {b}s).",
            "explanation": f"Check it: {c(q)} × {b} = {c(a)}."}

def paper(items):
    out = []
    for i, q in enumerate(items):
        q = dict(q); q["n"] = i + 1; out.append(q)
    assert len(out) == 36, len(out)
    marks = sum(q["marks"] for q in out)
    assert marks == 40, marks
    return out

P1_fill = [
    fill("4,327 + 1,000", 5327),
    fill("72 ÷ 8", 9),
    fill("1,000 − 365", 635),
    fill("7 × 8 × 10", 560),
    fill("45,230 + 3,718", 48948),
    fill("6,000 − 2,547", 3453),
    fill("345 × 100", 34500),
    fill("7,200 ÷ 100", 72),
    fill(None, 525, sentence="_____ = 800 − 275"),
    fill("23 × 6", 138),
    fill("15 + 6 × 4", 39, expl="Multiply before adding: 6 × 4 = 24, then 15 + 24 = 39."),
    fill("8² + 10", 74, expl="8² means 8 × 8 = 64. Then 64 + 10 = 74."),
    fill("4.7 + 3.85", F(855, 100)),
    fill("12.4 − 5.68", F(672, 100)),
    fill("1,962 ÷ 6", 327),
    fill("3,264 × 7", 22848),
    fill("0.6 × 9", F(54, 10)),
    fill("3.45 × 10", F(345, 10)),
    fill("5/8 − 1/4", F(5, 8) - F(1, 4), True, expl="1/4 = 2/8, so 5/8 − 2/8 = 3/8."),
    fill("2/5 + 1/3", F(2, 5) + F(1, 3), True, expl="Use fifteenths: 6/15 + 5/15 = 11/15."),
    fill("25% of 360", 90, expl="25% is a quarter: 360 ÷ 4 = 90."),
    fill("3/4 × 2/5", F(3, 4) * F(2, 5), True, expl="Multiply the tops and the bottoms: 6/20, which simplifies to 3/10."),
    fill("1/3 × 270", 90, True),
    fill("3 1/4 + 2 2/3", F(13, 4) + F(8, 3), True, expl="Add the wholes (5), then the fractions: 3/12 + 8/12 = 11/12. So 5 11/12."),
    fill("9.1 ÷ 100", F(91, 1000)),
    fill("4³", 64, expl="4³ means 4 × 4 × 4 = 64."),
    fill("2,000 − 1,268 + 45", 777),
    fill("2.35 × 6", F(141, 10)),
    fill("60% of 45", 27, expl="10% of 45 is 4.5, so 60% is 6 × 4.5 = 27."),
    fill("2/3 ÷ 4", F(2, 3) / 4, True, expl="Dividing by 4 makes each part 4 times smaller: 2/12, which simplifies to 1/6."),
    fill("1 − 0.375", F(625, 1000)),
    fill("4 × 2/7", 4 * F(2, 7), True, expl="4 × 2/7 = 8/7, which is 1 1/7."),
]
P1_m = [longmult(3427, 26), longdiv(6552, 24), longmult(1754, 43), longdiv(9408, 32)]
P2_fill = [
    fill("3,045 + 600", 3645),
    fill("63 ÷ 9", 7),
    fill("10,000 − 1", 9999),
    fill("50 × 30", 1500),
    fill("27,814 + 6,509", 34323),
    fill("8,103 − 4,256", 3847),
    fill("0.47 × 100", 47),
    fill("3,600 ÷ 1,000", F(36, 10)),
    fill(None, 544, sentence="456 + _____ = 1,000"),
    fill("54 × 7", 378),
    fill("(12 + 8) × 3", 60, expl="Brackets first: 12 + 8 = 20, then 20 × 3 = 60."),
    fill("100 − 6 × 9", 46, expl="Multiply first: 6 × 9 = 54, then 100 − 54 = 46."),
    fill("6.08 + 12.7", F(1878, 100)),
    fill("20 − 7.35", F(1265, 100)),
    fill("4,368 ÷ 8", 546),
    fill("2,709 × 6", 16254),
    fill("0.08 × 6", F(48, 100)),
    fill("5² + 3³", 52, expl="5² = 25 and 3³ = 27, so 25 + 27 = 52."),
    fill("7/10 − 2/5", F(7, 10) - F(2, 5), True, expl="2/5 = 4/10, so 7/10 − 4/10 = 3/10."),
    fill("1/4 + 5/6", F(1, 4) + F(5, 6), True, expl="Use twelfths: 3/12 + 10/12 = 13/12, which is 1 1/12."),
    fill("10% of 3,450", 345),
    fill("2/3 × 3/8", F(2, 3) * F(3, 8), True, expl="6/24, which simplifies to 1/4."),
    fill("3/5 × 40", 24, True),
    fill("2 1/2 − 1 3/4", F(5, 2) - F(7, 4), True, expl="As quarters: 10/4 − 7/4 = 3/4."),
    fill("72.3 ÷ 10", F(723, 100)),
    fill("15% of 80", 12, expl="10% of 80 is 8 and 5% is 4, so 15% is 12."),
    fill("1,440 ÷ 12", 120),
    fill("4.6 × 7", F(322, 10)),
    fill("3/8 ÷ 3", F(3, 8) / 3, True, expl="3/8 ÷ 3 = 3/24, which simplifies to 1/8."),
    fill("9 − 4.27", F(473, 100)),
    fill("5 × 3/4", 5 * F(3, 4), True, expl="5 × 3/4 = 15/4, which is 3 3/4."),
    fill("999 + 99 + 9", 1107),
]
P2_m = [longmult(2736, 54), longdiv(8184, 31), longmult(5307, 38), longdiv(7038, 46)]

def build(fills, ms):
    items = list(fills)
    for pos, m in zip([17, 24, 30, 35], ms):   # 0-based: questions 18, 25, 31, 36
        items.insert(pos, m)
    return paper(items)

paper1, paper2 = build(P1_fill, P1_m), build(P2_fill, P2_m)

# Check every fill answer by evaluating the expression
import re
def ev(expr):
    e = expr.replace(',', '')
    m = re.match(r'^(\d+(?:\.\d+)?)% of (\d+(?:\.\d+)?)$', e)
    if m: return F(m.group(1)) * F(m.group(2)) / 100
    store = []
    def keep(v):
        store.append(v); return f"S[{len(store)-1}]"
    e = re.sub(r'(\d+) (\d+)/(\d+)', lambda m: keep(F(int(m[1])) + F(int(m[2]), int(m[3]))), e)
    e = re.sub(r'(\d+)/(\d+)', lambda m: keep(F(int(m[1]), int(m[2]))), e)
    e = re.sub(r'(?<!S\[)(\d+(?:\.\d+)?)', lambda m: keep(F(m[1])), e)
    e = e.replace('×', '*').replace('÷', '/').replace('−', '-').replace('²', '**2').replace('³', '**3')
    return F(eval(e, {'S': store}))
for q in paper1 + paper2:
    if q['type'] == 'fill' and q['sentence'].endswith('= _____'):
        expr = q['sentence'][:-8]
        got = ev(expr)
        a = q['answer']
        a = a.replace(',', '')
        want = (F(int(a.split()[0])) + F(a.split()[1])) if ' ' in a else F(a)
        assert want == got, (expr, a, got)

# ── Show your method topic (Maths subject)
def word(question, answer, method, scheme, expl, alts=None, anyform=False, marks=2):
    q = {"type": "method", "question": question, "answer": answer, "alternatives": alts or [], "marks": marks,
         "method": method, "markScheme": scheme, "explanation": expl}
    if anyform: q["anyForm"] = True
    return q

assert F("28") * F("3.65") == F("102.2")
assert 1350 // 12 == 112
assert 20 - 3 * F("4.75") == F("5.75")
assert 50 - (F("18.6") + F("23.75")) == F("7.65")
assert 240 - 240 * F(3, 5) == 96
assert 64 * F(3, 4) == 48
assert 1500 - 6 * 175 == 450
assert 3 * 14 + 5 * 8 == 82
assert ((46 - 30) // 2) * 15 == 120
assert 4 * 27 - (18 + 32 + 25) == 33
assert 1000 % 24 == 16
assert F(300, 4) * 10 == 750
assert F("10.80") / 24 == F("0.45")
assert 4 * F("2.70") == F("10.8")
WORD = [
    word("A school buys 28 boxes of pencils. Each box costs £3.65. How much does the school spend altogether?", "102.20", "28 × £3.65:\n28 × 3 = 84\n28 × 0.65 = 18.20\n84 + 18.20 = £102.20\n(or 365p × 28 = 10,220p = £102.20)",
         "Multiplying 28 by 3.65 (or 365p) correctly set out, with no more than one arithmetic error.", "Multiply the price of one box by the number of boxes.", ["£102.20", "102.2", "10220p"]),
    word("A farmer packs 1,350 eggs into boxes of 12. How many boxes can he fill completely?", "112", "1,350 ÷ 12:\n12 × 100 = 1,200, and 1,350 − 1,200 = 150\n12 × 12 = 144, and 150 − 144 = 6\nSo 112 boxes, with 6 eggs left over.",
         "Dividing 1,350 by 12 with no more than one arithmetic error (an answer of 112.5 or 112 r 6 shows a correct method).", "1,350 ÷ 12 = 112 remainder 6. Only full boxes count, so the answer is 112."),
    word("Ali has £20. He buys 3 books that cost £4.75 each. How much change does he get?", "5.75", "3 × £4.75 = £14.25\n£20 − £14.25 = £5.75",
         "Both steps: finding the cost of 3 books (3 × 4.75) and subtracting from £20, with no more than one arithmetic error.", "Find the total cost first, then take it away from £20.", ["£5.75", "575p"]),
    word("A cyclist rides 18.6 km on Monday and 23.75 km on Tuesday. Her target for the two days is 50 km. How much further does she need to ride?", "7.65", "18.6 + 23.75 = 42.35 km\n50 − 42.35 = 7.65 km",
         "Adding the two distances and subtracting from 50, with no more than one arithmetic error. Lining up the decimal points matters.", "Add the two days together, then find the difference from 50 km.", ["7.65 km", "7.65km"]),
    word("There are 240 children in a school. 3/5 of them have school dinners. How many children do not have school dinners?", "96", "1/5 of 240 = 240 ÷ 5 = 48\n3/5 = 3 × 48 = 144 have school dinners\n240 − 144 = 96\n(or 2/5 of 240 = 2 × 48 = 96)",
         "Finding 3/5 of 240 and subtracting, or finding 2/5 of 240, with no more than one arithmetic error.", "If 3/5 have school dinners, 2/5 don't: 2 × 48 = 96."),
    word("A coat costs £64. In a sale, the price is reduced by 25%. What is the sale price?", "48", "25% of £64 = £64 ÷ 4 = £16\n£64 − £16 = £48\n(or 75% of £64 = £48)",
         "Finding 25% of 64 and subtracting it, or finding 75% of 64, with no more than one arithmetic error.", "25% is a quarter. Take a quarter off the price.", ["£48", "48.00", "£48.00"]),
    word("A bottle holds 1.5 litres of juice. Mia pours out 6 glasses of 175 ml. How much juice is left, in millilitres?", "450", "1.5 litres = 1,500 ml\n6 × 175 = 1,050 ml\n1,500 − 1,050 = 450 ml",
         "Converting 1.5 litres to 1,500 ml, multiplying 175 by 6 and subtracting, with no more than one arithmetic error.", "Change litres to millilitres first, so both amounts use the same unit.", ["450 ml", "450ml"]),
    word("Concert tickets cost £14 for adults and £8 for children. How much do tickets cost for 3 adults and 5 children?", "82", "3 × £14 = £42\n5 × £8 = £40\n£42 + £40 = £82",
         "Working out both costs and adding them, with no more than one arithmetic error.", "Work out the adults and the children separately, then add.", ["£82", "£82.00"]),
    word("A rectangle has a perimeter of 46 cm. Its length is 15 cm. What is its area?", "120", "Two lengths: 2 × 15 = 30 cm\n46 − 30 = 16 cm for the two widths\nWidth = 16 ÷ 2 = 8 cm\nArea = 15 × 8 = 120 cm²",
         "Finding the width (8 cm) from the perimeter and multiplying by the length, with no more than one arithmetic error.", "Find the missing width from the perimeter first, then multiply length × width.", ["120 cm²", "120cm²", "120 cm2", "120cm2", "120 square cm"]),
    word("The mean of four numbers is 27. Three of the numbers are 18, 32 and 25. What is the fourth number?", "33", "Total of all four = 4 × 27 = 108\n18 + 32 + 25 = 75\n108 − 75 = 33",
         "Finding the total (4 × 27 = 108) and subtracting the three numbers, with no more than one arithmetic error.", "The mean × how many numbers gives the total. Take away the three you know."),
    word("A shop has 1,000 sweets. It puts them in bags of 24. How many sweets are left over?", "16", "1,000 ÷ 24:\n24 × 40 = 960, and 1,000 − 960 = 40\n24 × 1 = 24, and 40 − 24 = 16\nSo 41 bags, with 16 sweets left over.",
         "Dividing 1,000 by 24 with no more than one arithmetic error, showing the remainder.", "The remainder is the number left over: 1,000 ÷ 24 = 41 remainder 16."),
    word("A recipe for 4 people uses 300 g of flour. How much flour is needed for 10 people?", "750", "For 1 person: 300 ÷ 4 = 75 g\nFor 10 people: 75 × 10 = 750 g\n(or 300 g for 4, 600 g for 8, 150 g for 2: 600 + 150 = 750 g)",
         "Scaling the recipe correctly (finding the amount for 1 or 2 people, then multiplying), with no more than one arithmetic error.", "Find the amount for one person first, then multiply.", ["750 g", "750g"]),
    word("A film starts at 6:45 pm and lasts 2 hours 25 minutes. What time does it finish?", "9:10 pm", "6:45 pm + 2 hours = 8:45 pm\n8:45 pm + 15 minutes = 9:00 pm\n9:00 pm + 10 minutes = 9:10 pm",
         "Adding the hours and minutes correctly (counting on through the hour), with no more than one error.", "Add the hours first, then the minutes, crossing the hour carefully.", ["9:10pm", "9:10", "21:10", "9.10 pm", "9.10pm", "9.10", "21.10"]),
    word("Mum buys 4 packs of cans. Each pack has 6 cans and costs £2.70. How much does each can cost?", "0.45", "Total cost: 4 × £2.70 = £10.80\nTotal cans: 4 × 6 = 24\n£10.80 ÷ 24 = £0.45\n(or one pack: £2.70 ÷ 6 = £0.45)",
         "Dividing the cost by the number of cans (either per pack or in total), with no more than one arithmetic error.", "Each pack costs the same, so £2.70 ÷ 6 cans gives the price of one can.", ["£0.45", "45p"]),
]
LM = [longmult(a, b) for a, b in [(2347, 26), (1856, 34), (4072, 19), (3518, 47), (628, 53), (7215, 36), (2964, 28), (5083, 62)]]
LD = [longdiv(a, b) for a, b in [(4416, 24), (5742, 33), (3915, 27), (8526, 42), (6624, 48), (9135, 35), (7452, 23), (2976, 16)]]
method_qs = LM + LD + WORD
for q in method_qs:
    q.setdefault("alternatives", [])

def kp(groups):
    return [{"group": g, "points": [{"term": t, "explanation": e} for t, e in pts]} for g, pts in groups]

METHOD_TOPIC = {"name": "Show your method (2-mark questions)", "order": 20, "keyPoints": kp([
    ("How method marks work", [
        ("2-mark questions", "Some SATs maths questions are worth 2 marks. Long multiplication and long division on the arithmetic paper always are, and so are some problems on the reasoning papers."),
        ("The answer mark", "Get the answer right and you get both marks, whatever your working looks like."),
        ("The method mark", "Get the answer wrong but show a correct method with no more than one small slip, and you still get 1 mark."),
        ("No working, no method mark", "If you only write a wrong answer, there is nothing to give a mark for. Always show your method."),
    ]),
    ("Long multiplication", [
        ("Ones row, then tens row", "For 2,347 × 26: work out 2,347 × 6, then 2,347 × 20, then add the two rows."),
        ("The place-holder zero", "When you multiply by the tens digit, put a 0 in the ones column first (you are really multiplying by 20, not 2). Forgetting it loses the method mark."),
        ("Check the size", "2,347 × 26 is about 2,000 × 30 = 60,000. If your answer is 6,000 or 600,000, something has gone wrong."),
    ]),
    ("Long division", [
        ("Chunking", "Take away big multiples of the divisor (×100, ×10) and keep track of how many you have taken away."),
        ("Formal long division", "Divide, multiply, subtract, bring down. Writing out the multiples first (24, 48, 72, 96…) helps."),
        ("Check it", "Multiply your answer by the divisor: you should get back to the number you started with."),
    ]),
    ("Word problems", [
        ("Find the steps", "Most 2-mark problems need two steps, such as working out a total then finding the change."),
        ("Units", "Change everything to the same unit first (litres to ml, pounds to pence)."),
        ("Typing your working here", "Write one step a line, like 3 × 4.75 = 14.25. Use × or x for times and ÷ or / for divide."),
    ]),
])}

def paper_kp(n):
    return kp([
        ("About the arithmetic paper", [
            ("The real test", "Paper 1 of the Year 6 maths SATs: 36 calculations, 40 marks, 30 minutes, no calculator."),
            ("2-mark questions", "Long multiplication and long division are worth 2 marks each. A correct method can still get 1 mark if the answer is wrong, so always show your working."),
            ("Fractions", "Fraction answers can usually be in any equivalent form (6/20 or 3/10), as a mixed number or improper fraction, or as an exact decimal. Here, fractions are written like 3/4 and mixed numbers like 2 1/4."),
        ]),
        ("Tips", [
            ("Easy ones first", "The questions get harder as you go. Don't spend too long on one: skip it and come back if there's time."),
            ("Order of operations", "Brackets first, then powers (² and ³), then × and ÷, then + and −."),
            ("Line up the decimal points", "When adding or subtracting decimals, line up the points and fill gaps with zeros (12.40 − 5.68)."),
            ("Percentages", "Find 10% (divide by 10) or 50% (halve) and build from there."),
        ]),
        ("This paper", [
            ("Practice paper " + str(n), "Written for Lobe Limpet in the style of the real test. It is not a real past paper."),
            ("Timed", "The quiz runs it as a paper: all 36 questions in order, a 30-minute clock, and your marks at the end."),
        ]),
    ])

PAPER_INTRO = "Fractions are written like 3/4 and mixed numbers like 2 1/4. Fraction answers can be in any equivalent form, or an exact decimal."
PAPERS = [
    {"name": "Arithmetic practice paper 1", "order": 0, "paper": {"minutes": 30, "intro": PAPER_INTRO}, "keyPoints": paper_kp(1), "questions": paper1},
    {"name": "Arithmetic practice paper 2", "order": 1, "paper": {"minutes": 30, "intro": PAPER_INTRO}, "keyPoints": paper_kp(2), "questions": paper2},
]
out = {"methodTopic": {**METHOD_TOPIC, "questions": method_qs}, "papers": PAPERS}
json.dump(out, open('sats-maths-20261208.json', 'w'), ensure_ascii=False, indent=1)
print(len(method_qs), [len(p['questions']) for p in PAPERS], sum(q['marks'] for q in paper1), sum(q['marks'] for q in paper2))
for q in LM[:1] + LD[:1]: print(q['question'], q['answer']); print(q['method'])
