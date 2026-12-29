import { Flash } from './Flash';
import { BiometricControl } from './AccountAccess';
import { DEVICE_LOCK, gateOpen, connection, refreshDeviceSession } from './storage.mjs';
import { DevicePassword } from './DeviceGate';
import { AnchoredSelect } from './AnchoredSelect';
import React, { useState } from 'react';
import { LockKeyhole, KeyRound } from 'lucide-react';
import { PasswordRecoveryForm } from './PasswordRecoveryForm';
import { AccessDialog } from './AccessDialog';
import { securityPreferences, updateSecurityPreferences } from './security.mjs';

const delays = [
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
  const enabled = gateOpen(),
    info = connection(),
    legacy = !enabled && access !== 'auto' && !!access;
  const key = enabled ? DEVICE_LOCK : name;
  const [mode, M] = useState(''),
    [delay, D] = useState(() => securityPreferences(key).delay),
    [error, E] = useState('');
  const change = async (value: number) => {
    try {
      D(updateSecurityPreferences(key, { delay: value }).delay);
      if (!enabled) await refreshDeviceSession();
    } catch {
      D(updateSecurityPreferences(key, { delay: 0 }).delay);
      E('ذخیره زمان قفل ممکن نشد.');
    }
  };
  return (
    <section className="security-panel">
      <div className="access-link">
        <LockKeyhole size={19} />
        <b>قفل برنامه</b>
        <button
          type="button"
          className="dashboard-section-switch"
          aria-label="قفل برنامه"
          role="switch"
          aria-checked={enabled}
          disabled={!access}
          onClick={() => M(enabled ? 'off' : 'start')}
        >
          <span />
        </button>
      </div>
      {(enabled || legacy) && (
        <div className="access-body lock-tools">
          <div className="security-setting">
            <b>{enabled ? 'قفل خودکار' : 'قفل خودکار حساب'}</b>
            <AnchoredSelect
              key={key}
              aria-label="زمان قفل خودکار"
              value={delay}
              onChange={(e) => change(Number(e.target.value))}
            >
              {delays.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </AnchoredSelect>
          </div>
          <BiometricControl name={key} />

          {!info.automatic && !info.cloud && !info.paused && (
            <details className="access-options">
              <summary>رمز عبور حساب و بازیابی</summary>
              <div className="security-setting">
                <b>رمز عبور حساب</b>
                <button onClick={() => M('account')}>تغییر</button>
              </div>
              <button onClick={() => M('replace')}>کد بازیابی اضطراری</button>
            </details>
          )}
          <div className="lock-now">
            {enabled && (
              <button className="ghost" onClick={() => M('change')}>
                <KeyRound size={16} />
                تغییر رمز عبور برنامه
              </button>
            )}
            <button type="button" className="ghost" onClick={onLock}>
              <LockKeyhole size={17} />
              قفل کردن برنامه
            </button>
          </div>
        </div>
      )}
      {mode &&
        (['account', 'replace'].includes(mode) ? (
          <AccessDialog title="رمز عبور حساب" close={() => M('')}>
            <PasswordRecoveryForm
              mode={mode === 'account' ? 'change' : 'replace'}
              name={name}
              onCancel={() => M('')}
              onDone={onLock}
            />
          </AccessDialog>
        ) : (
          <DevicePassword
            mode={mode}
            close={() => M('')}
            credential={legacy ? (access === 'app' ? 'رمز قبلی این دستگاه' : 'رمز عبور فعلی حساب') : ''}
            done={() => {
              M('');
              if (mode === 'off') location.reload();
              else window.dispatchEvent(new Event('mb-lock-now'));
            }}
          />
        ))}
      {error && <Flash text={error}/>}
    </section>
  );
}
