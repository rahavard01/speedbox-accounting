import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { syncErrorText } from './sync-errors.mjs';

export const messageText = (message: string) => {
  const detail = syncErrorText(message);
  return /[\u0600-\u06ff]/.test(detail) ? detail : 'عملیات انجام نشد. دوباره تلاش کنید.';
};

export function Flash({text, tone='error', revision, onDismiss}: {
  text?: string; tone?: 'error'|'success'|'info'; revision?: number; onDismiss?: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    setHidden(false);
    if (!text) return;
    const id = window.setTimeout(() => setHidden(true), 5000);
    return () => window.clearTimeout(id);
  }, [text, revision]);
  if (!text || hidden) return null;
  const Icon = tone==='error' ? AlertCircle : tone==='success' ? CheckCircle2 : Info;
  return <div dir="rtl" className={'mb-flash '+tone} role={tone==='error'?'alert':'status'}>
    <Icon size={19} aria-hidden="true"/>
    <span>{tone==='error' ? messageText(text) : text}</span>
    <button className="mb-flash-close" type="button" aria-label="بستن پیام"
      onClick={() => {setHidden(true);onDismiss?.()}}><X size={17}/></button>
  </div>;
}
