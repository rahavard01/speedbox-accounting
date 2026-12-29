import {RestoreDialog} from './RestoreDialog'
import {reminderKey,exportKey} from './backup-prefs.mjs'
import {fullFile} from './full-backup.mjs'
import {exportFull,restoreFullFile,inspectFull,exportArchive,restoreArchive} from './storage.mjs'
import { Flash } from './Flash';
import { PasswordField } from './PasswordField';
import { SigninBrand } from './SigninBrand';
import { AccessDialog } from './AccessDialog';
import React, { useEffect, useState } from 'react';
import { Share, SquarePlus, Check, Download, ArchiveRestore } from 'lucide-react';
import {
  profileTitle,
  exportProfiles,
  openForExport,
  lock,
  portableBackup,
  deviceProfile,
  connection,
  mergePortable,
  restoreSeparate,
  profile,
  readLocalBackup,
  encryptedBackup,
} from './storage.mjs';
import { MAX_BACKUP } from './attachments.mjs';
import { saveBackupFile } from './files';

export const webApp = () =>
  !('__TAURI_INTERNALS__' in window) && !(window as any).Capacitor?.isNativePlatform?.();
export const standalone = () =>
  !!(navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;
export const appleMobile = () =>
  /iPhone|iPod|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installOnly = () => webApp() && appleMobile() && !standalone();
export const displayName = (id: string) =>
  profileTitle(id) ||
  (/^local-[0-9a-f-]{36}$/.test(id)
    ? 'MONEYBOX'
    : /^backup-[0-9a-f-]{36}$/.test(id)
      ? 'اطلاعات بازیابی‌شده'
      : id);
export function requestDurability() {
  if (!webApp() || !navigator.storage?.persist) return;
  return navigator.storage.persist().catch(() => false);
}

function useStorage() {
  const [info, set] = useState<any>({});
  useEffect(() => {
    let live = true;
    async function check() {
      const storage = navigator.storage;
      const estimate = await storage?.estimate?.().catch(() => null);
      const remaining = estimate?.quota != null ? estimate.quota - (estimate.usage || 0) : Infinity;
      const low = remaining < 50 * 1024 * 1024 || remaining < (estimate?.quota || 0) * 0.1;
      if (live) set({ low });
    }
    void check();
    window.addEventListener('focus', check);
    navigator.serviceWorker?.addEventListener('controllerchange', check);
    const timer = setInterval(check, 60000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
      navigator.serviceWorker?.removeEventListener('controllerchange', check);
    };
  }, []);
  return info;
}
export function BackupHint({ name, open }: { name: string; open: () => void }) {
  const { low } = useStorage();
  const [hidden, hide] = useState(false);
  const key = reminderKey,
    day = 86400000;
  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, String(Date.now()));
    } catch {}
  }, [key]);
  let due = false;
  try {
    const base = Number(localStorage.getItem(exportKey) || localStorage.getItem(key));
    due =
      localStorage.getItem(key + ':remind') === 'yes' &&
      !!base &&
      Date.now() - base >= 7 * day &&
      Date.now() - Number(localStorage.getItem(key + ':later')) > day;
  } catch {}
  if (hidden || (!due && !low)) return null;
  return (
    <section className="panel mb-box mb-hint">
      <h2>
        <Download size={18} />
        {low ? 'فضای ذخیره‌سازی کم است' : 'زمان تهیهٔ فایل پشتیبان است'}
      </h2>
      <p>یک فایل پشتیبان خارج از برنامه ذخیره کنید.</p>
      <div className="mb-access-actions">
        <button className="primary" onClick={open}>
          پشتیبان‌گیری
        </button>
        <button
          onClick={() => {
            hide(true);
            try {
              localStorage.setItem(key + ':later', String(Date.now()));
            } catch {}
          }}
        >
          بعداً
        </button>
      </div>
    </section>
  );
}
export function FileExport({
  archive,
  snapshot,
  close,
  legacy = false,
}: {
  snapshot?: string;
  archive?:number;
  close: () => void;
  legacy?: boolean;
}) {
  const [password, P] = useState(''),
    [repeat, R] = useState(''),
    [busy, B] = useState(false),
    [error, E] = useState(''),
    [ready, D] = useState(false);
  const [reuse, U] = useState(!connection().automatic);
  const submit = async () => {
    B(true);
    E('');
    try {
      if (!reuse && password !== repeat) throw Error('رمز فایل و تکرار آن یکسان نیستند.');
      const all=connection().automatic&&!legacy&&(!snapshot||snapshot.startsWith('full-'))
      const raw = all&&!archive ? await exportFull(password,snapshot) : archive?await exportArchive(archive,password):reuse
        ? snapshot
          ? await readLocalBackup(snapshot)
          : await encryptedBackup()
        : await portableBackup(password, snapshot);
      if (
        await saveBackupFile(
          'MONEYBOX-' + new Date().toISOString().slice(0, 10) + '.json',
          raw instanceof Blob?raw:new Blob([raw],{type:'application/json'}),
        )
      ) {
        D(true);
        if (all&&!snapshot&&!archive)
          try {
            localStorage.setItem(exportKey, String(Date.now()));
          } catch {}
      }
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  };
  return (
    <div className="mb-form">
      {legacy && <b>ذخیره فایل پشتیبان</b>}
      {ready ? (
        <p role="status" className="mb-ok">
          فایل آماده شد. ذخیره شدن آن را در محل انتخابی بررسی کنید.
          {legacy ? ' سپس فایل را در تنظیمات نسخهٔ نصب‌شده بازیابی کنید.' : ''}
        </p>
      ) : (
        <>
          {legacy&&<p className="subtle">برای بازیابی، رمز فایل لازم است.</p>}
          {!connection().automatic && (
            <label className="mb-check">
              <input type="checkbox" checked={reuse} onChange={(e) => U(e.target.checked)} />
              استفاده از رمز عبور حساب
            </label>
          )}
          {!reuse && (
            <div className="mb-fields">
              <label>
                <PasswordField
                  caption="رمز فایل"
                  minimumHint={8}
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => P(e.target.value)}
                />
              </label>
              <label>
                تکرار رمز فایل
                <PasswordField
                  dir="ltr"
                  type="password"
                  autoComplete="new-password"
                  value={repeat}
                  onChange={(e) => R(e.target.value)}
                />
              </label>
            </div>
          )}
        </>
      )}
      {error && (
        <Flash text={error}/>
      )}
      <div className="mb-access-actions">
        {!ready && (
          <button className="primary" disabled={busy} onClick={submit}>
            <Download size={17} />
            {busy ? 'در حال آماده‌سازی' : 'ذخیره فایل'}
          </button>
        )}
        <button disabled={busy} onClick={close}>
          {ready ? 'بستن' : 'انصراف'}
        </button>
      </div>
    </div>
  );
}
export function FileImport({
  close,
  onSwitch,
}: {
  close: () => void;
  onSwitch: (p: { name: string; url: string }) => Promise<void>;
}) {
  const [data, F] = useState<any>(),
    [file, L] = useState(''),
    [dest, T] = useState(''),
    [password, P] = useState(''),
    [code, C] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState(''),
    [existing, H] = useState(false),
    [next, N] = useState(''),
    [again, A] = useState('');
  const [names,setNames]=useState<string[]>([]);
  const [choose,showChoice]=useState(false);
  async function select(f?: File) {
    if (!f) return;
    B(true);
    E('');
    P('');
    C(false);
    F(null);
    T('');
    L('');
    N('');
    A('');
    try {
      if(await fullFile(f)){T('full');F(f);L(f.name);return}
      if (f.size > MAX_BACKUP) throw Error();
      const raw = JSON.parse(await f.text());
      if(raw?.format==='moneybox-archive-v1'&&Array.isArray(raw.accounts)){T('group');F(raw);L(f.name);return}
      if (raw?.format !== 'sba-encrypted-v1' || typeof raw.name !== 'string' || !raw.payload) throw Error();
      H((await profile()).list.some((p) => p.name === raw.name));
      F(raw);
      L(f.name);
    } catch {
      E('فایل پشتیبان معتبر نیست.');
    } finally {
      B(false);
    }
  }
  const separate = dest === 'new';
  if(choose&&dest==='full')return <RestoreDialog source="فایل پشتیبان" id={file} names={names} apply={async method=>restoreFullFile(data,password,method)} close={()=>showChoice(false)}/>;
  if(choose)return <RestoreDialog source="فایل پشتیبان" id={file} account={displayName(connection().name)} apply={async method=>{await mergePortable(data,password,code,method)}} close={()=>showChoice(false)}/>;
  async function submit() {
    if (!data || !password || !dest || busy) return;
    B(true);
    E('');
    try {
      if(dest==='full'){setNames(await inspectFull(data,password));showChoice(true);return}
      if(dest==='group'){await restoreArchive(data,password);location.reload();return}
      if (separate) {
        if (code && next !== again) throw Error('تکرار رمز یکسان نیست.');
        const target = await restoreSeparate(data, password, code, next);
        await onSwitch(target);
      } else {
        showChoice(true);
      }
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <AccessDialog title="بازیابی فایل پشتیبان" description={dest==='full'?'برای مشاهده حساب‌های مالی و انتخاب روش بازیابی، رمز فایل را وارد کنید.':dest==='group'?'حساب‌های این فایل جداگانه اضافه می‌شوند. حساب‌های فعلی باقی می‌مانند.':!data?'فایل پشتیبان مانی‌باکس را از دستگاه خود انتخاب کنید.':!dest?'حساب مقصد را برای بازیابی انتخاب کنید.':separate?'اطلاعات فایل در یک حساب مالی جداگانه قرار می‌گیرد.':'پیش از بازیابی، از اطلاعات فعلی این حساب پشتیبان گرفته می‌شود.'} close={close} busy={busy}>
      <div className="mb-form">
        <label>
          <span className="mb-picker">
            <Download size={17} />
            {file || 'انتخاب فایل پشتیبان'}
            <input
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => {
                void select(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </span>
        </label>
        {data && !dest && (
          <>
            <button className="primary" onClick={() => T('current')}>
              بازیابی در حساب فعلی
            </button>
            {!existing ? (
              <button onClick={() => T('new')}>بازیابی در حساب جدید</button>
            ) : (
              <p className="subtle">حساب این فایل از قبل روی دستگاه وجود دارد.</p>
            )}
          </>
        )}
        {dest && (
          <>
            <b>{dest==='full'?'نسخه کامل حساب‌های مالی':dest==='group'?'بازیابی حساب‌های مالی':separate ? 'بازیابی در حساب جدید' : 'بازیابی در حساب فعلی'}</b>
            <label>
              {code ? 'کد بازیابی' : 'رمز فایل'}
              <PasswordField
                type="password"
                dir="ltr"
                autoComplete="off"
                value={password}
                onChange={(e) => P(e.target.value)}
              />
            </label>
            {data.credentials?.recovery && (
              <label className="mb-check">
                <input
                  type="checkbox"
                  checked={code}
                  onChange={(e) => {
                    C(e.target.checked);
                    P('');
                  }}
                />
                استفاده از کد بازیابی
              </label>
            )}
            {code && separate && (
              <>
                <label>
                  <PasswordField caption="رمز عبور جدید" minimumHint={4} type="password" value={next} onChange={(e) => N(e.target.value)} />
                </label>
                <label>
                  تکرار رمز عبور جدید
                  <PasswordField type="password" value={again} onChange={(e) => A(e.target.value)} />
                </label>
              </>
            )}
            <div className="mb-access-actions">
              <button className="primary" disabled={busy || !password} onClick={submit}>
                {dest==='full'?'ادامه':'بازیابی'}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  if(dest==='group'||dest==='full'){F(null);L('')}T('');
                  P('');
                  E('');
                }}
              >
                بازگشت
              </button>
            </div>
          </>
        )}
        {error && (
          <Flash text={error}/>
        )}
      </div>
    </AccessDialog>
  );
}
export function BackupActions({
  onSwitch,
  mode,
  M,
}: {
  onSwitch: (p: { name: string; url: string }) => Promise<void>;
  mode: string;
  M: (v: string) => void;
}) {
  return mode === 'save' ? (
    <AccessDialog title="ذخیره فایل پشتیبان" description={connection().automatic?"همه حساب‌های مالی و پیوست‌ها در یک فایل ذخیره می‌شوند. برای بازیابی، رمز فایل را به خاطر بسپارید.":"برای بازیابی اطلاعات به رمز فایل نیاز دارید."} close={() => M('')}>
      <FileExport close={() => M('')} />
    </AccessDialog>
  ) : mode === 'load' ? (
    <FileImport onSwitch={onSwitch} close={() => M('')} />
  ) : (
    <div className="mb-access-actions">
      <button className="primary" onClick={() => M('save')}>
        <Download size={17} />
        ذخیره فایل پشتیبان
      </button>
      <button onClick={() => M('load')}>
        <ArchiveRestore size={17} />
        بازیابی فایل پشتیبان
      </button>
    </div>
  );
}
export function InstallGuide() {
  const [list, L] = useState<any[]>([]),
    [name, N] = useState(''),
    [pass, P] = useState(''),
    [task, T] = useState(''),
    [error, E] = useState(''),
    [busy, B] = useState(false);
  useEffect(() => {
    exportProfiles()
      .then((p) => {
        L(p.list);
        N(p.last?.name || '');
      })
      .catch(() => E('خواندن اطلاعات قبلی ممکن نشد. از حالت عادی Safari استفاده کنید.'));
  }, []);
  const [needsPass, Q] = useState(true);
  useEffect(() => {
    let live = true;
    Q(true);
    if (name)
      deviceProfile(name).then((d) => {
        if (live) Q(!d);
      });
    return () => {
      live = false;
    };
  }, [name]);
  const close = async () => {
    await lock();
    T('');
    P('');
  };
  useEffect(() => {
    const hide = () => {
      if (document.hidden && task === 'file') void close();
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [task]);
  const transfer = async () => {
    B(true);
    E('');
    try {
      await openForExport(name, pass);
      if (document.hidden) {
        await lock();
        return;
      }
      T('file');
      P('');
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  };
  return (
    <main className="mb-install" dir="rtl">
      <div className="mb-guide">
        <div className="mb-brand"><SigninBrand /></div>
        <h1>برنامه را به صفحه اصلی اضافه کنید</h1>
        <ol>
          {[
            [Share, 'روی Share بزنید.', ''],
            [SquarePlus, 'Add to Home Screen را انتخاب کنید.', ''],
            [Check, 'روی Add بزنید.', 'اگر Open as Web App را می‌بینید، آن را روشن کنید.'],
          ].map(([Icon, title, body]: any, i) => (
            <li key={i}>
              <span>
                <Icon size={23} />
              </span>
              <div>
                <b>{title}</b>
                {body && <p>{body}</p>}
              </div>
            </li>
          ))}
        </ol>
        {!!list.length && (
          <section className="mb-form">
            {!task ? (
              <button onClick={() => T('transfer')}>انتقال اطلاعات قبلی</button>
            ) : task === 'file' ? (
              <FileExport legacy close={close} />
            ) : (
              <>
                <p>فایل را ذخیره کنید و بعد از نصب، از بخش پشتیبان‌گیری آن را بازیابی کنید.</p>
                <select
                  aria-label="حساب"
                  hidden={list.length === 1}
                  value={name}
                  onChange={(e) => {
                    N(e.target.value);
                    P('');
                  }}
                >
                  {list.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name === ':legacy-book:' ? 'حساب قبلی' : displayName(p.name)}
                    </option>
                  ))}
                </select>
                {needsPass && (
                  <PasswordField
                    aria-label="رمز قبلی"
                    type="password"
                    placeholder="رمز قبلی"
                    value={pass}
                    onChange={(e) => P(e.target.value)}
                  />
                )}
                <button className="primary" disabled={busy} onClick={transfer}>
                  آماده‌سازی فایل پشتیبان
                </button>
              </>
            )}
          </section>
        )}
        {error && <Flash text={error}/>}
      </div>
    </main>
  );
}
