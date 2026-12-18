#!/usr/bin/env python3
"""선생님 표 만들기 — PC 의 로컬 LLM(Jan · llama.cpp 서버)으로 감정 라벨 문장을 만든다.

앱 안의 판단은 전부 러스트다. 이 스크립트는 **한 번만 PC 에서** 돌려 공부 재료(데이터 파일)를
만드는 도구다. 결과를 `rust-pet/assets/mentor_lessons.tsv` 에 넣고 다시 빌드하면 APK 에 들어간다.

1단계: 감정마다 일상 문장을 만들게 한다.
2단계: 만든 문장을 **감정 이름을 숨기고** 다시 분류하게 해서, 두 번 다 같은 감정이면 확신 0.95,
       아니면 버린다(선생님도 틀릴 수 있으므로 서로 맞을 때만 쓴다).

사용 예(Jan 기본 주소):
    python tools/make_mentor_lessons.py --url http://127.0.0.1:1337/v1 --model qwen3.6-35b-a3b --per-emotion 200
llama.cpp 서버:
    python tools/make_mentor_lessons.py --url http://127.0.0.1:8080/v1 --per-emotion 200

외부 패키지 없이 표준 라이브러리만 쓴다.
"""
import argparse
import json
import random
import re
import sys
import urllib.request

EMOTIONS = [
    "기쁨", "설렘", "사랑", "감동", "뿌듯함", "고마움", "응원", "신남", "장난", "호기심",
    "집중", "평온", "나른함", "졸림", "멍때림", "배고픔", "부끄러움", "놀람", "당황", "어리둥절",
    "안도", "위로", "미안함", "시무룩", "삐짐", "억울함", "질투", "경계", "투덜거림", "지침",
]

TOPICS = ["학교", "회사", "집", "가족", "친구", "날씨", "음식", "운동", "여행", "쇼핑", "게임",
          "반려동물", "버스·지하철", "병원 대기", "주말", "숙제", "용돈", "생일", "이사", "취미"]


def chat(url, model, prompt, temperature):
    body = {
        "model": model,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": temperature,
        "max_tokens": 1200,
    }
    req = urllib.request.Request(
        url.rstrip("/") + "/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        data = json.loads(r.read().decode("utf-8"))
    text = data["choices"][0]["message"]["content"]
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S)


def clean(line):
    line = re.sub(r"^\s*(\d+[.)]|[-*•])\s*", "", line).strip().strip('"').strip()
    if not (4 <= len(line) <= 40) or "\t" in line:
        return None
    if any(e in line for e in EMOTIONS):  # 감정 이름이 그대로 들어간 문장은 너무 쉽다
        return None
    return line


def generate(url, model, emotion, topic, n):
    prompt = (
        f"한국어 일상 대화 문장을 {n}개 써 줘. 주제는 '{topic}'.\n"
        f"말하는 사람의 감정이 '{emotion}'이라는 게 문장만 보고 자연스럽게 느껴져야 해.\n"
        f"감정 단어('{emotion}')를 직접 쓰지 말고, 상황이나 말투로 드러내 줘.\n"
        "반말, 한 문장에 40자 이내. 번호 없이 한 줄에 하나씩만 출력해."
    )
    out = []
    for line in chat(url, model, prompt, 0.9).splitlines():
        s = clean(line)
        if s:
            out.append(s)
    return out


def classify(url, model, sentences):
    names = ", ".join(f"{i}:{e}" for i, e in enumerate(EMOTIONS))
    listing = "\n".join(f"{k}. {s}" for k, s in enumerate(sentences))
    prompt = (
        f"아래 문장마다 말하는 사람의 감정을 이 목록에서 하나만 골라 번호로 답해.\n{names}\n\n{listing}\n\n"
        '답은 JSON 배열 하나만: [{"i":문장번호,"e":감정번호}, ...]'
    )
    text = chat(url, model, prompt, 0.0)
    m = re.search(r"\[.*\]", text, flags=re.S)
    if not m:
        return {}
    try:
        return {int(x["i"]): int(x["e"]) for x in json.loads(m.group(0))}
    except (ValueError, KeyError, TypeError):
        return {}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", default="http://127.0.0.1:1337/v1")
    ap.add_argument("--model", default="local")
    ap.add_argument("--per-emotion", type=int, default=150)
    ap.add_argument("--out", default="rust-pet/assets/mentor_lessons.tsv")
    args = ap.parse_args()

    random.seed(47)
    rows = {}
    for e, name in enumerate(EMOTIONS):
        made = []
        while len(made) < args.per_emotion:
            topic = random.choice(TOPICS)
            try:
                made += [s for s in generate(args.url, args.model, name, topic, 15) if s not in rows]
            except Exception as ex:  # 서버가 잠깐 바쁘면 다음으로
                print(f"  생성 실패({name}/{topic}): {ex}", file=sys.stderr)
            made = list(dict.fromkeys(made))
        made = made[: args.per_emotion]
        kept = 0
        for start in range(0, len(made), 20):
            chunk = made[start : start + 20]
            try:
                labels = classify(args.url, args.model, chunk)
            except Exception as ex:
                print(f"  분류 실패({name}): {ex}", file=sys.stderr)
                continue
            for k, s in enumerate(chunk):
                if labels.get(k) == e:  # 만든 감정 == 다시 분류한 감정일 때만
                    rows[s] = e
                    kept += 1
        print(f"{e:2d} {name}: 만든 {len(made)} · 남긴 {kept}")

    with open(args.out, "w", encoding="utf-8") as f:
        f.write("# 선생님 표 — tools/make_mentor_lessons.py 로 만듦(로컬 LLM 생성 + 재분류 일치만).\n")
        f.write("# 형식: 문장<TAB>감정 번호(0..29)<TAB>확신(0..1)\n")
        for s, e in rows.items():
            f.write(f"{s}\t{e}\t0.95\n")
    print(f"저장: {args.out} ({len(rows)}줄)")


if __name__ == "__main__":
    main()
