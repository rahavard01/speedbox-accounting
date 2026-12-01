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
