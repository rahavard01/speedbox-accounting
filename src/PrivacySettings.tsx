import { AccessDialog } from './AccessDialog';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, LockKeyhole, RefreshCw, HardDrive, ArrowLeftRight } from 'lucide-react';
import { CloudPanel } from './AccountAccess';
import { SecurityPanel } from './SecurityPanel';
import { AutoBackupPanel } from './AutoBackupPanel';
import { displayName, BackupActions } from './DeviceHome';
import { gateOpen, appAccess, connection, profile } from './storage.mjs';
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
    [multiple, setMultiple] = useState(false),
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
    profile().then((p) => setMultiple(p.list.length > 1));
    appAccess(name).then(setAccess);
  }, [name]);
  const rows = [
    ['lock', 'قفل برنامه', gateOpen() ? 'روشن' : 'خاموش', LockKeyhole],
    ['sync', 'همگام‌سازی بین دستگاه‌ها', info.cloud ? 'روشن' : 'خاموش', RefreshCw],
    ['backup', 'پشتیبان‌گیری و بازیابی', auto ? 'خودکار' : 'دستی', HardDrive],
  ] as const;
  return (
    <section className="panel access-settings">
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
              {key === 'lock' ? (
                <SecurityPanel name={name} onLock={onLock} access={access} />
              ) : key === 'sync' ? (
                <CloudPanel
                  {...cloud}
                  onConnected={(target, url) => {
                    sessionStorage.setItem('mb-reopen-sync', '1');
                    cloud.onConnected(target, url);
                  }}
                  pick={show}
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
      {multiple && !(open === 'sync' && info.cloud) && (
        <button aria-label="تغییر حساب" className="access-link" onClick={show}>
          <ArrowLeftRight size={19} />
          <b>تغییر حساب</b>
          <span dir="auto">{info.cloud || info.paused ? name : ''}</span>
          <ChevronLeft size={16} />
        </button>
      )}
      {picker && (
        <AccessDialog title="تغییر حساب" close={() => pick(false)}>
          {rowsList.map((p) => (
            <button
              key={p.name}
              className="mb-row"
              disabled={p.name === name}
              onClick={() => cloud.onSwitch(p)}
            >
              <b dir="auto">{displayName(p.name)}</b>
              <span>{p.name === name ? 'فعال' : p.url ? 'ابری' : 'محلی'}</span>
            </button>
          ))}
          <button onClick={() => cloud.onSwitch()}>ورود به حساب دیگر</button>
        </AccessDialog>
      )}
    </section>
  );
}
