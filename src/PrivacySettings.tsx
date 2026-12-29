import { PasswordField } from './PasswordField';
import { Flash } from './Flash';
import { AccessDialog } from './AccessDialog';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Pencil, Plus, RefreshCw, HardDrive, ArrowLeftRight, Cloud, Trash2, LogOut } from 'lucide-react';
import { CloudPanel } from './AccountAccess';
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
  const info = connection();
  const [picker, pick] = useState(false),
    [rowsList, L] = useState<{ name: string; url: string; cloud?: boolean; paused?: boolean }[]>([]);
  const show = async () => {
    setError('');
    L(await Promise.all((await profile()).list.map(async p => ({...p,...await profileDetails(p.name)}))));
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
  const [cloudLogin, setCloudLogin] = useState(false), [username,U] = useState(''), [password,P] = useState('');
  const [deleting, setDeleting] = useState('');
  const reset = () => {setError('');setCloudLogin(false);U('');P('');setDeleting('');};
  async function login() {
    if(busy)return;
    setBusy(true);setError('');
    try {
      const target=await stageCloudLogin({name:username,password,url:cloud.url});
      P('');
      await cloud.onSwitch(target);
    } catch(e:any) {setError(e.message);setBusy(false)}
  }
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
          title={editing ? 'تغییر نام حساب' : 'افزودن حساب محلی'}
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
              <p className="subtle">حساب جدید روی همین دستگاه ساخته می‌شود.</p>
            )}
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
        <AccessDialog title={cloudLogin ? 'افزودن حساب ابری' : deleting ? 'حذف حساب از دستگاه' : 'حساب‌های من'}
          close={() => {if(busy)return;if(cloudLogin||deleting)reset();else pick(false)}} busy={busy}>
          {cloudLogin ? <form className="mb-form account-login-form" onSubmit={e=>{e.preventDefault();void login()}}>
            <label>نام کاربری<input dir="ltr" autoComplete="username" autoCapitalize="none" spellCheck={false} required value={username} onChange={e=>U(e.target.value)}/></label>
            <label>رمز عبور<PasswordField value={password} autoComplete="current-password" required minLength={4} disabled={busy} onChange={e=>P(e.target.value)}/></label>
            <p className="subtle">حساب ابری به‌صورت مستقل اضافه می‌شود و اطلاعات حساب فعلی تغییر نمی‌کند.</p>
            <div className="mb-access-actions"><button type="submit" className="primary" disabled={busy||!username.trim()||password.length<4}>{busy?'در حال ورود …':'ورود'}</button><button type="button" disabled={busy} onClick={reset}>بازگشت</button></div>
            <button type="button" className="text-action" disabled={busy} onClick={()=>void cloud.onSwitch(undefined,username)}>رمز عبور را فراموش کرده‌ام</button>
          </form> : deleting ? <>
            <p>حساب «<bdi>{displayName(deleting)}</bdi>» از این دستگاه حذف شود؟</p>
            <p className="subtle">{rowsList.find(p=>p.name===deleting)?.cloud?'اطلاعات و نسخه‌های پشتیبان محلی این حساب حذف می‌شوند. حساب ابری و اطلاعات سرور باقی می‌مانند.':'اطلاعات و نسخه‌های پشتیبان این حساب روی دستگاه برای همیشه حذف می‌شوند. پیش از حذف، فایل پشتیبان تهیه کنید.'}</p>
            <div className="mb-access-actions"><button data-tone="danger" disabled={busy} onClick={remove}>حذف از این دستگاه</button><button disabled={busy} onClick={reset}>انصراف</button></div>
          </> : <>
          <div className="profile-list-scroll">
          {rowsList.map((p) => (
            <div key={p.name} className="profile-line">
              <button className="mb-row profile-choice" disabled={busy||p.name===name}
                onClick={async()=>{setBusy(true);try{await cloud.onSwitch(p)}catch(e:any){setError(e.message);setBusy(false)}}}>
                <b dir="auto">{displayName(p.name)}</b>
                <span>{p.name === name ? (p.cloud ? 'ابری · فعال' : 'محلی · فعال') : p.paused ? 'همگام‌سازی متوقف' : p.cloud ? 'ابری' : 'روی این دستگاه'}</span>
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
          <button className="primary" onClick={()=>{setEditing('');setLabel('');setError('');setAdding(true)}}><Plus size={16}/> افزودن حساب محلی</button>
          <button onClick={()=>{reset();setCloudLogin(true)}}><Cloud size={17}/> افزودن حساب ابری</button>
          {onSignOut&&<button data-tone="danger" disabled={busy} onClick={async()=>{setBusy(true);try{await onSignOut()}catch(e:any){setError(e.message)}finally{setBusy(false)}}}><LogOut size={17}/> خروج از حساب</button>}
          </>}
          {error&&<Flash text={error}/>}
        </AccessDialog>
      )}
    </section>
  );
}
