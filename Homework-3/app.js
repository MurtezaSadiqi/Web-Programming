'use strict';
const API = 'http://localhost:4010';
const $ = id => document.getElementById(id);
let token = sessionStorage.getItem('monitor:'+API);
let signup = false, editing = null, busy = false;

function notice(text, error=false) {
  $('message').textContent = text;
  $('message').className = error ? 'error' : '';
}
function mode(register) {
  signup = register;
  $('title').textContent = register ? 'ساخت حساب' : 'ورود به حساب';
  $('submit').textContent = register ? 'ثبت‌نام' : 'ورود';
  $('switch').textContent = register ? 'بازگشت به ورود' : 'ساخت حساب جدید';
  $('pass').autocomplete = register ? 'new-password' : 'current-password';
  $('pass').value = '';
  notice('');
}
function session(value) {
  token = value;
  if (value) sessionStorage.setItem('monitor:'+API,value);
  else sessionStorage.removeItem('monitor:'+API);
  $('auth').hidden = !!value;
  $('board').hidden = $('exit').hidden = !value;
  $('editor').hidden = true;
  for (const id of ['receipt','list','choice','stats','alerts']) $(id).replaceChildren();
  mode(false);
}
async function request(path, method='GET', data) {
  const headers = {};
  if (data) headers['Content-Type']='application/json';
  if (token) headers.Authorization = 'Bearer '+token;
  let response;
  try {
    response = await fetch(API+path,{method,headers,body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
  } catch {
    throw Error('ارتباط برقرار نشد. سرور، آدرس و اتصال شبکه را بررسی کنید.');
  }
  if (response.status===401 && token) {
    session(null);
    throw Error('نشست پایان یافت. دوباره وارد شوید.');
  }
  if (!response.ok) {
    const errors = {
      400:'اطلاعات درخواست معتبر نیست.',401:'نام کاربری یا گذرواژه اشتباه است.',
      404:'آدرس پیدا نشد. فهرست را دوباره دریافت کنید.',
      409:path==='/users' ? 'نام کاربری تکراری است.' : 'سقف ۲۰ آدرس پر شده است.',
      415:'قالب اطلاعات پذیرفته نشد.',500:'خطای داخلی سرور'
    };
    throw Error(errors[response.status] || 'خطای سرور '+response.status);
  }
  try { return await response.json(); }
  catch { throw Error('قالب پاسخ سرور معتبر نیست.'); }
}
// Prevent overlapping actions while a request is pending.
async function run(action) {
  if (busy) return;
  busy = true;
  $('auth').inert = $('board').inert = $('exit').disabled = true;
  notice('در حال دریافت پاسخ…');
  try { notice(await action() || ''); }
  catch (error) { notice(error.message,true); }
  finally {
    busy = false;
    $('auth').inert = $('board').inert = $('exit').disabled = false;
  }
}
function submit(id,action) {
  $(id).onsubmit = event => {event.preventDefault();run(action);};
}
$('switch').onclick = () => mode(!signup);
$('exit').onclick = () => session(null);
submit('login',async () => {
  const username = $('user').value, password = $('pass').value;
  const length = Array.from(password).length;
  if (length<8 || length>64) throw Error('گذرواژه باید بین ۸ و ۶۴ نویسه باشد.');
  const result = await request(signup?'/users':'/login','POST',{username,password});
  if (signup) {
    mode(false);
    return 'حساب '+result.username+' با شناسه '+result.id+' ساخته شد. وارد شوید.';
  }
  if (!result.access_token) throw Error('توکن دریافت نشد.');
  session(result.access_token);
  await refresh();
});

function element(tag,text,style='') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = style;
  return node;
}
function timestamp(value) {
  return new Date(value).toISOString().slice(0,19).replace('T',' ')+' UTC';
}
function card(item) {
  const box = element('article','');
  const top = element('div','','row');
  const states = {up:'در دسترس',down:'قطع',pending:'در انتظار'};
  const edit = element('button','ویرایش','light');
  edit.onclick = () => openEditor(item);
  top.append(element('bdi',item.url),element('span',states[item.status]+' · '+item.status,item.status),edit);
  const info = element('div','','details');
  const last = item.last_checked_at ? timestamp(item.last_checked_at) : 'هنوز بررسی نشده';
  const metrics = [
    ['بازه پایش',item.interval_seconds+' ثانیه'],
    ['آستانه خطا',item.failure_threshold],
    ['خطاهای متوالی',item.consecutive_failures],
    ['آخرین بررسی',last],
    ['کد HTTP',item.last_status_code ?? '—']
  ];
  for (const [label,value] of metrics) {
    const cell = element('div','');
    cell.append(element('small',label),element('bdi',value));
    info.append(cell);
  }
  box.append(top,info);
  return box;
}
function resetReport() {
  $('stats').textContent = $('alerts').textContent = 'برای مشاهده، گزارش را دریافت کنید.';
}
async function refresh() {
  const items = await request('/urls');
  $('receipt').replaceChildren();
  $('editor').hidden = true;
  $('list').replaceChildren(...items.map(card));
  $('choice').replaceChildren(...items.map(item => new Option(item.url,item.id)));
  $('query').disabled = !items.length;
  $('add').disabled = items.length>=20;
  if (!items.length) $('list').textContent = 'هنوز آدرسی ثبت نشده است.';
  resetReport();
  if (items.length>=20) return 'سقف ۲۰ آدرس پر شده است.';
}
$('reload').onclick = () => run(refresh);
function openEditor(item) {
  editing = item?.id ?? null;
  $('heading').textContent = item ? 'ویرایش تنظیمات' : 'افزودن آدرس';
  $('address').disabled = !!item;
  $('address').value = item?.url ?? '';
  $('interval').value = item?.interval_seconds ?? 30;
  $('threshold').value = item?.failure_threshold ?? 3;
  $('editor').hidden = false;
  $(item?'interval':'address').focus();
  notice('');
}
$('add').onclick = () => openEditor(null);
$('cancel').onclick = () => $('editor').hidden = true;
submit('settings',async () => {
  const data = {interval_seconds:$('interval').valueAsNumber,failure_threshold:$('threshold').valueAsNumber};
  if (!editing) {
    data.url = $('address').value;
    if (!URL.canParse(data.url) || !new URL(data.url).hostname) throw Error('آدرس معتبر وارد کنید.');
  }
  const result = editing ? await request('/urls/'+editing,'PATCH',data) : await request('/urls','POST',data);
  $('editor').hidden = true;
  $('receipt').replaceChildren(element('h2','پاسخ سرور · شناسه '+result.id),card(result));
  return 'ذخیره شد. برای به‌روزرسانی فهرست، دریافت دوباره را بزنید.';
});

$('day').value = new Date().toISOString().slice(0,10);
$('choice').onchange = $('day').onchange = resetReport;
submit('report',async () => {
  const path = '/urls/'+$('choice').value;
  const date = $('day').value;
  resetReport();
  const errors = [];
  try {
    const s = await request(path+'/statistics?date='+date);
    $('stats').textContent = s.date+' UTC · کل بررسی‌ها '+s.total_checks;
    if (s.total_checks) {
      const bar = element('div','','bar');
      const success = element('i','');
      success.style.width = 100*s.successful_checks/s.total_checks+'%';
      bar.append(success);
      $('stats').append(bar,element('span','موفق '+s.successful_checks,'up'),' ',element('span','ناموفق '+s.failed_checks,'down'));
    } else $('stats').append(element('p','در این روز بررسی انجام نشده است. موفق ۰، ناموفق ۰'));
  } catch (e) {
    if (!token) throw e;
    $('stats').textContent = e.message;
    errors.push(e.message);
  }
  try {
    const rows = await request(path+'/alerts');
    $('alerts').textContent = rows.length ? '' : 'هشداری ثبت نشده است.';
    for (const a of rows) $('alerts').append(element('p',timestamp(a.created_at)+' · تعداد خطا '+a.failure_count+' · آستانه '+a.failure_threshold));
  } catch (e) {
    if (!token) throw e;
    $('alerts').textContent = e.message;
    errors.push(e.message);
  }
  if (errors.length) throw Error(errors[0]);
});
session(token);
if (token) run(refresh);
