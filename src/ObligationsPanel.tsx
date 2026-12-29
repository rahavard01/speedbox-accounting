import { useConfirmation } from './Confirmation';
import {MoneyInput} from './MoneyInput';
import {BankLogo} from "./BankFields";
import {Badge,ListHead,ReviewRow} from "./ReviewRows";
import { AnchoredSelect } from "./AnchoredSelect";
import { unitLabel, displayAmount, formatAmount, toInternalAmount, exportAmount } from "./currency.mjs";
import { manage, active as isActive } from "./manage.mjs";
import { EditActions } from "./EditActions";
import { RecordEditor } from "./RecordEditor";
import React, { useState, useEffect } from "react";
import { AttachmentEditor, AttachmentViewer } from "./AttachmentFields";
import { discardAttachment } from "./storage.mjs";
import { SolarDate } from "./SolarDate";
import { SolarDateTime } from "./SolarDateTime";
import { solarText } from "./calendar.mjs";
import { dailyAccounts, liquid, localTime, groupLabels, accountGroup } from "./daily.mjs";
import {
  addObligation,
  obligationState,
  settleCheck,
  settleInstallment,
  settleLoan,
  canCorrectObligation,
  replaceObligation,
  archiveObligation,
} from "./obligations.mjs";
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const fmt = (n: number | bigint) => n.toLocaleString("fa-IR");
const numeric = (s: string) => {
  const a = s
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/[,٬\s]/g, "");
  if (!/^\d+$/.test(a) || !Number.isSafeInteger(Number(a))) throw Error("مبلغ یا تعداد نامعتبر است");
  return Number(a);
};
const statusNames: Record<string, string> = { pending: "در انتظار", settled: "تسویه‌شده", returned: "برگشتی", cancelled: "لغوشده" };
type Props = {
  onDismiss?: () => void;
  initialAction?: string;
  error?: string;
  initialId?: string;
  initialInstallmentId?: string;
  unit?: "IRT" | "IRR";
  kind: "check" | "loan";
  book: any;
  busy: boolean;
  commit: (b: any, m: string) => Promise<boolean>;
  onError: (s: string) => void;
};
export function ObligationsPanel({
  kind,
  book,
  busy,
  commit,
  onError,
  initialAction = "",
  error = "",
  initialId = "",
  initialInstallmentId = "",
  unit = "IRT",
  onDismiss,
}: Props) {
  const {ask,confirmation}=useConfirmation();
  const currencyLabel = unitLabel(unit),
    cash = (n: number | bigint) => formatAmount(n, unit);
  const check = kind === "check",
    accounts = dailyAccounts(book),
    banks = accounts.filter(liquid),
    [open, setOpen] = useState(false),
    [filter, setFilter] = useState("all"),
    [active, setActive] = useState(initialId),
    [editing, setEditing] = useState(""),
    [settleBank, setSettleBank] = useState(() => {
      const target = book.obligations.find((x: any) => x.id === initialId),
        id = target?.kind === "loan" ? target.counterpart : target?.bank;
      return banks.some((a) => a.id === id) ? id : banks[0]?.id || "";
    }),
    [settleDate, setSettleDate] = useState(today),
    [settleTime, setSettleTime] = useState(localTime);
  const [settleAction, setSettleAction] = useState(initialAction === "settled" || initialAction === "returned" ? initialAction : "");
  const [checkFiles, setCheckFiles] = useState<any[]>([]),
    [fileBusy, setFileBusy] = useState(false);
  const [f, setF] = useState({
    title: "",
    number: "",
    direction: "receive",
    amount: "",
    date: today(),
    time: localTime(),
    due: today(),
    counterpart: "",
    bank: banks[0]?.id || "",
    contact: "",
    relatedAccount: "",
    notes: "",
    count: "1",
    interval: "1",
    fee: "0",
    opening: false,
  });
  const change = (key: string, value: any) => setF((old) => ({ ...old, [key]: value }));
  const bankOptions = banks.map((a: any) => (
    <option key={a.id} value={a.id}>
      {a.name}
    </option>
  ));
  const records = (book.obligations || []).filter(
    (o: any) => (isActive(o) || o.id === initialId) && o.kind === kind && (!onDismiss || o.id === initialId),
  );
  const edited = records.find((o: any) => o.id === editing),
    metadataOnly = !!edited && !canCorrectObligation(book, edited);
  useEffect(() => {
    if (!initialInstallmentId) return;
    const id = requestAnimationFrame(() =>
      document.getElementById("moneybox-installment-" + initialInstallmentId)?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(id);
  }, [initialInstallmentId]);
  function reset() {
    setEditing("");
    setOpen(false);
    setCheckFiles([]);
    setF({
      title: "",
      number: "",
      direction: "receive",
      amount: "",
      date: today(),
      time: localTime(),
      due: today(),
      counterpart: "",
      bank: banks[0]?.id || "",
      contact: "",
      relatedAccount: "",
      notes: "",
      count: "1",
      interval: "1",
      fee: "0",
      opening: false,
    });
  }
  function beginEdit(o: any) {
    setEditing(o.id);
    setF({
      title: o.title,
      number: o.number || "",
      direction: o.direction,
      amount: displayAmount(o.amount, unit),
      date: o.date,
      time: o.time,
      due: o.due,
      counterpart: o.counterpart,
      bank: o.kind === "check" ? o.bank : o.opening ? banks[0]?.id || "" : o.counterpart,
      contact: o.contact || "",
      relatedAccount: o.relatedAccount ?? (o.contact ? "person:" + o.contact : ""),
      notes: o.notes || "",
      count: String(o.count || 1),
      interval: String(o.interval || 1),
      fee: displayAmount(o.fee || 0, unit),
      opening: !!o.opening,
    });
    setCheckFiles(book.entries.find((e: any) => e.id === "obligation:" + o.id + ":issue")?.attachments || []);
    onError("");
    setOpen(true);
  }
  useEffect(() => {
    if (initialAction === "edit") {
      const o = records.find((x: any) => x.id === initialId);
      if (o) beginEdit(o);
    }
  }, [initialAction, initialId]);
  function closeEditor() {
    for (const a of checkFiles) void discardAttachment(a.id).catch(() => {});
    reset();
    onError("");
    onDismiss?.();
  }
  async function remove(o: any) {
    if (!(await ask(check ? "check" : "loan"))) return;
    try {
      if (await commit(archiveObligation(book, o.id, o.date > today() ? o.date : today(), localTime()), "حذف شد")) {
        setActive("");
        reset();
        onDismiss?.();
      }
    } catch (e: any) {
      onError(e.message);
    }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (fileBusy) return;
    try {
      if (metadataOnly) {
        if (
          await commit(
            manage(book, "obligations", editing, {
              notes: f.notes.trim(),
              ...(check ? { number: f.number.trim() } : {}),
            }),
            "اطلاعات ویرایش شد",
          )
        ) {
          reset();
          onDismiss?.();
        }
        return;
      }
      if ((check || !f.opening) && !banks.some((a) => a.id === f.bank)) throw Error("حساب فعال را انتخاب کنید");
      const base = {
        id: crypto.randomUUID(),
        title: f.title.trim(),
        kind,
        direction: f.direction,
        amount: toInternalAmount(f.amount, unit),
        date: f.date,
        time: f.time,
        due: f.due,
        contact: check ? "" : f.relatedAccount.startsWith("person:") ? f.relatedAccount.slice(7) : "",
        ...(!check ? { relatedAccount: f.relatedAccount } : {}),
        notes: f.notes.trim(),
        counterpart: check ? f.counterpart : f.opening ? "capital" : f.bank,
      };
      const data = check
        ? { ...base, number: f.number.trim(), bank: f.bank }
        : { ...base, count: numeric(f.count), interval: Number(f.interval), fee: toInternalAmount(f.fee, unit), opening: f.opening };
      if (
        await commit(
          editing ? replaceObligation(book, editing, data, check ? checkFiles : []) : addObligation(book, data, check ? checkFiles : []),
          editing ? "اطلاعات و سند مالی اصلاح شد" : check ? "چک ثبت شد" : "وام و اقساط ثبت شد",
        )
      ) {
        reset();
        onDismiss?.();
      }
    } catch (e: any) {
      onError(e.message);
    }
  }
  async function settle(o: any, event: string, index?: number) {
    try {
      if ((event === "settled" || event === "all" || event === "installment") && !banks.some((a) => a.id === settleBank))
        throw Error("حساب فعال را انتخاب کنید");
      if (event === "cancelled") {
        if (!(await ask("changeCheck"))) return;
      }
      const next = check
        ? settleCheck(book, o.id, event, settleBank, settleDate, settleTime)
        : event === "all"
          ? settleLoan(book, o.id, settleBank, settleDate, settleTime)
          : settleInstallment(book, o.id, index!, settleBank, settleDate, settleTime);
      if (await commit(next, "گردش مالی و وضعیت به‌روز شد")) {
        setSettleAction("");setIndex(null);setFull(false);setActive("");
        onDismiss?.();
      }
    } catch (e: any) {
      onError(e.message);
    }
  }
  const editedStatus = metadataOnly ? obligationState(book, edited).status : '';
  const editReason = !metadataOnly ? undefined :
    (editedStatus === 'cancelled' ? 'این مورد لغو شده است.' :
      check ? (editedStatus === 'returned' ? 'این چک برگشت خورده است.' : 'این چک تسویه شده است.') :
      editedStatus === 'settled' ? 'این وام تسویه شده است.' : 'بخشی از این وام پرداخت شده است.') +
    ' فقط اطلاعات غیرمالی را می‌توانید ویرایش کنید.';
  const editor = (
    <RecordEditor
      title={editing ? (check ? "ویرایش چک" : "ویرایش وام") : check ? "چک جدید" : "وام جدید"}
      busy={busy || fileBusy}
      error={error}
      description={editReason}
      onClose={closeEditor}
    >
      <form className="inline-form obligation-form" onSubmit={submit}>
        <fieldset className="obligation-financial" disabled={metadataOnly}>
          <label>
            عنوان
            <input required maxLength={200} value={f.title} onChange={(e) => change("title", e.target.value)} />
          </label>
          <label>
            نوع
            <AnchoredSelect value={f.direction} onChange={(e) => setF((old) => ({ ...old, direction: e.target.value, counterpart: "" }))}>
              <option value="receive">{check ? "دریافتی" : "وام دریافت‌شده"}</option>
              <option value="pay">{check ? "پرداختی" : "وام پرداخت‌شده"}</option>
            </AnchoredSelect>
          </label>
          <label className={check ? undefined : "loan-amount"}>
            مبلغ ({currencyLabel})<MoneyInput required value={f.amount} onValue={value => change("amount", value)} />
          </label>
          {check && !metadataOnly && (
            <label>
              شماره چک
              <input required maxLength={100} value={f.number} onChange={(e) => change("number", e.target.value)} />
            </label>
          )}
          {!check && (
            <>
              <label className="loan-origin">نحوه ثبت<AnchoredSelect value={f.opening?'old':'new'} onChange={e=>change("opening",e.target.value==='old')}><option value="new">وام جدید</option><option value="old">مانده وام قبلی</option></AnchoredSelect></label>
              <SolarDateTime
                label="زمان ثبت"
                date={f.date}
                time={f.time}
                onDate={(s) => change("date", s)}
                onTime={(s) => change("time", s)}
              />
              <label className={f.opening?"form-wide":""}>
                {check ? "تاریخ سررسید" : "اولین قسط"}
                <SolarDate required value={f.due} onChange={(e) => change("due", e.target.value)} />
              </label>
            </>
          )}
          {(check || !f.opening) && (
            <label>
              {check ? "بانک چک" : f.direction === "receive" ? "واریز به حساب" : "برداشت از حساب"}
              <AnchoredSelect value={f.bank} onChange={(e) => change("bank", e.target.value)}>
                {bankOptions}
              </AnchoredSelect>
            </label>
          )}
          {check && (
            <label className={metadataOnly ? "settled-party" : undefined}>
              {f.direction === "receive" ? "دریافت از (شخص یا حساب)" : "پرداخت به (شخص یا حساب)"}
              <AnchoredSelect
                aria-label={f.direction === "receive" ? "دریافت از (شخص یا حساب)" : "پرداخت به (شخص یا حساب)"}
                required
                value={f.counterpart}
                onChange={(e) => change("counterpart", e.target.value)}
              >
                <option value="">انتخاب حساب</option>
                {Object.entries(groupLabels).map(([g, title]) => {
                  const a = accounts.filter(
                    (x: any) =>
                      accountGroup(x) === g && x.id !== f.bank && (f.direction === "receive" ? x.type !== "expense" : x.type !== "revenue"),
                  );
                  return a.length ? (
                    <optgroup key={g} label={title}>
                      {a.map((x: any) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
              </AnchoredSelect>
            </label>
          )}
          {check && (
            <>
              <SolarDateTime
                label="زمان ثبت"
                date={f.date}
                time={f.time}
                onDate={(s) => change("date", s)}
                onTime={(s) => change("time", s)}
              />
              <label className="form-wide mb-due">
                تاریخ سررسید
                <SolarDate required value={f.due} onChange={(e) => change("due", e.target.value)} />
              </label>
            </>
          )}
          {!check && (
            <>
              <label>
                تعداد اقساط
                <input required inputMode="numeric" value={f.count} onChange={(e) => change("count", e.target.value)} />
              </label>
              <label>
                فاصله اقساط
                <AnchoredSelect value={f.interval} onChange={(e) => change("interval", e.target.value)}>
                  {[1, 2, 3, 6, 12].map((i) => (
                    <option key={i} value={i}>
                      {i} ماه
                    </option>
                  ))}
                </AnchoredSelect>
              </label>
              <label>
                کل سود / کارمزد ({currencyLabel})
                <MoneyInput required value={f.fee} onValue={value => change("fee", value)} />
              </label>
            </>
          )}
        </fieldset>
        {check && metadataOnly && (
          <label className="form-wide">
            شماره چک
            <input required maxLength={100} value={f.number} onChange={(e) => change("number", e.target.value)} />
          </label>
        )}
        {!check && (
          <label>
            {f.direction==="receive"?"وام‌دهنده یا حساب (اختیاری)":"وام‌گیرنده یا حساب (اختیاری)"}
            <AnchoredSelect disabled={metadataOnly} value={f.relatedAccount} onChange={(e) => change("relatedAccount", e.target.value)}>
              <option value="">انتخاب نشده</option>
              {Object.entries(groupLabels).map(([g, title]) => {
                const list = accounts.filter((a: any) => accountGroup(a) === g);
                return list.length ? (
                  <optgroup key={g} label={title}>
                    {list.map((a: any) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </AnchoredSelect>
          </label>
        )}
        {!check&&f.opening&&<small className="form-wide subtle">ثبت ماندهٔ قبلی، موجودی بانک را تغییر نمی‌دهد.</small>}
        {!check&&f.relatedAccount&&accounts.some((a:any)=>a.id===f.relatedAccount&&liquid(a))&&<small className="form-wide subtle">ماندهٔ وام جدا از موجودی نقدی این حساب محاسبه می‌شود.</small>}
        <label className="form-wide">
          توضیحات (اختیاری)
          <textarea maxLength={500} value={f.notes} onChange={(e) => change("notes", e.target.value)} />
        </label>
        {check && !metadataOnly && (
          <div className="check-attachments" style={{ gridColumn: "1/-1" }}>
            <AttachmentEditor value={checkFiles} onChange={setCheckFiles} onBusy={setFileBusy} disabled={busy} />
          </div>
        )}
        <EditActions
          editing={!!editing}
          busy={busy || fileBusy}
          label={check ? "ثبت چک" : "ثبت وام و ایجاد اقساط"}
          onCancel={closeEditor}
        />
      </form>
    </RecordEditor>
  );
 const [index,setIndex]=useState<number|null>(null);
 const [full,setFull]=useState(false);
 const findAccount=(id:string)=>accounts.find((a:any)=>a.id===id)||book.accounts.find((a:any)=>a.id===id);
 const money=(n:number)=><bdi>{cash(n)} {currencyLabel}</bdi>
 const badge=(status:string)=><Badge tone={status==='pending'?'warn':status==='settled'?'ok':status==='returned'?'bad':'neutral'}>{statusNames[status]}</Badge>
 const logo=(o:any)=>check?<BankLogo account={findAccount(o.bank)}/>:null;
 function closeDetails(){setActive('');setIndex(null);setFull(false);setSettleAction('');onError('');onDismiss?.()}
 function view(o:any){
   onError(''); setActive(o.id);setFull(false);setIndex(null);setSettleAction('');
   const id=check?o.bank:o.counterpart;
   setSettleBank(banks.some((a:any)=>a.id===id)?id:banks[0]?.id||'');setSettleDate(today());setSettleTime(localTime())
 }
 function details(o:any){
 const state=obligationState(book,o),pending=state.status==='pending',incoming=o.direction==='receive';
 const related=o.relatedAccount??(o.contact?'person:'+o.contact:'');
 const party=findAccount(check?o.counterpart:related);
 const role=check?(incoming?'دریافت از':'پرداخت به'):party&&!party.personId?'حساب مرتبط':incoming?'وام‌دهنده':'وام‌گیرنده';
 const action=check?(settleAction==='returned'?'برگشت چک':incoming?'وصول چک':'پرداخت چک'):incoming?'پرداخت':'دریافت';
 const selected=index===null?null:state.rows?.[index];
 const confirming=pending&&(check?!!settleAction:full||!!selected);
 const title=confirming?(check?action:full?'تسویه کامل وام':action+' قسط '+fmt(index!+1)):check?'جزئیات چک':'جزئیات وام';
 const parts=check?[]:state.rows.filter((r:any)=>!r.paid);
 const fee=parts.reduce((n:number,p:any)=>n+p.fee,0);
 const amount=check?o.amount:selected?selected.principal+selected.fee:state.remaining+fee;
 const attachments=book.entries.find((e:any)=>e.id==='obligation:'+o.id+':issue')?.attachments;
 const back=()=>{setIndex(null);setSettleAction('');setFull(false);onError('')};
 const field=(key:string,value:React.ReactNode)=><div><dt>{key}</dt><dd>{value}</dd></div>
 const date=(d:string,t?:string)=><bdi dir="ltr">{solarText(d)}{t?' – '+t:''}</bdi>
 return <RecordEditor description={confirming&&settleAction==='returned'?'با ثبت برگشت، وضعیت چک و گردش مالی آن اصلاح می‌شود.':undefined} key={o.id+title} title={title} className={'mb-dialog '+(check?'mb-check':'mb-loan')} busy={busy} error={error} onClose={closeDetails}>
 <div className="mb-summary">
 <div className="mb-top">{logo(o)}<b>{o.title}</b>{badge(state.status)}</div>
 <dl>
 {field(role,party?.name||'انتخاب نشده')}
 {check?field('بانک چک',findAccount(o.bank)?.name):o.opening?field('نحوه ثبت','مانده وام قبلی'):field(incoming?'واریز به حساب':'برداشت از حساب',findAccount(o.counterpart)?.name)}
 {check?<>{!confirming&&field('نوع چک',incoming?'دریافتی':'پرداختی')}{field('شماره چک',<bdi>{o.number}</bdi>)}{field('سررسید',date(o.due))}{!confirming&&field('زمان ثبت',date(o.date,o.time))}</>:selected?<>{field('سررسید',date(selected.date))}{field('شماره قسط',fmt(index!+1)+' از '+fmt(o.count))}{field('اصل قسط',money(selected.principal))}{field('کارمزد',money(selected.fee))}</>:<>{field('نوع وام',incoming?'دریافتی':'پرداختی')}{field('زمان ثبت',date(o.date,o.time))}</>}
 {!selected&&(!check||!confirming)&&<>{field(check?'مبلغ چک':'مبلغ وام',money(o.amount))}{field(check?'مانده چک':'مانده اصل وام',money(state.remaining))}</>}
 </dl>
 {!confirming&&o.notes&&<p>{o.notes}</p>}{!confirming&&attachments?.length>0&&<AttachmentViewer attachments={attachments}/>}
 </div>
 {!check&&!selected&&pending&&<div className="mb-switch"><button aria-pressed={!full} onClick={back}>برنامه اقساط ({fmt(o.count)})</button><button aria-pressed={full} onClick={()=>setFull(true)}>تسویه کامل</button></div>}
 {confirming?<form className="inline-form mb-payment" onSubmit={e=>{e.preventDefault();if(!busy)void settle(o,check?settleAction:selected?'installment':'all',index??undefined)}}>
 {full&&<><div className="mb-pair">اقساط باقی‌مانده<b>{fmt(parts.length)} قسط</b></div><div className="mb-pair">جمع کارمزد<b>{money(fee)}</b></div></>}
 <div className="mb-pair">{check?'مبلغ چک':incoming?'مبلغ قابل پرداخت':'مبلغ قابل دریافت'}<strong>{money(amount)}</strong></div>
 {settleAction!=='returned'&&<label>حساب تسویه<AnchoredSelect aria-label="حساب تسویه" value={settleBank} onChange={e=>setSettleBank(e.target.value)}>{bankOptions}</AnchoredSelect></label>}
 <SolarDateTime label={settleAction==='returned'?'زمان برگشت':'زمان تسویه'} date={settleDate} time={settleTime} onDate={setSettleDate} onTime={setSettleTime}/>

 <div className="mb-footer"><button className="primary" disabled={busy}>{check?'ثبت '+action:full?'تأیید تسویه کامل':'تأیید '+action+' قسط'}</button><button className="ghost" type="button" disabled={busy} onClick={back}>بازگشت</button></div></form>
 :check?pending&&<div className="mb-footer"><button className="primary" onClick={()=>setSettleAction('settled')}>{action}</button><button className="ghost" data-tone="pay" onClick={()=>setSettleAction('returned')}>برگشت چک</button></div>
 :<div className="mb-plan" role="table" aria-label="برنامه اقساط"><ListHead labels={['قسط','سررسید','اصل','کارمزد','مبلغ ('+currencyLabel+')','عملیات']}/>
 {state.rows.map((r:any,i:number)=><div role="row" key={r.id} className="mb-instalment" id={'moneybox-installment-'+r.id} data-focus={r.id===initialInstallmentId}>
 <b><i>قسط </i>{fmt(i+1)}</b><span>{date(r.date)}</span><span><i>اصل </i>{cash(r.principal)}</span><span><i>کارمزد </i>{cash(r.fee)}</span><b>{cash(r.principal+r.fee)}<i> {currencyLabel}</i></b>
 {r.paid?<Badge tone="ok">تسویه‌شده</Badge>:<button className="ghost" disabled={busy} data-tone={incoming?'pay':'receive'} onClick={()=>setIndex(i)}>{action}</button>}</div>)}</div>}
 </RecordEditor>
 }
 const target=records.find((x:any)=>x.id===active);
 if(onDismiss&&!target&&!open)return <RecordEditor title="مورد یافت نشد" onClose={onDismiss}><p>این مورد دیگر در دسترس نیست.</p></RecordEditor>;
 const visible=records.filter((o:any)=>filter==='all'||obligationState(book,o).status===filter);
 return <>
 {confirmation}
 {!onDismiss&&<>
 <section className="panel"><div className="panel-title"><h2>{check?'چک‌ها':'وام و اقساط'}</h2><button className="primary" disabled={busy} onClick={()=>{reset();onError('');setOpen(true)}}>{check?'چک جدید +':'وام جدید +'}</button></div></section>
 <section className="panel"><div className="panel-title"><h2>{check?'فهرست چک‌ها':'فهرست وام‌ها'}</h2>
 <AnchoredSelect aria-label="فیلتر وضعیت" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">همه</option>{Object.entries(statusNames).filter(([k])=>check||['pending','settled'].includes(k)).map(([k,v])=><option key={k} value={k}>{v}</option>)}</AnchoredSelect></div>
 <div className="mb-list mb-ob" role="table"><ListHead labels={[check?'عنوان چک':'عنوان وام','نوع',check?'سررسید':'اولین قسط','وضعیت','مبلغ ('+currencyLabel+')','عملیات']}/>
 {visible.map((o:any)=>{const state=obligationState(book,o);return <ReviewRow key={o.id} title={o.title} icon={logo(o)} when={o.direction==='receive'?'دریافتی':'پرداختی'} detail={<bdi>{solarText(o.due)}</bdi>} status={badge(state.status)} amount={money(o.amount)} actions={<>
 <button className="ghost" data-tone="utility" onClick={()=>view(o)}>{check?'جزئیات چک':'جزئیات و اقساط'}</button>
 <button className="ghost" data-tone="edit" disabled={busy} onClick={()=>beginEdit(o)}>ویرایش</button>
 <button className="ghost" data-tone="danger" disabled={busy||(!check&&state.status==='pending'&&!canCorrectObligation(book,o))} onClick={()=>remove(o)}>حذف</button></>}/>})}</div>
 {!visible.length&&<p className="empty">موردی برای نمایش وجود ندارد.</p>}</section></>}
 {open?editor:target&&initialAction!=='edit'?details(target):null}
 </>
}
