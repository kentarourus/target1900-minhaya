import React, { useState } from 'react';
import type { AccountRecord } from '../types.ts';
import {
  loginAccount,
  MAX_ACCOUNT_NAME_LEN,
  normalizePinInput,
  registerAccount,
} from '../storage/auth.ts';

interface AuthScreenProps {
  accounts: AccountRecord[];
  onAuthenticated: (account: AccountRecord) => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  accounts,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(
    accounts.length > 0 ? 'login' : 'register',
  );
  const [name, setName] = useState(accounts[0]?.name ?? '');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'register'
          ? await registerAccount(name, pin, confirmPin)
          : await loginAccount(name, pin);

      if (!res.ok) {
        setError(res.error);
        return;
      }
      onAuthenticated(res.account);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickSelect = (accountName: string) => {
    setMode('login');
    setName(accountName);
    setPin('');
    setError(null);
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo" aria-hidden="true">
            ⚡
          </div>
          <div>
            <h1 className="auth-title">ターゲット1900 早押しマスター</h1>
            <p className="auth-subtitle">
              全1,900語 みんはや式4択文字パネル・CPU対戦・体系学習PWA
            </p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            ログイン
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => {
              setMode('register');
              setPin('');
              setConfirmPin('');
              setError(null);
            }}
          >
            新規登録
          </button>
        </div>

        {accounts.length > 0 && mode === 'login' && (
          <div className="quick-accounts">
            <div className="quick-accounts-label">登録済みアカウント（タップで選択）</div>
            <div className="quick-chips">
              {accounts.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  className={`quick-chip ${
                    name.trim().toLowerCase() === acc.name.trim().toLowerCase()
                      ? 'selected'
                      : ''
                  }`}
                  onClick={() => handleQuickSelect(acc.name)}
                >
                  <span className="quick-chip-dot" aria-hidden="true" />
                  {acc.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="field-label">
            <span>
              名前（{MAX_ACCOUNT_NAME_LEN}文字以内）
            </span>
            <input
              type="text"
              className="text-input"
              maxLength={MAX_ACCOUNT_NAME_LEN}
              placeholder="例：さくら / Taro"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="username"
              required
            />
          </label>

          <label className="field-label">
            <span>4桁の数字PINコード（全角自動変換）</span>
            <input
              type="password"
              inputMode="numeric"
              className="text-input pin-input"
              placeholder="••••"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(normalizePinInput(e.target.value))}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              required
            />
          </label>

          {mode === 'register' && (
            <label className="field-label">
              <span>確認用PINコード（もう一度4桁）</span>
              <input
                type="password"
                inputMode="numeric"
                className="text-input pin-input"
                placeholder="••••"
                maxLength={8}
                value={confirmPin}
                onChange={(e) => setConfirmPin(normalizePinInput(e.target.value))}
                autoComplete="new-password"
                required
              />
            </label>
          )}

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-lg auth-submit"
            disabled={submitting}
          >
            {submitting
              ? '処理中...'
              : mode === 'register'
                ? 'アカウントを作成して開始'
                : 'ログインして学習を再開'}
          </button>
        </form>

        <div className="auth-security-note">
          🔒 PINコードはソルト付きSHA-256ハッシュで端末内にのみ保存され、平文保存されません。習得履歴・苦手リスト・ブックマーク・対戦記録はアカウントごとに完全分離されます。
        </div>
      </div>
    </div>
  );
};
