import React, { useCallback, useEffect, useMemo, useState } from 'react';
import rawWords from './data/words.json';
import type {
  AccountRecord,
  AppTab,
  BattleRecord,
  UserProgress,
  UserSettings,
  WordEntry,
} from './types.ts';
import type { CurriculumGroup } from './data/curriculum.ts';
import {
  getActiveAccount,
  listAccounts,
  logoutAccount,
} from './storage/auth.ts';
import {
  addBattleRecord,
  createEmptyProgress,
  loadProgress,
  mergeCustomWords,
  recordWordAttempt,
  removeCustomWord,
  saveProgress,
  toggleBookmark,
} from './storage/progress.ts';
import {
  forceHardUpdate,
  initPwaUpdater,
  type BeforeInstallPromptEvent,
} from './storage/pwaUpdater.ts';
import { setSfxMuted } from './audio/sfx.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { Header } from './components/Header.tsx';
import { QuizTab, type ActiveQuizSession } from './components/QuizTab.tsx';
import { SystematicTab } from './components/SystematicTab.tsx';
import { DictionaryTab } from './components/DictionaryTab.tsx';
import { AnalyticsTab } from './components/AnalyticsTab.tsx';

const BASE_WORDS = rawWords as WordEntry[];

function shuffleWords(list: WordEntry[]): WordEntry[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = arr[i];
    arr[i] = arr[j];
    arr[j] = t;
  }
  return arr;
}

export const App: React.FC = () => {
  const [accounts, setAccounts] = useState<AccountRecord[]>(() => listAccounts());
  const [activeAccount, setActiveAccount] = useState<AccountRecord | null>(() =>
    getActiveAccount(),
  );
  const [progress, setProgress] = useState<UserProgress>(() => {
    const acc = getActiveAccount();
    return acc ? loadProgress(acc.id) : createEmptyProgress();
  });
  const [activeTab, setActiveTab] = useState<AppTab>('quiz');
  const [activeSession, setActiveSession] = useState<ActiveQuizSession | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [appVersion, setAppVersion] = useState<string | null>(null);

  // Sync SFX mute with current account settings
  useEffect(() => {
    setSfxMuted(progress.settings.sfxMuted);
  }, [progress.settings.sfxMuted]);

  // PWA Service Worker, automatic version polling, online/offline status, and install prompt
  useEffect(() => {
    const cleanupUpdater = initPwaUpdater((ver) => setAppVersion(ver));

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => setInstallPrompt(null);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cleanupUpdater();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const refreshAccounts = useCallback(() => {
    setAccounts(listAccounts());
  }, []);

  const updateProgress = useCallback(
    (updater: (prev: UserProgress) => UserProgress) => {
      if (!activeAccount) return;
      setProgress((prev) => {
        const next = updater(prev);
        saveProgress(activeAccount.id, next);
        return next;
      });
    },
    [activeAccount],
  );

  const handleAuthenticated = useCallback((account: AccountRecord) => {
    setAccounts(listAccounts());
    setActiveAccount(account);
    const loaded = loadProgress(account.id);
    setProgress(loaded);
    setActiveSession(null);
    setActiveTab('quiz');
  }, []);

  const handleLogout = useCallback(() => {
    logoutAccount();
    setActiveAccount(null);
    setActiveSession(null);
    setAccounts(listAccounts());
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      updateProgress((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [updateProgress],
  );

  const handleRecordWord = useCallback(
    (wordId: number, correct: boolean) => {
      updateProgress((prev) => recordWordAttempt(prev, wordId, correct));
    },
    [updateProgress],
  );

  const handleToggleBookmark = useCallback(
    (wordId: number) => {
      updateProgress((prev) => toggleBookmark(prev, wordId));
    },
    [updateProgress],
  );

  const handleSaveBattle = useCallback(
    (record: BattleRecord) => {
      updateProgress((prev) => addBattleRecord(prev, record));
    },
    [updateProgress],
  );

  const handleImportCustomWords = useCallback(
    (entries: WordEntry[]) => {
      updateProgress((prev) => mergeCustomWords(prev, entries));
    },
    [updateProgress],
  );

  const handleRemoveCustomWord = useCallback(
    (wordId: number) => {
      updateProgress((prev) => removeCustomWord(prev, wordId));
    },
    [updateProgress],
  );

  const handleRestoreBackup = useCallback(
    (restored: UserProgress) => {
      if (!activeAccount) return;
      saveProgress(activeAccount.id, restored);
      setProgress(restored);
    },
    [activeAccount],
  );

  const handleStartGroupQuiz = useCallback(
    (group: CurriculumGroup, groupWords: WordEntry[]) => {
      const shuffled = shuffleWords(groupWords);
      setActiveSession({
        gameMode: 'solo',
        answerMode: progress.settings.answerMode,
        timerPreset: progress.settings.timerPreset,
        cpuDifficulty: progress.settings.cpuDifficulty,
        label: `体系演習：${group.title}`,
        endless: false,
        questions: shuffled.slice(0, Math.min(30, shuffled.length)),
      });
      setActiveTab('quiz');
    },
    [progress.settings],
  );

  const handleLaunchSectionQuiz = useCallback(
    (section: number) => {
      const secWords = shuffleWords(
        BASE_WORDS.filter((w) => w.section === section),
      );
      setActiveSession({
        gameMode: 'solo',
        answerMode: progress.settings.answerMode,
        timerPreset: progress.settings.timerPreset,
        cpuDifficulty: progress.settings.cpuDifficulty,
        label: `Section ${section} 早押し演習（20問）`,
        endless: false,
        questions: secWords.slice(0, 20),
      });
      setActiveTab('quiz');
    },
    [progress.settings],
  );

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const handleForceUpdate = useCallback(() => {
    const ok = window.confirm(
      'キャッシュを削除して最新バージョンへ強制アップデートしますか？（学習データとアカウントは保持されます）',
    );
    if (ok) {
      void forceHardUpdate();
    }
  }, []);

  const masteredCount = useMemo(
    () =>
      BASE_WORDS.filter((w) => progress.stats[String(w.id)]?.mastered).length,
    [progress.stats],
  );

  if (!activeAccount) {
    return (
      <>
        {!isOnline && (
          <div className="offline-banner" role="status">
            📡 オフライン動作中 — 端末内アカウントですぐに学習できます
          </div>
        )}
        <AuthScreen
          accounts={accounts}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  return (
    <div className="app-shell">
      <Header
        account={activeAccount}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
        }}
        isOnline={isOnline}
        sfxMuted={progress.settings.sfxMuted}
        onToggleSfx={() =>
          handleUpdateSettings({ sfxMuted: !progress.settings.sfxMuted })
        }
        installPrompt={installPrompt}
        onInstallPwa={handleInstallPwa}
        onForceUpdate={handleForceUpdate}
        appVersion={appVersion}
        masteredCount={masteredCount}
      />

      <main className="main-container">
        {activeTab === 'quiz' && (
          <QuizTab
            playerName={activeAccount.name}
            allWords={BASE_WORDS}
            progress={progress}
            activeSession={activeSession}
            onStartSession={setActiveSession}
            onEndSession={() => setActiveSession(null)}
            onUpdateSettings={handleUpdateSettings}
            onRecordWord={handleRecordWord}
            onToggleBookmark={handleToggleBookmark}
            onSaveBattle={handleSaveBattle}
          />
        )}

        {activeTab === 'systematic' && (
          <SystematicTab
            words={BASE_WORDS}
            progress={progress}
            onStartGroupQuiz={handleStartGroupQuiz}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        {activeTab === 'dictionary' && (
          <DictionaryTab
            baseWords={BASE_WORDS}
            progress={progress}
            onToggleBookmark={handleToggleBookmark}
            onImportCustomWords={handleImportCustomWords}
            onRemoveCustomWord={handleRemoveCustomWord}
          />
        )}

        {activeTab === 'analytics' && (
          <AnalyticsTab
            account={activeAccount}
            allAccounts={accounts}
            words={BASE_WORDS}
            progress={progress}
            onUpdateSettings={handleUpdateSettings}
            onLaunchSectionQuiz={handleLaunchSectionQuiz}
            onRestoreBackup={handleRestoreBackup}
            onLogout={handleLogout}
            onAccountChanged={refreshAccounts}
            installPrompt={installPrompt}
            onInstallPwa={handleInstallPwa}
            onForceUpdate={handleForceUpdate}
            appVersion={appVersion}
          />
        )}
      </main>
    </div>
  );
};

export default App;
