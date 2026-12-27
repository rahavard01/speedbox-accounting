import React, { useEffect, useState } from 'react';
import { Cloud, ShieldCheck, Fingerprint, LockKeyhole, RefreshCw } from 'lucide-react';
import {
  connection,
  removePersonalLock,
  personalLockActive,
  connectBook,
  pauseCloud,
  continueCloud,
  protectPersonal,
  biometricRecord,
  deleteCloud,
  sync,
  syncStatus,
  profile,
  lock,
  unlock,
  historyList,
  historySave,
  historyRestore,
} from './storage.mjs';
import { RegistrationCheck } from './RegistrationCheck';
import { recoveryCode } from './credentials.mjs';
import { biometricAvailable, biometricTitle, enroll, forgetBiometric } from './device-access';
import { displayName } from './DeviceHome';
import { localTimestampText } from './calendar.mjs';

export function PersonalSecurity({ onLock }: { onLock: () => void }) {
  const [active, A] = useState(false),
    [pass, P] = useState(''),
    [repeat, R] = useState(''),
    [code, C] = useState(''),
    [saved, S] = useState(false),
    [error, E] = useState(''),
    [busy, B] = useState(false);
  const submit = async () => {
    E('');
    if (pass.length < 4 || pass.length > 256 || pass !== repeat)
      return E('رمز باید ۴ تا ۲۵۶ کاراکتر باشد و با تکرار آن یکسان باشد.');
    if (!code) return C(recoveryCode());
    B(true);
    try {
      await protectPersonal(pass, code);
      onLock();
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  };
  return (
    <section className="panel mb-box">
      <h2>
        <ShieldCheck size={19} />
        امنیت و ورود
      </h2>
      <div className="mb-row">
        <div>
          <b>قفل برنامه</b>
          <p className="subtle">برای باز کردن این دفتر رمز تعیین کنید.</p>
        </div>
        <button
          type="button"
          className="dashboard-section-switch"
          role="switch"
          aria-label="قفل برنامه"
          aria-checked={active}
          disabled={busy}
          onClick={() => {
            A(!active);
            C('');
            P('');
            R('');
            S(false);
            E('');
          }}
        >
          <span />
        </button>
      </div>
      {active && (
        <div className="mb-form">
          {!code ? (
            <div className="mb-fields">
              <label>
                رمز ورود
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={pass}
                  onChange={(e) => P(e.target.value)}
                />
              </label>
              <label>
                تکرار رمز ورود
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => R(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <>
              <b>کد بازیابی اضطراری</b>
              <p>این کد را خارج از برنامه نگه دارید. بدون رمز یا کد، دفتر قابل بازیابی نیست.</p>
              <div className="recovery-code" dir="ltr">
                {code}
              </div>
              <button
                onClick={() =>
                  navigator.clipboard
                    .writeText(code)
                    .then(() => E('کد کپی شد.'))
                    .catch(() => E('کد را انتخاب و کپی کنید.'))
                }
              >
                کپی کد
              </button>
              <label className="mb-check">
                <input type="checkbox" checked={saved} onChange={(e) => S(e.target.checked)} />
                کد را در جای امن ذخیره کردم.
              </label>
            </>
          )}
          <div className="mb-access-actions">
            <button className="primary" disabled={busy || (!!code && !saved)} onClick={submit}>
              <LockKeyhole size={17} />
              {code ? 'فعال‌سازی و قفل برنامه' : 'دریافت کد بازیابی'}
            </button>
          </div>
          {error && <p role="status">{error}</p>}
        </div>
      )}
    </section>
  );
}

export function RemovePersonalLock() {
  const [active, A] = useState(false),
    [pass, P] = useState(''),
    [error, E] = useState(''),
    [busy, B] = useState(false);
  if (!personalLockActive()) return null;
  const submit = async () => {
    B(true);
    E('');
    try {
      await removePersonalLock(pass);
      location.reload();
    } catch (e: any) {
      E(e.message);
      B(false);
    }
  };
  return (
    <div className="mb-form">
      <div className="mb-row">
        <b>قفل برنامه</b>
        <button
          className="dashboard-section-switch"
          role="switch"
          aria-label="قفل برنامه"
          aria-checked={!active}
          disabled={busy}
          onClick={() => {
            A(!active);
            P('');
            E('');
          }}
        >
          <span />
        </button>
      </div>
      {active && (
        <>
          <p>
            دفتر روی این دستگاه بدون رمز باز می‌شود. ورود بیومتریک و کد بازیابی این دفتر غیرفعال می‌شوند. رمز فایل‌های
            قبلی تغییری نمی‌کند.
          </p>
          <label>
            رمز فعلی
            <input
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          <div className="mb-access-actions">
            <button data-tone="danger" disabled={busy || !pass} onClick={submit}>
              غیرفعال کردن قفل
            </button>
            <button
              disabled={busy}
              onClick={() => {
                A(false);
                P('');
                E('');
              }}
            >
              انصراف
            </button>
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function BiometricControl({ name }: { name: string }) {
  const [ready, A] = useState(false),
    [enabled, D] = useState(false),
    [editing, T] = useState(false),
    [pass, P] = useState(''),
    [busy, B] = useState(false),
    [error, E] = useState('');
  useEffect(() => {
    biometricAvailable().then(A);
    biometricRecord(name).then((x) => D(!!x));
  }, [name]);
  if (!ready && !enabled) return null;
  const run = async () => {
    B(true);
    E('');
    try {
      if (enabled) await forgetBiometric(name);
      else await enroll(name, pass);
      D(!enabled);
      T(false);
    } catch (e: any) {
      E(e.name === 'NotAllowedError' ? 'درخواست تأیید نشد. از رمز عبور استفاده کنید.' : e.message);
    } finally {
      P('');
      B(false);
    }
  };
  return (
    <div className="mb-form">
      <div className="mb-row">
        <b>
          <Fingerprint size={18} /> ورود با {biometricTitle()}
        </b>
        <button disabled={busy} onClick={() => (enabled ? run() : T(!editing))}>
          {enabled ? 'غیرفعال کردن' : editing ? 'انصراف' : 'فعال کردن'}
        </button>
      </div>
      {editing && (
        <>
          <p>با تأیید دستگاه، دفتر روی همین دستگاه باز می‌شود. رمز ورود را نگه دارید.</p>
          <label>
            رمز فعلی
            <input type="password" autoComplete="current-password" value={pass} onChange={(e) => P(e.target.value)} />
          </label>
          <button className="primary" disabled={busy || !pass} onClick={run}>
            تأیید دستگاه
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function CloudPanel({
  url,
  onSwitch,
  beforeSwitch,
  onConnected,
}: {
  url: string;
  onConnected: (name: string, url: string) => void;
  onSwitch: () => void;
  beforeSwitch: () => Promise<void>;
}) {
  const info = connection();
  const [mode, M] = useState(''),
    [name, N] = useState(''),
    [pass, P] = useState(''),
    [repeat, R] = useState(''),
    [verification, V] = useState(''),
    [merge, G] = useState(false),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [history, H] = useState<any[]>([]),
    [list, L] = useState<any[]>([]),
    [retry, K] = useState(0);
  useEffect(() => {
    profile().then((p) => L(p.list));
  }, []);
  const [status, Z] = useState(syncStatus);
  useEffect(() => {
    const update = () => Z(syncStatus());
    window.addEventListener('sba-sync', update);
    return () => window.removeEventListener('sba-sync', update);
  }, []);
  const choose = (task: string) => {
    M(task);
    E('');
    N('');
    P('');
    R('');
    G(false);
    V('');
  };
  const create = mode === 'create';
  const act = async (fn: () => Promise<any>) => {
    if (busy) return;
    B(true);
    E('');
    try {
      await fn();
    } catch (e: any) {
      E(e.message);
      if (create) {
        K((x) => x + 1);
        V('');
      }
    } finally {
      B(false);
    }
  };
  const link = () =>
    act(async () => {
      if (!name.trim() || pass.length < 4) throw Error('نام کاربری و رمز عبور را وارد کنید.');
      if (create && pass !== repeat) throw Error('تکرار رمز یکسان نیست.');
      if (
        !confirm(
          create
            ? 'نسخهٔ رمزنگاری‌شدهٔ دفتر و پیوست‌ها به حساب جدید منتقل شود؟'
            : merge
              ? 'پس از پشتیبان‌گیری، دفتر فعلی، پیوست‌ها و پیامک‌های در انتظار با دفتر ابری ادغام شوند؟'
              : 'دفتر ابری جداگانه باز شود؟ دفتر محلی روی دستگاه باقی می‌ماند.',
        )
      )
        return;
      const target = await connectBook({ name, password: pass, url, verification, create, merge: create || merge });
      await beforeSwitch();
      await lock();
      try {
        await unlock({ name: target, password: pass, url });
        onConnected(target, url);
      } catch {
        location.reload();
      }
    });
  const active = info.cloud;
  return (
    <section className="panel mb-box">
      <h2>
        <Cloud size={20} />
        همگام‌سازی بین دستگاه‌ها
      </h2>
      <div className="mb-row">
        <b>{displayName(info.name)}</b>
        <span className="mb-tag">{active ? 'ابری' : info.paused ? 'همگام‌سازی متوقف است' : 'فقط روی این دستگاه'}</span>
      </div>
      {!active && !info.paused && (
        <>
          <p className="subtle">
            با فعال‌سازی، دفتر، پیوست‌ها و تراکنش‌های پیامکی در انتظار به‌صورت رمزنگاری‌شده بین دستگاه‌ها همگام می‌شوند.
          </p>
          {!mode && (
            <div className="mb-access-actions">
              <button className="primary" onClick={() => choose('create')}>
                ایجاد حساب ابری
              </button>
              <button onClick={() => choose('login')}>ورود به حساب ابری</button>
            </div>
          )}
          {(create || mode === 'login') && (
            <div className="mb-form">
              <b>{create ? 'ایجاد حساب ابری' : 'ورود به حساب ابری'}</b>
              <div className="mb-fields">
                <label>
                  نام کاربری
                  <input
                    dir="ltr"
                    autoComplete="username"
                    autoCapitalize="none"
                    value={name}
                    onChange={(e) => N(e.target.value)}
                  />
                </label>
                <label>
                  رمز عبور
                  <input
                    type="password"
                    dir="ltr"
                    autoComplete={create ? 'new-password' : 'current-password'}
                    value={pass}
                    onChange={(e) => P(e.target.value)}
                  />
                </label>
                {create && (
                  <label>
                    تکرار رمز عبور
                    <input
                      dir="ltr"
                      type="password"
                      autoComplete="new-password"
                      value={repeat}
                      onChange={(e) => R(e.target.value)}
                    />
                  </label>
                )}
              </div>
              {create ? (
                <>
                  <p>
                    دفتر محلی با قفل فعلی روی دستگاه می‌ماند. قبل از انتقال از آن پشتیبان می‌گیریم. برای حساب ابری رمز
                    قوی و متفاوت انتخاب کنید.
                  </p>
                  <RegistrationCheck key={retry} url={url} onToken={V} />
                </>
              ) : (
                <>
                  <label className="mb-check">
                    <input type="checkbox" checked={merge} onChange={(e) => G(e.target.checked)} />
                    ادغام اطلاعات این دفتر با حساب ابری
                  </label>
                  <p>
                    {merge
                      ? 'قبل از ادغام پشتیبان می‌گیریم. دفتر محلی با قفل فعلی روی دستگاه می‌ماند.'
                      : 'حساب ابری جدا باز می‌شود و این دفتر روی دستگاه می‌ماند.'}
                  </p>
                </>
              )}
              <div className="mb-access-actions">
                <button className="primary" disabled={busy || (create && !verification)} onClick={link}>
                  {busy ? 'در حال بررسی' : create ? 'ساخت و انتقال' : merge ? 'ورود و ادغام' : 'ورود جداگانه'}
                </button>
                <button disabled={busy} onClick={() => choose('')}>
                  انصراف
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {active && (
        <>
          <p className="subtle">
            {status.status === 'error'
              ? status.detail
              : status.status === 'pending'
                ? 'در انتظار همگام‌سازی'
                : status.status === 'syncing'
                  ? 'در حال همگام‌سازی…'
                  : status.lastSuccess
                    ? 'آخرین همگام‌سازی موفق ' + localTimestampText(status.lastSuccess)
                    : 'تغییرات هنگام اتصال به اینترنت همگام می‌شوند.'}
          </p>
          {!mode && (
            <>
              <div className="mb-access-actions">
                <button className="primary" disabled={busy} onClick={() => act(sync)}>
                  <RefreshCw size={16} />
                  همگام‌سازی
                </button>
                <button disabled={busy} onClick={() => choose('pause')}>
                  توقف در این دستگاه
                </button>
              </div>
              <div className="mb-access-actions">
                <button
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      H(await historyList());
                      M('history');
                    })
                  }
                >
                  نسخه‌های ابری
                </button>
                <button data-tone="danger" disabled={busy} onClick={() => choose('delete')}>
                  حذف از سرور
                </button>
              </div>
            </>
          )}
          {mode === 'history' && (
            <div className="mb-form">
              <b>نسخه‌های ابری تاریخ‌دار</b>
              <p>
                تا ۷ نسخهٔ رمزنگاری‌شده با درخواست شما روی سرور نگه‌داری می‌شود. بازیابی، اطلاعات نسخه را با دفتر فعلی
                ادغام می‌کند.
              </p>
              {history.map((x) => (
                <div className="mb-row" key={x}>
                  <span>{localTimestampText(Number(x))}</span>
                  <button
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        if (confirm('نسخه با دفتر فعلی ادغام و همگام شود؟')) {
                          await historyRestore(x);
                          location.reload();
                        }
                      })
                    }
                  >
                    بازیابی
                  </button>
                </div>
              ))}
              <div className="mb-access-actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await historySave();
                      H(await historyList());
                    })
                  }
                >
                  ذخیره نسخه ابری
                </button>
                <button disabled={busy} onClick={() => choose('')}>
                  بستن
                </button>
              </div>
            </div>
          )}
          {mode === 'pause' && (
            <div className="mb-form">
              <p>
                دفتر و پیوست‌ها روی این دستگاه می‌مانند. حساب ابری حذف نمی‌شود. پس از ادامه، تغییرات دو طرف ادغام
                می‌شوند. در صورت فعال بودن اعلانات، دوباره آن‌ها را فعال کنید.
              </p>
              <div className="mb-access-actions">
                <button
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await beforeSwitch();
                      await pauseCloud();
                      location.reload();
                    })
                  }
                >
                  توقف همگام‌سازی
                </button>
                <button disabled={busy} onClick={() => choose('')}>
                  انصراف
                </button>
              </div>
            </div>
          )}
          {mode === 'delete' && (
            <div className="mb-form">
              <p>
                دفتر، نسخه‌های ابری و پیوست‌ها از سرور حذف می‌شوند. نسخهٔ این دستگاه باقی می‌ماند. ابتدا سایر دستگاه‌ها
                را همگام کنید. این کار بازگشت‌پذیر نیست.
              </p>
              <label>
                رمز فعلی حساب
                <input type="password" value={pass} onChange={(e) => P(e.target.value)} />
              </label>
              <label>
                برای تأیید، «حذف» را بنویسید
                <input value={repeat} onChange={(e) => R(e.target.value)} />
              </label>
              <div className="mb-access-actions">
                <button
                  data-tone="danger"
                  disabled={busy || !pass || repeat !== 'حذف'}
                  onClick={() =>
                    act(async () => {
                      if (confirm('حذف قطعی نسخه‌های سرور؟')) {
                        await beforeSwitch();
                        await deleteCloud(pass);
                        location.reload();
                      }
                    })
                  }
                >
                  حذف قطعی
                </button>
                <button disabled={busy} onClick={() => choose('')}>
                  انصراف
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {info.paused && (
        <>
          <p>تغییرات فعلاً فقط روی این دستگاه ذخیره می‌شوند.</p>
          <div className="mb-access-actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  if (confirm('تغییرات دستگاه با سرور ادغام شوند؟')) {
                    await beforeSwitch();
                    await continueCloud();
                    location.reload();
                  }
                })
              }
            >
              ادامهٔ همگام‌سازی
            </button>
          </div>
        </>
      )}
      {!mode && (
        <button className="text-action" disabled={busy} onClick={onSwitch}>
          {list.length > 1 ? 'تغییر دفتر' : 'ورود به دفتر دیگر یا بازیابی مستقل'}
        </button>
      )}
      {error && (
        <p role="alert" className="message bad">
          {error}
        </p>
      )}
    </section>
  );
}
