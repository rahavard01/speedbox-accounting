import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBankSms,normalizeSender,shortcutFileCandidate,cleanCandidate,smsFingerprint} from '../src/bank-sms.mjs';
test('conservative bank SMS parser converts rial and toman, accepts Persian digits and rejects balance',()=>{
 assert.deepEqual(parseBankSms('بانک سامان\nواریز مبلغ 3,105,010 ریال\nمانده: 10,000,000 ریال'),{kind:'income',amount:310501});
 assert.deepEqual(parseBankSms('برداشت: ۱۲۳٬۰۰۰ ریال\nمانده: ۴۵۰٬۰۰۰ ریال'),{kind:'expense',amount:12300});
 assert.deepEqual(parseBankSms('خرید مبلغ ۲۵,۰۰۰ تومان'),{kind:'expense',amount:25000});
 assert.deepEqual(parseBankSms('+ 100,000 IRR'),{kind:'income',amount:10000});
 assert.equal(parseBankSms('رمز پویا ۱۲۳۴۵۶ مبلغ خرید ۱۰۰۰ تومان'),null);
 assert.equal(parseBankSms('کد تأیید ورود 4567 واریز 1000 ریال'),null);
 assert.equal(parseBankSms('قرعه کشی واریز ۱۰۰۰ تومان'),null);
 assert.equal(parseBankSms('مانده 5000 تومان'),null);
 assert.equal(parseBankSms('واریز 1000 ریال\nواریز 2000 ریال'),null);
 assert.equal(parseBankSms('واریز 1001 ریال'),null);
 assert.equal(parseBankSms('واریز 1,25 تومان'),null);
 assert.equal(parseBankSms('برداشت 1234'),null);assert.deepEqual(parseBankSms('برداشت 1230'),{kind:'expense',amount:123});assert.deepEqual(parseBankSms('برداشت: 123000\nمانده: 990000','IRR'),{kind:'expense',amount:12300});assert.deepEqual(parseBankSms('+ 25,000','IRT'),{kind:'income',amount:25000});assert.equal(parseBankSms('شماره حساب 123000','IRR'),null);
 assert.equal(parseBankSms('پیام شخصی ۱۲۳۴۵'),null);
});
test('sender normalization and code-free strict local shortcut import',async()=>{
 assert.equal(normalizeSender('+۹۸ (۹۱۲) ۱۲۳-۴۵۶۷'),'09121234567');
 assert.equal(normalizeSender('B.Pasargad'),'b.pasargad');
 const date='2026-01-01T10:00:00+03:30',file='MONEYBOX-SMS-V1\n'+date+'\nواریز: 10000 ریال';
 const candidate=await shortcutFileCandidate(file);
 assert.equal(candidate.amount,1000);assert.equal(candidate.kind,'income');assert.equal(candidate.account,'');
 assert.equal((await shortcutFileCandidate(file)).id,candidate.id);
 await assert.rejects(()=>shortcutFileCandidate(file+'\nمانده 1000'));
 await assert.rejects(()=>shortcutFileCandidate('MONEYBOX-SMS-V1\n'+date+'\nرمز پویا 1000'));
 assert.equal(cleanCandidate({...candidate,raw:'secret'}).raw,undefined);
});

test('unitless bank lines can coexist with a labelled balance but not another transaction',()=>{assert.deepEqual(parseBankSms('برداشت: -۱۰۰٬۰۰۰\nمانده: 500000 ریال'),{kind:'expense',amount:10000});assert.equal(parseBankSms('برداشت +100000'),null);assert.equal(parseBankSms('واریز 100000 ریال\nبرداشت 200000'),null);assert.deepEqual(parseBankSms('واریز مبلغ 100 تومان'),{kind:'income',amount:100})});

test('real iPhone shortcut test fixture uses millisecond timestamp and excludes balance',async(t)=>{t.mock.method(Date,'now',()=>Date.parse('2026-12-02T01:03:00+03:30'));const x=await shortcutFileCandidate('MONEYBOX-SMS-V1\n2026-12-02T01:02:06.322+03:30\nواریز: 1,500,000 ریال');assert.equal(x.amount,150000);assert.equal(x.kind,'income');assert.equal(x.receivedAt,Date.parse('2026-12-02T01:02:06.322+03:30'));});

test('clipboard batch accepts installed header and V3, preserves date and deduplicates identity independent of supplied hash',async()=>{
 const {shortcutBatchCandidates}=await import('../src/bank-sms.mjs');
 const date='2026-01-01T10:00:00+03:30',hash='a'.repeat(64),line=(body,d=date,h=hash)=>d+'|'+Buffer.from(body).toString('base64')+'|'+h;
 const body='بلو\nبرداشت پول\nروح عزیز، 1,800,000ریال از حساب شما پرید.\nموجودی: 900,000,000 ریال';
 const x=await shortcutBatchCandidates('MONEYBOX-SMS\n'+[line(body),line(body,date,'b'.repeat(64)),line(body,'2026-01-01T10:01:00+03:30'),line('قبض تلفن قابل پرداخت 100000 ریال')].join('\n'));
 assert.equal(x.candidates.length,3);assert.equal(x.ignored,1);assert.equal(x.candidates[0].kind,'expense');assert.equal(x.candidates[0].amount,180000);assert.equal(x.candidates[0].id,x.candidates[1].id);assert.notEqual(x.candidates[0].id,x.candidates[2].id);assert.equal(x.candidates[0].raw,undefined);
 assert.equal((await shortcutBatchCandidates('MONEYBOX-SMS-V3')).candidates.length,0);
 await assert.rejects(()=>shortcutBatchCandidates('PRIVATE'));
});
test('bank formats and rejection of nontransactions',()=>{
 for(const [body,kind,amount] of [
 ['بانک سامان\nواريز مبلغ:  2,909,540ريال\nبه حساب نمونه\nمانده 100,000,000','income',290954],
 ['بانک سامان\nسود به مبلغ:  4,855,520ریال\nبه حساب نمونه\nمانده 100,000,000','income',485552],
 ['شعبه کارت\r\nواریز به: 000000000000\r\nمبلغ: 50,000,000 ریال\r\nموجودی: 100,000,000 ریال','income',5000000],
 ['کارت4,500,000+','income',450000],['کارت4,500,000-','expense',450000],
 ['بلو\nواریز پول\n10,000,000ریال به حساب شما نشست.\nموجودی: 100,000,000 ریال','income',1000000],
 ['بلو\nآنلاین شدی\nروح عزیز، 467,170 ریال بابت خرید بسته اینترنت از حساب شما پرید.\nموجودی: 900,000,000 ریال','expense',46717],
 ])assert.deepEqual(parseBankSms(body),{kind,amount},body);
 for(const body of ['قبض قابل پرداخت 100000 ریال','خرید ناموفق 100000 ریال','مانده 100000 ریال','پرداخت 100000 ریال https://example.com','رمز پویا 777777 مبلغ خرید 1000 تومان'])assert.equal(parseBankSms(body),null,body);
});

test('direction is not guessed for transfer receipts; explicit direction and exact currency are required',()=>{
 assert.equal(parseBankSms('انتقال وجه موفق\nدریافت کننده: شخص نمونه\nمبلغ: 100000 ریال\nکارت مقصد: 000000'),null);
 assert.deepEqual(parseBankSms('بلو\nدوست عزیز، 100,000 ریال از حساب شما پرید.\nموجودی: 1000000 ریال'),{kind:'expense',amount:10000});
 assert.deepEqual(parseBankSms('بلو\nدوست عزیز، 100,000 ریال به حساب شما نشست.\nموجودی: 1000000 ریال'),{kind:'income',amount:10000});
 assert.equal(parseBankSms('کارت100,000+\nکارت100,000+'),null);
});
