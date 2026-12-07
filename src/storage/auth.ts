import type { AccountRecord } from '../types.ts';
import { normalizeFullWidthDigits } from '../engine/normalizer.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const ACCOUNTS_KEY = 'target1900_accounts_v1';
const ACTIVE_ACCOUNT_KEY = 'target1900_active_account_v1';
export const PROGRESS_KEY_PREFIX = 'target1900_progress_v1:';
export const MAX_ACCOUNT_NAME_LEN = 20;

function getDefaultStorage(): StorageLike {
  if (typeof globalThis.localStorage !== 'undefined') {
    return globalThis.localStorage;
  }
  throw new Error('localStorage is not available; pass a StorageLike instance');
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSaltHex(byteLength = 16): string {
  const arr = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

export async function hashPinWithSalt(
  pin: string,
  salt: string,
): Promise<string> {
  const normalizedPin = normalizeFullWidthDigits(pin).trim();
  const data = new TextEncoder().encode(`target1900-v1:${salt}:${normalizedPin}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function normalizePinInput(raw: string): string {
  return normalizeFullWidthDigits(raw).replace(/\D/g, '').slice(0, 4);
}

export function validateAccountName(rawName: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: '名前を入力してください。' };
  }
  if ([...trimmed].length > MAX_ACCOUNT_NAME_LEN) {
    return {
      valid: false,
      trimmed,
      error: `名前は${MAX_ACCOUNT_NAME_LEN}文字以内で入力してください。`,
    };
  }
  return { valid: true, trimmed };
}

export function validatePinFormat(rawPin: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeFullWidthDigits(rawPin).trim();
  if (!/^\d{4}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'PINコードは4桁の数字で入力してください。',
    };
  }
  return { valid: true, normalized };
}

export function listAccounts(storage: StorageLike = getDefaultStorage()): AccountRecord[] {
  try {
    const raw = storage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AccountRecord =>
        item &&
        typeof item === 'object' &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.salt === 'string' &&
        typeof item.pinHash === 'string',
    );
  } catch {
    return [];
  }
}

function saveAccounts(accounts: AccountRecord[], storage: StorageLike): void {
  storage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export function getActiveAccountId(
  storage: StorageLike = getDefaultStorage(),
): string | null {
  const id = storage.getItem(ACTIVE_ACCOUNT_KEY);
  if (!id) return null;
  const exists = listAccounts(storage).some((a) => a.id === id);
  return exists ? id : null;
}

export function getActiveAccount(
  storage: StorageLike = getDefaultStorage(),
): AccountRecord | null {
  const id = getActiveAccountId(storage);
  if (!id) return null;
  return listAccounts(storage).find((a) => a.id === id) ?? null;
}

export function setActiveAccountId(
  accountId: string | null,
  storage: StorageLike = getDefaultStorage(),
): void {
  if (!accountId) {
    storage.removeItem(ACTIVE_ACCOUNT_KEY);
  } else {
    storage.setItem(ACTIVE_ACCOUNT_KEY, accountId);
  }
}

export function logoutAccount(storage: StorageLike = getDefaultStorage()): void {
  storage.removeItem(ACTIVE_ACCOUNT_KEY);
}

export async function registerAccount(
  rawName: string,
  rawPin: string,
  rawConfirmPin: string,
  storage: StorageLike = getDefaultStorage(),
): Promise<{ ok: true; account: AccountRecord } | { ok: false; error: string }> {
  const nameCheck = validateAccountName(rawName);
  if (!nameCheck.valid) {
    return { ok: false, error: nameCheck.error ?? '名前が不正です。' };
  }

  const pinCheck = validatePinFormat(rawPin);
  if (!pinCheck.valid) {
    return { ok: false, error: pinCheck.error ?? 'PINが不正です。' };
  }

  const confirmNormalized = normalizeFullWidthDigits(rawConfirmPin).trim();
  if (pinCheck.normalized !== confirmNormalized) {
    return { ok: false, error: '確認用PINコードが一致しません。' };
  }

  const accounts = listAccounts(storage);
  const nameLower = nameCheck.trimmed.toLowerCase();
  if (accounts.some((a) => a.name.trim().toLowerCase() === nameLower)) {
    return {
      ok: false,
      error: `「${nameCheck.trimmed}」は既に登録されています。別の名前を使用するかログインしてください。`,
    };
  }

  const salt = generateSaltHex(16);
  const pinHash = await hashPinWithSalt(pinCheck.normalized, salt);
  const now = new Date().toISOString();
  const id = `acc_${Date.now().toString(36)}_${generateSaltHex(4)}`;

  const account: AccountRecord = {
    id,
    name: nameCheck.trimmed,
    salt,
    pinHash,
    createdAt: now,
    lastLoginAt: now,
  };

  saveAccounts([...accounts, account], storage);
  setActiveAccountId(account.id, storage);
  return { ok: true, account };
}

export async function loginAccount(
  rawName: string,
  rawPin: string,
  storage: StorageLike = getDefaultStorage(),
): Promise<{ ok: true; account: AccountRecord } | { ok: false; error: string }> {
  const nameCheck = validateAccountName(rawName);
  if (!nameCheck.valid) {
    return { ok: false, error: nameCheck.error ?? '名前を入力してください。' };
  }

  const pinCheck = validatePinFormat(rawPin);
  if (!pinCheck.valid) {
    return { ok: false, error: pinCheck.error ?? 'PINコードは4桁の数字です。' };
  }

  const accounts = listAccounts(storage);
  const nameLower = nameCheck.trimmed.toLowerCase();
  const target = accounts.find((a) => a.name.trim().toLowerCase() === nameLower);
  if (!target) {
    return {
      ok: false,
      error: `「${nameCheck.trimmed}」のアカウントが見つかりません。新規登録してください。`,
    };
  }

  const computedHash = await hashPinWithSalt(pinCheck.normalized, target.salt);
  if (computedHash !== target.pinHash) {
    return { ok: false, error: 'PINコードが正しくありません。' };
  }

  const updated: AccountRecord = {
    ...target,
    lastLoginAt: new Date().toISOString(),
  };
  saveAccounts(
    accounts.map((a) => (a.id === target.id ? updated : a)),
    storage,
  );
  setActiveAccountId(updated.id, storage);
  return { ok: true, account: updated };
}

export async function changeAccountPin(
  accountId: string,
  currentPin: string,
  newPin: string,
  confirmNewPin: string,
  storage: StorageLike = getDefaultStorage(),
): Promise<{ ok: true; account: AccountRecord } | { ok: false; error: string }> {
  const currentCheck = validatePinFormat(currentPin);
  if (!currentCheck.valid) {
    return { ok: false, error: '現在のPINコードを4桁の数字で入力してください。' };
  }
  const newCheck = validatePinFormat(newPin);
  if (!newCheck.valid) {
    return { ok: false, error: '新しいPINコードを4桁の数字で入力してください。' };
  }
  if (newCheck.normalized !== normalizeFullWidthDigits(confirmNewPin).trim()) {
    return { ok: false, error: '新しいPINコード（確認用）が一致しません。' };
  }

  const accounts = listAccounts(storage);
  const target = accounts.find((a) => a.id === accountId);
  if (!target) {
    return { ok: false, error: 'アカウントが見つかりません。' };
  }

  const verifyHash = await hashPinWithSalt(currentCheck.normalized, target.salt);
  if (verifyHash !== target.pinHash) {
    return { ok: false, error: '現在のPINコードが正しくありません。' };
  }

  const newSalt = generateSaltHex(16);
  const newHash = await hashPinWithSalt(newCheck.normalized, newSalt);
  const updated: AccountRecord = {
    ...target,
    salt: newSalt,
    pinHash: newHash,
  };
  saveAccounts(
    accounts.map((a) => (a.id === accountId ? updated : a)),
    storage,
  );
  return { ok: true, account: updated };
}

export async function deleteAccount(
  accountId: string,
  pin: string,
  storage: StorageLike = getDefaultStorage(),
): Promise<{ ok: true } | { ok: false; error: string }> {
  const pinCheck = validatePinFormat(pin);
  if (!pinCheck.valid) {
    return { ok: false, error: '削除確認のため4桁のPINコードを入力してください。' };
  }

  const accounts = listAccounts(storage);
  const target = accounts.find((a) => a.id === accountId);
  if (!target) {
    return { ok: false, error: 'アカウントが見つかりません。' };
  }

  const verifyHash = await hashPinWithSalt(pinCheck.normalized, target.salt);
  if (verifyHash !== target.pinHash) {
    return { ok: false, error: 'PINコードが一致しません。削除を中止しました。' };
  }

  saveAccounts(
    accounts.filter((a) => a.id !== accountId),
    storage,
  );
  storage.removeItem(`${PROGRESS_KEY_PREFIX}${accountId}`);
  if (storage.getItem(ACTIVE_ACCOUNT_KEY) === accountId) {
    storage.removeItem(ACTIVE_ACCOUNT_KEY);
  }
  return { ok: true };
}
