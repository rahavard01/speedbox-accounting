import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBankSms,normalizeSender,shortcutCandidate,cleanCandidate,smsFingerprint} from '../src/bank-sms.mjs';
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
 assert.equal(parseBankSms('برداشت 1234'),null);assert.deepEqual(parseBankSms('برداشت: 123000\nمانده: 990000','IRR'),{kind:'expense',amount:12300});assert.deepEqual(parseBankSms('+ 25,000','IRT'),{kind:'income',amount:25000});assert.equal(parseBankSms('شماره حساب 123000','IRR'),null);
 assert.equal(parseBankSms('پیام شخصی ۱۲۳۴۵'),null);
});
test('sender normalization and strict local shortcut schema',async()=>{
 assert.equal(normalizeSender('+۹۸ (۹۱۲) ۱۲۳-۴۵۶۷'),'09121234567');
 assert.equal(normalizeSender('B.Pasargad'),'b.pasargad');
 const eventId=await smsFingerprint('synthetic test'),token='test-token',now=Date.now();
 const msg={v:1,token,kind:'income',amount:10000,unit:'IRR',receivedAt:now,eventId};
 assert.deepEqual(shortcutCandidate(msg,token),{id:eventId,kind:'income',amount:1000,receivedAt:now,account:'',source:'ios'});
 assert.throws(()=>shortcutCandidate({...msg,text:'raw SMS'},token));
 assert.throws(()=>shortcutCandidate(msg,'wrong'));assert.throws(()=>shortcutCandidate({...msg,unit:'unknown'},token));
 assert.equal(cleanCandidate({...shortcutCandidate(msg,token),raw:'secret'}).raw,undefined);
});
