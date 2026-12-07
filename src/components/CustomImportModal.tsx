import React, { useState } from 'react';
import type { WordEntry } from '../types.ts';
import {
  parseCustomVocabulary,
  type CustomImportResult,
} from '../engine/customImport.ts';

interface CustomImportModalProps {
  existingWords: Set<string>;
  nextStartId: number;
  onImport: (entries: WordEntry[]) => void;
  onClose: () => void;
}

const SAMPLE_CSV = `word,meaning,pos,subMeanings,phonetic,etymology,exampleEn,exampleJa,confusables,themeTag
resilient,回復力のある,形容詞,弾力のある|立ち直りが早い,/rɪˈzɪljənt/,re(後ろへ)+salire(跳ぶ)→跳ね返る,Local communities proved remarkably resilient after the storm.,嵐の後、地域社会は驚くべき回復力を示した。,resistant（抵抗力のある）と混同注意,状態・性質
ubiquitous,至る所にある,形容詞,遍在する,/juːˈbɪkwɪtəs/,ラテン語 ubique（どこでも）に由来,Smartphones have become ubiquitous in modern daily life.,スマートフォンは現代の日常生活の至る所に存在する。,ambiguous（曖昧な）と語尾混同注意,時間・空間`;

export const CustomImportModal: React.FC<CustomImportModalProps> = ({
  existingWords,
  nextStartId,
  onImport,
  onClose,
}) => {
  const [rawText, setRawText] = useState('');
  const [preview, setPreview] = useState<CustomImportResult | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setRawText(content);
      setPreview(parseCustomVocabulary(content, existingWords, nextStartId));
    };
    reader.readAsText(file, 'utf-8');
  };

  const handlePreview = () => {
    setPreview(parseCustomVocabulary(rawText, existingWords, nextStartId));
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="カスタム単語帳インポート">
      <div className="modal-card">
        <div className="modal-header">
          <h3>📥 カスタム単語帳インポート（CSV / JSON）</h3>
          <button type="button" className="btn-mini" onClick={onClose}>
            ✕
          </button>
        </div>

        <p className="hint-line">
          最低2列（<code>word,meaning</code>）のCSVまたはJSON配列を取り込めます。4択パネル対応のため英単語は半角英小文字 (a-z) が対象です。
        </p>

        <div className="modal-toolbar">
          <label className="btn btn-secondary btn-sm file-btn">
            📂 CSV/JSONファイルを選択
            <input
              type="file"
              accept=".csv,.json,.txt"
              onChange={handleFileChange}
              hidden
            />
          </label>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setRawText(SAMPLE_CSV);
              setPreview(
                parseCustomVocabulary(SAMPLE_CSV, existingWords, nextStartId),
              );
            }}
          >
            サンプルCSVを入力
          </button>
        </div>

        <textarea
          className="text-input import-textarea"
          rows={7}
          placeholder="word,meaning,pos,... または JSON配列を貼り付け"
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setPreview(null);
          }}
        />

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handlePreview}
            disabled={!rawText.trim()}
          >
            内容を検証プレビュー
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!preview || preview.entries.length === 0}
            onClick={() => preview && onImport(preview.entries)}
          >
            {preview ? `${preview.entries.length}語を取り込む` : '取り込む'}
          </button>
        </div>

        {preview && (
          <div className="import-preview">
            <div className="preview-summary">
              ✅ 取込可能：<strong>{preview.entries.length}語</strong> ／
              ⚠️ スキップ：<strong>{preview.skipped.length}件</strong>
            </div>
            {preview.entries.slice(0, 6).map((e) => (
              <div key={e.id} className="preview-line ok">
                <strong>{e.word}</strong> ({e.pos}) — {e.meaning}
              </div>
            ))}
            {preview.skipped.slice(0, 5).map((s, idx) => (
              <div key={idx} className="preview-line ng">
                行{s.line}: {s.reason}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
