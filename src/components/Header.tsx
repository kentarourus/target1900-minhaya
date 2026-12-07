import React from 'react';
import type { AccountRecord, AppTab } from '../types.ts';
import type { BeforeInstallPromptEvent } from '../storage/pwaUpdater.ts';

interface HeaderProps {
  account: AccountRecord;
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  isOnline: boolean;
  sfxMuted: boolean;
  onToggleSfx: () => void;
  installPrompt: BeforeInstallPromptEvent | null;
  onInstallPwa: () => void;
  onForceUpdate: () => void;
  appVersion: string | null;
  masteredCount: number;
}

const TABS: { id: AppTab; label: string; icon: string }[] = [
  { id: 'quiz', label: '早押し', icon: '⚡' },
  { id: 'systematic', label: '体系学習', icon: '🧭' },
  { id: 'dictionary', label: '1900図鑑', icon: '📚' },
  { id: 'analytics', label: '分析設定', icon: '📊' },
];

export const Header: React.FC<HeaderProps> = ({
  account,
  activeTab,
  onSelectTab,
  isOnline,
  sfxMuted,
  onToggleSfx,
  installPrompt,
  onInstallPwa,
  onForceUpdate,
  appVersion,
  masteredCount,
}) => {
  return (
    <>
      {!isOnline && (
        <div className="offline-banner" role="status">
          📡 オフライン動作中 — 全1,900語・効果音・学習データは端末内で完全利用できます
        </div>
      )}
      <header className="app-header">
        <div className="header-inner">
          <div className="header-top-row">
            <div className="brand-group">
              <span className="brand-badge" aria-hidden="true">
                ⚡
              </span>
              <div className="brand-text">
                <span className="brand-name">ターゲット1900 早押し</span>
                <span className="brand-meta">
                  {account.name} ・ 習得 {masteredCount}/1900
                  {appVersion ? ` ・ v${appVersion.split('-')[0]}` : ''}
                </span>
              </div>
            </div>

            <div className="header-actions">
              <button
                type="button"
                className={`icon-pill ${sfxMuted ? 'muted' : ''}`}
                onClick={onToggleSfx}
                title={sfxMuted ? '効果音OFF（タップでON）' : '効果音ON（タップでミュート）'}
                aria-label="効果音切替"
              >
                {sfxMuted ? '🔇' : '🔊'}
              </button>

              {installPrompt && (
                <button
                  type="button"
                  className="btn-header btn-install"
                  onClick={onInstallPwa}
                  title="ホーム画面にPWAとしてインストール"
                >
                  📲 導入
                </button>
              )}

              <button
                type="button"
                className="btn-header btn-update"
                onClick={onForceUpdate}
                title="キャッシュ削除して強制アップデート"
              >
                🔄 更新
              </button>
            </div>
          </div>

          <nav className="nav-tabs" aria-label="メインナビゲーション">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`nav-tab ${activeTab === t.id ? 'active' : ''}`}
                onClick={() => onSelectTab(t.id)}
              >
                <span className="nav-tab-icon" aria-hidden="true">
                  {t.icon}
                </span>
                <span className="nav-tab-label">{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>
    </>
  );
};
