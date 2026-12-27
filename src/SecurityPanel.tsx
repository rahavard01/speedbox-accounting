import { PersonalSecurity, BiometricControl, RemovePersonalLock } from './AccountAccess';
import { connection, setCloudAppLock } from './storage.mjs';
import { AnchoredSelect } from './AnchoredSelect';
import React, { useEffect, useState } from 'react';
import { LockKeyhole, KeyRound } from 'lucide-react';
import { PasswordRecoveryForm } from './PasswordRecoveryForm';
import { recoveryStatus, refreshDeviceSession } from './storage.mjs';
import { securityPreferences, updateSecurityPreferences } from './security.mjs';
const delayOptions = [
  [0, 'بلافاصله'],
  [30, '۳۰ ثانیه'],
  [60, '۱ دقیقه'],
  [300, '۵ دقیقه'],
  [900, '۱۵ دقیقه'],
  [-1, 'هرگز'],
] as const;
export function SecurityPanel({
  name,
  onLock,
  access,
}: {
  access: string;
  name: string;
  onLock: () => void;
}) {
  const [prefs, setPrefs] = useState(() => securityPreferences(name)),
    [error, setError] = useState(''),
    [action, setAction] = useState<'change' | 'replace' | null>(null),
    [recovery, setRecovery] = useState(false);
  useEffect(() => {
    let active = true;
    setPrefs(securityPreferences(name));
    recoveryStatus()
      .then((v) => {
        if (active) setRecovery(v.enabled);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [name]);
  const [saving, setSaving] = useState(false);
  const change = async (delay: number) => {
    setSaving(true);
    try {
      setPrefs(updateSecurityPreferences(name, { delay }));
      await refreshDeviceSession();
      setError('');
    } catch (e: any) {
      setPrefs(updateSecurityPreferences(name, { delay: 0 }));
      setError(e.message || 'ذخیره تنظیمات ممکن نشد');
    } finally {
      setSaving(false);
    }
  };
  if (connection().automatic) return <PersonalSecurity onLock={onLock} />;
  const cloud = connection().cloud || connection().paused;
  return (
    <section className="security-panel mb-box">
      {cloud ? <CloudLock access={access} onLock={onLock} /> : <RemovePersonalLock />}
      {access !== 'auto' && (
        <>
          <div className="security-setting">
            <div>
              <b>قفل خودکار</b>
            </div>
            <AnchoredSelect
              aria-label="زمان قفل خودکار"
              disabled={saving}
              value={prefs.delay}
              onChange={(e) => change(Number(e.target.value))}
            >
              {delayOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </AnchoredSelect>
          </div>
          <BiometricControl name={name} />
        </>
      )}
      {!connection().paused && (
        <details className="access-options">
          <summary>{cloud ? 'رمز حساب و بازیابی' : 'رمز برنامه و بازیابی'}</summary>
          <div className="security-action-group">
            <div className="security-setting">
              <div>
                <b>{cloud ? 'تغییر رمز حساب' : 'تغییر رمز برنامه'}</b>
              </div>
              <button
                type="button"
                className="ghost"
                onClick={() => setAction(action === 'change' ? null : 'change')}
              >
                <KeyRound size={16} /> تغییر
              </button>
            </div>
            {action === 'change' && (
              <PasswordRecoveryForm
                key="change"
                mode="change"
                name={name}
                onDone={onLock}
                onCancel={() => setAction(null)}
              />
            )}
          </div>
          <div className="security-action-group">
            <div className="security-setting">
              <div>
                <b>کد بازیابی اضطراری</b>
              </div>
              <button
                type="button"
                className="ghost"
                onClick={() => setAction(action === 'replace' ? null : 'replace')}
              >
                {recovery ? 'جایگزینی' : 'ایجاد کد'}
              </button>
            </div>
            {action === 'replace' && (
              <PasswordRecoveryForm
                key="replace"
                mode="replace"
                name={name}
                onDone={onLock}
                onCancel={() => setAction(null)}
              />
            )}
          </div>
        </details>
      )}
      {error && (
        <p className="message bad" role="alert">
          {error}
        </p>
      )}
      {access !== 'auto' && (
        <button type="button" className="ghost" data-tone="neutral" onClick={onLock}>
          <LockKeyhole size={17} /> قفل کردن برنامه
        </button>
      )}
    </section>
  );
}
function CloudLock({ access, onLock }: { access: string; onLock: () => void }) {
  const [mode, setMode] = useState(''),
    [current, C] = useState(''),
    [next, N] = useState(''),
    [repeat, R] = useState(''),
    [busy, B] = useState(false),
    [error, E] = useState('');
  function edit(m: string) {
    setMode(m);
    C('');
    N('');
    R('');
    E('');
  }
  const off = mode === 'off';
  const save = async () => {
    if (!off && next !== repeat) return E('تکرار رمز یکسان نیست.');
    B(true);
    try {
      await setCloudAppLock(current, off ? null : next);
      if (off) location.reload();
      else onLock();
    } catch (e: any) {
      E(e.message);
      B(false);
    }
  };
  return (
    <>
      <div className="mb-row">
        <b>قفل با رمز</b>
        <button
          className="dashboard-section-switch"
          role="switch"
          aria-label="قفل برنامه"
          aria-checked={access !== 'auto'}
          disabled={busy}
          onClick={() => edit(mode ? '' : access === 'auto' ? 'set' : 'off')}
        >
          <span />
        </button>
      </div>
      {!mode && access !== 'auto' && (
        <button className="ghost" onClick={() => edit('set')}>
          {access === 'app' ? 'تغییر رمز برنامه' : 'تعیین رمز جداگانه برای برنامه'}
        </button>
      )}
      {mode && (
        <div className="mb-form">
          {off && <p>برنامه روی این دستگاه بدون رمز باز می‌شود.</p>}
          <label>
            {access === 'app' ? 'رمز فعلی برنامه' : 'رمز حساب'}
            <input
              dir="ltr"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => C(e.target.value)}
            />
          </label>
          {!off && (
            <div className="mb-fields">
              <label>
                رمز جدید برنامه
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={next}
                  onChange={(e) => N(e.target.value)}
                />
              </label>
              <label>
                تکرار رمز برنامه
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => R(e.target.value)}
                />
              </label>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="mb-access-actions">
            <button
              disabled={busy || !current || (!off && (!next || !repeat))}
              className="primary"
              onClick={save}
            >
              {off ? 'غیرفعال کردن قفل' : 'ذخیره و قفل برنامه'}
            </button>
            <button disabled={busy} onClick={() => edit('')}>
              انصراف
            </button>
          </div>
        </div>
      )}
    </>
  );
}
