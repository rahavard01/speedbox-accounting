import { PasswordField } from './PasswordField';
import { Flash } from './Flash';
import { AccessDialog } from './AccessDialog';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Pencil, Plus, RefreshCw, HardDrive, ArrowLeftRight, Cloud, Trash2, LogOut } from 'lucide-react';
import {WorkspaceSync} from './WorkspaceSync';
import {workspaceSync} from './storage.mjs';
import {CloudPanel} from './AccountAccess';
import { SecurityPanel } from './SecurityPanel';
import { AutoBackupPanel } from './AutoBackupPanel';
import { displayName, BackupActions } from './DeviceHome';
import { renameDeviceProfile, createDeviceProfile, appAccess, connection, profile, removeDeviceProfile, profileDetails, stageCloudLogin } from './storage.mjs';
import { backupPreferences } from './backup-prefs.mjs';

export function PrivacySettings({
  name,
  onLock,
  onSignOut,
  ...cloud
}: import('./AccountAccess').CloudProps & { name: string; onLock: () => void; onSignOut?: () => Promise<void> }) {
  const [open, setOpen] = useState(() => {
      const section = sessionStorage.getItem('mb-reopen-sync');
      sessionStorage.removeItem('mb-reopen-sync');
      return section ? 'sync' : '';
    }),
    [access, setAccess] = useState(''),
    [auto, setAuto] = useState(() => backupPreferences(name).enabled);
  const [syncInfo,setSyncInfo]=useState(workspaceSync());
  useEffect(()=>{const update=()=>setSyncInfo(workspaceSync());window.addEventListener('mb-collection',update);return()=>window.removeEventListener('mb-collection',update)},[]);
  const [picker, pick] = useState(false),
    [rowsList, L] = useState<{ name: string; url: string; cloud?: boolean; paused?: boolean }[]>([]);
  const show = async () => {
    setError('');
    L((await Promise.all((await profile()).list.map(async p => ({...p,...await profileDetails(p.name)})))).sort((a,b)=>displayName(a.name)==='MONEYBOX'?-1:displayName(b.name)==='MONEYBOX'?1:displayName(a.name).localeCompare(displayName(b.name),'fa')));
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
  const [deleting,setDeleting]=useState('');
  const reset=()=>{setError('');setDeleting('')};
  async function remove() {
    if(busy)return;
    setBusy(true);setError('');
    try {await removeDeviceProfile(deleting);setDeleting('');await show();}
    catch(e:any){setError(e.message);}
    finally{setBusy(false)}
  }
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
        await show();
        return;
      }
      const target = await createDeviceProfile(label);
      await cloud.onSwitch(target);
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };
  const legacy=!connection().automatic
  const rows = [
    ...(legacy?[['sync','همگام‌سازی بین دستگاه‌ها',connection().cloud?'روشن':'خاموش',RefreshCw] as const]:[]),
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
      {!legacy&&<div className="access-section" id="sync-area"><WorkspaceSync url={cloud.url}/></div>}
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
              <>
                  {key==='sync'?<CloudPanel {...cloud} onLock={onLock}/>:<><AutoBackupPanel name={name} onAuto={setAuto} />
                  <BackupActions mode={fileMode} M={setFileMode} onSwitch={cloud.onSwitch} /></>}
                </>
            </div>
          )}
        </div>
      ))}
      {adding && (
        <AccessDialog
          title={editing ? 'تغییر نام حساب' : 'افزودن حساب'}
          description={editing?undefined:syncInfo.active?'این حساب جداگانه به فهرست حساب‌های شما در همه دستگاه‌های متصل اضافه می‌شود.':'اطلاعات مالی این حساب جدا از حساب‌های دیگر نگهداری می‌شود.'}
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
            {error && (
              <Flash text={error}/>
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
        <AccessDialog title={deleting ? 'حذف حساب مالی' : 'حساب‌های من'}
          description={deleting?(syncInfo.active?'این حساب و اطلاعاتش از همه دستگاه‌های همگام‌شده حذف می‌شود. سایر حساب‌ها تغییری نمی‌کنند.':syncInfo.paused?'با ادامه همگام‌سازی، این حساب از سایر دستگاه‌ها هم حذف می‌شود.':'اطلاعات و نسخه‌های پشتیبان این حساب از دستگاه حذف می‌شوند.'):undefined}
          close={() => {if(busy)return;if(deleting)reset();else pick(false)}} busy={busy}>
          {deleting ? <>
            <p>حساب «<bdi>{displayName(deleting)}</bdi>» حذف شود؟</p>
            <div className="mb-access-actions"><button data-tone="danger" disabled={busy} onClick={remove}>حذف حساب</button><button disabled={busy} onClick={reset}>انصراف</button></div>
          </> : <>
          <div className="profile-list-scroll">
          {rowsList.map((p) => (
            <div key={p.name} className="profile-line">
              <button className="mb-row profile-choice" aria-current={p.name===name ? true : undefined} disabled={busy||p.name===name}
                onClick={async()=>{setBusy(true);try{await cloud.onSwitch(p)}catch(e:any){setError(e.message);setBusy(false)}}}>
                <b dir="auto">{displayName(p.name)}</b>
                {p.name===name&&<span>فعال</span>}
              </button>
              <button type="button" className="edit-profile" disabled={busy}
                aria-label={'تغییر نام '+displayName(p.name)} onClick={()=>{
                  setLabel(displayName(p.name));setEditing(p.name);setError('');setAdding(true);
                }}><Pencil size={17}/></button>
              <button type="button" className="edit-profile" data-tone="danger"
                disabled={busy||p.name===name||rowsList.length<2}
                title={p.name===name?'برای حذف، ابتدا حساب دیگری را باز کنید':undefined}
                aria-label={'حذف '+displayName(p.name)} onClick={()=>{setError('');setDeleting(p.name)}}><Trash2 size={17}/></button>
            </div>
          ))}
          </div>
          <button className="primary" onClick={()=>{setEditing('');setLabel('');setError('');setAdding(true)}}><Plus size={16}/> افزودن حساب</button>

          </>}
          {error&&<Flash text={error}/>}
        </AccessDialog>
      )}
    </section>
  );
}
