import React from 'react';

export function SigninBrand() {
  return (
    <div className="signin-brand" dir="ltr">
      <img src="/moneybox-header-mark.svg" width="148" height="148" alt="" />
      <b className="startup-wordmark moneybox-wordmark">MONEYBOX</b>
    </div>
  );
}

export function StartupScreen({status, failed = false}: {status: string; failed?: boolean}) {
  return (
    <div className="signin-screen startup-screen">
      <div className="startup-brand">
        <SigninBrand />
        <div className="startup-status" role={failed ? 'alert' : 'status'}>
          {failed ? <>
            <span>بارگذاری انجام نشد</span>
            <div className="startup-recovery">
              <small>با VPN مجدداً امتحان کنید.</small>
              <button className="startup-retry" onClick={() => location.reload()}>تلاش مجدد</button>
            </div>
          </> : <>
            <span>{status}</span>
            <span aria-hidden="true" className="startup-dots"><i/><i/><i/></span>
          </>}
        </div>
      </div>
    </div>
  );
}
