import React, {useEffect, useRef, useState} from 'react';
import {AccessDialog} from './AccessDialog';

const messages = {
  transaction: ['حذف تراکنش', 'اثر مالی این تراکنش از حساب‌ها حذف می‌شود و سابقه حسابداری آن باقی می‌ماند.', 'حذف تراکنش'],
  invoice: ['حذف فاکتور', 'این فاکتور حذف شود؟', 'حذف فاکتور'],
  contact: ['حذف شخص', 'این شخص از فهرست حذف شود؟ سوابق مالی او باقی می‌ماند.', 'حذف شخص'],
  account: ['حذف حساب', 'این حساب از فهرست حساب‌ها حذف شود؟ سوابق مالی آن باقی می‌ماند.', 'حذف حساب'],
  product: ['حذف کالا یا خدمت', 'این کالا یا خدمت حذف شود؟ سوابق مالی آن باقی می‌ماند.', 'حذف'],
  budget: ['حذف بودجه', 'این بودجه حذف شود؟', 'حذف بودجه'],
  check: ['حذف چک', 'این چک حذف شود؟', 'حذف چک'],
  loan: ['حذف وام', 'این وام حذف شود؟', 'حذف وام'],
  changeCheck: ['تغییر وضعیت چک', 'وضعیت چک تغییر کند و مانده حساب مقابل به حالت قبل برگردد؟', 'تغییر وضعیت'],
  reminder: ['حذف یادآوری', 'این یادآوری حذف شود؟', 'حذف یادآوری'],
  dismissReminder: ['حذف از فهرست', 'این مورد انجام‌شده از فهرست یادآوری‌ها حذف شود؟', 'حذف از فهرست'],
} as const;

type Action = keyof typeof messages;
export function Confirmation({action, done}: {action:Action; done:(accepted:boolean)=>void}) {
  const [title, description, label] = messages[action];
  const danger = action !== 'changeCheck';
  return <AccessDialog title={title} description={description} close={()=>done(false)}>
    <div className="mb-access-actions">
      <button type="button" className={danger ? undefined : 'primary'} data-tone={danger ? 'danger' : undefined}
        onClick={()=>done(true)}>{label}</button>
      <button type="button" onClick={()=>done(false)}>انصراف</button>
    </div>
  </AccessDialog>;
}

export function useConfirmation() {
  const [action, setAction] = useState<Action>();
  const pending = useRef<((accepted:boolean)=>void) | null>(null);
  useEffect(()=>()=>{pending.current?.(false); pending.current=null},[]);
  const ask = (next:Action) => new Promise<boolean>(resolve=>{
    if (pending.current) return resolve(false);
    pending.current = resolve;
    setAction(next);
  });
  const done = (accepted:boolean) => {
    pending.current?.(accepted);
    pending.current = null;
    setAction(undefined);
  };
  return {ask, confirmation:action && <Confirmation action={action} done={done}/>};
}
