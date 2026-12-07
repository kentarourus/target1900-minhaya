#!/usr/bin/env python3
"""
Generate Anki (.apkg) decks from src/data/words.json (all 1,900 Target 1900 words).

Outputs:
  1. anki/target1900-minhaya-full.apkg
       All 1,900 notes x 3 card types (5,700 cards):
         - Card 1: 日→英 みんはや風 4択文字パネル (interactive JS + 1-4/ASDF keys)
         - Card 2: 英→日 意味確認 (word + example + TTS + etymology + confusables)
         - Card 3: 日→英 記述タイピング (native Anki {{type:Word}} diff)
       Organized into Part 1-3 -> Section 01-19 -> 50-word subdecks (38 subdecks).
  2. anki/target1900-minhaya-panel-only.apkg
       All 1,900 notes x 1 card type (1,900 cards, 日→英 4択文字パネル専用).
"""

from __future__ import annotations

import hashlib
import html
import json
import os
import re
import tempfile
import zipfile
from pathlib import Path

import genanki

ROOT = Path(__file__).resolve().parent.parent
WORDS_JSON = ROOT / "src" / "data" / "words.json"
OUT_DIR = ROOT / "anki"

PART_LABELS = {
    1: "Part 1 基本 (0001-0800)",
    2: "Part 2 重要 (0801-1500)",
    3: "Part 3 難単語 (1501-1900)",
}

# Deterministic 31-bit integer IDs so re-importing updates existing decks/models cleanly
def stable_id(seed: str) -> int:
    digest = hashlib.sha256(seed.encode("utf-8")).digest()
    val = int.from_bytes(digest[:4], "big") & 0x7FFFFFFF
    return max(1000000000, val if val >= 1000000000 else val + 1000000000)


def build_word_mask_regex(word: str) -> re.Pattern[str]:
    w = word.strip().lower()
    esc = re.escape(w)
    patterns = [esc, f"{esc}(?:s|es|ed|d|ing|er|est|ly|al|ive|ion|ation|ment|ness)"]
    if w.endswith("e") and len(w) >= 3:
        stem = re.escape(w[:-1])
        patterns.append(f"{stem}(?:ing|ed|er|est|es|ation|ion)")
    if w.endswith("y") and len(w) >= 3:
        stem = re.escape(w[:-1])
        patterns.append(f"{stem}(?:ies|ied|ier|iest|ily)")
    if len(w) >= 3 and re.search(r"[bcdfghjklmnpqrstvwxz]$", w):
        last = re.escape(w[-1])
        patterns.append(f"{esc}{last}(?:ed|ing|er|est)")
    if w.endswith("f") and len(w) >= 3:
        patterns.append(f"{re.escape(w[:-1])}ves")
    if w.endswith("fe") and len(w) >= 4:
        patterns.append(f"{re.escape(w[:-2])}ves")
    return re.compile(r"\b(?:" + "|".join(patterns) + r")\b", re.IGNORECASE)


def mask_example(example_en: str, word: str) -> str:
    return build_word_mask_regex(word).sub("_____", example_en)


def sanitize_tag(text: str) -> str:
    cleaned = re.sub(r"\s+", "_", text.strip())
    return cleaned


SHARED_CSS = r"""
.card {
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Hiragino Sans",
    "Hiragino Kaku Gothic ProN", "Yu Gothic UI", "Meiryo", sans-serif;
  font-size: 16px;
  line-height: 1.6;
  color: #0f172a;
  background: #f8fafc;
  margin: 0;
  padding: 14px 12px 24px;
  text-align: left;
}

.nightMode .card,
.night_mode .card {
  color: #f1f5f9;
  background: #0b1120;
}

.t19-wrap {
  max-width: 680px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  padding: 16px;
  box-shadow: 0 6px 22px rgba(15, 23, 42, 0.08);
}

.nightMode .t19-wrap,
.night_mode .t19-wrap {
  background: #141f38;
  border-color: #283a61;
  box-shadow: 0 8px 26px rgba(0, 0, 0, 0.35);
}

.t19-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.t19-badge {
  display: inline-block;
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
  background: #e2e8f0;
  color: #334155;
}

.t19-badge.pos { background: #e0e7ff; color: #3730a3; }
.t19-badge.theme { background: #e0f2fe; color: #0369a1; }
.t19-badge.mode { background: #fef3c7; color: #92400e; }

.nightMode .t19-badge, .night_mode .t19-badge { background: #1e293b; color: #cbd5e1; }
.nightMode .t19-badge.pos, .night_mode .t19-badge.pos { background: rgba(99,102,241,0.28); color: #c7d2fe; }
.nightMode .t19-badge.theme, .night_mode .t19-badge.theme { background: rgba(14,165,233,0.22); color: #bae6fd; }
.nightMode .t19-badge.mode, .night_mode .t19-badge.mode { background: rgba(245,158,11,0.24); color: #fde68a; }

.t19-meaning-big {
  font-size: 24px;
  font-weight: 900;
  margin: 4px 0 4px;
  color: #0f172a;
}
.nightMode .t19-meaning-big, .night_mode .t19-meaning-big { color: #ffffff; }

.t19-subs {
  font-size: 14px;
  color: #475569;
  margin-bottom: 10px;
}
.nightMode .t19-subs, .night_mode .t19-subs { color: #94a3b8; }

.t19-word-big {
  font-size: 32px;
  font-weight: 900;
  letter-spacing: 0.02em;
  color: #0284c7;
  margin: 4px 0 2px;
}
.nightMode .t19-word-big, .night_mode .t19-word-big { color: #38bdf8; }

.t19-phonetic {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 15px;
  color: #64748b;
  margin-bottom: 10px;
}
.nightMode .t19-phonetic, .night_mode .t19-phonetic { color: #7dd3fc; }

.t19-clue-box {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  padding: 12px 14px;
  margin: 10px 0 14px;
  font-size: 16px;
}
.nightMode .t19-clue-box, .night_mode .t19-clue-box {
  background: #0e172a;
  border-color: #283a61;
}

.t19-ex-en { font-weight: 700; }
.t19-ex-ja { font-size: 14px; color: #475569; margin-top: 4px; }
.nightMode .t19-ex-ja, .night_mode .t19-ex-ja { color: #94a3b8; }

/* Interactive Minhaya 4-choice letter panel */
.t19-panel-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  color: #64748b;
  margin-bottom: 8px;
}
.nightMode .t19-panel-meta, .night_mode .t19-panel-meta { color: #94a3b8; }

.t19-spell-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  margin-bottom: 12px;
}

.t19-tile {
  width: 36px;
  height: 42px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 20px;
  font-weight: 900;
}
.t19-tile.ok {
  background: rgba(34, 197, 94, 0.18);
  border: 2px solid #22c55e;
  color: #15803d;
}
.nightMode .t19-tile.ok, .night_mode .t19-tile.ok { color: #bbf7d0; }

.t19-tile.cur {
  background: rgba(14, 165, 233, 0.16);
  border: 2px dashed #0ea5e9;
  color: #0284c7;
}
.nightMode .t19-tile.cur, .night_mode .t19-tile.cur { color: #7dd3fc; }

.t19-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.t19-pbtn {
  position: relative;
  min-height: 68px;
  border-radius: 12px;
  border: 2px solid #cbd5e1;
  background: #f8fafc;
  color: #0f172a;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 28px;
  font-weight: 900;
  cursor: pointer;
  touch-action: manipulation;
  user-select: none;
  display: flex;
  align-items: center;
  justify-content: center;
}
.nightMode .t19-pbtn, .night_mode .t19-pbtn {
  border-color: #334b7a;
  background: #1a2947;
  color: #ffffff;
}
.t19-pbtn:active { transform: scale(0.97); border-color: #0ea5e9; }
.t19-pbtn.shake { border-color: #f43f5e; background: rgba(244, 63, 94, 0.22); }

.t19-khint {
  position: absolute;
  top: 6px;
  left: 8px;
  font-size: 11px;
  font-weight: 700;
  color: #64748b;
  background: rgba(148, 163, 184, 0.18);
  padding: 1px 5px;
  border-radius: 5px;
}
.nightMode .t19-khint, .night_mode .t19-khint { color: #94a3b8; background: rgba(9,15,30,0.55); }

.t19-status {
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  font-weight: 800;
  text-align: center;
  font-size: 15px;
  display: none;
}
.t19-status.show { display: block; }
.t19-status.ok { background: rgba(34,197,94,0.18); border: 1px solid #22c55e; color: #15803d; }
.t19-status.ng { background: rgba(244,63,94,0.16); border: 1px solid #f43f5e; color: #be123c; }
.nightMode .t19-status.ok, .night_mode .t19-status.ok { color: #bbf7d0; }
.nightMode .t19-status.ng, .night_mode .t19-status.ng { color: #fecdd3; }

.t19-ctrl-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
  align-items: center;
}

.t19-btn {
  border: 1px solid #cbd5e1;
  background: #f1f5f9;
  color: #0f172a;
  border-radius: 8px;
  padding: 6px 11px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
}
.nightMode .t19-btn, .night_mode .t19-btn {
  border-color: #334b7a;
  background: #1d2b4a;
  color: #e2e8f0;
}

.t19-detail-box {
  margin-top: 12px;
  border-top: 1px solid #e2e8f0;
  padding-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.nightMode .t19-detail-box, .night_mode .t19-detail-box { border-top-color: #283a61; }

.t19-row {
  display: grid;
  grid-template-columns: 74px 1fr;
  gap: 8px;
  font-size: 14px;
}
.t19-lbl {
  font-size: 12px;
  font-weight: 800;
  color: #0284c7;
  padding-top: 2px;
}
.nightMode .t19-lbl, .night_mode .t19-lbl { color: #38bdf8; }

.t19-tts-native {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* Native Anki {{type:Word}} styling */
input#typeans {
  width: 100%;
  box-sizing: border-box;
  font-size: 20px !important;
  padding: 10px 12px !important;
  border-radius: 10px;
  border: 2px solid #94a3b8;
  text-align: center;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
}

@media (max-width: 520px) {
  .t19-row { grid-template-columns: 1fr; gap: 2px; }
  .t19-pbtn { min-height: 62px; font-size: 25px; }
}
"""

SPEECH_SCRIPT = r"""
<script>
(function(){
  window.__t19Speak = function(text) {
    if (!text || typeof speechSynthesis === 'undefined') return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch (e) {}
  };
})();
</script>
"""

PANEL_FRONT = r"""
<div class="t19-wrap" id="t19-panel-root" data-word="{{Word}}">
  <div class="t19-badges">
    <span class="t19-badge mode">⚡ 日→英 4択文字パネル</span>
    <span class="t19-badge">No.{{Id}}</span>
    <span class="t19-badge">Part {{Part}}・Sec.{{Section}}</span>
    <span class="t19-badge pos">{{Pos}}</span>
    <span class="t19-badge theme">{{ThemeTag}}</span>
  </div>

  <div class="t19-meaning-big">{{Meaning}}</div>
  <div class="t19-subs">別訳：{{SubMeanings}}</div>

  <div class="t19-clue-box">
    <div class="t19-ex-en">{{ExampleBlank}}</div>
    <div class="t19-ex-ja" id="t19-ja-hint" style="display:none;">{{ExampleJa}}</div>
  </div>

  <div class="t19-panel-meta">
    <span id="t19-step-info">1文字目を選択（正解文字数は完了まで非公開）</span>
    <span id="t19-miss-info">ミス: 0</span>
  </div>

  <div class="t19-spell-row" id="t19-spell-row"></div>
  <div class="t19-grid" id="t19-grid"></div>
  <div class="t19-status" id="t19-status"></div>

  <div class="t19-ctrl-row">
    <button type="button" class="t19-btn" id="t19-btn-hint">💡 例文和訳を表示</button>
    <button type="button" class="t19-btn" id="t19-btn-retry">🔄 やり直す</button>
    <button type="button" class="t19-btn" id="t19-btn-sfx">🔊 効果音ON</button>
  </div>
</div>

<script>
(function() {
  var root = document.getElementById('t19-panel-root');
  if (!root) return;
  var target = (root.getAttribute('data-word') || '').trim().toLowerCase();
  if (!target) return;

  var CONFUSABLE = {
    a:['e','o','u','i','y'], e:['a','i','o','u','y'], i:['e','y','a','u','o'],
    o:['u','a','e','i','w'], u:['o','a','e','i','v'], y:['i','e','j','g','u'],
    b:['v','p','d','f','m'], c:['s','k','z','q','g'], d:['t','b','g','p','n'],
    f:['v','p','h','b','w'], g:['j','k','c','d','q'], h:['f','w','n','k','y'],
    j:['g','y','z','c','i'], k:['c','g','q','t','x'], l:['r','n','t','d','i'],
    m:['n','w','b','v','p'], n:['m','r','l','d','t'], p:['b','f','v','t','q'],
    q:['c','k','g','p','x'], r:['l','n','t','w','d'], s:['c','z','x','t','f'],
    t:['d','p','r','l','s'], v:['b','f','w','u','p'], w:['v','m','u','f','h'],
    x:['s','z','c','k','q'], z:['s','x','c','j','g']
  };
  var ALPHA = 'abcdefghijklmnopqrstuvwxyz'.split('');
  var HINTS = ['1 / A', '2 / S', '3 / D', '4 / F'];

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function makePanel(ch) {
    var pool = shuffle((CONFUSABLE[ch] || []).filter(function(x){ return x !== ch; }));
    var set = [ch];
    for (var i = 0; i < pool.length && set.length < 3; i++) set.push(pool[i]);
    if (set.length < 4 && Math.random() < 0.75 && pool[2] && set.indexOf(pool[2]) === -1) {
      set.push(pool[2]);
    }
    if (set.length < 4) {
      var rest = shuffle(ALPHA.filter(function(x){ return set.indexOf(x) === -1; }));
      for (var k = 0; k < rest.length && set.length < 4; k++) set.push(rest[k]);
    }
    return shuffle(set);
  }

  var sfxOn = true;
  try {
    if (sessionStorage.getItem('t19_anki_sfx') === '0') sfxOn = false;
  } catch (e) {}

  var audioCtx = null;
  function beep(freq, dur, type, delay) {
    if (!sfxOn) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime + (delay || 0);
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(now); osc.stop(now + dur + 0.02);
    } catch (e) {}
  }

  var idx = 0;
  var misses = 0;
  var done = false;
  var panels = target.split('').map(makePanel);

  var spellRow = document.getElementById('t19-spell-row');
  var grid = document.getElementById('t19-grid');
  var stepInfo = document.getElementById('t19-step-info');
  var missInfo = document.getElementById('t19-miss-info');
  var statusEl = document.getElementById('t19-status');
  var sfxBtn = document.getElementById('t19-btn-sfx');
  var hintBtn = document.getElementById('t19-btn-hint');
  var retryBtn = document.getElementById('t19-btn-retry');
  var jaHint = document.getElementById('t19-ja-hint');

  function updateSfxBtn() {
    sfxBtn.textContent = sfxOn ? '🔊 効果音ON' : '🔇 効果音OFF';
  }
  updateSfxBtn();

  function render() {
    spellRow.innerHTML = '';
    for (var i = 0; i < idx; i++) {
      var t = document.createElement('span');
      t.className = 't19-tile ok';
      t.textContent = target[i].toUpperCase();
      spellRow.appendChild(t);
    }
    if (!done) {
      var cur = document.createElement('span');
      cur.className = 't19-tile cur';
      cur.textContent = '?';
      spellRow.appendChild(cur);
    }

    missInfo.textContent = 'ミス: ' + misses;
    if (done) {
      stepInfo.textContent = '完成！（' + target.length + '文字）';
      grid.innerHTML = '';
      statusEl.className = 't19-status show ok';
      statusEl.textContent = '⭕ 正解！ "' + target + '" 完成！（ミス ' + misses + '回）— 裏面で語源・例文を確認';
      return;
    }

    stepInfo.textContent = (idx + 1) + '文字目を選択（正解文字数は完了まで非公開）';
    var p = panels[idx] || [];
    grid.innerHTML = '';
    p.forEach(function(ch, bi) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 't19-pbtn';
      btn.innerHTML = '<span class="t19-khint">' + HINTS[bi] + '</span>' + ch.toUpperCase();
      btn.addEventListener('click', function() { pick(ch, btn); });
      grid.appendChild(btn);
    });
  }

  function pick(ch, btn) {
    if (done) return;
    if (ch === target[idx]) {
      idx += 1;
      statusEl.className = 't19-status';
      if (idx >= target.length) {
        done = true;
        beep(1046.5, 0.14, 'sine', 0);
        beep(783.99, 0.25, 'sine', 0.12);
      } else {
        beep(540 + Math.min(idx, 10) * 36, 0.07, 'triangle', 0);
      }
      render();
    } else {
      misses += 1;
      beep(175, 0.16, 'sawtooth', 0);
      if (btn) btn.classList.add('shake');
      statusEl.className = 't19-status show ng';
      statusEl.textContent = '❌ 惜しい！別の文字を選んでみよう（ミス ' + misses + '回）';
      missInfo.textContent = 'ミス: ' + misses;
    }
  }

  hintBtn.addEventListener('click', function() {
    jaHint.style.display = jaHint.style.display === 'none' ? 'block' : 'none';
  });

  retryBtn.addEventListener('click', function() {
    idx = 0; misses = 0; done = false;
    panels = target.split('').map(makePanel);
    statusEl.className = 't19-status';
    render();
  });

  sfxBtn.addEventListener('click', function() {
    sfxOn = !sfxOn;
    try { sessionStorage.setItem('t19_anki_sfx', sfxOn ? '1' : '0'); } catch (e) {}
    updateSfxBtn();
  });

  if (window.__t19KeyHandler) {
    document.removeEventListener('keydown', window.__t19KeyHandler);
  }
  window.__t19KeyHandler = function(e) {
    if (e.repeat || done) return;
    if (!document.getElementById('t19-panel-root')) return;
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    var map = { '1':0, '2':1, '3':2, '4':3, a:0, s:1, d:2, f:3 };
    var k = map[(e.key || '').toLowerCase()];
    if (k !== undefined) {
      var p = panels[idx];
      if (p && p[k]) {
        e.preventDefault();
        e.stopPropagation();
        var btns = grid.querySelectorAll('.t19-pbtn');
        pick(p[k], btns[k]);
      }
    }
  };
  document.addEventListener('keydown', window.__t19KeyHandler);

  render();
})();
</script>
"""

SHARED_BACK = r"""
<div class="t19-wrap">
  <div class="t19-badges">
    <span class="t19-badge">No.{{Id}}</span>
    <span class="t19-badge">Part {{Part}}・Sec.{{Section}} ({{Block50}})</span>
    <span class="t19-badge pos">{{Pos}}</span>
    <span class="t19-badge theme">{{ThemeTag}}</span>
  </div>

  <div class="t19-word-big">{{Word}}</div>
  <div class="t19-phonetic">{{Phonetic}}</div>

  <div class="t19-ctrl-row">
    <span class="t19-tts-native">{{tts en_US:Word}}</span>
    <button type="button" class="t19-btn" onclick="window.__t19Speak && window.__t19Speak(this.getAttribute('data-t'))" data-t="{{Word}}">🔊 単語(Web音声)</button>
    <button type="button" class="t19-btn" onclick="window.__t19Speak && window.__t19Speak(this.getAttribute('data-t'))" data-t="{{ExampleEn}}">🗣️ 例文再生</button>
  </div>

  <div class="t19-meaning-big" style="margin-top:12px;">{{Meaning}}</div>
  <div class="t19-subs">別訳：{{SubMeanings}}</div>

  <div class="t19-detail-box">
    <div class="t19-row">
      <div class="t19-lbl">入試例文</div>
      <div>
        <div class="t19-ex-en">{{ExampleEn}}</div>
        <div class="t19-ex-ja">{{ExampleJa}}</div>
      </div>
    </div>
    <div class="t19-row">
      <div class="t19-lbl">語源</div>
      <div>{{Etymology}}</div>
    </div>
    <div class="t19-row">
      <div class="t19-lbl">混同注意</div>
      <div>{{Confusables}}</div>
    </div>
  </div>
</div>
""" + SPEECH_SCRIPT

EN_TO_JA_FRONT = r"""
<div class="t19-wrap">
  <div class="t19-badges">
    <span class="t19-badge mode">📖 英→日 確認</span>
    <span class="t19-badge">No.{{Id}}</span>
    <span class="t19-badge">Part {{Part}}・Sec.{{Section}}</span>
    <span class="t19-badge pos">{{Pos}}</span>
  </div>

  <div class="t19-word-big">{{Word}}</div>
  <div class="t19-phonetic">{{Phonetic}}</div>

  <div class="t19-ctrl-row">
    <span class="t19-tts-native">{{tts en_US:Word}}</span>
    <button type="button" class="t19-btn" onclick="window.__t19Speak && window.__t19Speak(this.getAttribute('data-t'))" data-t="{{Word}}">🔊 単語</button>
    <button type="button" class="t19-btn" onclick="window.__t19Speak && window.__t19Speak(this.getAttribute('data-t'))" data-t="{{ExampleEn}}">🗣️ 例文</button>
  </div>

  <div class="t19-clue-box">
    <div class="t19-ex-en">{{ExampleEn}}</div>
  </div>
</div>
""" + SPEECH_SCRIPT

TYPING_FRONT = r"""
<div class="t19-wrap">
  <div class="t19-badges">
    <span class="t19-badge mode">⌨️ 日→英 タイピング記述</span>
    <span class="t19-badge">No.{{Id}}</span>
    <span class="t19-badge">Part {{Part}}・Sec.{{Section}}</span>
    <span class="t19-badge pos">{{Pos}}</span>
    <span class="t19-badge theme">{{ThemeTag}}</span>
  </div>

  <div class="t19-meaning-big">{{Meaning}}</div>
  <div class="t19-subs">別訳：{{SubMeanings}}</div>

  <div class="t19-clue-box">
    <div class="t19-ex-en">{{ExampleBlank}}</div>
    <div class="t19-ex-ja">{{ExampleJa}}</div>
  </div>

  <div>{{type:Word}}</div>
</div>
"""

TYPING_BACK = (
    r"""
<div class="t19-wrap" style="margin-bottom:12px;">
  <div class="t19-lbl" style="margin-bottom:6px;">スペル判定（緑＝一致 / 赤＝誤り）</div>
  {{type:Word}}
</div>
"""
    + SHARED_BACK
)

FIELDS = [
    {"name": "Id"},
    {"name": "Part"},
    {"name": "Section"},
    {"name": "Block50"},
    {"name": "Word"},
    {"name": "Pos"},
    {"name": "Meaning"},
    {"name": "SubMeanings"},
    {"name": "Phonetic"},
    {"name": "Etymology"},
    {"name": "ExampleEn"},
    {"name": "ExampleBlank"},
    {"name": "ExampleJa"},
    {"name": "Confusables"},
    {"name": "ThemeTag"},
]


class Target1900Note(genanki.Note):
    @property
    def guid(self) -> str:
        # Stable GUID keyed on note type + word ID so updates never duplicate notes
        return genanki.guid_for("target1900-minhaya-v1", self.model.model_id, self.fields[0])


def build_package(
    words: list[dict],
    root_deck_name: str,
    model_name: str,
    templates: list[dict],
    output_path: Path,
) -> dict:
    model = genanki.Model(
        stable_id(f"model:{model_name}"),
        model_name,
        fields=FIELDS,
        templates=templates,
        css=SHARED_CSS,
    )

    decks: dict[str, genanki.Deck] = {}

    for w in words:
        wid = int(w["id"])
        part = int(w["part"])
        sec = int(w["section"])
        sec_start = (sec - 1) * 100 + 1
        sec_end = sec * 100
        block_idx = (wid - 1) // 50 + 1
        b_start = (block_idx - 1) * 50 + 1
        b_end = block_idx * 50
        block_label = f"No.{b_start:04d}-{b_end:04d}"

        deck_name = (
            f"{root_deck_name}::{PART_LABELS[part]}"
            f"::Section {sec:02d} ({sec_start:04d}-{sec_end:04d})"
            f"::{block_label}"
        )
        if deck_name not in decks:
            decks[deck_name] = genanki.Deck(
                stable_id(f"deck:{deck_name}"),
                deck_name,
            )

        sub_str = " ／ ".join(w.get("subMeanings", []))
        ex_blank = mask_example(w["exampleEn"], w["word"])

        # HTML-escape text fields safely while preserving plain Word for {{type:Word}} & data-word
        note_fields = [
            f"{wid:04d}",
            str(part),
            f"{sec:02d}",
            block_label,
            w["word"],
            html.escape(w["pos"]),
            html.escape(w["meaning"]),
            html.escape(sub_str),
            html.escape(w["phonetic"]),
            html.escape(w["etymology"]),
            html.escape(w["exampleEn"]),
            html.escape(ex_blank),
            html.escape(w["exampleJa"]),
            html.escape(w["confusables"]),
            html.escape(w["themeTag"]),
        ]

        tags = [
            f"target1900::part_{part}",
            f"target1900::sec_{sec:02d}",
            f"target1900::block_{block_idx:02d}",
            f"pos::{sanitize_tag(w['pos'])}",
            f"theme::{sanitize_tag(w['themeTag'])}",
        ]

        note = Target1900Note(model=model, fields=note_fields, tags=tags)
        decks[deck_name].add_note(note)

    deck_list = [decks[k] for k in sorted(decks.keys())]
    pkg = genanki.Package(deck_list)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        raw_apkg = Path(td) / "raw.apkg"
        pkg.write_to_file(str(raw_apkg))
        with zipfile.ZipFile(raw_apkg, "r") as zin, zipfile.ZipFile(
            output_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9
        ) as zout:
            for item in zin.infolist():
                zout.writestr(item.filename, zin.read(item.filename))

    return {
        "path": str(output_path),
        "sizeBytes": output_path.stat().st_size,
        "subdecks": len(deck_list),
        "notes": len(words),
        "cards": len(words) * len(templates),
    }


def main() -> None:
    words = json.loads(WORDS_JSON.read_text(encoding="utf-8"))
    assert len(words) == 1900, f"Expected 1900 words, got {len(words)}"

    full_templates = [
        {
            "name": "1. 日→英 4択文字パネル（みんはや式）",
            "qfmt": PANEL_FRONT,
            "afmt": SHARED_BACK,
        },
        {
            "name": "2. 英→日 確認（例文・発音・語源）",
            "qfmt": EN_TO_JA_FRONT,
            "afmt": SHARED_BACK,
        },
        {
            "name": "3. 日→英 記述タイピング",
            "qfmt": TYPING_FRONT,
            "afmt": TYPING_BACK,
        },
    ]

    panel_only_templates = [full_templates[0]]

    res_full = build_package(
        words=words,
        root_deck_name="ターゲット1900 早押しマスター（全3モード）",
        model_name="ターゲット1900 みんはや式（全3モード）",
        templates=full_templates,
        output_path=OUT_DIR / "target1900-minhaya-full.apkg",
    )

    res_panel = build_package(
        words=words,
        root_deck_name="ターゲット1900 早押しマスター（4択パネル専用）",
        model_name="ターゲット1900 みんはや式（4択パネル専用）",
        templates=panel_only_templates,
        output_path=OUT_DIR / "target1900-minhaya-panel-only.apkg",
    )

    print("Generated Anki packages:")
    print(" ", json.dumps(res_full, ensure_ascii=False))
    print(" ", json.dumps(res_panel, ensure_ascii=False))


if __name__ == "__main__":
    main()
