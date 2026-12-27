import React, { useState, useEffect, useRef } from 'react';
import { LockKeyhole, Eye, EyeOff } from 'lucide-react';
import {
  DEVICE_LOCK,
  configureDevice,
  gateEnabled,
  gateOpen,
  enterDevice,
  leaveDevice,
  biometricRecord,
  lock,
} from './storage.mjs';
import { securityPreferences } from './security.mjs';
import { biometricOpen, biometricTitle } from './device-access';
import { recoveryCode, validateNewPassword } from './credentials.mjs';
import { AccessDialog } from './AccessDialog';

export function DevicePassword({
  mode,
  close,
  credential = '',
  done,
}: {
  mode: string;
  close: () => void;
  credential?: string;
  done: () => void;
}) {
  const [old, O] = useState(''),
    [next, N] = useState(''),
    [again, A] = useState(''),
    [code, C] = useState(''),
    [saved, S] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState('');
  const off = mode === 'off',
    start = mode === 'start',
    recover = mode === 'recover';
  async function submit() {
    if (busy) return;
    E('');
    try {
      if (!off && !code) {
        validateNewPassword(next);
        if (next !== again) throw Error('رمز عبور و تکرار آن یکسان نیستند.');
        C(recoveryCode());
        return;
      }
      B(true);
      await configureDevice({
        secret: old,
        password: off ? null : next,
        accountPassword: old,
        code,
        recover,
      });
      done();
    } catch (e: any) {
      E(e.message);
      C('');
      S(false);
    } finally {
      B(false);
    }
  }
  return (
    <AccessDialog
      title={
        code
          ? 'کد بازیابی برنامه'
          : off
            ? 'خاموش کردن قفل'
            : start
              ? 'رمز عبور برنامه'
              : recover
                ? 'بازیابی رمز عبور برنامه'
                : 'تغییر رمز عبور برنامه'
      }
      close={close}
      busy={busy}
    >
      <form
        className="mb-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {code ? (
          <>
            <p>
              این کد را برای بازیابی رمز عبور برنامه در جای امن نگه دارید.
              {!start && ' کد قبلی پس از ذخیره غیرفعال می‌شود.'}
            </p>
            <div className="recovery-code" dir="ltr">
              {code}
            </div>
            <button
              type="button"
              onClick={async (e) => {
                const b = e.currentTarget;
                try {
                  await navigator.clipboard.writeText(code);
                  b.textContent = 'کپی شد';
                } catch {
                  E('کد را انتخاب و کپی کنید.');
                }
              }}
            >
              کپی کد
            </button>
            <label className="mb-check">
              <input type="checkbox" checked={saved} onChange={(e) => S(e.target.checked)} />
              کد را در جای امن ذخیره کردم.
            </label>
          </>
        ) : (
          <>
            {off && <p>برای باز کردن برنامه روی این دستگاه دیگر رمز عبور برنامه لازم نیست.</p>}
            {(!start || credential) && (
              <label>
                {recover ? 'کد بازیابی برنامه' : start ? credential : 'رمز عبور فعلی'}
                <input
                  dir="ltr"
                  type={recover ? 'text' : 'password'}
                  autoComplete={recover ? 'off' : 'current-password'}
                  value={old}
                  onChange={(e) => O(e.target.value)}
                  required
                />
              </label>
            )}
            {!off && (
              <>
                <label>
                  {start ? 'رمز عبور' : 'رمز عبور جدید'}
                  <input
                    dir="ltr"
                    type="password"
                    autoComplete="new-password"
                    value={next}
                    onChange={(e) => N(e.target.value)}
                    required
                  />
                </label>
                <label>
                  تکرار رمز عبور
                  <input
                    dir="ltr"
                    type="password"
                    autoComplete="new-password"
                    value={again}
                    onChange={(e) => A(e.target.value)}
                    required
                  />
                </label>
              </>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="message bad">
            {error}
          </p>
        )}
        <button
          type="submit"
          className={off ? '' : 'primary'}
          data-tone={off ? 'danger' : undefined}
          disabled={busy || (!!code && !saved)}
        >
          {busy
            ? 'در حال بررسی…'
            : off
              ? 'غیرفعال کردن قفل'
              : !code
                ? 'دریافت کد بازیابی'
                : start
                  ? 'فعال‌سازی و قفل برنامه'
                  : 'ذخیره رمز عبور جدید'}
        </button>
      </form>
    </AccessDialog>
  );
}

function Locked({ enter }: { enter: () => void }) {
  const [bio, D] = useState(false),
    [pass, P] = useState(''),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [recover, R] = useState(false),
    [show, S] = useState(false);
  useEffect(() => {
    biometricRecord(DEVICE_LOCK)
      .then((r) => D(!!r))
      .catch(() => {});
  }, []);
  async function run(useBio = false) {
    if (busy) return;
    B(true);
    E('');
    try {
      if (useBio) await biometricOpen(DEVICE_LOCK, '');
      else await enterDevice(pass);
      if (document.visibilityState === 'hidden') {
        leaveDevice();
        return;
      }
      enter();
    } catch {
      E(useBio ? 'تأیید انجام نشد. با رمز عبور برنامه وارد شوید.' : 'رمز عبور برنامه درست نیست.');
    } finally {
      B(false);
    }
  }
  return (
    <div className="signin-screen">
      <div className="signin-layout">
        <div className="signin-brand">
          <img src="/moneybox-signin.svg" width="140" height="140" alt="MONEYBOX" />
        </div>
        <section className="signin-content">
          <form
            className="signin-form"
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            <div className="signin-returning">
              <LockKeyhole size={22} />
              برنامه قفل است
            </div>
            <label className="signin-field">
              رمز عبور برنامه
              <div className="signin-input">
                <input
                  aria-label="رمز عبور برنامه"
                  type={show ? 'text' : 'password'}
                  dir="ltr"
                  value={pass}
                  autoComplete="current-password"
                  onChange={(e) => P(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className="signin-reveal"
                  aria-label={show ? 'پنهان کردن رمز' : 'نمایش رمز'}
                  onClick={() => S(!show)}
                >
                  {show ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            {error && (
              <p role="alert" className="signin-error">
                {error}
              </p>
            )}
            <button type="submit" className="primary signin-submit" disabled={busy}>
              ورود
            </button>
            {bio && (
              <button type="button" disabled={busy} onClick={() => run(true)}>
                ورود با {biometricTitle()}
              </button>
            )}
            <button type="button" disabled={busy} className="signin-mode" onClick={() => R(true)}>
              رمز عبور برنامه را فراموش کرده‌ام
            </button>
          </form>
        </section>
      </div>
      {recover && (
        <DevicePassword
          mode="recover"
          close={() => R(false)}
          done={() => {
            D(false);
            P('');
            E('');
            R(false);
          }}
        />
      )}
    </div>
  );
}

// Every route (including account selection and Safari export) passes through here.
export function DeviceGate({ children }: { children: React.ReactNode }) {
  const [state, set] = useState('loading'),
    [enabled, enable] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    gateEnabled()
      .then((v) => {
        enable(v);
        set(v ? 'locked' : 'open');
      })
      .catch(() => set('error'));
    const policy = () => enable(gateOpen());
    window.addEventListener('mb-lock-policy', policy);
    return () => window.removeEventListener('mb-lock-policy', policy);
  }, []);
  useEffect(() => {
    if (state !== 'open') return;
    let at: number | undefined, timer: number | undefined;
    const close = async () => {
      if (pending.current || !gateOpen()) return;
      pending.current = true;
      set('loading');
      try {
        await lock();
      } finally {
        leaveDevice();
        pending.current = false;
        enable(true);
        set('locked');
      }
    };
    const leave = () => {
      if (!gateOpen() || at !== undefined) return;
      const delay = securityPreferences(DEVICE_LOCK).delay;
      if (delay < 0) return;
      at = Date.now() + delay * 1000;
      if (delay === 0) void close();
      else timer = window.setTimeout(close, delay * 1000);
    };
    const back = () => {
      if (at !== undefined && Date.now() >= at) void close();
      clearTimeout(timer);
      at = undefined;
    };
    const visibility = () => (document.visibilityState === 'hidden' ? leave() : back());
    window.addEventListener('mb-lock-now', close);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', back);
    visibility();
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mb-lock-now', close);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', back);
    };
  }, [state, enabled]);
  if (state === 'error')
    return <p role="alert">خواندن تنظیمات امنیتی ممکن نشد. برنامه را دوباره باز کنید.</p>;
  if (state === 'locked') return <Locked enter={() => set('open')} />;
  return state === 'open' ? <>{children}</> : null;
}
