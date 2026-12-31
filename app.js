import {signedIn,account,signIn,signOut,read,NeedLogin} from './api.js';
import {VERSION} from './config.js';
import {BOOK_COLS,bookRoom,bookCol,bookingShootType,bookingOptionText,reservationRequestSummary,staffMemoSummary,directBooking,canceledBooking,completedBooking,paymentGuidance,phoneKey,timeSortValue,shiftIsoDate,maskVisitName,maskedName,visitName,visitLast,visitKey} from './rules.js';

const root=document.querySelector('#app'),$=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),today=()=>iso(new Date());
const STAFF='@staff.invalid',PHILO='스튜디오 필로블루',shop=s=>s===PHILO?'필로블루':'연동';
const DAYS='일월화수목금토',dateText=d=>{const x=new Date(d+'T12:00');return (x.getMonth()+1)+'월 '+x.getDate()+'일 '+DAYS[x.getDay()]+'요일';};
const won=n=>n%10000?n.toLocaleString('ko-KR')+'원':n/10000+'만원';
const ICON={back:'M14.5 5.5 8 12l6.5 6.5',next:'M9.5 5.5 16 12l-6.5 6.5',x:'M6 6l12 12M18 6 6 18',day:'M3.5 9.5h17M8 3v4M16 3v4M5.5 5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',find:'M16 16l4.5 4.5M17.5 11a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0z',me:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-4 3.3-6.5 7.5-6.5s7.5 2.5 7.5 6.5',sale:'M4 20.5h16M6.5 17v-5M12 17V5.5M17.5 17V9',call:'M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z'};
const ico=n=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+ICON[n]+'"/></svg>';

let tab='day',date=today(),mode='board',customers=[],rows=[],loaded='',failed='',stamp='',picked=null,busy=0,found=null,query='',finding=0,askTimer=0,memos={},span=null,sales=null,saleDay='',saleRun=0;
try{mode=localStorage.getItem('studio.view.mode')==='list'?'list':'board';}catch{}

// ---- 기록 읽기
const FIELDS='source,external_booking_id,customer_name,phone,shoot_date,shoot_time,product_name,people_count,booking_status,payment_status,payment_method,payment_amount,request_text,option_text,reservation_answers,staff_memo,completed_visit_count,updated_at';
const CUSTOMER='id,customer_name,phone,email,address,delivery_method,photographer,shoot_date,shoot_time,shoot_type,products,people_count,customer_type,notes,original_sent_date,selection_date,retouch_sent_date,production_completed_date,naver_registered,naver_booking_number,naver_booking_status,naver_payment_status,naver_payment_amount,naver_request_text,naver_completed_visit_count';
async function pages(table,query){const out=[];for(let from=0;;from+=500){const part=await read(table,[...query,['limit','500'],['offset',String(from)]]);out.push(...part);if(part.length<500)return out;}}
const fullPhone=v=>!/[＊*xX]/.test(v||'')&&phoneKey(v).length>=9;
function customerOf(x){
 const no=String(x.booking_number||''),hit=customers.filter(c=>no&&String(c.naver_booking_number||'')===no);
 if(hit.length)return hit.length===1?hit[0]:null;
 if(x.studio_name===PHILO)return null;
 const slot=customers.filter(c=>!c.naver_booking_number&&String(c.shoot_date).slice(0,10)===x.shoot_date&&String(c.shoot_time||'').slice(0,5)===x.shoot_time);
 const same=slot.filter(c=>phoneKey(c.phone).length>=9&&phoneKey(c.phone)===phoneKey(x.phone));if(same.length)return same.length===1?same[0]:null;
 const named=slot.filter(c=>c.customer_name&&c.customer_name.trim()===String(x.customer_name||'').trim()&&(!c.phone||!x.phone||/[＊*]/.test(x.phone)));return named.length===1?named[0]:null;
}
function fromBooking(b){
 const x={...b,key:b.source+':'+b.external_booking_id,studio_name:b.source,booking_number:b.external_booking_id,shoot_date:String(b.shoot_date).slice(0,10),shoot_time:String(b.shoot_time||'').slice(0,5)};
 const c=customerOf(x);x.customer=c;
 if(c){if(/^\s*워크인/.test(x.customer_name||'')&&c.customer_name)x.customer_name=c.customer_name;if(!fullPhone(x.phone)&&fullPhone(c.phone))x.phone=c.phone;x.intake_kind=c.shoot_type||'';x.email=c.email||'';if(completedBooking(c)&&!canceledBooking(x))x.booking_status='이용완료';x.completed_visit_count??=c.naver_completed_visit_count;}
 if(directBooking(x))x.payment_amount=0;
 return x;
}
// 통합관리가 올려 둔 것: 오늘 이후 예약(day), 손님 메모(memo), 어디까지 읽었는지(span)
const FEED=[['select','kind,key,value'],['order','kind,key']];
const parse=v=>{try{return JSON.parse(v);}catch{return null;}};
function takeFeed(list){memos=Object.fromEntries(list.filter(r=>r.kind==='memo').map(r=>[r.key,r.value]));span=parse(list.find(r=>r.kind==='span')?.value);return list.filter(r=>r.kind==='day').map(r=>({day:r.key,rows:[],hide:[],...parse(r.value)}));}
const memoOf=x=>memos[x.booking_number]||(x.customer?memos['c:'+x.customer.id]:'')||'';
const fromFeed=(v,day)=>fromBooking({source:v.shop,external_booking_id:v.id,customer_name:v.name,phone:v.phone,shoot_date:day,shoot_time:v.time,product_name:v.item,option_text:v.option,people_count:v.people,booking_status:v.done?'이용완료':v.wait?'예약 신청':'예약 확정',payment_status:'',payment_amount:null,request_text:'',reservation_answers:[],staff_memo:'',completed_visit_count:null,feed:true,feed_kind:v.kind,seat:!!v.seat});
// 당일 기록에 통합관리가 아는 것을 더한다: 방금 직접 등록한 예약, 고친 이름과 시간, 옮긴 예약 빼기
// 내일부터는 통합관리가 방금 읽은 것이 맞다. 당일 기록에는 며칠 전 상태가 남아 있어 취소·확정·바뀐 시간을 맞춘다.
function settle(list,feed,day){
 if(!(day>today()&&span&&day<=span.to))return list;
 const now=new Map((feed?.rows||[]).map(r=>[String(r.id),r])),hide=(feed?.hide||[]).map(String);
 return list.map(b=>{
  const id=String(b.external_booking_id),v=now.get(id);
  if(!(new Date(b.updated_at)<new Date(span.at))||hide.includes(id))return b;
  if(!v)return canceledBooking(b)?b:{...b,booking_status:'취소'};
  return {...b,shoot_time:v.time||b.shoot_time,booking_status:v.done?'이용완료':v.wait?'예약 신청':'예약 확정'};
 });
}
function joinFeed(list,feed,day){
 list=settle(list,feed,day);
 if(!feed)return list.map(fromBooking);
 const now=new Map(feed.rows.map(r=>[String(r.id),r])),have=new Set(list.map(b=>String(b.external_booking_id)));
 return [...list.filter(b=>!feed.hide.includes(String(b.external_booking_id))).map(b=>{const v=now.get(String(b.external_booking_id));return fromBooking(v?.admin?{...b,customer_name:v.name||b.customer_name,phone:v.phone||b.phone,shoot_time:v.time||b.shoot_time,option_text:v.option||b.option_text}:b);}),...feed.rows.filter(r=>!have.has(String(r.id))).map(r=>fromFeed(r,day))];
}
const fromCustomer=c=>({key:'c:'+c.id,customer:c,studio_name:'연동사진관',source:'연동사진관',customer_name:c.customer_name,phone:c.phone||'',email:c.email||'',shoot_date:String(c.shoot_date||'').slice(0,10),shoot_time:String(c.shoot_time||'').slice(0,5),product_name:c.shoot_type||c.products||'촬영 접수',people_count:c.people_count||1,booking_number:c.naver_booking_number||'',booking_status:c.naver_booking_status||'접수',payment_status:c.naver_payment_status||'',payment_amount:c.naver_payment_amount,request_text:c.naver_request_text||'',staff_memo:c.notes||'',option_text:'',reservation_answers:[],completed_visit_count:c.naver_completed_visit_count,customer_type:c.customer_type||''});
async function loadCustomers(){customers=(await pages('studio_customers',[['select',CUSTOMER],['order','id']])).filter(c=>!String(c.customer_type||'').startsWith('삭제됨'));}
async function loadDay(quiet){
 const want=date,run=++busy;if(!quiet){failed='';draw();}
 try{
  const [,list,feed]=await Promise.all([loadCustomers(),pages('studio_daily_bookings',[['select',FIELDS],['shoot_date','eq.'+want],['order','source,external_booking_id']]),pages('studio_view_feed',[...FEED,['or','(kind.in.(memo,span),and(kind.eq.day,key.eq.'+want+'))']])]);
  if(run!==busy)return;
  if(!list.length&&!customers.length&&account().endsWith(STAFF)&&!(await read('studio_staff',[['select','name'],['limit','1']])).length){signOut();return drawLogin('이 아이디는 끊겼습니다. 사장님께 문의해 주세요.');}
  const net=joinFeed(list,takeFeed(feed).find(d=>d.day===want&&want>=today()),want),known=new Set(net.map(x=>x.customer?.id).filter(Boolean));
  rows=[...net,...customers.filter(c=>String(c.shoot_date||'').slice(0,10)===want&&!known.has(c.id)).map(fromCustomer)].sort((a,b)=>timeSortValue(a.shoot_time)-timeSortValue(b.shoot_time)||String(a.studio_name).localeCompare(b.studio_name,'ko'));
  stamp=want>today()?span?.at||'':list.map(x=>x.updated_at).sort().at(-1)||'';loaded=want;failed='';
  if(picked){const now=rows.find(x=>x.key===picked.key);if(now)picked={...now,visits:picked.visits};}
 }catch(e){if(run!==busy)return;if(e instanceof NeedLogin)return drawLogin('로그인이 끝나서 다시 로그인해 주세요.');failed=navigator.onLine?'기록을 읽지 못했습니다.':'인터넷이 연결되어 있지 않습니다.';}
 draw();
}

// ---- 칸에 적을 말
const colOf=x=>{const v=x.studio_name===PHILO?[x.product_name,x.option_text].join(' '):bookingShootType(x);const c=/패키지/.test(v)&&bookCol(v)<0?0:bookCol(v);return c<0&&x.feed_kind?bookCol(x.feed_kind):c;};
const kindOf=x=>{const c=colOf(x);if(bookRoom(c))return BOOK_COLS[c][0];const k=bookingShootType(x);return k==='증명여권'?'증명·여권':k;};
const countOf=x=>{const n=paymentGuidance(x).count||Number(x.people_count)||1;return bookRoom(colOf(x))?Math.max(2,n):n;};
const saysOff=x=>x.seat?'워크인 자리':'';
const waiting=x=>/신청/.test(x.booking_status||'');
const status=x=>canceledBooking(x)?(/노쇼/.test(x.booking_status||'')?'노쇼':'취소'):completedBooking(x)?'이용완료':waiting(x)?'확정 전':saysOff(x);
const live=()=>rows.filter(x=>!canceledBooking(x));
const due=x=>{const g=paymentGuidance(x);return !x.feed&&!completedBooking(x)&&g.kind==='onsite'?(g.due>0?won(g.due):'현장 결제'):'';};
const revisits=x=>Math.max(0,(Number(x.completed_visit_count)||0)-(completedBooking(x)?1:0));

// ---- 화면
function frame(){
 if($('.shell'))return;
 root.innerHTML='<div class="shell"><nav class="tabs" aria-label="메뉴"><strong>연동 조회</strong><button data-tab="day">'+ico('day')+'<span>시간표</span></button><button data-tab="find">'+ico('find')+'<span>손님 찾기</span></button>'+(owner()?'<button data-tab="sale">'+ico('sale')+'<span>매출</span></button>':'')+'<button data-tab="me">'+ico('me')+'<span>설정</span></button></nav><main id="main"></main><aside id="side" aria-label="손님 정보" hidden></aside><div id="shade" hidden></div></div>';
}
function put(el,html){if(el.last===html)return;el.last=html;el.innerHTML=html;}
function draw(){
 if(!signedIn())return drawLogin();
 frame();document.querySelectorAll('[data-tab]').forEach(b=>b.dataset.tab===tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 const main=$('#main');if(main.dataset.tab!==tab){main.dataset.tab=tab;main.last=null;main.innerHTML='';scrollTo(0,0);}
 if(tab==='day')drawDay(main);else if(tab==='find')drawFind(main);else if(tab==='sale'&&owner())drawSale(main);else drawMe(main);
 drawSide();
}
function fresh(){
 if(date<today()||loaded!==date||!stamp)return '';
 const min=Math.floor((Date.now()-new Date(stamp))/60000),h=new Date().getHours();
 if(min<20)return '<p class="fresh">'+(min<1?'방금':min+'분 전')+' 사진관 PC 기록</p>';
 const at=new Date(stamp);return '<p class="fresh'+(h>=10&&h<21?' old':'')+'">'+(iso(at)===today()?'':(at.getMonth()+1)+'/'+at.getDate()+' ')+pad(at.getHours())+':'+pad(at.getMinutes())+' 기록'+(h>=10&&h<21?' · 사진관 PC가 꺼져 있을 수 있습니다':'')+'</p>';
}
function slot(x){
 const done=completedBooking(x),want=reservationRequestSummary(x),note1=memoOf(x),memo=note1?'':staffMemoSummary(x),pay=due(x),note=done?'이용완료':waiting(x)?'확정 전':[colOf(x)===0||colOf(x)<0?kindOf(x):'',countOf(x)>1||colOf(x)>0?countOf(x)+'명':''].filter(Boolean).join(' · ');
 return '<button class="slot '+(x.studio_name===PHILO?'ph':'yd')+(done?' done':'')+(waiting(x)?' wait':'')+(picked?.key===x.key?' on':'')+'" data-row="'+esc(x.key)+'" aria-label="'+esc([x.shoot_time,x.customer_name,kindOf(x),countOf(x)+'명',done?'이용완료':'',want?'요청 있음':'',note1?'메모: '+note1:''].filter(Boolean).join(' '))+'"><b><span>'+esc(x.customer_name||'이름 없음')+'</span>'+(pay?'<i>'+esc(pay)+'</i>':'')+'</b><small><span>'+esc(note)+'</span>'+(note1?'<em class="note'+(want?' small':'')+'">'+esc(want?'메모':note1)+'</em>':'')+(want?'<em class="want">'+esc(want)+'</em>':memo?'<em>'+esc(memo)+'</em>':'')+'</small></button>';
}
function drawDay(main){
 if(!$('#dayHead'))main.innerHTML='<header id="dayHead"><div class="datebar"><button data-move="-1" aria-label="하루 전">'+ico('back')+'</button><label class="date"><b></b><small></small><input type="date" aria-label="날짜 고르기"></label><button data-move="1" aria-label="하루 뒤">'+ico('next')+'</button></div></header><section id="sum"></section><div id="bar"></div><section id="board"></section>';
 const [b,s]=[$('.date b'),$('.date small')];b.textContent=dateText(date);const gap=Math.round((new Date(date+'T12:00')-new Date(today()+'T12:00'))/864e5);s.textContent=gap===0?'오늘':gap===-1?'어제':gap===1?'내일':gap<0?-gap+'일 전':gap+'일 뒤';
 const input=$('.date input');if(document.activeElement!==input)input.value=date;
 const list=live(),done=list.filter(completedBooking),now=pad(new Date().getHours())+':'+pad(new Date().getMinutes()),rest=list.filter(x=>!completedBooking(x)),isToday=date===today();
 if(loaded!==date){put($('#sum'),'');put($('#bar'),'');return put($('#board'),failed?'<div class="empty"><b>'+esc(failed)+'</b><button class="plain" data-again>다시 읽기</button></div>':'<div class="empty">읽는 중입니다.</div>');}
 const next=isToday?rest.filter(x=>x.shoot_time>=now):[],first=next.filter(x=>x.shoot_time===next[0].shoot_time),wait=first.length?timeSortValue(first[0].shoot_time)-timeSortValue(now):0;
 put($('#sum'),!list.length?'':'<div class="next">'+(first.length?'<b>'+first[0].shoot_time+'</b><span><strong>'+first.map(x=>esc(x.customer_name)).join(', ')+'</strong><small>다음 손님 · '+(wait>=60?Math.floor(wait/60)+'시간'+(wait%60?' '+wait%60+'분':'')+' 뒤':wait>0?wait+'분 뒤':'지금')+'</small></span>':'<span><strong>'+(isToday?'남은 손님이 없습니다':'예약 '+list.length+'건')+'</strong></span>')+'</div><dl>'+(isToday||rest.length?'<div><dt>남은 예약</dt><dd>'+rest.length+'</dd></div>':'')+'<div><dt>완료</dt><dd>'+done.length+'</dd></div><div><dt>연동</dt><dd>'+list.filter(x=>x.studio_name!==PHILO).length+'</dd></div><div><dt>필로블루</dt><dd>'+list.filter(x=>x.studio_name===PHILO).length+'</dd></div></dl>');
 const cols=BOOK_COLS.map((c,i)=>i),count=c=>list.filter(x=>colOf(x)===c).length;if(count(-1))cols.push(-1);
 const label=c=>c<0?'그 밖에':BOOK_COLS[c][0],more=cols.filter(c=>(c<0||c>2)&&count(c));
 put($('#bar'),(failed?'<p class="fresh old">'+esc(failed)+' 조금 전 내용입니다.</p>':fresh())+(list.length?'<div class="seg" role="group" aria-label="보는 방법"><button data-mode="board" aria-pressed="'+(mode==='board')+'">시간표</button><button data-mode="list" aria-pressed="'+(mode==='list')+'">목록</button></div>':'')+(list.length&&mode==='board'&&more.length?'<div class="more">'+more.map(c=>'<button data-col="'+c+'">'+label(c)+' <b>'+count(c)+'</b></button>').join('')+'</div>':''));
 if(!list.length)return put($('#board'),'<div class="empty">'+(date>today()&&!(span&&date<=span.to)?'<b>아직 볼 수 없는 날입니다.</b><span>'+(span?esc(dateText(span.to))+'까지의 예약을 보여 드립니다.':'사진관 PC에서 통합관리를 켜면 내일부터의 예약도 나옵니다.')+'</span>':'<b>예약이 없습니다.</b>')+'</div>');
 if(mode==='list'){
  const off=rows.filter(canceledBooking);
  return put($('#board'),'<ul class="list">'+[...list,...off].map(line).join('')+'</ul>');
 }
 const times=new Set(list.map(x=>x.shoot_time||'미정')),hours=[...times].map(t=>parseInt(t,10)).filter(Number.isFinite);
 for(let h=Math.min(10,...hours);h<=Math.max(18,...hours);h++)for(const m of [':00',':30'])times.add(pad(h)+m);
 const lines=[...times].sort(),here=isToday?lines.filter(t=>t<=now).at(-1):'',old=$('.scroll'),left=old?.scrollLeft||0;
 put($('#board'),'<div class="scroll"><table><thead><tr><th scope="col"><span class="sr">시간</span></th>'+cols.map(c=>'<th scope="col" data-head="'+c+'" class="'+(c<3&&c>=0?'main':'rest'+(count(c)?'':' none'))+'">'+label(c)+(count(c)?' <small>'+count(c)+'</small>':'')+'</th>').join('')+'</tr></thead><tbody>'+lines.map(t=>'<tr class="'+(t===here?'now':'')+(/:30$/.test(t)?' half':'')+'"><th scope="row">'+t+'</th>'+cols.map(c=>'<td class="'+(c<3&&c>=0?'main':'rest'+(count(c)?'':' none'))+'">'+list.filter(x=>(x.shoot_time||'미정')===t&&colOf(x)===c).map(slot).join('')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');
 if($('.scroll')&&left)$('.scroll').scrollLeft=left;
}
function line(x){
 const s=status(x),want=reservationRequestSummary(x),own=memoOf(x),pay=due(x),day=tab==='find';
 return '<li><button class="line '+(x.studio_name===PHILO?'ph':'yd')+(s==='이용완료'&&!day?' done':'')+(canceledBooking(x)?' off':'')+(picked?.key===x.key?' on':'')+'" data-row="'+esc(x.key)+'"><time>'+(day?esc(x.shoot_date.slice(2).replace(/-/g,'.'))+'<small>'+esc(x.shoot_time)+'</small>':esc(x.shoot_time||'미정'))+'</time><span><b>'+esc(x.customer_name||'이름 없음')+'</b><small>'+esc([shop(x.studio_name),kindOf(x),countOf(x)+'명'].join(' · '))+'</small>'+(own?'<em class="note">'+esc(own)+'</em>':'')+(want?'<em>'+esc(want)+'</em>':'')+'</span><i>'+esc(canceledBooking(x)?s:day?s:pay||s)+'</i></button></li>';
}
// ---- 매출: 사장님 계정에만 나온다. 서버도 사장님 계정이 아니면 내주지 않는다.
const owner=()=>!account().endsWith(STAFF),coin=n=>(Number(n)||0).toLocaleString('ko-KR')+'원';
const saleSum=v=>v.yd.total+v.pb.total+(v.sg?v.sg.total??v.sg.naver??v.sg.till??0:0);
async function loadSales(){
 const run=++saleRun;
 try{const got=await read('studio_view_sales',[['select','day,value'],['day','lte.'+today()],['order','day.desc'],['limit','14']]);if(run!==saleRun)return;sales=got.map(r=>({day:String(r.day).slice(0,10),...parse(r.value)})).filter(r=>r.yd&&r.pb);failed='';}
 catch(e){if(run!==saleRun)return;if(e instanceof NeedLogin)return drawLogin('로그인이 끝나서 다시 로그인해 주세요.');failed=navigator.onLine?'매출을 읽지 못했습니다.':'인터넷이 연결되어 있지 않습니다.';}
 draw();
}
function saleFresh(v,day){
 if(day!==today()||!v?.at)return '';
 const hm=s=>{const d=new Date(s);return pad(d.getHours())+':'+pad(d.getMinutes());},h=new Date().getHours(),old=h>=10&&h<20&&[v.at.shop,v.at.sg].some(s=>s&&Date.now()-new Date(s)>40*60000);
 return '<p class="fresh'+(old?' old':'')+'">'+[v.at.shop?'예약금 '+hm(v.at.shop):'',v.at.sg?'서귀포 예약금 '+hm(v.at.sg):'',v.at.pos?'서귀포 포스 '+hm(v.at.pos):''].filter(Boolean).join(' · ')+' 기준'+(old?' · 사진관 PC가 꺼져 있을 수 있습니다':'')+'</p>';
}
function drawSale(main){
 const day=saleDay||today(),v=sales?.find(r=>r.day===day),gap=Math.round((new Date(today()+'T12:00')-new Date(day+'T12:00'))/864e5),first=shiftIsoDate(today(),-13);
 const head='<header class="datebar"><button data-sale="'+shiftIsoDate(day,-1)+'" aria-label="하루 전"'+(day<=first?' disabled':'')+'>'+ico('back')+'</button><div class="date"><b>'+dateText(day)+'</b><small>'+(gap===0?'오늘':gap===1?'어제':gap+'일 전')+'</small></div><button data-sale="'+shiftIsoDate(day,1)+'" aria-label="하루 뒤"'+(gap===0?' disabled':'')+'>'+ico('next')+'</button></header>';
 const past=(sales||[]).filter(r=>r.day!==day),list=past.length?'<section class="saledays"><h2>다른 날</h2><ul>'+past.map(r=>'<li><button data-sale="'+r.day+'"><span>'+dateText(r.day)+'</span><b>'+coin(saleSum(r))+'</b></button></li>').join('')+'</ul></section>':'';
 if(!sales)return put(main,head+'<div class="empty">'+(failed?'<b>'+esc(failed)+'</b><button class="plain" data-saleagain>다시 읽기</button>':'읽는 중입니다.')+'</div>');
 const warn=failed?'<p class="fresh old">'+esc(failed)+' 조금 전 금액입니다.</p>':'';
 if(!v)return put(main,head+warn+'<div class="empty"><b>아직 금액이 없습니다.</b><span>'+(gap?'이 날의 기록이 없습니다.':'사진관 PC에서 통합관리를 켜면 나옵니다.')+'</span></div>'+list);
 const row=(k,n,cls='')=>'<div class="'+cls+'"><dt>'+k+'</dt><dd>'+n+'</dd></div>',groups=g=>(g||[]).map(([a,n])=>row(coin(a)+' × '+n+'건',coin(a*n))).join(''),bad=s=>'<p class="bad">'+s+'</p>',soft=s=>'<p class="soft">'+s+'</p>';
 const shopCard=(name,x,cls)=>'<article class="'+cls+'"><header><h2>'+name+'</h2><b>'+coin(x.total)+'</b></header>'+(x.count?'<dl>'+groups(x.groups)+'</dl>':soft('네이버로 받은 예약금이 없습니다.'))+(x.fees?soft('취소·노쇼로 남은 '+coin(x.fee)+'이 들어 있습니다.'):'')+(x.check?bad('금액을 확인하지 못한 예약 '+x.check+'건은 뺐습니다.'):'')+'</article>';
 const s=v.sg,p=s?.parts,branch='<article class="sg"><header><h2>서귀포사진관</h2><b>'+(!s?'—':coin(s.total??s.naver??s.till))+'</b></header>'+(!s?bad('서귀포 매출을 아직 읽지 못했습니다.'):'<dl>'+row('네이버 예약금',s.naver==null?'—':coin(s.naver),'part')+groups(s.groups)+row('포스 매출',s.till==null?'—':coin(s.till),'part')+(p?[['카드',p.card],['현금',p.cash],['현금영수증',p.slip],['기타',p.other]].filter(r=>r[1]).map(r=>row(r[0],coin(r[1]))).join(''):'')+'</dl>'+(s.till==null?bad(s.state==='login'?'포스 로그인이 풀려서 예약금만 보입니다.':'포스 매출을 아직 못 읽어 예약금만 보입니다.'):s.naver==null?bad('예약금을 아직 못 읽어 포스 매출만 보입니다.'):'')+(s.gap?bad('포스에 찍은 예약금이 네이버보다 '+coin(Math.abs(s.gap))+' '+(s.gap>0?'많습니다.':'적습니다.')):'')+(s.fees?soft('취소·노쇼로 남은 '+coin(s.fee)+'이 들어 있습니다.'):'')+(s.check?bad('금액을 확인하지 못한 예약 '+s.check+'건은 뺐습니다.'):''))+'</article>';
 put(main,head+'<section class="salesum"><small>확인된 금액</small><strong>'+coin(saleSum(v))+'</strong><p>연동과 필로블루는 네이버 예약금만 들어 있습니다. 현장 결제는 토스에서 확인해 주세요.</p></section>'+warn+saleFresh(v,day)+'<section class="salecards">'+shopCard('연동사진관',v.yd,'yd')+shopCard('필로블루',v.pb,'ph')+branch+'</section>'+list);
}
// ---- 손님 찾기
function drawFind(main){
 if(!$('#q'))main.innerHTML='<header class="findhead"><h1>손님 찾기</h1><div class="search">'+ico('find')+'<input id="q" type="search" placeholder="이름 또는 전화번호 뒤 4자리" autocomplete="off" autocapitalize="off" enterkeyhint="search" aria-label="이름 또는 전화번호"></div></header><section id="hits" aria-live="polite"></section>';
 const q=$('#q');if(document.activeElement!==q)q.value=query;
 const el=$('#hits');
 if(!query)return put(el,'<div class="empty"><span>2024년 2월부터의 예약을 찾습니다.</span></div>');
 if(!found)return put(el,'<div class="empty">'+(failed?'<b>'+esc(failed)+'</b><button class="plain" data-findagain>다시 찾기</button>':/^\d{1,3}$|^.$/.test(query.replace(/[\s-]/g,''))?'<span>이름은 두 글자, 전화번호는 네 자리부터 찾습니다.</span>':'찾는 중입니다.')+'</div>');
 const block=(t,l,n='')=>l.length?'<h2>'+t+' <small>'+l.length+'건</small></h2>'+n+'<ul class="list">'+l.map(line).join('')+'</ul>':'';
 put(el,found.next.length+found.sure.length+found.maybe.length?block('앞으로 올 예약',found.next)+block('찾은 예약',found.sure)+block('이름이 가려진 지난 예약',found.maybe,'<p class="hint">네이버가 이름 가운데를 가린 기록이라 다른 손님일 수 있습니다. 전화번호 뒤 4자리로 확인해 주세요.</p>')+(found.cut?'<p class="hint">많아서 최근 200건만 보여 드립니다.</p>':''):'<div class="empty"><b>찾는 손님이 없습니다.</b><span>전화번호 뒤 4자리로도 찾아 보세요.</span></div>');
}
async function find(){
 const run=++finding,flat=query.replace(/["\\,()%*_＊]/g,'').trim(),digits=flat.replace(/\D/g,''),byPhone=/^[\d\s.+-]+$/.test(flat);found=null;failed='';
 if(!flat||(byPhone?digits.length<4:flat.replace(/\s/g,'').length<2))return draw();
 draw();
 try{
  if(!customers.length)await loadCustomers();
  const tight=flat.replace(/\s+/g,''),masks=[...new Set([flat,tight].map(maskVisitName))].filter(maskedName);
  const names=[...new Set([flat,tight])].map(n=>'customer_name.ilike."*'+n+'*"').concat(masks.map(n=>'customer_name.eq."'+n+'"'));
  const [ahead,list]=await Promise.all([pages('studio_view_feed',FEED).then(takeFeed),read('studio_daily_bookings',[['select',FIELDS],byPhone?['phone','like.*'+digits.slice(-4)+(digits.length>4?'':'*')]:['or','('+names.join(',')+')'],['order','shoot_date.desc,shoot_time.desc'],['limit','200']])]);
  if(run!==finding)return;
  const has=c=>byPhone?phoneKey(c.phone).includes(digits):visitName(c.customer_name).includes(tight.toLowerCase());
  const seenIds=new Set(list.map(b=>String(b.external_booking_id))),gone=new Set(ahead.filter(d=>d.day>=today()).flatMap(d=>d.hide.map(String)));
  const coming=ahead.filter(d=>d.day>=today()).flatMap(d=>d.rows.filter(r=>!seenIds.has(String(r.id))).map(r=>fromFeed(r,d.day))).filter(has);
  const now=list.flatMap(b=>{const day=String(b.shoot_date).slice(0,10);return settle([b],ahead.find(d=>d.day===day),day);});
  const net=[...now.filter(b=>!gone.has(String(b.external_booking_id))).map(fromBooking),...coming].filter(x=>!byPhone||digits.length<=4||!fullPhone(x.phone)||phoneKey(x.phone).includes(digits)),known=new Set(net.map(x=>x.customer?.id).filter(Boolean));
  const all=[...net,...customers.filter(c=>has(c)&&!known.has(c.id)).map(fromCustomer)].sort((a,b)=>(b.shoot_date+b.shoot_time).localeCompare(a.shoot_date+a.shoot_time));
  const sure=x=>byPhone||visitName(x.customer_name).includes(tight.toLowerCase());
  found={next:all.filter(x=>sure(x)&&x.shoot_date>today()&&!canceledBooking(x)).reverse(),sure:all.filter(x=>sure(x)&&(x.shoot_date<=today()||canceledBooking(x))),maybe:all.filter(x=>!sure(x)),cut:list.length===200};
 }catch(e){if(run!==finding)return;if(e instanceof NeedLogin)return drawLogin('로그인이 끝나서 다시 로그인해 주세요.');failed=navigator.onLine?'기록을 읽지 못했습니다.':'인터넷이 연결되어 있지 않습니다.';}
 draw();
}
// ---- 손님 정보
async function open(key){
 const x=rows.find(r=>r.key===key)||[...(found?.next||[]),...(found?.sure||[]),...(found?.maybe||[]),...(picked?.visits||[])].find(r=>r.key===key);if(!x)return;
 const had=!!picked;picked={...x,visits:null};if(!had&&!wide())history.pushState({side:1},'');draw();$('#side').scrollTop=0;$('#side [data-close]')?.focus({preventScroll:true});
 const mine=picked;
 try{
  const last=visitLast(x),name=String(x.customer_name||'').trim();let out=[];
  if(visitKey(x)){
   const names=[...new Set([name,maskVisitName(name),maskVisitName(name.replace(/\s+/g,''))])].map(n=>'"'+n.replace(/["\\]/g,'')+'"');
   const got=await read('studio_daily_bookings',[['select',FIELDS],['customer_name','in.('+names.join(',')+')'],['phone','like.*'+last],['order','shoot_date.desc,shoot_time.desc'],['limit','60']]);
   out=got.map(fromBooking).filter(r=>r.key!==x.key&&completedBooking(r)&&!(fullPhone(r.phone)&&fullPhone(x.phone)&&phoneKey(r.phone)!==phoneKey(x.phone))&&(maskedName(r.customer_name)||maskedName(name)||visitName(r.customer_name)===visitName(name)));
  }
  if(picked===mine){picked.visits=out;draw();}
 }catch(e){if(e instanceof NeedLogin)return drawLogin('로그인이 끝나서 다시 로그인해 주세요.');if(picked===mine){picked.visits='x';draw();}}
}
const wide=()=>matchMedia('(min-width:1000px)').matches;
function close(back=true){if(!picked)return;const key=picked.key;picked=null;draw();document.querySelector('[data-row="'+CSS.escape(key)+'"]')?.focus({preventScroll:true});if(back&&history.state?.side)history.back();}
addEventListener('popstate',()=>close(false));
function drawSide(){
 const el=$('#side'),shade=$('#shade');document.body.classList.toggle('open',!!picked);shade.hidden=!picked;
 if(!picked){el.hidden=true;return put(el,'');}
 const x=picked,c=x.customer,g=paymentGuidance(x),want=reservationRequestSummary(x),own=memoOf(x),memo=staffMemoSummary(x),note=String(c?.notes||'').trim(),option=bookingOptionText(x),s=status(x),again=revisits(x),phone=fullPhone(x.phone)?phoneKey(x.phone):'';
 const row=(k,v,cls='')=>v?'<div class="'+cls+'"><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>':'',md=v=>v?String(v).slice(5,10).replace('-','/'):'';
 const steps=c?[['원본 발송',c.original_sent_date],['셀렉',c.selection_date],['수정본 발송',c.retouch_sent_date],['제작 완료',c.production_completed_date]]:[];
 el.hidden=false;
 put(el,'<header class="'+(x.studio_name===PHILO?'ph':'yd')+'"><button class="close" data-close aria-label="닫기">'+ico('x')+'</button><h2>'+esc(x.customer_name||'이름 없음')+'</h2><p>'+esc([dateText(x.shoot_date),x.shoot_time].filter(Boolean).join(' '))+'<br>'+esc([shop(x.studio_name),kindOf(x),countOf(x)+'명'].join(' · '))+'</p>'+(s||again?'<div class="tags">'+(s?'<span class="'+(canceledBooking(x)||waiting(x)?'red':'')+'">'+s+'</span>':'')+(again?'<span>재방문 '+(again+(completedBooking(x)?1:0))+'회</span>':'')+'</div>':'')+'</header>'
  +(want?'<section class="want"><h3>요청사항</h3><p>'+esc(want)+'</p></section>':'')
  +(own?'<section class="note"><h3>메모</h3><p>'+esc(own)+'</p></section>':'')+(memo?'<section><h3>네이버 메모</h3><p>'+esc(memo)+'</p></section>':'')+(note&&note!==memo?'<section><h3>고객 메모</h3><p>'+esc(note)+'</p></section>':'')
  +(phone?'<a class="call" href="tel:'+phone+'">'+ico('call')+esc(phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/,'$1-$2-$3'))+'</a>':'')
  +'<dl>'+(phone?'':row('연락처',x.phone))+row('선택 옵션',/^default$/i.test(option)?'':option)+row('결제',canceledBooking(x)||x.feed?'':g.label,due(x)?'pay':'')+row('이메일',x.email)+row('받는 방법',c?.delivery_method)+row('주소',c?.address)+row('촬영',c?.photographer)+'</dl>'+(x.feed&&x.shoot_date>today()?'<p class="later">요청사항과 결제 내역은 촬영 당일부터 나옵니다.</p>':'')
  +(steps.some(v=>v[1])?'<section><h3>작업</h3><ol class="steps">'+steps.map(([k,v])=>'<li class="'+(v?'on':'')+'">'+k+'<small>'+(md(v)||'아직')+'</small></li>').join('')+'</ol></section>':'')
  +'<section><h3>지난 방문</h3>'+(x.visits===null?'<p class="soft">찾는 중입니다.</p>':x.visits==='x'?'<p class="soft">읽지 못했습니다.</p>':x.visits.length?'<ul class="past">'+x.visits.map(v=>'<li><b>'+esc(v.shoot_date.replace(/-/g,'.'))+'</b><span>'+esc(shop(v.studio_name)+' · '+kindOf(v))+'</span></li>').join('')+'</ul>'+(x.visits.some(v=>maskedName(v.customer_name)||!fullPhone(v.phone))?'<p class="soft">이름이나 번호가 가려진 기록은 뒤 4자리로 맞춘 것입니다.</p>':''):'<p class="soft">찾은 기록이 없습니다.</p>')+'</section>');
}
// ---- 설정, 로그인
function drawMe(main){
 const ios=/iPhone|iPad/.test(navigator.userAgent),mac=/Macintosh/.test(navigator.userAgent),app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 put(main,'<header class="findhead"><h1>설정</h1></header><div class="me"><section><h2>로그인</h2><p>'+esc(account().replace(STAFF,''))+'</p><button class="plain" data-out>이 기기에서 로그아웃</button></section>'+(app?'':'<section><h2>앱으로 설치</h2><p>'+(ios?'Safari 아래의 공유 버튼을 누르고 <b>홈 화면에 추가</b>를 고르세요.':mac?'Safari는 <b>파일 → Dock에 추가</b>, 크롬은 주소창 오른쪽의 <b>설치</b> 버튼을 누르세요.':'브라우저 메뉴에서 <b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고르세요.')+'</p></section>')+'<section><h2>조회 전용</h2><p>여기서는 예약과 손님 정보를 볼 수만 있습니다. 고치거나 메일을 보내는 일은 사진관 PC에서 합니다.</p></section></div>');
}
function drawLogin(note=''){
 rows=[];customers=[];memos={};span=null;sales=null;saleDay='';saleRun++;tab='day';loaded='';picked=null;found=null;query='';stamp='';busy++;finding++;document.body.classList.remove('open');
 root.innerHTML='<form class="login"><img src="icon-192.png" alt="" width="64" height="64"><h1>연동 조회</h1><p>예약과 손님 정보를 봅니다.</p><label>아이디<input name="email" type="text" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" required></label><label>비밀번호<input name="password" type="password" autocomplete="current-password" required></label><p class="bad" role="alert">'+esc(note)+'</p><button class="go">로그인</button></form>';
 $('.login').onsubmit=async e=>{
  e.preventDefault();const f=e.target,b=$('.go'),bad=$('.bad');b.disabled=true;b.textContent='로그인 중';bad.textContent='';
  try{const id=f.email.value.trim();await signIn(id.includes('@')?id:id.toLowerCase()+STAFF,f.password.value);f.reset();root.innerHTML='';tab='day';date=today();loadDay();}
  catch(err){b.disabled=false;b.textContent='로그인';bad.textContent=err.status===429?'너무 여러 번 눌렀습니다. 잠시 뒤에 다시 해 주세요.':err.status>=400&&err.status<500?'아이디 또는 비밀번호가 맞지 않습니다.':'연결하지 못했습니다. 인터넷을 확인해 주세요.';}
 };
}
function go(d){if(!d||d===date)return;date=d;picked=null;loadDay();}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,#shade');if(!b)return;const d=b.dataset;
 if(b.id==='shade'||'close' in d)close();
 else if(d.tab){if(picked)close();tab=d.tab;failed='';draw();if(tab==='day')loadDay(loaded===date);if(tab==='sale'){saleDay='';draw();loadSales();}if(tab==='find'&&!query)$('#q')?.focus();}
 else if(d.move)go(shiftIsoDate(date,+d.move));
 else if(d.mode){mode=d.mode;try{localStorage.setItem('studio.view.mode',mode);}catch{}draw();}
 else if(d.row)open(d.row);
 else if(d.col){const box=$('.scroll'),h=$('[data-head="'+d.col+'"]'),side=$('thead th').offsetWidth;box.scrollTo({left:h.offsetLeft-side,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
 else if(d.sale){saleDay=d.sale===today()?'':d.sale;draw();scrollTo(0,0);}
 else if('saleagain' in d){failed='';draw();loadSales();}
 else if('again' in d)loadDay();
 else if('findagain' in d)find();
 else if('out' in d)signOut().then(()=>drawLogin());
});
document.addEventListener('input',e=>{if(e.target.id==='q'){query=e.target.value.trim();found=null;finding++;clearTimeout(askTimer);draw();askTimer=setTimeout(find,350);}});
document.addEventListener('change',e=>{if(e.target.matches('.date input'))go(e.target.value);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='Enter'&&e.target.id==='q'){clearTimeout(askTimer);find();e.target.blur();}});
let seen=today();
function again(){if(!signedIn()||document.hidden)return;if(seen!==today()){if(date===seen)date=today();seen=today();}if(tab==='day')loadDay(loaded===date);if(tab==='sale')loadSales();}
document.addEventListener('visibilitychange',again);addEventListener('online',again);setInterval(again,60000);
// 새 화면이 올라오면 스스로 바뀐다. 손님 정보를 보거나 글자를 적는 중이면 끝난 뒤에 바뀐다.
async function renew(){
 if(document.hidden||picked||document.activeElement?.matches('input')||[...document.querySelectorAll('.login input')].some(i=>i.value))return;
 try{
  const r=await fetch('config.js',{cache:'no-store'}),v=r.ok&&(await r.text()).match(/VERSION='([\w.-]+)'/)?.[1];
  if(!v||v===VERSION||picked||sessionStorage.getItem('studio.view.renew')===v)return;
  sessionStorage.setItem('studio.view.renew',v);location.reload();
 }catch{}
}
document.addEventListener('visibilitychange',renew);setInterval(renew,300000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
signedIn()?(draw(),loadDay()):drawLogin();