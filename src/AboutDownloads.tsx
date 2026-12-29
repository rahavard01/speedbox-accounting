import { AboutLinks } from './AboutLinks';
import { Flash } from './Flash';
import React, { useEffect, useState } from 'react';
import { Download, Link2, Share2 } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { invoke } from '@tauri-apps/api/core';
import { AccessDialog } from './AccessDialog';
import { openAndroidInstallerLink } from './ota';
import './downloads.css';

const origin = 'https://web.money-box.workers.dev';
const names = {
  iphone: 'آیفون',
  android: 'اندروید',
  windows: 'ویندوز',
} as const;
type Platform = keyof typeof names;
type FileInfo = { version: string; size: number };
function Mark({ os }: { os: Platform }) {
  return (
    <span className={'mb-illustration mb-' + os} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="currentColor">
        {marks[os]}
      </svg>
    </span>
  );
}
const marks = {
  iphone: (
    <>
      <path d="M17.3 1.3c.15 1.32-.44 2.64-1.18 3.53-.78.94-2.06 1.72-3.34 1.61-.17-1.18.47-2.57 1.23-3.43.83-.93 2.22-1.63 3.29-1.71ZM20.9 17.26c-.47 1.06-.7 1.55-1.3 2.48-.88 1.33-2.11 3.01-3.66 3.03-1.39.02-1.75-.9-3.62-.89-1.88.01-2.28.91-3.66.9-1.55-.02-2.7-1.55-3.59-2.88-2.52-3.82-2.8-8.31-1.25-10.7 1.11-1.7 2.84-2.68 4.47-2.68 1.65 0 2.67.9 4.03.9 1.31 0 2.12-.91 4.02-.91 1.47 0 3.03.8 4.13 2.17-3.62 1.99-3.05 7.1.43 8.58Z" />
    </>
  ),
  android: (
    <>
      <path
        fillRule="evenodd"
        d="M1 18a11 11 0 0 1 22 0H1Zm6-3a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm10 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"
      />
      <path
        d="M7.4 9 4.7 4.4M16.6 9l2.7-4.6"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
    </>
  ),
  windows: (
    <>
      <path d="M2 2h9.25v9.25H2zM12.75 2H22v9.25h-9.25zM2 12.75h9.25V22H2zM12.75 12.75H22V22h-9.25z" />
    </>
  ),
};

function DownloadDialog({ os, close }: { os: Platform; close: () => void }) {
  const title = 'نسخهٔ ' + names[os];
  const link =
    os === 'iphone' ? origin + '/' : origin + '/api/v1/download/' + os;
  const [info, setInfo] = useState<FileInfo | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [message, setMessage] = useState('');
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (os === 'iphone') return;
    const controller = new AbortController();
    let active = true;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    fetch(origin + '/api/v1/downloads', {
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = (await response.json())[os];
        if (
          !/^\d+\.\d+\.\d+$/.test(data?.version) ||
          !Number.isSafeInteger(data.size) ||
          data.size <= 0
        )
          throw Error();
        if (active) setInfo(data);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [os, retry]);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  async function copy(fallback = false) {
    try {
      await navigator.clipboard.writeText(link);
      setMessage(
        fallback
          ? 'لینک کپی شد. می‌توانید آن را در پیام‌رسان بفرستید.'
          : 'لینک کپی شد.',
      );
    } catch {
      setManual(true);
      setMessage('برای کپی، لینک را انتخاب کنید.');
    }
  }
  async function share() {
    const data = { title: 'MONEYBOX · ' + title, url: link };
    try {
      if (Capacitor.isNativePlatform()) {
        const { Share } = await import('@capacitor/share');
        await Share.share(data);
      } else if (
        navigator.share &&
        (!navigator.canShare || navigator.canShare(data))
      )
        await navigator.share(data);
      else await copy(true);
    } catch (e: any) {
      if (e.name !== 'AbortError' && !/cancel/i.test(e.message))
        await copy(true);
    }
  }
  async function download() {
    try {
      if ('__TAURI_INTERNALS__' in window)
        await invoke('open_installer_link', { platform: os });
      else if (Capacitor.isNativePlatform()) await openAndroidInstallerLink(os);
      else {
        const anchor = document.createElement('a');
        anchor.href = link;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
      }
    } catch {
      setManual(true);
      setMessage('لینک را در مرورگر باز کنید.');
    }
  }
  return (
    <AccessDialog
      className="mb-sharebox"
      title={title}
      icon={<Mark os={os} />}
      close={close}
    >
      {os === 'iphone' ? (
        <>
          <img
            className="mb-qr"
            src="/moneybox-iphone.svg"
            width="170"
            height="170"
            alt="کد نصب با دوربین آیفون"
          />
          <p>
            <span className="mb-wide-help">
              کد را با دوربین آیفون اسکن کنید. در منوی اشتراک‌گذاری Safari،{' '}
            </span>
            <span className="mb-phone-help">
              در آیفون مقصد، لینک را در Safari باز کنید و از منوی
              اشتراک‌گذاری،{' '}
            </span>
            <bdi dir="ltr">Add to Home Screen</bdi> را بزنید.
          </p>
        </>
      ) : error ? (
        <>
          <Flash text="دریافت مشخصات فایل ممکن نشد."/>
          <button
            onClick={() => {
              setError(false);
              setRetry((n) => n + 1);
            }}
          >
            تلاش دوباره
          </button>
        </>
      ) : info ? (
        <>
          <div className="mb-file">
            <b>
              نسخهٔ <bdi dir="ltr">{info.version}</bdi>
            </b>
            <small dir="ltr">
              {os === 'android' ? 'APK' : 'EXE'} ·{' '}
              {(info.size / 1048576).toFixed(1)} MB
            </small>
          </div>
          <button className="primary" onClick={download}>
            <Download size={17} />
            دانلود فایل نصب
          </button>
        </>
      ) : (
        <p role="status">در حال دریافت مشخصات فایل …</p>
      )}
      <div className="mb-access-actions">
        <button onClick={() => copy()}>
          <Link2 size={17} />
          کپی لینک
        </button>
        <button onClick={share}>
          <Share2 size={17} />
          اشتراک‌گذاری
        </button>
      </div>
      {manual && (
        <input
          readOnly
          dir="ltr"
          aria-label="لینک دریافت"
          value={link}
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.currentTarget.select()}
        />
      )}
      {message && (
        <Flash text={message} tone={manual?'info':'success'}/>
      )}
    </AccessDialog>
  );
}

export function AboutDownloads() {
  const [os, setOS] = useState<Platform | null>(null);
  return (
    <>
      <div className="mb-about-top">
        <h2>درباره نرم‌افزار</h2>
        <span className="mb-brand-mini">
          <img src="/moneybox-header-mark.svg" alt="" />
          <b>MONEYBOX</b>
        </span>
      </div>
      <div className="mb-intro">دریافت برنامه</div>
      <div className="mb-platforms">
        {(Object.keys(names) as Platform[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOS(p)}
          >
            <Mark os={p} />
            {names[p]}
          </button>
        ))}
      </div>
      <AboutLinks />
      {os && <DownloadDialog os={os} close={() => setOS(null)} />}
    </>
  );
}
