import React, { useEffect, useState } from 'react';
import { ChevronLeft, LockKeyhole, RefreshCw, HardDrive, ArrowLeftRight } from 'lucide-react';
import { CloudPanel } from './AccountAccess';
import { SecurityPanel } from './SecurityPanel';
import { AutoBackupPanel } from './AutoBackupPanel';
import { BackupActions } from './DeviceHome';
import { appAccess, connection, profile } from './storage.mjs';
import { backupPreferences } from './backup-prefs.mjs';

export function PrivacySettings({
  name,
  onLock,
  ...cloud
}: React.ComponentProps<typeof CloudPanel> & { name: string; onLock: () => void }) {
  const [open, setOpen] = useState(''),
    [multiple, setMultiple] = useState(false),
    [access, setAccess] = useState(''),
    [auto, setAuto] = useState(() => backupPreferences(name).enabled);
  const info = connection();
  const [fileMode, setFileMode] = useState('');
  useEffect(() => {
    profile().then((p) => setMultiple(p.list.length > 1));
    appAccess(name).then(setAccess);
  }, [name]);
  const rows = [
    [
      'lock',
      'قفل برنامه',
      access === 'auto' ? 'خاموش' : access === 'account' ? 'رمز حساب' : 'روشن',
      LockKeyhole,
    ],
    ['sync', 'همگام‌سازی بین دستگاه‌ها', info.cloud ? 'روشن' : 'خاموش', RefreshCw],
    ['backup', 'پشتیبان‌گیری', auto ? 'خودکار' : 'دستی', HardDrive],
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
                <CloudPanel {...cloud} />
              ) : (
                <>
                  {!fileMode && <AutoBackupPanel name={name} onAuto={setAuto} />}
                  <BackupActions
                    mode={fileMode}
                    M={setFileMode}
                    onSwitch={() => {
                      sessionStorage.setItem('mb-open-backup', '1');
                      cloud.onSwitch();
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>
      ))}
      {multiple && !(open === 'sync' && info.cloud) && (
        <button aria-label="تغییر حساب" className="access-link" onClick={cloud.onSwitch}>
          <ArrowLeftRight size={19} />
          <b>تغییر حساب</b>
          <span dir="auto">{info.cloud || info.paused ? name : ''}</span>
          <ChevronLeft size={16} />
        </button>
      )}
    </section>
  );
}
