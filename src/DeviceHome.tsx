import React, { useEffect, useState } from 'react';
import { Share, SquarePlus, Check, Download, ArchiveRestore } from 'lucide-react';
import {
  exportProfiles,
  openForExport,
  lock,
  portableBackup,
  deviceProfile,
  connection,
  mergePortable,
  readLocalBackup,
  encryptedBackup,
} from './storage.mjs';
import { MAX_BACKUP } from './attachments.mjs';
import { saveFile } from './files';

export const webApp = () =>
  !('__TAURI_INTERNALS__' in window) && !(window as any).Capacitor?.isNativePlatform?.();
export const standalone = () =>
  !!(navigator as any).standalone || window.matchMedia('(display-mode: standalone)').matches;
export const appleMobile = () =>
  /iPhone|iPod|iPad/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installOnly = () => webApp() && appleMobile() && !standalone();
export const displayName = (id: string) =>
  /^local-[0-9a-f-]{36}$/.test(id)
    ? 'اطلاعات من'
    : /^backup-[0-9a-f-]{36}$/.test(id)
      ? 'اطلاعات بازیابی‌شده'
      : id;
export function requestDurability() {
  if (!webApp() || !navigator.storage?.persist) return;
  return navigator.storage.persist().catch(() => false);
}
const lastExport = (name: string) => 'mb-file-export:' + name;
const started = (name: string) => 'mb-first-backup-check:' + name;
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
  const key = started(name),
    day = 86400000;
  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) localStorage.setItem(key, String(Date.now()));
    } catch {}
  }, [key]);
  let due = false;
  try {
    const base = Number(localStorage.getItem(lastExport(name)) || localStorage.getItem(key));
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
  snapshot,
  close,
  legacy = false,
}: {
  snapshot?: string;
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
      const raw = reuse
        ? snapshot
          ? await readLocalBackup(snapshot)
          : await encryptedBackup()
        : await portableBackup(password, snapshot);
      if (
        await saveFile(
          'MONEYBOX-' + new Date().toISOString().slice(0, 10) + '.json',
          new TextEncoder().encode(raw),
          'application/json',
        )
      ) {
        D(true);
        if (!snapshot)
          try {
            localStorage.setItem(lastExport(connection().name), String(Date.now()));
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
      <b>ذخیره فایل پشتیبان</b>
      {ready ? (
        <p role="status" className="mb-ok">
          فایل آماده شد. ذخیره شدن آن را در محل انتخابی بررسی کنید.
          {legacy ? ' سپس فایل را در تنظیمات نسخهٔ نصب‌شده بازیابی کنید.' : ''}
        </p>
      ) : (
        <>
          <p className="subtle">
            {appleMobile()
              ? 'فایل را در Files یا iCloud Drive ذخیره کنید.'
              : 'فایل را در جای امن ذخیره کنید.'}{' '}
            برای بازیابی، رمز فایل لازم است.
          </p>
          {!connection().automatic && (
            <label className="mb-check">
              <input type="checkbox" checked={reuse} onChange={(e) => U(e.target.checked)} />
              {connection().cloud || connection().paused ? 'استفاده از رمز حساب' : 'استفاده از رمز برنامه'}
            </label>
          )}
          {!reuse && (
            <div className="mb-fields">
              <label>
                رمز فایل
                <input
                  type="password"
                  dir="ltr"
                  autoComplete="new-password"
                  value={password}
                  placeholder="حداقل ۸ کاراکتر"
                  onChange={(e) => P(e.target.value)}
                />
              </label>
              <label>
                تکرار رمز فایل
                <input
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
        <p role="alert" className="message bad">
          {error}
        </p>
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
export function FileImport({ close, onSwitch }: { close: () => void; onSwitch: () => void }) {
  const [canRecover, setRecover] = useState(false);
  const select = async (f?: File) => {
    F(undefined);
    P('');
    C(false);
    E('');
    setRecover(false);
    if (!f) return;
    B(true);
    try {
      if (f.size > MAX_BACKUP) throw Error();
      const data = JSON.parse(await f.text());
      if (data?.format !== 'sba-encrypted-v1' || !data.name || !data.payload) throw Error();
      setRecover(!!data.credentials?.recovery);
      F(f);
    } catch {
      E('فایل پشتیبان معتبر نیست.');
    } finally {
      B(false);
    }
  };
  const [file, F] = useState<File>(),
    [password, P] = useState(''),
    [code, C] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState('');
  const submit = async () => {
    if (!file || busy) return;
    B(true);
    E('');
    try {
      if (file.size > MAX_BACKUP) throw Error('حجم فایل بیش از سقف مجاز است.');
      const data = JSON.parse(await file.text());
      if (
        !confirm(
          'ابتدا پشتیبان می‌گیریم، سپس اطلاعات فایل را به اطلاعات فعلی اضافه می‌کنیم.' +
            (connection().cloud ? ' تغییرات به فضای ابری هم ارسال می‌شوند.' : '') +
            ' ادامه می‌دهید؟',
        )
      )
        return;
      await mergePortable(data, password, code);
      location.reload();
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  };
  return (
    <div className="mb-form">
      <label>
        <span className="mb-picker">
          <Download size={17} />
          {file?.name || 'انتخاب فایل پشتیبان'}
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
      {file && (
        <>
          <label>
            {code ? 'کد بازیابی' : 'رمز فایل'}
            <input
              type="password"
              dir="ltr"
              autoComplete="off"
              value={password}
              onChange={(e) => P(e.target.value)}
            />
          </label>
          {canRecover && (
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
        </>
      )}
      {!file && (
        <button className="text-action" disabled={busy} onClick={onSwitch}>
          بازیابی در حساب جداگانه
        </button>
      )}
      {error && (
        <p role="alert" className="message bad">
          {error}
        </p>
      )}
      <div className="mb-access-actions">
        <button className="primary" disabled={busy || !file || !password} onClick={submit}>
          بازیابی
        </button>
        <button disabled={busy} onClick={close}>
          انصراف
        </button>
      </div>
    </div>
  );
}
export function BackupActions({
  onSwitch,
  mode,
  M,
}: {
  onSwitch: () => void;
  mode: string;
  M: (v: string) => void;
}) {
  return mode === 'save' ? (
    <FileExport close={() => M('')} />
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
        بازیابی از فایل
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
        <div className="mb-brand" dir="ltr">
          <img width="54" height="54" src="/moneybox-header-mark.svg" alt="" />
          MONEYBOX
        </div>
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
                  <input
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
        {error && <p role="alert">{error}</p>}
      </div>
    </main>
  );
}
