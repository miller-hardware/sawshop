// The wording and the checks for repair texts. Shared: the app uses this file to preview a text and the sending function uses it
// to decide and write the real one, so the two can't drift apart. Plain facts in, plain answers out: no database, no network.
(function(root,make){if(typeof module==='object'&&module.exports)module.exports=make();else root.TextRules=make();})(typeof self!=='undefined'?self:this,function(){
  var OPEN=8,CLOSE=19,MAX=160,DAILY=40;   // 8 am to 7 pm Central, one text's length, most texts in a day
  function digits(p){var d=String(p==null?'':p).replace(/\D/g,'');return d.length===11&&d.charAt(0)==='1'?d.slice(1):d;}
  function goodPhone(d){return /^[2-9]\d{2}[2-9]\d{6}$/.test(d);}
  function shopPhone(loc){return loc==='Harrison'?'870-741-3493':'870-449-5234';}
  // Plain letters, numbers and a few marks only: one odd character more than doubles the cost of a text.
  function plain(s){return String(s==null?'':s).normalize('NFKD').replace(/[\u2018\u2019]/g,"'").replace(/[\u2013\u2014]/g,'-').replace(/[^A-Za-z0-9 .,&'\/-]/g,'').replace(/\s+/g,' ').trim();}
  function machine(o,room){
    var t=String(o.equipType||''),m=t.split(/\s+[\u2014\u2013-]\s+/);
    if(m.length===2)t=m[1]+' '+m[0];                 // "Mower — Push" reads as "push mower"
    t=plain(t.split(/\s+\/\s+/)[0]).toLowerCase();   // "Trimmer / Weedeater" reads as "trimmer"
    if(!t||/^(other|unknown|misc|n\/a)\b/.test(t))t='equipment';
    var b=plain(o.brand);if(/^(other|unknown|n\/a|none)$/i.test(b))b='';
    var full=(b?b+' ':'')+t;
    if(full.length<=room)return full;
    return t.length<=room?t:'equipment';
  }
  function message(kind,o){
    if(kind==='welcome')return "Miller Hardware: You're signed up for repair texts. Msg frequency varies. Msg & data rates may apply. Reply HELP for help, STOP to opt out.";
    var a='Miller Hardware: Your ',z=" is ready for pickup. Please don't reply. Call "+shopPhone(o.location)+'. Reply STOP to opt out.';
    return a+machine(o,MAX-a.length-z.length)+z;
  }
  function central(ms){
    var p={};new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms)).forEach(function(x){p[x.type]=x.value;});
    return {day:p.year+'-'+p.month+'-'+p.day,hour:+p.hour};
  }
  // f: {kind, order, cust, stop, prior, now}. Returns {ok:true, to, body} or {ok:false, code, why}.
  function check(f){
    var no=function(code,why){return {ok:false,code:code,why:why};},o=f.order,c=f.cust,ready=f.kind==='ready';
    if(f.kind!=='ready'&&f.kind!=='welcome')return no('kind','That kind of text isn\u2019t set up.');
    if(ready){
      if(!o)return no('no-job','That job wasn\u2019t found.');
      if(o.stock)return no('stock','This is a shop-owned unit, so there\u2019s nobody to text.');
      if(o.status!=='Ready')return no('not-ready','The job has to be at Ready first.');
    }
    if(!c)return no('no-customer','No customer on file for this job.');
    if(c.first==='Miller Hardware'&&c.last==='Shop Stock')return no('stock','This is a shop-owned unit, so there\u2019s nobody to text.');
    var d=digits(c.phone),k=c.textOk;
    if(!goodPhone(d))return no('phone','There\u2019s no full cell number on file.');
    if(!k)return no('not-asked','They haven\u2019t been asked about texts. Ask first.');
    if(k.ok!==true)return no('said-no','They said no to texts. Call instead.');
    if(k.phone!==d)return no('phone-changed','Their phone number changed since they said yes. Ask again.');
    if(f.stop&&(f.stop.at||0)>=(k.at||0))return no('stopped','They replied STOP. Call instead.');
    if(f.prior&&f.prior.state==='unsure')return no('unsure','A text may have already gone out, but Twilio never confirmed it. Call them to be safe.');
    if(f.prior&&f.prior.state!=='failed')return no('already',ready?'They already got a ready text for this job.':'They already got the sign-up text.');
    var t=central(f.now);
    if(t.hour<OPEN||t.hour>=CLOSE)return no('hours','Texts only go out from 8 am to 7 pm.');
    return {ok:true,to:d,body:message(f.kind,o||{})};
  }
  return {check:check,message:message,digits:digits,central:central,DAILY:DAILY,MAX:MAX};
});
