import React, { useMemo, useState } from 'react';
import type {
  AccountRecord,
  UserProgress,
  UserSettings,
  WordEntry,
} from '../types.ts';
import {
  changeAccountPin,
  deleteAccount,
  normalizePinInput,
} from '../storage/auth.ts';
import {
  computeLocalRankings,
  parseBackup,
  serializeBackup,
} from '../storage/progress.ts';
import type { BeforeInstallPromptEvent } from '../storage/pwaUpdater.ts';

interface AnalyticsTabProps {
  account: AccountRecord;
  allAccounts: AccountRecord[];
  words: WordEntry[];
  progress: UserProgress;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onLaunchSectionQuiz: (section: number) => void;
  onRestoreBackup: (restored: UserProgress) => void;
  onLogout: () => void;
  onAccountChanged: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onInstallPwa: () => void;
  onForceUpdate: () => void;
  appVersion: string | null;
}

export const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  account,
  allAccounts,
  words,
  progress,
  onUpdateSettings,
  onLaunchSectionQuiz,
  onRestoreBackup,
  onLogout,
  onAccountChanged,
  installPrompt,
  onInstallPwa,
  onForceUpdate,
  appVersion,
}) => {
  // Change PIN form
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ kind: 'ok' | 'ng'; text: string } | null>(null);

  // Delete account form
  const [delPin, setDelPin] = useState('');
  const [delConfirmOpen, setDelConfirmOpen] = useState(false);
  const [delMsg, setDelMsg] = useState<string | null>(null);

  // Backup restore message
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'ng'; text: string } | null>(
    null,
  );

  const summary = useMemo(() => {
    const mastered = words.filter((w) => progress.stats[String(w.id)]?.mastered).length;
    const seen = words.filter((w) => (progress.stats[String(w.id)]?.seen ?? 0) > 0).length;
    const weak = words.filter((w) => (progress.stats[String(w.id)]?.wrong ?? 0) > 0).length;
    const accuracy =
      progress.totalAnswered > 0
        ? Math.round((progress.totalCorrect / progress.totalAnswered) * 100)
        : 0;
    const battleWins = progress.battleHistory.filter(
      (b) => b.gameMode !== 'solo' && b.won,
    ).length;
    return { mastered, seen, weak, accuracy, battleWins };
  }, [words, progress]);

  const sectionStats = useMemo(() => {
    return Array.from({ length: 19 }, (_, idx) => {
      const sec = idx + 1;
      const part = sec <= 8 ? 1 : sec <= 15 ? 2 : 3;
      const secWords = words.filter((w) => w.section === sec);
      const mastered = secWords.filter((w) => progress.stats[String(w.id)]?.mastered).length;
      const seen = secWords.filter((w) => (progress.stats[String(w.id)]?.seen ?? 0) > 0).length;
      return {
        sec,
        part,
        total: secWords.length,
        mastered,
        seen,
        pct: Math.round((mastered / Math.max(1, secWords.length)) * 100),
      };
    });
  }, [words, progress.stats]);

  const rankings = useMemo(
    () => computeLocalRankings(allAccounts),
    [allAccounts, progress],
  );

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg(null);
    const res = await changeAccountPin(account.id, curPin, newPin, confirmNewPin);
    if (!res.ok) {
      setPinMsg({ kind: 'ng', text: res.error });
      return;
    }
    setCurPin('');
    setNewPin('');
    setConfirmNewPin('');
    setPinMsg({ kind: 'ok', text: '4桁PINコードを変更しました（新ソルトでSHA-256再ハッシュ済）。' });
    onAccountChanged();
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDelMsg(null);
    const res = await deleteAccount(account.id, delPin);
    if (!res.ok) {
      setDelMsg(res.error);
      return;
    }
    onAccountChanged();
    onLogout();
  };

  const handleExportBackup = () => {
    const json = serializeBackup(account.name, progress);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `target1900-backup-${account.name}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg({ kind: 'ok', text: 'JSONバックアップをダウンロードしました。' });
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseBackup(String(reader.result ?? ''));
      if (!res.ok) {
        setBackupMsg({ kind: 'ng', text: res.error });
        return;
      }
      onRestoreBackup(res.progress);
      setBackupMsg({
        kind: 'ok',
        text: `「${res.accountName}」のバックアップを復元しました。`,
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  return (
    <div className="analytics-stack">
      <section className="card">
        <h2 className="section-heading">📊 {account.name} の学習ダッシュボード</h2>
        <div className="kpi-grid">
          <div className="stat-box">
            <div className="stat-val">{summary.mastered} / 1900</div>
            <div className="stat-lbl">マスター済単語</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{summary.seen} 語</div>
            <div className="stat-lbl">学習済（出題済）</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{summary.accuracy}%</div>
            <div className="stat-lbl">通算正答率</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{progress.bestStreak}</div>
            <div className="stat-lbl">最高連続正解</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{summary.battleWins} 勝</div>
            <div className="stat-lbl">CPU対戦勝利</div>
          </div>
          <div className="stat-box">
            <div className="stat-val">{summary.weak} 語</div>
            <div className="stat-lbl">要復習（誤答あり）</div>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-heading">Section 1〜19 マスター進捗バー</h2>
        <p className="hint-line">
          各Sectionをタップすると、そのSectionの100語をそのまま早押し演習できます。
        </p>
        <div className="section-progress-grid">
          {sectionStats.map((s) => (
            <button
              key={s.sec}
              type="button"
              className="sec-prog-item"
              onClick={() => onLaunchSectionQuiz(s.sec)}
              title={`Section ${s.sec} を早押し演習`}
            >
              <div className="sec-prog-head">
                <strong>
                  Sec.{s.sec} <small>(P{s.part})</small>
                </strong>
                <span>
                  {s.mastered}/{s.total} ({s.pct}%)
                </span>
              </div>
              <div className="progress-bar-bg">
                <div
                  className={`progress-bar-fill part-${s.part}`}
                  style={{ width: `${s.pct}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2 className="section-heading">🏅 同一端末内ランキング</h2>
        <div className="group-table-wrap">
          <table className="sys-table">
            <thead>
              <tr>
                <th>順位</th>
                <th>アカウント名</th>
                <th>マスター語数</th>
                <th>CPU勝利</th>
                <th>正答率</th>
                <th>最大連続</th>
              </tr>
            </thead>
            <tbody>
              {rankings.map((r, i) => (
                <tr
                  key={r.accountId}
                  className={r.accountId === account.id ? 'row-me' : ''}
                >
                  <td className="col-num">#{i + 1}</td>
                  <td>
                    <strong>{r.name}</strong>
                    {r.accountId === account.id && (
                      <span className="me-badge">あなた</span>
                    )}
                  </td>
                  <td>{r.masteredCount} / 1900</td>
                  <td>{r.battleWins} 勝</td>
                  <td>{r.accuracy}%</td>
                  <td>{r.bestStreak}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {progress.battleHistory.length > 0 && (
        <section className="card">
          <h2 className="section-heading">⚔️ 最近の対戦・演習履歴</h2>
          <div className="history-list">
            {progress.battleHistory.slice(0, 12).map((b) => (
              <div key={b.id} className="history-row">
                <div>
                  <strong>{b.label}</strong>
                  <div className="hint-line">
                    {new Date(b.playedAt).toLocaleString('ja-JP')} ・ 正解 {b.correctCount}/{b.totalQuestions} ({b.accuracy}%)
                  </div>
                </div>
                <span className={`status-chip ${b.won ? 'ok' : 'warn'}`}>
                  {b.gameMode === 'solo'
                    ? `${b.accuracy}%`
                    : b.won
                      ? `🏆 ${b.rank}位 (${b.playerScore}pt)`
                      : `${b.rank}位 (${b.playerScore}pt)`}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2 className="section-heading">⚙️ 音声・表示・PWAアップデート設定</h2>

        <div className="settings-list">
          <label className="setting-row">
            <span>問題文スクロール速度（{progress.settings.textSpeedMs}ms/文字）</span>
            <input
              type="range"
              min={25}
              max={110}
              step={5}
              value={progress.settings.textSpeedMs}
              onChange={(e) =>
                onUpdateSettings({ textSpeedMs: Number(e.target.value) })
              }
            />
          </label>

          <label className="setting-row">
            <span>発音読み上げ速度（{progress.settings.speechRate.toFixed(1)}x）</span>
            <input
              type="range"
              min={0.7}
              max={1.3}
              step={0.1}
              value={progress.settings.speechRate}
              onChange={(e) =>
                onUpdateSettings({ speechRate: Number(e.target.value) })
              }
            />
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={!progress.settings.sfxMuted}
              onChange={(e) => onUpdateSettings({ sfxMuted: !e.target.checked })}
            />
            <span>Web Audio API 合成効果音（早押し・パネル音・正解・警告音）を有効にする</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={progress.settings.autoSpeakEn}
              onChange={(e) =>
                onUpdateSettings({ autoSpeakEn: e.target.checked })
              }
            />
            <span>英→日モードで英単語を自動発音する（Web Speech API）</span>
          </label>
        </div>

        <div className="pwa-box">
          <div className="hint-line">
            アプリバージョン：<code>{appVersion ?? 'local-dev'}</code>（60秒ごと＆復帰時に自動更新チェック）
          </div>
          <div className="btn-row">
            {installPrompt && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onInstallPwa}
              >
                📲 ホーム画面にPWAインストール
              </button>
            )}
            <button
              type="button"
              className="btn btn-warn btn-sm"
              onClick={onForceUpdate}
            >
              🔄 キャッシュ削除して強制アップデート
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <h2 className="section-heading">💾 JSONバックアップ / 復元</h2>
        <p className="hint-line">
          現在のアカウントの習得進捗・ブックマーク・対戦履歴・カスタム単語をJSONファイルに保存・復元できます。
        </p>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportBackup}
          >
            ⬇️ JSONバックアップを書き出す
          </button>
          <label className="btn btn-secondary btn-sm file-btn">
            ⬆️ JSONバックアップから復元
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              hidden
            />
          </label>
        </div>
        {backupMsg && (
          <div className={backupMsg.kind === 'ok' ? 'ok-banner' : 'error-banner'}>
            {backupMsg.text}
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="section-heading">🔐 アカウント管理（PIN変更・ログアウト・削除）</h2>

        <form onSubmit={handleChangePin} className="pin-change-form">
          <h3>4桁PINコード変更</h3>
          <div className="pin-form-grid">
            <input
              type="password"
              inputMode="numeric"
              className="text-input"
              placeholder="現在の4桁PIN"
              value={curPin}
              onChange={(e) => setCurPin(normalizePinInput(e.target.value))}
              required
            />
            <input
              type="password"
              inputMode="numeric"
              className="text-input"
              placeholder="新しい4桁PIN"
              value={newPin}
              onChange={(e) => setNewPin(normalizePinInput(e.target.value))}
              required
            />
            <input
              type="password"
              inputMode="numeric"
              className="text-input"
              placeholder="新しいPIN（確認）"
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(normalizePinInput(e.target.value))}
              required
            />
          </div>
          <button type="submit" className="btn btn-secondary btn-sm">
            PINコードを変更する
          </button>
          {pinMsg && (
            <div className={pinMsg.kind === 'ok' ? 'ok-banner' : 'error-banner'}>
              {pinMsg.text}
            </div>
          )}
        </form>

        <hr className="divider" />

        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={onLogout}>
            🚪 ログアウト（アカウント切替）
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setDelConfirmOpen((v) => !v)}
          >
            🗑️ このアカウントを削除
          </button>
        </div>

        {delConfirmOpen && (
          <form onSubmit={handleDeleteAccount} className="delete-box">
            <p className="hint-line">
              アカウント「{account.name}」と端末内の全学習データを完全に削除します。確認のため4桁PINを入力してください。
            </p>
            <div className="btn-row">
              <input
                type="password"
                inputMode="numeric"
                className="text-input"
                placeholder="4桁PINを入力"
                value={delPin}
                onChange={(e) => setDelPin(normalizePinInput(e.target.value))}
                required
              />
              <button type="submit" className="btn btn-danger btn-sm">
                完全削除を実行
              </button>
            </div>
            {delMsg && <div className="error-banner">{delMsg}</div>}
          </form>
        )}
      </section>
    </div>
  );
};
