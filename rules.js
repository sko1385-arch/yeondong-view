// 통합관리(YeondongStudioManager\main.js)에서 그대로 옮긴 규칙이에요. 저쪽을 고치면 여기도 다시 옮겨요.
export const bookingOptionText=x=>String(x?.option_text||'').trim().replace(/^\[일반\]\s*/,'');
export const BOOK_COLS=[['증명·여권',/증명|여권|비자/,'yd',['증명','여권','패키지']],['심플룸',/심플/,'ph',['심플룸']],['아지트룸',/아지트/,'ph',['아지트룸']],['프로필',/프로필/,'yd rest first',['퍼스널 프로필','프로페셔널 프로필']],['가족·우정',/가족|단체|우정/,'yd rest',[]],['화이트룸',/화이트/,'ph rest',['화이트룸']]];
export const bookRoom=col=>/^ph/.test(BOOK_COLS[col]?.[2]||'');
export const bookCol=text=>BOOK_COLS.findIndex(c=>c[1].test(text));
export function isBoilerplateAnswer(value){
 const text=String(value||'').replace(/\s+/g,' ').trim();
 return !text || /^(네\s*)?(확인했습니다|확인하였습니다|작성하겠습니다|동의합니다|동의했습니다)[.!。]?$/i.test(text) || /^(예|네)[.!。]?$/i.test(text);
}
export function reservationRequestSummary(row){
 const text=String(row.request_text||'').replace(/\s+/g,' ').trim();
 return isBoilerplateAnswer(text)?'':text;
}
export function staffMemoSummary(row){
 const fromAnswers=(Array.isArray(row.reservation_answers)?row.reservation_answers:[]).filter(x=>/직원\s*메모|관리자\s*메모/i.test(String(x?.label||''))).map(x=>String(x?.value||'').trim()).filter(Boolean);
 return String(row.staff_memo||row.raw_payload?.staff_memo||fromAnswers.join(' / ')||'').trim();
}
export function selfStudioCount(row){
 const answers=Array.isArray(row.reservation_answers)?row.reservation_answers:[];
 const counts=answers.filter(a=>/인원|촬영인수|몇명/.test(String(a?.label||'').replace(/\s/g,''))&&!/추가|반려|아동|어린이|유아|성인/.test(a.label))
  .map(a=>String(a.value||'').trim().match(/^(?:총\s*)?(\d+)\s*(?:명|인)?$/)).filter(Boolean).map(m=>Number(m[1]));
 if(new Set(counts).size>1)return 0;
 return counts[0]??Number(row.people_count);
}
export const directBooking=x=>!String(x.payment_status||'').trim()&&/^\s*(연동사진관\s*,\s*연관|필로블루)\s*$/.test(String(x.product_name||''));
export function canceledBooking(row){
 const state=String(row.booking_status||row.naver_booking_status||'').replace(/\s+/g,'');
 if(/취소|노쇼/.test(state))return true;
 if(/신청|확정|완료/.test(state))return false;
 return /환불완료/.test(String(row.payment_status||'').replace(/\s+/g,''));
}
export function completedBooking(row){return !canceledBooking(row)&&(/이용완료|사용완료|방문완료|촬영완료|^완료$/.test(String(row.booking_status||'').replace(/\s+/g,''))||/이용완료|완료/.test(String(row.naver_booking_status||'')));}
export function paymentGuidance(row){
 const studio=String(row.studio_name||row.source||'');
 const product=[row.product_name,row.service_name,row.product_category,row.option_text,directBooking(row)?bookingShootType(row):''].join(' ').toLowerCase();
 const status=String(row.payment_status||'').replace(/\s/g,'');
 const amount=Number(row.payment_amount||0);
 const walkin=String(row.customer_type||'').includes('워크인') || String(row.source_label||'').includes('워크인')||directBooking(row);
 if(studio.includes('필로블루')||/셀프\s*(스튜디오|사진관|촬영)/.test(product)){
  const count=selfStudioCount(row);
  const money=n=>n.toLocaleString('ko-KR')+'원';
  if(canceledBooking(row)||/환불|결제취소/.test(status))return {label:'취소·환불 내역 확인',kind:'check',detail:'예약 및 결제 상태를 먼저 확인하세요.'};
  if(!Number.isInteger(count)||count<1)return {label:'인원 확인 필요',kind:'check',detail:'1~2인 50,000원 · 3인부터 1인당 10,000원 추가'};
  const total=50000+Math.max(0,count-2)*10000;
  const unknown=row.payment_amount==null||String(row.payment_amount).trim()==='';
  const paid=/미결제|미입금|결제대기|결제실패/.test(status)?0:unknown?30000:Number(String(row.payment_amount).replace(/[,원\s]/g,''));
  if(!Number.isFinite(paid)||paid<0||paid>total)return {label:'결제액 확인 필요',kind:'check',detail:count+'인 총액 '+money(total)+' · 실결제 내역을 확인하세요.'};
  const balance=total-paid,assumed=unknown&&paid>0;
  const label=(assumed?'예상 ':'')+'현장 잔금 '+money(balance);
  return {label,count,due:balance,estimated:assumed,kind:balance?'onsite':'paid',detail:count+'인 총액 '+money(total)+' − '+(assumed?'기본 예약금 ':'선결제 ')+money(paid)+' = '+label+(assumed?' · 실제 결제액 확인 필요':'')};
 }
 if(/프로필|가족사진|가족\s*사진/.test(product))return {label:'현장 추가결제 확인',kind:'onsite',detail:'프로필·가족사진은 기본 결제 외 현장 추가금액을 확인해 주세요.'};
 if(/증명|여권|비자/.test(product)){
  if(walkin)return {due:Math.max(0,20000-amount),label:'정가 20,000원 · 현장 결제 확인',kind:'onsite',detail:'워크인/관리자 등록은 네이버 선결제가 아닐 수 있으니 수납 여부를 확인해 주세요.'};
  if(/결제완료/.test(status)||amount>=20000)return {label:`네이버 선결제 ${amount?`₩${amount.toLocaleString('ko-KR')}`:'20,000원'}`,kind:'paid',detail:'증명·여권·비자 사진 정가는 20,000원입니다. 네이버 결제 내역을 확인했습니다.'};
  return {label:'정가 20,000원 · 네이버 결제 확인',kind:'check',detail:'증명·여권·비자 사진 정가는 20,000원입니다. 결제 상태가 확인되지 않았습니다.'};
 }
 if(/결제완료/.test(status))return {label:`결제완료${amount?` · ₩${amount.toLocaleString('ko-KR')}`:''}`,kind:'paid',detail:'네이버 결제 상태가 완료로 표시됩니다.'};
 if(amount>0)return {label:`결제 정보 · ₩${amount.toLocaleString('ko-KR')}`,kind:'check',detail:`결제상태: ${row.payment_status||'확인 필요'} / 수단: ${row.payment_method||'정보 없음'}`};
 return {label:'결제 확인 필요',kind:'check',detail:'네이버 결제 정보가 확인되지 않았습니다.'};
}
export function phoneKey(value){return String(value||'').replace(/\D/g,'');}
export function phonesMatch(a,b){const x=phoneKey(a),y=phoneKey(b);if(!x||!y)return false;return x===y||(x.length>=4&&y.length>=4&&(x.endsWith(y)||y.endsWith(x)));}
export function timeSortValue(value){const m=String(value||'').match(/^(\d{1,2}):(\d{2})/);return m?Number(m[1])*60+Number(m[2]):9999;}
export function shiftIsoDate(value,days){const [y,m,dv]=String(value||'').slice(0,10).split('-').map(Number);if(!y||!m||!dv)return value;const dt=new Date(y,m-1,dv,12,0,0);dt.setDate(dt.getDate()+days);return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;}
export function maskVisitName(name){
 const n=name.length;
 if(maskedName(name)||n<2)return name;
 if(n===2)return name[0]+'*';
 const side=/[가-힣]/.test(name)||n<7?1:2;
 return name.slice(0,side)+'*'.repeat(n-side*2)+name.slice(-side);
}
export function maskedName(v){return /[*＊]/.test(String(v||''));}
export function visitName(v){return String(v||'').replace(/\s+/g,'').toLowerCase();}
export function visitLast(row){return String(row.phone||'').match(/(\d{4})\s*$/)?.[1]||'';}
export function visitKey(row){
 const last=visitLast(row),name=visitName(row.customer_name);
 return last&&name&&name!=='예약자미상'&&!/^워크인/.test(name)?(/[가-힣]/.test(name)?maskVisitName(name):maskVisitName(name).replace(/[*＊]+/g,'*'))+'|'+last:''; // 외국 이름은 띄어쓰기도 가려져 별표 수가 다르다
}
// 접수에서 고른 종류(shoot_type)는 부르는 쪽에서 row.intake_kind로 넣어 줘요
export function bookingShootType(row){
 const option=bookingOptionText(row);
 if(!/증명|여권|비자|패키지|프로필|가족|단체|우정/.test(option)&&/^\s*(연동사진관\s*,\s*연관)\s*$/.test(String(row.product_name||''))&&row.intake_kind){const kind=row.intake_kind;return /증명/.test(kind)&&/여권/.test(kind)&&!/패키지/.test(kind)?'증명여권':kind;}
 const label=String(row.product_name||'');
 const types=[['아지트','아지트'],['심플','심플'],['증명','증명'],['여권','여권'],['비자','비자'],['프로필','프로필'],['가족','가족사진'],['패키지','패키지'],['단체','단체'],['우정','우정사진']];
 const hit=types.find(([k])=>label.includes(k)),several=['증명','여권','비자'].filter(k=>label.includes(k)).length>1;
 if(several||(!hit&&/증명|여권|비자|패키지/.test(option))){
  const id=/증명/.test(option),passport=/여권/.test(option),visa=/비자/.test(option);
  if(/패키지/.test(option))return '패키지';
  if(id&&!passport&&!visa)return '증명';
  if(!id&&passport)return '여권';
  if(!id&&visa)return '비자';
  return '증명여권';
 }
 if(hit)return hit[1];
 const chosen=types.find(([k])=>option.includes(k));if(chosen)return chosen[1];
 const first=label.split(/[-(/·,]/)[0].replace(/룸$/,'').trim();
 return first&&first.length<=12?first:'기타';
}