import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  DEVICE_LOCK,
  enterDevice,
  biometricRecord,
  setBiometric,
  verifyAppSecret,
  appAccess,
  openWithAppLock,
  unlock,
} from './storage.mjs';

const android = registerPlugin<any>('LedgerUnlock');
const nativeAndroid = () => Capacitor.getPlatform() === 'android' && Capacitor.isNativePlatform();
const bytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const enc = new TextEncoder();
const context = (name: string) => enc.encode('MONEYBOX device access v1 ' + name);
export const biometricTitle = () =>
  nativeAndroid()
    ? 'اثر انگشت یا چهره'
    : '__TAURI_INTERNALS__' in window
      ? 'Windows Hello'
      : 'کلید عبور دستگاه';
export async function biometricAvailable() {
  try {
    if (nativeAndroid()) return (await android.available()).ready;
    if (!window.isSecureContext || !window.PublicKeyCredential) return false;
    if (!(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())) return false;
    const capabilities = await (PublicKeyCredential as any).getClientCapabilities?.();
    return capabilities?.['extension:prf'] !== false;
  } catch {
    return false;
  }
}
async function prfKey(id: Uint8Array, salt: Uint8Array) {
  const assertion: any = await navigator.credentials.get({
    publicKey: {
      challenge: bytes(32),
      allowCredentials: [{ type: 'public-key', id }],
      userVerification: 'required',
      extensions: { prf: { eval: { first: salt } } },
      timeout: 60000,
    } as any,
  });
  const first = assertion?.getClientExtensionResults()?.prf?.results?.first;
  if (!first) throw Error('این دستگاه از ورود امن با کلید عبور پشتیبانی نمی‌کند.');
  return crypto.subtle.importKey('raw', first, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function enroll(name: string, password: string) {
  await verifyAppSecret(name, password);
  if (nativeAndroid()) {
    const data = await android.protect({ name, password });
    return setBiometric(name, { android: true, ...data });
  }
  const salt = bytes(32),
    iv = bytes(12);
  const credential: any = await navigator.credentials.create({
    publicKey: {
      challenge: bytes(32),
      rp: { name: 'MONEYBOX' },
      user: { id: bytes(32), name, displayName: 'MONEYBOX' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      extensions: { prf: {} },
      timeout: 60000,
    } as any,
  });
  if (!credential?.getClientExtensionResults()?.prf?.enabled)
    throw Error('کلید عبور این دستگاه از ورود امن پشتیبانی نمی‌کند. رمز فعلی معتبر است.');
  const id = new Uint8Array(credential.rawId);
  const key = await prfKey(id, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: context(name) },
    key,
    enc.encode(password),
  );
  return setBiometric(name, { id, salt, iv, cipher });
}
export async function forgetBiometric(name: string) {
  await setBiometric(name, null);
  if (nativeAndroid()) await android.remove({ name });
}
export async function biometricOpen(name: string, url: string) {
  const rec = await biometricRecord(name);
  if (!rec) throw Error('با رمز عبور وارد شوید.');
  const password = rec.android
    ? (await android.open({ name, ...rec })).password
    : new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: rec.iv, additionalData: context(name) },
          await prfKey(rec.id, rec.salt),
          rec.cipher,
        ),
      );
  if (name === DEVICE_LOCK) await enterDevice(password);
  else if ((await appAccess(name)) === 'app') await openWithAppLock(name, url, password);
  else await unlock({ name, url, password });
}
