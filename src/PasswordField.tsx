import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function PasswordField({type = 'password', value, disabled, variant, ...props}: React.InputHTMLAttributes<HTMLInputElement> & {variant?: 'signin'}) {
  const [visible, setVisible] = useState(false);
  useEffect(() => { if (!value || disabled) setVisible(false); }, [value, disabled]);
  if (type !== 'password') return <input {...props} type={type} value={value} disabled={disabled}/>;
  return <span className={'mb-password-field'+(variant==='signin'?' signin-input':'')}>
    <input {...props} value={value} disabled={disabled} dir={props.dir || 'ltr'} type={visible ? 'text' : 'password'}/>
    <button className="mb-password-eye" type="button" disabled={disabled}
      aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'} aria-pressed={visible}
      onClick={() => setVisible(v => !v)}>
      {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
    </button>
  </span>;
}
