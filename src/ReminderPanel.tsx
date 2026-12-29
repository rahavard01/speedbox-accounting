import { useConfirmation } from './Confirmation';
import {Badge,ListHead,ReviewRow} from "./ReviewRows";
import React, { useEffect, useState } from "react";
import { Plus, CalendarClock, ChevronLeft, Trash2 } from "lucide-react";
import { AnchoredSelect } from "./AnchoredSelect";
import { SolarDateTime } from "./SolarDateTime";
import { EditActions } from "./EditActions";
import { RecordEditor } from "./RecordEditor";
import { active, manage } from "./manage.mjs";
import { localTime } from "./daily.mjs";
import { solarText } from "./calendar.mjs";
import { unitLabel, formatAmount, displayAmount, toInternalAmount } from "./currency.mjs";
import { createReminders, dismissCompletedObligationReminder } from "./reminders.mjs";
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const blank = () => ({
  title: "",
  date: today(),
  time: localTime(),
  direction: "none",
  contact: "",
  amount: "",
  repeat: false,
  frequency: "month",
  interval: "1",
  count: "12",
  mode: "each",
});
const labels = { due: "سررسید شده", waiting: "در انتظار", done: "انجام‌شده" } as const;
const kinds = { reminder: "یادآوری", check: "چک", installment: "قسط وام" } as const;
export function ReminderPanel({
  book,
  rows,
  unit,
  busy,
  commit,
  onError,
  onOpen,
  createRequest,
  initialTarget,
  error,
  editorOnly = false,
  onClose,
}: {
  book: any;
  rows: any[];
  unit: "IRT" | "IRR";
  busy: boolean;
  commit: (b: any, m: string) => Promise<boolean>;
  onError: (s: string) => void;
  onOpen: (r: any, action?: string) => void;
  createRequest: number;
  initialTarget?: string;
  error?: string;
  editorOnly?: boolean;
  onClose?: () => void;
}) {
  const {ask,confirmation}=useConfirmation();
  const [filter, setFilter] = useState<"all" | "due" | "waiting" | "done">("all"),
    [open, setOpen] = useState(createRequest > 0),
    [editing, setEditing] = useState(""),
    [f, setF] = useState(blank);
  useEffect(() => {
    if (createRequest) {
      setEditing("");
      setF(blank());
      setOpen(true);
    }
  }, [createRequest]);
  useEffect(() => {
    if (!initialTarget) return;
    setFilter(rows.some((r) => r.id === initialTarget && r.status === "done") ? "done" : "all");
    const frame = requestAnimationFrame(() =>
      document.getElementById("reminder-row-" + initialTarget)?.scrollIntoView({ block: "center" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [initialTarget]);
  const change = (k: string, v: any) => setF((old) => ({ ...old, [k]: v }));
  const reset = () => {
    setEditing("");
    setF(blank());
    setOpen(false);
    onClose?.();
  };
  const edit = (r: any) => {
    setEditing(r.sourceId);
    setF({
      ...blank(),
      title: r.title,
      date: r.date,
      time: r.time || "00:00",
      direction: r.direction || "none",
      contact: r.contact || "",
      amount: r.amount ? displayAmount(r.amount, unit) : "",
    });
    setOpen(true);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const amount = f.direction === "none" || !f.amount.trim() ? 0 : toInternalAmount(f.amount, unit);
      if (amount < 0) throw Error("مبلغ نامعتبر است");
      const fields = {
        title: f.title.trim(),
        date: f.date,
        time: f.time,
        direction: f.direction,
        contact: f.direction === "none" ? "" : f.contact,
        amount,
        modifiedAt: new Date().toISOString(),
      };
      if (!fields.title) throw Error("عنوان را وارد کنید");
      const integer = (v: string) =>
        Number(v.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c))));
      const next = editing
        ? manage(book, "reminders", editing, fields)
        : createReminders(book, {
            ...fields,
            id: crypto.randomUUID(),
            count: f.repeat ? integer(f.count) : 1,
            interval: f.repeat ? integer(f.interval) : 1,
            repeat: f.frequency,
            mode: f.repeat ? f.mode : "each",
          });
      if (await commit(next, editing ? "یادآوری ویرایش شد" : "یادآوری ثبت شد")) {
        reset();
      }
    } catch (e: any) {
      onError(e.message);
    }
  };
  const dismiss = async (r: any) => {
    if (r.status !== "done" || !(await ask("dismissReminder"))) return;
    try {
      await commit(
        r.source === "reminder" ? manage(book, "reminders", r.sourceId, {}, true) : dismissCompletedObligationReminder(book, r.id),
        "یادآوری حذف شد",
      );
    } catch (e: any) {
      onError(e.message);
    }
  };
  const update = async (r: any, remove = false) => {
    if (!r) return;
    if (remove && !(await ask("reminder"))) return;
    try {
      if (
        (await commit(
          manage(book, "reminders", r.sourceId, { ...(remove ? {} : { done: true }), modifiedAt: new Date().toISOString() }, remove),
          remove ? "یادآوری حذف شد" : "وضعیت به‌روز شد",
        )) &&
        remove &&
        editing === r.sourceId
      )
        reset();
    } catch (e: any) {
      onError(e.message);
    }
  };
  return (
    <>
      {confirmation}
      {!editorOnly && (
        <section className="panel reminder-list">
          <div className="panel-title">
            <h2>فهرست یادآوری‌ها</h2>
            <button
              className="primary"
              onClick={() => {
                setEditing("");
                setF(blank());
                onError("");
                setOpen(true);
              }}
            >
              <Plus size={17} /> یادآوری جدید
            </button>
          </div>
          <div className="reminder-summary">
            {(["due", "waiting", "done"] as const).map((s) => (
              <button type="button" key={s} aria-pressed={filter === s} onClick={() => setFilter((v) => (v === s ? "all" : s))}>
                <b className={s === "due" ? "negative" : s === "done" ? "positive" : ""}>
                  {rows.filter((r) => r.status === s).length.toLocaleString("fa-IR")}
                </b>
                <span>{labels[s]}</span>
              </button>
            ))}
          </div>
          {(["due", "waiting", "done"] as const)
            .filter((s) => (filter === "all" ? s !== "done" : filter === s))
            .map((s) => {
              const list = rows.filter((r) => r.status === s);
              return (
                list.length > 0 && (
                  <div key={s} data-reminder-group={s}>
                    <h3 className={s === "due" ? "negative" : s === "done" ? "positive" : "subtle"}>{labels[s]}</h3>
<div role="table" className="mb-list mb-reminders">
<ListHead labels={['یادآوری','سررسید / ساعت','وضعیت','مبلغ ('+unitLabel(unit)+')','عملیات']}/>
{list.map(r=><ReviewRow key={r.id} source={r.source} id={'reminder-row-'+r.id} title={r.title}
 when={<bdi dir="ltr">{solarText(r.date)}{r.time?' – '+r.time:''}</bdi>}
 subtitle={<>{kinds[r.source as keyof typeof kinds]}{r.direction==='pay'?' · پرداخت':r.direction==='receive'?' · دریافت':''}{r.contact&&' · '+(book.contacts.find((c:any)=>c.id===r.contact)?.name||'')}</>}
 status={<Badge tone={r.settlement==='returned'||s==='due'?'bad':s==='done'?'ok':'warn'}>{r.settlement==='returned'?'برگشتی':r.settlement==='cancelled'?'لغوشده':labels[s]}</Badge>}
 amount={r.amount>0?formatAmount(r.amount,unit)+' '+unitLabel(unit):'—'}
 actions={s==='done'?<button type="button" className="ghost" data-tone="danger" title="حذف از یادآوری‌ها" disabled={busy} onClick={()=>void dismiss(r)}>حذف</button>:<>
                            {r.source === "check" ? (
                              <>
                                <button
                                  className="ghost"
                                  data-tone={r.direction === "receive" ? "receive" : "pay"}
                                  disabled={busy}
                                  onClick={() => onOpen(r, "settled")}
                                >
                                  {r.direction === "receive" ? "وصول چک" : "پرداخت چک"}
                                </button>
                                <button className="ghost" data-tone="pay" disabled={busy} onClick={() => onOpen(r, "returned")}>
                                  برگشت چک
                                </button>
                                <button className="ghost" data-tone="edit" disabled={busy} onClick={() => onOpen(r, "edit")}>
                                  ویرایش
                                </button>
                              </>
                            ) : r.target ? (
                              <button className="ghost" data-tone="utility" disabled={busy} onClick={() => onOpen(r)}>
                                مدیریت قسط
                                <ChevronLeft size={15} />
                              </button>
                            ) : (
                              <>
                                <button className="ghost small" data-tone="receive" disabled={busy} onClick={() => void update(r)}>
                                  انجام شد
                                </button>
                                <button className="ghost small" data-tone="edit" disabled={busy} onClick={() => edit(r)}>
                                  ویرایش
                                </button>
                                <button className="ghost negative" data-tone="danger" disabled={busy} onClick={() => void update(r, true)}>
                                  حذف
                                </button>
                              </>
                            )}
</>}/> )}</div>
                  </div>
                )
              );
            })}
          {!rows.some((r) => (filter === "all" ? r.status !== "done" : r.status === filter)) && (
            <div className="quiet-empty">
              <CalendarClock size={25} />
              <div>
                <b>موردی در این وضعیت نیست</b>
              </div>
            </div>
          )}
        </section>
      )}
      {open && (
        <RecordEditor
          className="reminder-form"
          description="ثبت یادآوری سند حسابداری ایجاد نمی‌کند. دریافت یا پرداخت را جداگانه ثبت کنید."
          title={editing ? "ویرایش یادآوری" : "یادآوری جدید"}
          busy={busy}
          error={error}
          onClose={() => {
            reset();
            onError("");
          }}
        >
          <form id="reminder-form" className="inline-form" onSubmit={save}>
            <label className="form-wide">
              عنوان
              <input required maxLength={200} value={f.title} onChange={(e) => change("title", e.target.value)} />
            </label>
            <label className="form-wide">
              جهت
              <AnchoredSelect aria-label="جهت" value={f.direction} onChange={(e) => change("direction", e.target.value)}>
                <option value="none">صرفاً یادآوری</option>
                <option value="pay">پرداخت</option>
                <option value="receive">دریافت</option>
              </AnchoredSelect>
            </label>
            {f.direction !== "none" && (
              <>
                <label>
                  مبلغ ({unitLabel(unit)})
                  <input inputMode="numeric" placeholder="اختیاری" value={f.amount} onChange={(e) => change("amount", e.target.value)} />
                </label>
                <label>
                  شخص
                  <AnchoredSelect value={f.contact} onChange={(e) => change("contact", e.target.value)}>
                    <option value="">اختیاری</option>
                    {book.contacts
                      .filter((c: any) => active(c) || c.id === f.contact)
                      .map((c: any) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </AnchoredSelect>
                </label>
              </>
            )}
            <SolarDateTime
              label="زمان سررسید"
              date={f.date}
              time={f.time}
              onDate={(v) => change("date", v)}
              onTime={(v) => change("time", v)}
            />
            {!editing && (
              <>
                <div className="form-wide reminder-repeat">
                  <span>تکرار یادآوری</span>
                  <button
                    type="button"
                    role="switch"
                    aria-label="تکرار یادآوری"
                    aria-checked={f.repeat}
                    className="dashboard-section-switch"
                    onClick={() => change("repeat", !f.repeat)}
                  >
                    <span aria-hidden="true" />
                  </button>
                </div>
                {f.repeat && (
                  <>
                    <label>
                      فاصله تکرار
                      <AnchoredSelect value={f.frequency} onChange={(e) => change("frequency", e.target.value)}>
                        {[
                          ["day", "روزانه"],
                          ["week", "هفتگی"],
                          ["month", "ماهانه"],
                          ["year", "سالانه"],
                        ].map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </AnchoredSelect>
                    </label>
                    <label>
                      هر چند دوره
                      <input required inputMode="numeric" value={f.interval} onChange={(e) => change("interval", e.target.value)} />
                    </label>
                    <label>
                      تعداد دفعات
                      <input required inputMode="numeric" value={f.count} onChange={(e) => change("count", e.target.value)} />
                    </label>
                    {f.direction !== "none" && (
                      <label>
                        نوع مبلغ
                        <AnchoredSelect value={f.mode} onChange={(e) => change("mode", e.target.value)}>
                          <option value="each">مبلغ هر سررسید</option>
                          <option value="total">تقسیم مبلغ کل</option>
                        </AnchoredSelect>
                      </label>
                    )}
                  </>
                )}
              </>
            )}
            <EditActions editing={!!editing} busy={busy} label="ثبت یادآوری" onCancel={reset} />
          </form>
        </RecordEditor>
      )}
    </>
  );
}
