import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

type PasswordProps = React.InputHTMLAttributes<HTMLInputElement> & {
  variant?: 'signin';
  caption?: string;
  minimumHint?: 4 | 8;
};

export function PasswordField({type = 'password', value, disabled, variant, caption, minimumHint, ...props}: PasswordProps) {
  const hintId = React.useId();
  const [visible, setVisible] = useState(false);
  useEffect(() => { if (!value || disabled) setVisible(false); }, [value, disabled]);
  if (type !== 'password') return <input {...props} type={type} value={value} disabled={disabled}/>;
  const hint = minimumHint === 8 ? 'حداقل ۸ کاراکتر' : 'حداقل ۴ کاراکتر';
  return <>
    {caption && (minimumHint ? <span className="mb-password-caption">
      {caption}<small id={hintId}>{hint}</small>
    </span> : caption)}
    <span className={'mb-password-field'+(variant==='signin'?' signin-input':'')}>
      <input aria-label={caption} aria-describedby={caption && minimumHint ? hintId : undefined}
        {...props} value={value} disabled={disabled} dir={props.dir || 'ltr'} type={visible ? 'text' : 'password'}/>
      <button className="mb-password-eye" type="button" disabled={disabled}
        aria-label={visible ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'} aria-pressed={visible}
        onClick={() => setVisible(v => !v)}>
        {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
      </button>
    </span>
  </>;
}
