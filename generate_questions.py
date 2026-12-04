#!/usr/bin/env python3
import json
from pathlib import Path

ROOT = Path(__file__).parents[1]
SRC = ROOT / "content/questions/book_items.json"
OUT = Path(__file__).with_name("questions.json")

AUDIO_TASKS = {
    "repeat_sentence", "respond_to_situation", "answer_short_question",
    "summarize_spoken_text", "listening_mc_multiple_answers",
    "listening_fill_blanks", "listening_mc_single_answer",
    "select_missing_word", "highlight_incorrect_words", "write_from_dictation",
}

items = json.loads(SRC.read_text(encoding="utf-8"))
for item in items:
    qid = item["id"]
    if item["task_type"] in AUDIO_TASKS or item.get("audio_script"):
        item["audio_path"] = f"assets/audio/pte_{qid}.m4a"
    if item["task_type"] == "describe_image":
        item["image_path"] = f"assets/images/pte_{qid}.png"

OUT.write_text(json.dumps(items, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {len(items)} questions to {OUT}")
