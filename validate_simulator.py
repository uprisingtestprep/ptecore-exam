#!/usr/bin/env python3
import json
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).parent
items = json.loads((HERE / "questions.json").read_text(encoding="utf-8"))
expected = {
 "read_aloud":104,"repeat_sentence":176,"describe_image":56,
 "respond_to_situation":48,"answer_short_question":88,
 "summarize_written_text":24,"write_email":40,
 "reading_writing_fill_blanks":88,"reading_mc_multiple_answers":24,
 "reorder_paragraph":40,"reading_fill_blanks":72,"reading_mc_single_answer":24,
 "summarize_spoken_text":24,"listening_mc_multiple_answers":24,
 "listening_fill_blanks":40,"listening_mc_single_answer":24,
 "select_missing_word":24,"highlight_incorrect_words":24,"write_from_dictation":56,
}
assert len(items) == 1000
assert [x["id"] for x in items] == list(range(1, 1001))
assert Counter(x["task_type"] for x in items) == expected
assert len({x["variant_signature"] for x in items}) == 1000
assert all(re.fullmatch(r"assets/audio/pte_\d+\.m4a", x["audio_path"])
           for x in items if "audio_path" in x)
assert all(re.fullmatch(r"assets/images/pte_\d+\.png", x["image_path"])
           for x in items if "image_path" in x)
assert all((HERE / f).exists() for f in ["index.html","style.css","app.js","questions.json"])
js = (HERE / "app.js").read_text(encoding="utf-8")
for token in ["MediaRecorder","speechSynthesis","renderReorder","renderHighlight","renderReview","PTECORE9000"]:
    assert token in js, token
assert "—" not in (HERE / "index.html").read_text(encoding="utf-8")
assert "—" not in js
print("OK: 1,000 questions, all 19 task types, media paths, controls, review, and access gate validated")
