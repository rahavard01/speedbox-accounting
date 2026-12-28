import { AccessDialog } from './AccessDialog';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Pencil, Plus, RefreshCw, HardDrive, ArrowLeftRight } from 'lucide-react';
import { CloudPanel } from './AccountAccess';
import { SecurityPanel } from './SecurityPanel';
import { AutoBackupPanel } from './AutoBackupPanel';
import { displayName, BackupActions } from './DeviceHome';
import { renameDeviceProfile, createDeviceProfile, appAccess, connection, profile } from './storage.mjs';
import { backupPreferences } from './backup-prefs.mjs';

export function PrivacySettings({
  name,
  onLock,
  ...cloud
}: import('./AccountAccess').CloudProps & { name: string; onLock: () => void }) {
  const [open, setOpen] = useState(() => {
      const section = sessionStorage.getItem('mb-reopen-sync');
      sessionStorage.removeItem('mb-reopen-sync');
      return section ? 'sync' : '';
    }),
    [access, setAccess] = useState(''),
    [auto, setAuto] = useState(() => backupPreferences(name).enabled);
  const info = connection();
  const [picker, pick] = useState(false),
    [rowsList, L] = useState<{ name: string; url: string }[]>([]);
  const show = async () => {
    L((await profile()).list);
    pick(true);
  };
  const [fileMode, setFileMode] = useState('');
  useEffect(() => {
    appAccess(name).then(setAccess);
  }, [name]);
  const [editing, setEditing] = useState('');
  const [adding, setAdding] = useState(false),
    [label, setLabel] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (editing) {
        await renameDeviceProfile(editing, label);
        setBusy(false);
        setAdding(false);
        setEditing('');
        return;
      }
      const target = await createDeviceProfile(label);
      await cloud.onSwitch(target);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };
  const rows = [
    ['sync', 'همگام‌سازی بین دستگاه‌ها', info.cloud ? 'روشن' : 'خاموش', RefreshCw],
    ['backup', 'پشتیبان‌گیری و بازیابی', auto ? 'خودکار' : 'دستی', HardDrive],
  ] as const;
  return (
    <section className="panel access-settings">
      <div className="access-section">
        <button aria-label="حساب‌های من" className="access-link" onClick={show}>
          <ArrowLeftRight size={19} />
          <b>حساب‌های من</b>
          <span dir="auto">{displayName(name)}</span>
          <ChevronLeft size={16} />
        </button>
      </div>
      <div className="access-section" id="lock-area">
        <SecurityPanel name={name} onLock={onLock} access={access} />
      </div>
      {rows.map(([key, title, value, Icon]) => (
        <div key={key} className="access-section" id={key + '-area'}>
          <button
            type="button"
            className="access-link"
            aria-label={title}
            aria-expanded={open === key}
            onClick={(e) => {
              const next = open === key ? '' : key;
              setOpen(next);
              setFileMode('');
              const row = e.currentTarget;
              if (next) requestAnimationFrame(() => row.scrollIntoView({ block: 'nearest' }));
            }}
          >
            <Icon size={19} />
            <b>{title}</b>
            <span className={value === 'روشن' || value === 'خودکار' ? 'mb-ok' : ''}>
              {open === key ? '' : value}
            </span>
            <ChevronLeft size={16} />
          </button>
          {open === key && (
            <div className="access-body">
              {key === 'sync' ? (
                <CloudPanel
                  {...cloud}
                  onConnected={(target, url) => {
                    sessionStorage.setItem('mb-reopen-sync', '1');
                    cloud.onConnected(target, url);
                  }}
                  onLock={onLock}
                />
              ) : (
                <>
                  <AutoBackupPanel name={name} onAuto={setAuto} />
                  <BackupActions mode={fileMode} M={setFileMode} onSwitch={cloud.onSwitch} />
                </>
              )}
            </div>
          )}
        </div>
      ))}
      {adding && (
        <AccessDialog
          title={editing ? 'تغییر نام حساب' : 'افزودن حساب'}
          close={() => setAdding(false)}
          busy={busy}
        >
          <form
            className="mb-form"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <label>
              نام حساب
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={40}
                placeholder="مثلاً فروشگاه"
                required
              />
            </label>
            {editing ? (
              rowsList.find((p) => p.name === editing)?.url && (
                <p className="subtle">
                  فقط نام نمایشی روی این دستگاه تغییر می‌کند. نام کاربری <bdi>{editing}</bdi> باقی می‌ماند.
                </p>
              )
            ) : (
              <p className="subtle">حساب جدید خالی است و روی همین دستگاه ساخته می‌شود.</p>
            )}
            {error && (
              <p role="alert" className="message bad">
                {error}
              </p>
            )}
            <div className="mb-access-actions">
              <button
                className="primary"
                disabled={busy || !label.trim() || (!!editing && label.trim() === displayName(editing))}
              >
                {editing ? 'ذخیره' : 'ایجاد حساب'}
              </button>
              <button type="button" disabled={busy} onClick={() => setAdding(false)}>
                بازگشت
              </button>
            </div>
          </form>
        </AccessDialog>
      )}
      {picker && !adding && (
        <AccessDialog title="حساب‌های من" close={() => pick(false)}>
          {rowsList.map((p) => (
            <div key={p.name} className="profile-line">
              <button
                className="mb-row profile-choice"
                disabled={p.name === name}
                onClick={() => cloud.onSwitch(p)}
              >
                <b dir="auto">{displayName(p.name)}</b>
                <span>{p.name === name ? 'فعال' : p.url ? 'ابری' : 'روی این دستگاه'}</span>
              </button>
              <button
                type="button"
                className="edit-profile"
                aria-label={'تغییر نام ' + displayName(p.name)}
                onClick={() => {
                  setLabel(displayName(p.name));
                  setEditing(p.name);
                  setError('');
                  setAdding(true);
                }}
              >
                <Pencil size={17} />
              </button>
            </div>
          ))}
          <button
            className="primary"
            onClick={() => {
              setEditing('');
              setLabel('');
              setError('');
              setAdding(true);
            }}
          >
            <Plus size={16} />
            افزودن حساب
          </button>
          <button onClick={() => cloud.onSwitch()}>ورود به حساب دیگر</button>
        </AccessDialog>
      )}
    </section>
  );
}
