import {reminderKey as deviceReminder} from './backup-prefs.mjs';
import {RestoreDialog,BackupNames} from './RestoreDialog';
import {connection,archivedAccounts,deleteArchive} from './storage.mjs';
import {displayName} from './DeviceHome';
import { Flash } from './Flash';
import { AccessDialog } from './AccessDialog';
import { AnchoredSelect } from './AnchoredSelect';
import React, { useEffect, useState } from 'react';
import { Download, History, Trash2 } from 'lucide-react';
import {
  backupPreferences,
  updateBackupPreferences,
  backupIntervals,
  backupRetention,
} from './backup-prefs.mjs';
import {
  backupStatus,
  createLocalBackup,
  deleteLocalBackup,
} from './storage.mjs';
import { localTimestampText } from './calendar.mjs';
import { CloudHistory } from './AccountAccess';
import { FileExport } from './DeviceHome';
const intervals: Record<number, string> = {
  1: 'هر ساعت',
  6: 'هر ۶ ساعت',
  12: 'هر ۱۲ ساعت',
  24: 'روزانه',
  168: 'هر هفته',
};
export function AutoBackupPanel({ name, onAuto }: { name: string; onAuto: (enabled: boolean) => void }) {
  const groups=archivedAccounts();
  const [chosen,pick]=useState<number>(),[exporting,setExporting]=useState(false);const prior=groups.find(a=>a.created===chosen)
  const [deletingArchive,askDelete]=useState(false)
  const reminderKey = deviceReminder + ':remind';
  const [remind, setRemind] = useState(() => localStorage.getItem(reminderKey) === 'yes');
  const [snapshot, setSnapshot] = useState('');
  const [prefs, setPrefs] = useState(() => backupPreferences(name)),
    [status, setStatus] = useState<any>({ rows: [], error: '', running: false }),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [expanded, setExpanded] = useState(false),
    [confirm, setConfirm] = useState<{ id: string; action: 'restore' | 'delete' } | null>(null);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      backupStatus()
        .then((v) => {
          if (active) setStatus(v);
        })
        .catch(() => {});
    refresh();
    window.addEventListener('moneybox-backup', refresh);
    return () => {
      active = false;
      window.removeEventListener('moneybox-backup', refresh);
    };
  }, [name]);
  const update = (p: typeof prefs) => {
    try {
      setPrefs(updateBackupPreferences(name, p));
      onAuto(p.enabled);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  };
  const act = async (fn: () => Promise<any>, msg: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await fn();
      if (result !== false) setNotice(msg);
      setStatus(await backupStatus());
    } catch (e: any) {
      setError(e.message || 'عملیات انجام نشد');
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };
  const date = localTimestampText;
  return (
    <div className="auto-backup-panel">
      <div className="security-setting">
        <b>پشتیبان‌گیری خودکار</b>
        <button
          className="dashboard-section-switch"
          role="switch"
          aria-checked={prefs.enabled}
          aria-label="پشتیبان‌گیری خودکار"
          onClick={() => update({ ...prefs, enabled: !prefs.enabled })}
        >
          <span />
        </button>
      </div>
      <details className="access-options">
        <summary>تنظیمات و نسخه‌های قبلی</summary>
        {prefs.enabled && (
          <div className="security-setting">
            <div>
              <b>تکرار</b>
            </div>
            <AnchoredSelect
              aria-label="فاصله پشتیبان‌گیری"
              value={prefs.interval}
              disabled={!prefs.enabled}
              onChange={(e) => update({ ...prefs, interval: Number(e.target.value) })}
            >
              {backupIntervals.map((n) => (
                <option key={n} value={n}>
                  {intervals[n]}
                </option>
              ))}
            </AnchoredSelect>
          </div>
        )}
        <div className="security-setting">
          <div>
            <b>تعداد نسخه‌ها</b>
          </div>
          <AnchoredSelect
            aria-label="تعداد نسخه‌های پشتیبان"
            value={prefs.retention}
            onChange={(e) => update({ ...prefs, retention: Number(e.target.value) })}
          >
            {backupRetention.map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString('fa-IR')} نسخه
              </option>
            ))}
          </AnchoredSelect>
        </div>
        <div className="security-setting">
          <b>آخرین پشتیبان</b>
          {status.rows[0] && (status.rows[0].names||!connection().automatic) ? (
            <bdi dir="ltr" className="date-stamp">
              {date(status.rows[0].created)}
            </bdi>
          ) : (
            '—'
          )}
        </div>
        <p className="subtle">{connection().automatic?'هر نسخه شامل همه حساب‌های مالی و پیوست‌هاست. نسخه‌های خودکار فقط روی همین دستگاه ذخیره می‌شوند.':'نسخه‌های خودکار فقط روی همین دستگاه ذخیره می‌شوند.'}</p>
        <div className="actions">
          <button
            type="button"
            className="ghost"
            disabled={busy || status.running}
            onClick={() => act(() => createLocalBackup(true), 'نسخه پشتیبان ذخیره شد.')}
          >
            {status.running ? 'در حال پشتیبان‌گیری …' : 'پشتیبان‌گیری'}
          </button>
          <button
            type="button"
            className="ghost"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            <History size={17} /> نسخه‌های قبلی
          </button>
        </div>
        {expanded && (
          <div className="backup-list">
            <CloudHistory account={displayName(name)}/>
            {groups.map(prior=><div key={prior.created} className="old-collection">
              <div className="mb-row"><b>حساب‌های این دستگاه پیش از همگام‌سازی</b><bdi dir="ltr">{date(prior.created)}</bdi></div>
              <p className="subtle">نسخه پشتیبان این حساب‌ها فقط روی همین دستگاه نگهداری می‌شود.</p>
              <button onClick={()=>pick(prior.created)}>مشاهده حساب‌ها</button>
            </div>)}
            {prior&&!exporting&&!deletingArchive&&<AccessDialog title="مشاهده حساب‌های پشتیبان" description="این حساب‌ها پیش از همگام‌سازی روی این دستگاه بودند. برای نگهداری آن‌ها در جای دیگر، فایل پشتیبان را دریافت کنید." close={()=>pick(undefined)}>
              <div className="saved-accounts">{[...prior.names].sort((a,b)=>a==='MONEYBOX'?-1:b==='MONEYBOX'?1:a.localeCompare(b,'fa')).map((title:string)=><div key={title} className="mb-row"><span>حساب</span><bdi dir="auto">{title}</bdi></div>)}</div>
              <button className="primary" onClick={()=>setExporting(true)}>دریافت فایل پشتیبان</button>
              <div className="mb-access-actions">
                <button data-tone="danger" disabled={busy} onClick={()=>askDelete(true)}>حذف نسخه پشتیبان</button>
                <button onClick={()=>pick(undefined)}>بستن</button>
              </div>
            </AccessDialog>}
            {prior&&deletingArchive&&<AccessDialog title="حذف نسخه پشتیبان" busy={busy} close={()=>askDelete(false)}
              description="اطلاعات، پیوست‌ها و پشتیبان‌های محلی این حساب‌های قدیمی برای همیشه از این دستگاه حذف می‌شوند. حساب‌های فعلی شما تغییری نمی‌کنند.">
              <p>نسخه پشتیبان <bdi dir="ltr">{date(prior.created)}</bdi> شامل {prior.names.length.toLocaleString('fa-IR')} حساب حذف شود؟</p>
              <div className="mb-access-actions">
                <button data-tone="danger" disabled={busy} onClick={()=>act(async()=>{
                  try{await deleteArchive(prior.created)}
                  finally{askDelete(false);pick(undefined)}
                },'نسخه پشتیبان حذف شد.')}>حذف نسخه</button>
                <button disabled={busy} onClick={()=>askDelete(false)}>انصراف</button>
              </div>
            </AccessDialog>}
             {exporting&&prior&&<AccessDialog title="ذخیره فایل پشتیبان" description="برای بازیابی این حساب‌ها به رمز فایل نیاز دارید." close={()=>setExporting(false)}><FileExport archive={prior.created} close={()=>setExporting(false)}/></AccessDialog>}
            <b>نسخه‌های این دستگاه</b>
            {!status.rows.length && <p className="subtle">هنوز نسخه‌ای ذخیره نشده است.</p>}
            {status.rows.map((row: any) => (
              <div className="backup-row" key={row.id}>
                <b>
                  <span className="date-stamp" dir="ltr">
                    {date(row.created)}
                  </span>
                </b>
                {row.names?<BackupNames names={row.names}/>:<small>نسخه قدیمی حساب «{displayName(name)}»</small>}
                <small>
                  {(row.size / 1048576).toLocaleString('fa-IR', { maximumFractionDigits: 2 })} مگابایت
                </small>
                <div className="actions">
                  <button className="ghost" disabled={busy} onClick={() => setSnapshot(row.id)}>
                    <Download size={15} /> خروجی
                  </button>
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() => setConfirm({ id: row.id, action: 'restore' })}
                  >
                    بازیابی
                  </button>
                  <button
                    className="ghost"
                    data-tone="danger"
                    disabled={busy}
                    aria-label={'حذف نسخه ' + date(row.created)}
                    onClick={() => setConfirm({ id: row.id, action: 'delete' })}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {snapshot && (
          <AccessDialog title="ذخیره فایل پشتیبان" description="فایل را در جای امنی نگه دارید. برای بازیابی اطلاعات به رمز فایل نیاز دارید." close={() => setSnapshot('')}>
            <FileExport snapshot={snapshot} close={() => setSnapshot('')} />
          </AccessDialog>
        )}
        {confirm?.action==='restore'&&<RestoreDialog id={confirm.id} source="نسخه محلی" names={status.rows.find((row:any)=>row.id===confirm.id)?.names} account={displayName(name)} close={()=>setConfirm(null)}/>}
        {confirm?.action==='delete' && (
          <AccessDialog title="نسخهٔ پشتیبان" close={() => setConfirm(null)} busy={busy}>
            <p>
              این نسخه محلی حذف شود؟
            </p>
            <div className="mb-access-actions">
              <button data-tone="danger" disabled={busy} onClick={()=>act(()=>deleteLocalBackup(confirm.id),'نسخه حذف شد.')}>حذف نسخه</button>
              <button className="ghost" disabled={busy} onClick={() => setConfirm(null)}>
                انصراف
              </button>
            </div>
          </AccessDialog>
        )}
        <details className="access-options">
          <summary>یادآوری ذخیره فایل</summary>
          <div className="mb-row">
            <b>یادآوری هفتگی</b>
            <button
              role="switch"
              aria-label="یادآوری هفتگی"
              className="dashboard-section-switch"
              aria-checked={remind}
              onClick={() => {
                localStorage.setItem(reminderKey, remind ? 'no' : 'yes');
                setRemind(!remind);
              }}
            >
              <span />
            </button>
          </div>
        </details>
      </details>
      {(error || status.error) && (
        <Flash text={error || status.error}/>
      )}
      {notice && (
        <Flash text={notice} tone="success"/>
      )}
    </div>
  );
}
