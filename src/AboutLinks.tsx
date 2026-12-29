import { Flash } from './Flash';
import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { invoke } from '@tauri-apps/api/core';
import {
  CircleHelp,
  ShieldCheck,
  Mail,
  Copy,
  ChevronLeft,
  ExternalLink,
  Check,
  Send,
} from 'lucide-react';
import { AccessDialog } from './AccessDialog';

const site = 'https://rahavard01.github.io/speedbox-accounting/';
const email = 'Rahavard01@gmail.com';
const mailto = 'mailto:' + email + '?subject=MONEYBOX%20Support';
const pages = [
  ['support', 'راهنما', CircleHelp],
  ['privacy', 'حریم خصوصی', ShieldCheck],
] as const;

function ContactDialog({ close }: { close: () => void }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 5000);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      setManual(false);
    } catch {
      setManual(true);
    }
  }
  async function compose() {
    try {
      if ('__TAURI_INTERNALS__' in window) await invoke('open_about_link', { target: 'email' });
      else window.location.href = mailto;
    } catch {
      setManual(true);
    }
  }
  return (
    <AccessDialog close={close} title="تماس با پشتیبانی" className="mb-contact"
      description="برای حفظ امنیت حسابتان، رمز عبور، کد بازیابی یا اطلاعات بانکی را در ایمیل ننویسید.">
      <div className="mb-access-actions">
        <button type="button" className="primary" onClick={compose}>
          <Send size={16} />
          ارسال ایمیل
        </button>
        <button type="button" onClick={copy}>
          <Copy size={16} />
          کپی آدرس ایمیل
        </button>
      </div>
      {copied&&<Flash text="آدرس ایمیل کپی شد." tone="success"/>}
      {manual && (
        <input
          readOnly
          dir="ltr"
          aria-label="آدرس ایمیل پشتیبانی"
          value={email}
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.currentTarget.select()}
        />
      )}
    </AccessDialog>
  );
}

export function AboutLinks() {
  const [contact, setContact] = useState(false);
  const [failed, setFailed] = useState('');
  return (
    <div className="mb-about-links">
      {pages.map(([target, title, Icon]) => {
        const href = site + target + '.html';
        return (
          <div className="access-section" key={target}>
            <a
              className="access-link"
              href={href}
              target={Capacitor.isNativePlatform() ? '_self' : '_blank'}
              rel="noopener noreferrer"
              onClick={(event) => {
                if (!('__TAURI_INTERNALS__' in window)) return;
                event.preventDefault();
                setFailed('');
                void invoke('open_about_link', { target }).catch(() => setFailed(href));
              }}
            >
              <Icon size={19} />
              <b>{title}</b>
              <span />
              <ExternalLink size={16} />
            </a>
            {failed === href && (
              <>
                <Flash text="لینک را در مرورگر باز کنید." tone="info"/>
                <input
                  readOnly
                  dir="ltr"
                  aria-label={title}
                  value={href}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </>
            )}
          </div>
        );
      })}
      <div className="access-section">
        <button
          type="button"
          className="access-link"
          onClick={() => setContact(true)}
          aria-haspopup="dialog"
        >
          <Mail size={19} />
          <b>تماس با پشتیبانی</b>
          <span />
          <ChevronLeft size={17} />
        </button>
      </div>
      {contact && <ContactDialog close={() => setContact(false)} />}
    </div>
  );
}
