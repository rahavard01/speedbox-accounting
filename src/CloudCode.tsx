import { Flash } from './Flash';
import React, { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function CloudCode({
  code,
  saved,
  onSaved,
}: {
  code: string;
  saved: boolean;
  onSaved: (v: boolean) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div className="cloud-code">
      <b>کد بازیابی حساب ابری</b>
      <p className="subtle">
        اگر رمز عبور حساب را فراموش کردید، به این کد نیاز دارید. آن را در جای امنی نگه دارید.
      </p>
      <div className="recovery-code" dir="ltr" data-testid="cloud-recovery-code">
        {code}
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            window.setTimeout(()=>setCopied(false),5000);
            setError(false);
          } catch {
            setError(true);
          }
        }}
      >
        {copied ? <Check size={16} /> : <Copy size={16} />}
        کپی کد
      </button>
      {copied && <Flash text="کد کپی شد" tone="success"/>}
      {error && <Flash text="کد را انتخاب و کپی کنید."/>}
      <label className="mb-check">
        <input type="checkbox" checked={saved} onChange={(e) => onSaved(e.target.checked)} />
        کد بازیابی حساب ابری را ذخیره کردم.
      </label>
    </div>
  );
}
