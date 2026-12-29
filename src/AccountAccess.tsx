import { syncErrorText } from './sync-errors.mjs';
import { Flash } from './Flash';
import { PasswordField } from './PasswordField';
import { CloudCode } from './CloudCode';
import { recoveryCode as generateCloudCode } from './credentials.mjs';
import { displayName } from './DeviceHome';
import React, { useEffect, useState } from 'react';
import { Fingerprint, RefreshCw } from 'lucide-react';
import {
  connection,
  connectBook,
  pauseCloud,
  continueCloud,
  biometricRecord,
  deleteCloud,
  sync,
  syncStatus,
  lock,
  unlock,
  historyList,
  historySave,
  historyRestore,
} from './storage.mjs';
import { RegistrationCheck } from './RegistrationCheck';
import { AccessDialog } from './AccessDialog';
import { PasswordRecoveryForm } from './PasswordRecoveryForm';
import { biometricAvailable, biometricTitle, enroll, forgetBiometric } from './device-access';

import { localTimestampText } from './calendar.mjs';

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
          <label>
            رمز عبور فعلی
            <PasswordField
              type="password"
              autoComplete="current-password"
              value={pass}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy || !pass} onClick={run}>
            تأیید دستگاه
          </button>
        </>
      )}
      {error && <Flash text={error}/>}
    </div>
  );
}
export type Profile = { name: string; url: string; openRestored?: () => Promise<any> };
export type CloudProps = {
  url: string;
  onConnected: (name: string, url: string) => void;
  onSwitch: (p?: Profile, recoverName?: string) => Promise<void>;
  beforeSwitch: () => Promise<void>;
};
export function CloudPanel({
  url,
  onSwitch,
  beforeSwitch,
  onConnected,

  onLock,
}: CloudProps & { onLock: () => void }) {
  const info = connection(),
    active = info.cloud;
  const [mode, M] = useState(''),
    [name, N] = useState(''),
    [pass, P] = useState(''),
    [repeat, R] = useState(''),
    [verification, V] = useState(''),
    [error, E] = useState(''),
    [busy, B] = useState(false),
    [retry, K] = useState(0);
  const [code, setCode] = useState(''),
    [saved, setSaved] = useState(false);
  const [status, Z] = useState(syncStatus);
  const answer = React.useRef<((choice: boolean | null) => void) | null>(null);
  useEffect(() => {
    const update = () => Z(syncStatus());
    window.addEventListener('sba-sync', update);
    return () => {
      window.removeEventListener('sba-sync', update);
      answer.current?.(null);
    };
  }, []);
  const choose = (task: string) => {
    M(task);
    setCode('');
    setSaved(false);
    E('');
    N('');
    P('');
    R('');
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
      E(syncErrorText(e));
      if (create) {
        K((x) => x + 1);
        V('');
      }
    } finally {
      B(false);
    }
  };
  const resolve = (choice: boolean | null) => {
    answer.current?.(choice);
    answer.current = null;
    if (choice === null) choose('');
    else B(true);
  };
  const link = () =>
    act(async () => {
      if (!name.trim() || pass.length < 4) throw Error('نام کاربری و رمز عبور را وارد کنید.');
      if (create && pass !== repeat) throw Error('تکرار رمز یکسان نیست.');
      if (create && !code) {
        setCode(generateCloudCode());
        return;
      }
      if (create && (!saved || !verification)) return;
      const target = await connectBook({
        code,
        name,
        password: pass,
        url,
        verification,
        create,
        merge: create,
        chooseMerge: () =>
          new Promise((resolve) => {
            answer.current = resolve;
            M('merge');
            B(false);
          }),
      });
      if (!target) return;
      await beforeSwitch();
      await lock();
      try {
        await unlock({ name: target, password: pass, url });
        onConnected(target, url);
      } catch {
        location.reload();
      }
    });
  const titles: Record<string, string> = {
    login: 'ورود به حساب ابری',
    create: 'ایجاد حساب ابری',
    merge: 'ادغام اطلاعات',
    manage: 'مدیریت حساب',
    pause: 'توقف همگام‌سازی',
    resume: 'ادامهٔ همگام‌سازی',
    delete: 'حذف حساب ابری',
    change: 'تغییر رمز عبور حساب ابری',
    replace: 'کد بازیابی حساب ابری',
  };
  const close = () => {
    if (answer.current) resolve(null);
    else choose('');
  };
  return (
    <section className="mb-box mb-sync">
      {!active && !info.paused ? (
        <>
          <p className="subtle">برای همگام‌سازی، در همهٔ دستگاه‌ها با یک حساب ابری وارد شوید.</p>
          <div className="mb-access-actions">
            <button className="primary" onClick={() => choose('login')}>
              {titles.login}
            </button>
            <button onClick={() => choose('create')}>{titles.create}</button>
          </div>
        </>
      ) : (
        <>
          <div className="mb-row sync-account-row">
            <b dir="auto">{displayName(info.name)}</b>
            <button
              className="dashboard-section-switch"
              role="switch"
              aria-checked={active}
              aria-label="همگام‌سازی"
              disabled={busy}
              onClick={() => choose(active ? 'pause' : 'resume')}
            >
              <span />
            </button>
          </div>
          {active ? (
            <>

              <div className="mb-access-actions">
                <button
                  className="primary"
                  disabled={busy || status.status === 'syncing'}
                  onClick={() => act(sync)}
                >
                  <RefreshCw size={16} />
                  همگام‌سازی
                </button>
                <button onClick={() => choose('manage')}>مدیریت حساب</button>
              </div>
              <p className="subtle sync-last" role="status">
                {status.status === 'error' ? (
                  status.detail
                ) : status.status === 'pending' ? (
                  'در انتظار همگام‌سازی'
                ) : status.status === 'syncing' ? (
                  'در حال همگام‌سازی …'
                ) : status.lastSuccess ? (
                  <>
                    آخرین همگام‌سازی <bdi dir="ltr">{localTimestampText(status.lastSuccess)}</bdi>
                  </>
                ) : (
                  'در انتظار اتصال به اینترنت'
                )}
              </p>
            </>
          ) : null}
        </>
      )}
      {mode && (
        <AccessDialog key={mode} title={code ? 'ذخیره کد بازیابی' : titles[mode]} close={close} busy={busy}>
          {(create || mode === 'login') && (
            <form
              className="mb-form"
              onSubmit={(e) => {
                e.preventDefault();
                void link();
              }}
            >
              <div className="credentials-fields" hidden={!!code}>
                <label>
                  نام کاربری
                  <input
                    dir="ltr"
                    autoComplete="username"
                    value={name}
                    onChange={(e) => N(e.target.value)}
                    required
                  />
                </label>
                <label>
                  رمز عبور
                  <PasswordField
                    type="password"
                    dir="ltr"
                    autoComplete={create ? 'new-password' : 'current-password'}
                    value={pass}
                    onChange={(e) => P(e.target.value)}
                    required
                  />
                </label>
                {create && (
                  <>
                    <label>
                      تکرار رمز عبور
                      <PasswordField
                        dir="ltr"
                        type="password"
                        autoComplete="new-password"
                        value={repeat}
                        onChange={(e) => R(e.target.value)}
                        required
                      />
                    </label>

                    <p className="subtle">اطلاعات حساب فعلی به حساب ابری جدید کپی می‌شود.</p>
                  </>
                )}
              </div>
              {code && <CloudCode code={code} saved={saved} onSaved={setSaved} />}
              {create && <RegistrationCheck key={retry} url={url} onToken={V} />}
              <button
                className="primary"
                disabled={busy || (create && (!verification || (!!code && !saved)))}
              >
                {busy ? 'در حال بررسی …' : create ? (code ? 'ایجاد حساب و همگام‌سازی' : 'ادامه') : 'ورود'}
              </button>
              {code && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCode('');
                    setSaved(false);
                  }}
                >
                  بازگشت
                </button>
              )}
              {!create && (
                <button
                  type="button"
                  className="text-action"
                  disabled={busy}
                  onClick={() => onSwitch(undefined, name.trim())}
                >
                  رمز عبور را فراموش کرده‌ام
                </button>
              )}
            </form>
          )}
          {mode === 'merge' && (
            <>
              <p>
                اطلاعات حساب «{displayName(info.name)}» را با حساب ابری «<bdi>{name}</bdi>» ادغام می‌کنید؟
              </p>
              <p className="subtle">
                بدون ادغام، فقط اطلاعات حساب ابری باز می‌شود. حساب قبلی در «حساب‌های من» باقی می‌ماند.
              </p>
              {answer.current ? (
                <div className="mb-access-actions">
                  <button className="primary" disabled={busy} onClick={() => resolve(true)}>
                    ورود و ادغام
                  </button>
                  <button disabled={busy} onClick={() => resolve(false)}>
                    ورود بدون ادغام
                  </button>
                </div>
              ) : (
                <button disabled={busy} onClick={close}>
                  {busy ? 'در حال ورود …' : 'بازگشت'}
                </button>
              )}
            </>
          )}
          {mode === 'manage' && (
            <>
              <button onClick={() => choose('change')}>{titles.change}</button>
              <button onClick={() => choose('replace')}>{titles.replace}</button>
              <button data-tone="danger" onClick={() => choose('delete')}>
                {titles.delete}
              </button>
            </>
          )}
          {(mode === 'change' || mode === 'replace') && (
            <PasswordRecoveryForm
              name={info.name}
              url={url}
              mode={mode}
              onCancel={() => choose('manage')}
              onDone={onLock}
            />
          )}
          {(mode === 'pause' || mode === 'resume') && (
            <>
              <p>{active ? 'همگام‌سازی فقط روی این دستگاه متوقف شود؟' : 'همگام‌سازی دوباره فعال شود؟'}</p>
              <p className="subtle">
                {active
                  ? 'اطلاعات دستگاه و حساب ابری حفظ می‌شوند.'
                  : 'تغییرات این دستگاه با حساب ابری ادغام می‌شوند.'}
              </p>
              <div className="mb-access-actions">
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      if (active) await beforeSwitch();
                      const next = active ? await pauseCloud().then(() => '') : await continueCloud();
                      choose('');
                      onConnected(info.name, next);
                    })
                  }
                >
                  {active ? 'توقف' : 'ادامه'}
                </button>
                <button disabled={busy} onClick={close}>
                  انصراف
                </button>
              </div>
            </>
          )}
          {mode === 'delete' && (
            <>
              <p>
                حساب ابری، پیوست‌ها و نسخه‌های پشتیبان ابری برای همیشه حذف می‌شوند. اطلاعات این دستگاه باقی
                می‌ماند.
              </p>
              <label>
                رمز عبور حساب ابری
                <PasswordField
                  type="password"
                  value={pass}
                  autoComplete="current-password"
                  onChange={(e) => P(e.target.value)}
                />
              </label>
              <label>
                برای تأیید، عبارت «حذف» را بنویسید
                <input value={repeat} onChange={(e) => R(e.target.value)} />
              </label>
              <div className="mb-access-actions">
                <button
                  data-tone="danger"
                  disabled={busy || !pass || repeat !== 'حذف'}
                  onClick={() =>
                    act(async () => {
                      await beforeSwitch();
                      await deleteCloud(pass);
                      location.reload();
                    })
                  }
                >
                  حذف
                </button>
                <button disabled={busy} onClick={close}>
                  انصراف
                </button>
              </div>
            </>
          )}
          {error && (
            <Flash text={error}/>
          )}
        </AccessDialog>
      )}
      {!mode && error && <Flash text={error}/>}
    </section>
  );
}
type HistoryKind = 'collection' | 'member' | 'standalone';

function HistoryActions({date, kind, disabled, restore, removed}: {
  date:number|string; kind:HistoryKind; disabled:boolean; restore:()=>void; removed:()=>void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const close = () => { setConfirming(false); setError(''); };
  async function remove() {
    if (deleting || disabled) return;
    setDeleting(true);
    setError('');
    try {
      await deleteHistoryEntry(date, kind);
      removed();
    } catch (e) {
      setError(syncErrorText(e));
      setDeleting(false);
    }
  }
  return <div className="history-actions">
    <button type="button" disabled={disabled || deleting} onClick={restore}>بازیابی</button>
    <button type="button" data-tone="danger" disabled={disabled || deleting} onClick={()=>setConfirming(true)}>حذف</button>
    {confirming && <AccessDialog title="حذف نسخه ابری" close={close} busy={deleting}
      description={<>نسخه پشتیبان <bdi dir="ltr" className="date-stamp">{localTimestampText(Number(date))}</bdi> از فضای ابری حذف شود؟</>}>
      <div className="mb-access-actions">
        <button type="button" data-tone="danger" disabled={disabled || deleting} onClick={remove}>حذف نسخه</button>
        <button type="button" disabled={deleting} onClick={close}>انصراف</button>
      </div>
      {error && <Flash text={error}/>}
    </AccessDialog>}
  </div>;
}

function LegacyHistory() {
  const [mode, choose] = useState(''),
    [busy, B] = useState(false),
    [history, H] = useState<number[]>([]),
    [error, E] = useState('');
  const [selected, select] = useState(0);
  if (!connection().cloud) return null;
  const act = async (fn: () => Promise<void>) => {
    B(true);
    E('');
    try {
      await fn();
    } catch (e: any) {
      E(syncErrorText(e));
    } finally {
      B(false);
    }
  };
  return (
    <>
      {!mode && (
        <button
          disabled={busy}
          onClick={() =>
            act(async () => {
              H(await historyList());
              choose('history');
            })
          }
        >
          نسخه‌های ابری
        </button>
      )}
      {mode === 'history' && (
        <div className="mb-form cloud-history">
          <b>نسخه‌های ابری</b>
          {!history.length && <p>هنوز نسخه‌ای ذخیره نشده است.</p>}
          {selected > 0 && (
            <AccessDialog busy={busy} title="بازیابی نسخهٔ ابری" close={() => select(0)}>
              <p>اطلاعات این نسخه را به اطلاعات فعلی اضافه کنیم؟</p>
              <div className="mb-access-actions">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    if (selected) {
                      await historyRestore(selected);
                      location.reload();
                    }
                  })
                }
              >
                تأیید
              </button>
              <button disabled={busy} onClick={()=>select(0)}>انصراف</button>
              </div>
              {error && <Flash text={error}/>}
            </AccessDialog>
          )}
          {history.map((x) => (
            <div className="mb-row" key={x}>
              <bdi dir="ltr" className="date-stamp">{localTimestampText(Number(x))}</bdi>
              <HistoryActions date={x} kind="standalone" disabled={busy} restore={()=>select(x)}
                removed={()=>H(rows=>rows.filter(row=>row!==x))}/>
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
      {!selected && error && <Flash text={error}/>}
    </>
  );
}

import {RestoreDialog} from './RestoreDialog'
import {workspaceSync,collectionHistory,deleteHistoryEntry} from './storage.mjs'
import {BackupNames} from './RestoreDialog'
export function CloudHistory({account}:{account:string}) {
  const [mode, choose] = useState(''),
    [busy, B] = useState(false),
    [history, H] = useState<{date:number;names?:string[];legacy?:boolean}[]>([]),
    [error, E] = useState('');
  const [selected, select] = useState<{date:number;names?:string[];legacy?:boolean}>();
  if (!workspaceSync().active) return connection().cloud?<LegacyHistory/>:null;
  const act = async (fn: () => Promise<void>) => {
    B(true);
    E('');
    try {
      await fn();
    } catch (e: any) {
      E(syncErrorText(e));
    } finally {
      B(false);
    }
  };
  return (
    <>
      {!mode && (
        <button
          disabled={busy}
          onClick={() =>
            act(async () => {
              H(await collectionHistory());
              choose('history');
            })
          }
        >
          نسخه‌های ابری
        </button>
      )}
      {mode === 'history' && (
        <div className="mb-form cloud-history">
          <b>نسخه‌های ابری</b>
          <p className="form-note">با انتخاب «ذخیره نسخه ابری» از همه حساب‌های مالی پشتیبان می‌گیرید. ۷ نسخه آخر نگهداری می‌شود.</p>
          {!history.length && <p>هنوز نسخه‌ای ذخیره نشده است.</p>}
          {selected && <RestoreDialog id={selected.date} names={selected.names} source="نسخه ابری" account={account} close={()=>select(undefined)}/>}
          {history.map((x) => (
            <div className="mb-row" key={String(x.date)+!!x.legacy}><div className="backup-meta">
              <bdi dir="ltr" className="date-stamp">{localTimestampText(x.date)}</bdi>
              {x.names?<BackupNames names={x.names}/>:<small>نسخه قدیمی حساب «{account}»</small>}</div>
              <HistoryActions date={x.date} kind={x.legacy?'member':'collection'} disabled={busy}
                restore={()=>select(x)} removed={()=>H(rows=>rows.filter(row=>row!==x))}/>
            </div>
          ))}
          <div className="mb-access-actions">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  H(await collectionHistory(true));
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
      {!selected && error && <Flash text={error}/>}
    </>
  );
}
