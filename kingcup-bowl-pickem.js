/* KingCup Bowl Pick'em: ESPN schedule selection, private links, commissioner scoring. */
(()=>{
const season='2026',safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let draft=[],links=[];try{links=JSON.parse(sessionStorage.getItem('kingcup_bowl_links')||'[]')}catch{}
let phones={},lastSync=null;
const stamp=s=>new Date(s).toLocaleString(),link=t=>location.origin+location.pathname.replace(/[^/]*$/,'')+'bowl-picks.html?token='+encodeURIComponent(t);
const isAdmin=()=>!!(editing&&session);
async function rpc(n,args={},admin=false){const r=await api('/rest/v1/rpc/'+n,{method:'POST',body:JSON.stringify(args)},admin);const j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.message||j?.error||'Request failed');return j}
const officialCFP=[["cfp-f8","CFP First Round: 8/9","Indiana Hoosiers","BYU Cougars","2026-12-19T01:00:00Z"],["cfp-f6","CFP First Round: 6/11","Iowa Hawkeyes","Tennessee Volunteers","2026-12-19T17:00:00Z"],["cfp-f5","CFP First Round: 5/12","Boise State Broncos","Texas Longhorns","2026-12-19T20:30:00Z"],["cfp-f7","CFP First Round: 7/10","Texas Tech Red Raiders","Miami Hurricanes","2026-12-20T00:30:00Z"],["cfp-q2","CFP Quarterfinal: Fiesta Bowl","@cfp-f7","Utah Utes","2026-12-31T00:30:00Z"],["cfp-q3","CFP Quarterfinal: Cotton Bowl","@cfp-f6","Notre Dame Fighting Irish","2027-01-01T17:00:00Z"],["cfp-q1","CFP Quarterfinal: Peach Bowl","@cfp-f8","Georgia Bulldogs","2027-01-01T21:00:00Z"],["cfp-q4","CFP Quarterfinal: Rose Bowl","@cfp-f5","Wake Forest Demon Deacons","2027-01-02T01:00:00Z"],["cfp-s1","CFP Semifinal: Orange Bowl","@cfp-q1","@cfp-q4","2027-01-15T00:30:00Z"],["cfp-s2","CFP Semifinal: Sugar Bowl","@cfp-q2","@cfp-q3","2027-01-16T00:30:00Z"],["cfp-final","CFP National Championship","@cfp-s1","@cfp-s2","2027-01-26T00:30:00Z"]].map(([id,bowl,away,home,kickoff])=>({id,bowl,away,home,kickoff}));
const championshipTotal=games=>games.find(g=>g.id==='cfp-final')?.total;
const gap=(m,games)=>{const t=championshipTotal(games),a=m.picks?._scoreAway,b=m.picks?._scoreHome;return t==null||a==null||b==null?Infinity:Math.abs(Number(a)+Number(b)-Number(t))};
const compare=(a,b)=>b.score-a.score||(a.gap===b.gap?0:a.gap-b.gap)||a.name.localeCompare(b.name);
const bowlGameDate=kickoff=>kickoff&&Number.isFinite(Date.parse(kickoff))?new Date(kickoff).toLocaleDateString('en-US',{timeZone:'America/Chicago',weekday:'short',month:'short',day:'numeric'}):'Date TBD';
const gameSort=(a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff);
function dateInput(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
async function espnGames(){
 const base='https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&limit=300&seasontype=3';
 async function request(q){
  const res=await fetch(base+'&'+q);
  if(!res.ok)throw Error('ESPN HTTP '+res.status);
  const v=await res.json();return v.events||[];
 }
 const sources=[],errors=[];
 async function gather(qs){
  const settled=await Promise.allSettled(qs.map(request));
  settled.forEach((item,i)=>{if(item.status==='fulfilled')sources.push(...item.value);else errors.push(qs[i]+': '+(item.reason?.message||'failed'))});
 }
 // ESPN has intermittently rejected multi-day date ranges. Try the season and
 // postseason weeks first, then individual game dates as the reliable fallback.
 await gather(['dates=2026']);
 if(sources.length<15){
  await gather(Array.from({length:7},(_,i)=>'dates=2026&week='+(i+1)));
 }
 if(sources.length<15){
  const days=[];let d=new Date('2026-12-12T12:00:00Z');
  while(d<Date.parse('2027-01-26T00:00:00Z')){days.push('dates='+d.toISOString().slice(0,10).replace(/-/g,''));d.setUTCDate(d.getUTCDate()+1)}
  // Limit simultaneous queries so iPhones and ESPN are not flooded.
  for(let i=0;i<days.length;i+=6)await gather(days.slice(i,i+6));
 }
 if(!sources.length)throw Error('ESPN did not return a usable postseason schedule. Try again later or enter games manually. '+errors.slice(0,2).join(' / '));
 const unique=new Map();
 for(const ev of sources){
  const c=ev.competitions?.[0],items=c?.competitors||[],away=items.find(t=>t.homeAway==='away'),home=items.find(t=>t.homeAway==='home');
  const first=away?.team?.displayName||'',second=home?.team?.displayName||'',time=ev.date;
  if(!ev.id||!first||!second||!time||/^(tbd|to be|winner|loser|team |seed |#\d+$)/i.test(first)||/^(tbd|to be|winner|loser|team |seed |#\d+$)/i.test(second))continue;
  if(Date.parse(time)<Date.parse('2026-12-12T00:00:00Z')||Date.parse(time)>Date.parse('2027-01-26T00:00:00Z'))continue;
  const bowl=(c?.notes||[]).map(n=>n.headline).filter(Boolean)[0]||ev.shortName||ev.name||'College bowl game';
  const winner=ev.status?.type?.completed?(items.find(t=>t.winner)?.team?.displayName||null):null;
  unique.set(String(ev.id),{id:String(ev.id),bowl,away:first,home:second,kickoff:time,winner});
 }
 return {games:[...unique.values()].sort(gameSort),partial:errors.length>0&&unique.size<35,errors};
}
const bracketLabel=g=>{const names={'cfp-q1':'Peach Bowl','cfp-q2':'Fiesta Bowl','cfp-q3':'Cotton Bowl','cfp-q4':'Rose Bowl','cfp-s1':'Orange Bowl','cfp-s2':'Sugar Bowl','cfp-final':'National Championship'};return names[g.id]||(g.id.startsWith('cfp-f')?'':g.bowl)};
const bracketTime=g=>new Date(g.kickoff).toLocaleString();
const espnSlots={'cfp-f8':'401874295','cfp-f6':'401874296','cfp-f5':'401874297','cfp-f7':'401874298','cfp-q2':'401874299','cfp-q3':'401874320','cfp-q1':'401874342','cfp-q4':'401874321','cfp-s1':'401874300','cfp-s2':'401874301','cfp-final':'401874322'};
const teamRecords=new Map(),gameOdds=new Map();
const espnId=g=>espnSlots[g.id]||(/^\d+$/.test(g.id)?g.id:null);
const teamRecord=t=>teamRecords.get(t)||'';
const espnLink=g=>{const id=espnId(g);return id?'https://www.espn.com/college-football/game/_/gameId/'+id:null};
async function loadMatchupInfo(games){
 const dates=[...new Set(games.map(g=>new Date(g.kickoff).toISOString().slice(0,10).replace(/-/g,'')))];
 for(let i=0;i<dates.length;i+=6)await Promise.allSettled(dates.slice(i,i+6).map(async date=>{
  const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard?groups=80&limit=300&dates='+date);if(!r.ok)return;const j=await r.json();
  for(const e of j.events||[]){const c=e.competitions?.[0];for(const t of c?.competitors||[]){const n=t.team?.displayName,rec=t.records?.find(x=>x.type==='total'||x.name==='overall')?.summary||t.records?.[0]?.summary;if(n&&rec&&/^\d+-\d+(?:-\d+)?$/.test(rec))teamRecords.set(n,rec)}const odds=c?.odds?.[0]?.details;if(odds)gameOdds.set(String(e.id),odds)}
 }));
}
const seeds={'Georgia Bulldogs':1,'Utah Utes':2,'Notre Dame Fighting Irish':3,'Wake Forest Demon Deacons':4,'Texas Longhorns':5,'Tennessee Volunteers':6,'Miami Hurricanes':7,'BYU Cougars':8,'Indiana Hoosiers':9,'Texas Tech Red Raiders':10,'Iowa Hawkeyes':11,'Boise State Broncos':12};
const teamDisplay=(t,cfp=false)=>'<span style="display:inline-block;vertical-align:top">'+(cfp&&seeds[t]?'#'+seeds[t]+' ':'')+safe(t)+(teamRecord(t)?'<small style="display:block;white-space:nowrap;opacity:.8">('+safe(teamRecord(t))+')</small>':'')+'</span>';
const oddsLink=g=>espnLink(g)?'<a style="font-size:12px;color:#e2ba63" href="'+safe(espnLink(g))+'" target="_blank" rel="noopener noreferrer">'+(gameOdds.has(espnId(g))?safe(gameOdds.get(espnId(g)))+' · ESPN':'ESPN matchup / spread')+'</a>':'';
const isCFP=g=>g.id.startsWith('cfp-');
function bracketView(games,picks=null){
 const rounds=[['First round',['cfp-f8','cfp-f5','cfp-f7','cfp-f6']],['Quarterfinals',['cfp-q1','cfp-q4','cfp-q2','cfp-q3']],['Semifinals',['cfp-s1','cfp-s2']],['Championship',['cfp-final']]];
 const ref=t=>t?.startsWith('@')?(picks?.[t.slice(1)]||games.find(g=>g.id===t.slice(1))?.winner||'Winner of '+(games.find(g=>g.id===t.slice(1))?.bowl||t.slice(1))):t;
 return '<div style="display:flex;gap:10px;overflow-x:auto;padding:8px 0">'+rounds.map(([name,ids])=>'<div style="flex:0 0 180px;display:flex;flex-direction:column;justify-content:space-around;gap:8px"><b style="font-size:13px;color:#e2ba63">'+name+'</b>'+ids.map(id=>{const g=games.find(x=>x.id===id);if(!g)return '';return '<div class="item" style="font-size:13px"><small>'+(bracketLabel(g)?safe(bracketLabel(g))+' · ':'')+safe(bracketTime(g))+'</small><div>'+teamDisplay(ref(g.away),true)+'</div><div>'+teamDisplay(ref(g.home),true)+'</div>'+(picks?'<b>Pick: '+safe(picks[id]||'—')+(g.winner?(picks[id]===g.winner?' ✓':' ✕'):'')+'</b>':g.winner?'<b>Winner: '+safe(g.winner)+'</b>':'')+oddsLink(g)+'</div>'}).join('')+'</div>').join('')+'</div>';
}
function draftList(host){
 const regular=draft.filter(g=>!isCFP(g)),cfp=draft.filter(isCFP);
 host.innerHTML='<p class="note">'+draft.length+' total picks · '+regular.length+' regular bowls · '+cfp.length+' playoff games</p><h3>Regular bowl games ('+regular.length+')</h3>'+
 regular.map(g=>'<div class="item row between" style="gap:9px"><span style="min-width:0;flex:1"><b>'+safe(g.bowl)+'</b><br><span class="note">'+teamDisplay(g.away)+' vs '+teamDisplay(g.home)+' · '+safe(stamp(g.kickoff))+'</span><br>'+oddsLink(g)+'</span><button class="secondary" data-bowl-remove="'+draft.indexOf(g)+'">Remove</button></div>').join('')+(cfp.length?'<h3>College Football Playoff bracket ('+cfp.length+')</h3>'+bracketView(cfp):'')+'<p class="note">Playoff games are counted only once, in the bracket.</p>';
 host.querySelectorAll('[data-bowl-remove]').forEach(b=>b.onclick=()=>{draft.splice(Number(b.dataset.bowlRemove),1);draftList(host)});
}
function maxPossible(m,games){
 const actual=g=>g.winner;
 const can=(g,t,seen=new Set())=>{if(!g||!t||seen.has(g.id))return false;if(actual(g))return actual(g)===t;const next=new Set([...seen,g.id]);return [g.away,g.home].some(x=>x.startsWith('@')?can(games.find(y=>y.id===x.slice(1)),t,next):x===t)};
 return games.filter(g=>can(g,m.picks?.[g.id])).length;
}

const bowlCentralDay=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'});
const bowlCentralTime=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'});
function bowlLiveScoreLink(g){
 const url=espnLink(g);
 if(url)return '<a class="kc-bowl-live-score" href="'+safe(url)+'" target="_blank" rel="noopener noreferrer">ESPN live score ↗</a>';
 const date=bowlCentralDay.formatToParts(new Date(g.kickoff));
 const field=type=>date.find(p=>p.type===type)?.value||'';
 const day=field('year')+field('month')+field('day');
 return '<a class="kc-bowl-live-score" href="https://www.espn.com/college-football/scoreboard/_/date/'+safe(day)+'" target="_blank" rel="noopener noreferrer">ESPN scoreboard ↗</a>';
}
function todayBowlGames(state,now=new Date()){
 const games=state.games||[],members=state.members||[],day=bowlCentralDay.format(now);
 const valid=games.filter(g=>g.kickoff&&Number.isFinite(Date.parse(g.kickoff)));
 const today=valid.filter(g=>bowlCentralDay.format(new Date(g.kickoff))===day).sort(gameSort);
 const heading='<h3 style="margin-bottom:4px">Today’s Games</h3><div class="note" style="margin-bottom:12px">'+safe(bowlGameDate(now.toISOString()))+' · Central Time</div>';
 if(!today.length){
  const next=valid.filter(g=>Date.parse(g.kickoff)>now.getTime()).sort(gameSort)[0];
  return heading+'<p class="note">No bowl games scheduled today.'+(next?' Next game: '+safe(bowlGameDate(next.kickoff))+'.':'')+'</p>';
 }
 const resolved=t=>typeof t==='string'&&t.startsWith('@')?games.find(g=>g.id===t.slice(1))?.winner||null:t||null;
 const submitted=members.filter(m=>m.submitted);
 const names=people=>people.length?'<ul class="kc-bowl-today-managers">'+people.map(m=>'<li>'+safe(m.name)+'</li>').join('')+'</ul>':'<div class="note kc-bowl-today-empty">No picks</div>';
 return heading+today.map(g=>{
  const teams=[resolved(g.away),resolved(g.home)];
  const title=isCFP(g)?(bracketLabel(g)||'CFP First Round'):g.bowl;
  const label=(t,side)=>t||('Winner of '+(games.find(x=>x.id===String(side).slice(1))?.bowl||'previous game'));
  const columns=teams.map((t,i)=>{
   const winner=t&&g.winner===t;
   const picked=t?submitted.filter(m=>m.picks?.[g.id]===t):[];
   return '<div class="kc-bowl-today-team'+(winner?' kc-bowl-today-winner':'')+'"><b>'+safe(label(t,[g.away,g.home][i]))+(winner?' ✓':'')+'</b>'+(state.locked?(t?'<small class="kc-bowl-today-count">'+picked.length+' pick'+(picked.length===1?'':'s')+'</small>'+names(picked):'<p class="note">Awaiting matchup</p>'):'')+'</div>';
  }).join('');
  const other=state.locked?submitted.filter(m=>m.picks?.[g.id]&&!teams.includes(m.picks[g.id])):[];
  const missing=state.locked?members.filter(m=>!m.submitted||!m.picks?.[g.id]):[];
  const otherGroups=[...new Set(other.map(m=>m.picks[g.id]))].map(pick=>'<div class="kc-bowl-today-othergroup"><b>'+safe(pick)+'</b>'+names(other.filter(m=>m.picks[g.id]===pick))+'</div>').join('');
  return '<div class="kc-bowl-today-game"><div class="kc-bowl-today-heading"><b>'+safe(title)+'</b><span class="note">'+safe(bowlCentralTime.format(new Date(g.kickoff)))+(g.winner?' · Final':'')+'</span></div>'+bowlLiveScoreLink(g)+'<div class="kc-bowl-today-grid">'+columns+'</div>'+(state.locked?(other.length?'<div class="kc-bowl-today-other"><small>Other bracket picks'+(teams.every(Boolean)?' (not in matchup)':' (matchup pending)')+'</small>'+otherGroups+'</div>':'')+(missing.length?'<div class="note kc-bowl-today-other">No submitted pick: '+missing.map(m=>safe(m.name)).join(', ')+'</div>':''):'<p class="note">Manager picks are private until the deadline.</p>')+'</div>';
 }).join('');
}

function leaderRows(members,games,locked){
 const done=games.filter(g=>g.winner).length;
 const ranked=members.slice().map(m=>({...m,correct:Number(m.correct)||0,score:Number(m.correct)||0,gap:gap(m,games)})).sort(compare);
 return '<p class="note">'+done+' of '+games.length+' games finalized · 1 point per correct winner</p>'+
 ranked.map((m,i,all)=>{
  const rank=all.findIndex(x=>x.correct===m.correct&&x.gap===m.gap)+1;
  const details=locked?(m.submitted?'<div class="kc-bowl-manager-picks">'+games.filter(g=>!isCFP(g)).map(g=>{
   const pick=m.picks?.[g.id]||'No pick';
   const result=g.winner?(pick===g.winner?' ✓':' ✕'):'';
   return '<div class="mini kc-bowl-pick-detail"><span>'+safe(g.bowl)+'<small class="kc-bowl-game-date">'+safe(bowlGameDate(g.kickoff))+'</small></span><b>'+safe(pick)+result+'</b></div>'
  }).join('')+bracketView(games.filter(isCFP),m.picks)+(m.picks?._scoreAway!=null?'<p class="note">Championship prediction: '+safe(m.picks._scoreAway)+'–'+safe(m.picks._scoreHome)+' (total '+(Number(m.picks._scoreAway)+Number(m.picks._scoreHome))+')</p>':'')+'</div>':'<p class="note">No picks submitted.</p>'):'<p class="note">Selections remain private until the shared pick deadline.</p>';
  return '<details class="item kc-bowl-manager" data-bowl-member="'+safe(m.id)+'"><summary class="kc-bowl-manager-summary"><span class="kc-bowl-manager-name"><b>'+rank+'. '+safe(m.name)+'</b><small>'+(m.submitted?'Picks submitted':'Not submitted')+'</small></span><span class="kc-bowl-manager-points"><b>'+m.correct+' pt'+(m.correct===1?'':'s')+'</b>'+(locked&&m.submitted?'<small style="color:#aebfb4">Max '+maxPossible(m,games)+'</small>':'')+'<span aria-hidden="true">⌄</span></span></summary>'+details+'</details>'
 }).join('');
}
async function bowlDetail(){
 const container=$('eventDetail');if(!container)return;
 container.innerHTML='<div class="card"><div class="row between"><h2>🏈 Bowl Pick’em</h2><button class="secondary" id="closeBowl">✕</button></div><div id="bowlContent">Loading Bowl Pick’em…</div></div>';
 container.querySelector('#closeBowl').onclick=()=>{chosen=null;container.innerHTML=''};
 const box=container.querySelector('#bowlContent');
 try{
  const state=await rpc('bpk_public',{p_season:season});
  if(chosen!=='e1')return;
  let admin=null;
  if(isAdmin()){admin=await rpc('bpk_admin_status',{p_season:season},true);try{phones=await rpc('gd_phone_list',{},true)||{}}catch{}}
  if(state){
   await loadMatchupInfo(state.games);
   box.innerHTML='<div id="bowlTodayGames">'+todayBowlGames(state)+'</div><h3>Current Bowl Standings</h3><p class="note">Tap a manager’s name to view their bowl picks'+(state.locked?'.': ' after all picks lock.')+'</p><div id="bowlLiveLeaderboard">'+leaderRows(state.members,state.games,state.locked)+'</div>'+
   (state.members.length&&state.members.every(m=>m.submitted)?'':'<details><summary class="sectionhead">Bowl matchups &amp; results ('+state.games.filter(g=>!isCFP(g)).length+')</summary><div id="bowlLiveResults">'+state.games.filter(g=>!isCFP(g)).map(g=>'<div class="item"><b>'+safe(g.bowl)+'</b><div class="note">'+safe(g.away)+' vs '+safe(g.home)+' · '+safe(stamp(g.kickoff))+'</div><div>'+safe(g.winner?'Winner: '+g.winner :'Awaiting final result')+'</div></div>').join('')+'</div></details>')+
   '<details><summary class="sectionhead">College Football Playoff bracket</summary><div id="bowlLiveBracket">'+bracketView(state.games.filter(isCFP))+'</div></details><details style="margin-top:12px"><summary class="sectionhead">Season information</summary><p><b>'+state.games.length+' games</b> · Picks lock '+safe(stamp(state.deadline))+'</p><p class="note" id="bowlLockStatus">'+(state.locked?'Picks are locked.':'Managers can still submit or update their picks.')+'</p><p id="bowlSubmissionCount"><b>'+state.members.filter(m=>m.submitted).length+' of '+state.members.length+' submitted</b></p></details>';
   if(admin){adminPublished(box,admin);commissionerDashboard(box,admin);}
   const entry=document.createElement('div');entry.className='item';entry.id='bowlMyPicksEntry';entry.style.marginBottom='16px';
   entry.innerHTML='<button type="button" class="full" id="bowlMyPicks" style="background:#f3d77a;color:#142019;font-weight:800">🏈 '+(state.locked?'View My Bowl Picks':'Make / Edit My Bowl Picks')+'</button><p class="note" id="bowlMyPicksStatus" role="status">Open your own private pick sheet.</p>';
   (state.locked?box.querySelector('#bowlLiveLeaderboard'):box.querySelector('#bowlTodayGames')).after(entry);
   entry.querySelector('#bowlMyPicks').onclick=async()=>{const btn=entry.querySelector('button'),msg=entry.querySelector('#bowlMyPicksStatus');btn.disabled=true;try{const code=localStorage.getItem('kingcup-manager-push-code');if(!code)throw Error('Open your original Bowl Pick’em notification, or enable notifications with your team PIN in GameDay first.');const response=await fetch(cfg.url.replace(/\/$/,'')+'/functions/v1/kingcup-push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'manager-bowl-link',code})});const v=await response.json();if(!response.ok||!v.url)throw Error(v.error||'Private pick sheet unavailable');location.href=v.url;}catch(e){msg.textContent=e.message;btn.disabled=false;}};

  }else if(admin){
   await loadMatchupInfo(admin.games||[]);
   adminDraft(box,admin);
  }else box.innerHTML='<p class="note">Bowl Pick’em is being prepared. The commissioner will post the complete bowl schedule and send each manager a private pick link once matchups are announced.</p>';
 }catch(e){box.innerHTML='<p class="note">Could not load Bowl Pick’em: '+safe(e.message)+'</p>'}
}
function openManagerPreview(games,deadline){
 if(!games.length)return alert('Load the bowl schedule first.');
 if(!deadline||!Number.isFinite(Date.parse(deadline)))return alert('Choose a valid pick deadline first.');
 sessionStorage.setItem('kingcup-bowl-preview-data',JSON.stringify({name:'Commissioner test manager',deadline,games:games.map(({id,bowl,away,home,kickoff})=>({id,bowl,away,home,kickoff})),picks:{},submitted:false,locked:false}));
 location.href='bowl-picks.html?preview=1&v=10';
}
function commissionerDashboard(box,admin){
 const published=!!admin?.published, total=admin?.games?.length||0;
 const members=published?(admin.members||[]):(data.members||[]).map(m=>({id:m.id,name:m.name,submitted:false,draft_count:0}));
 const submitted=members.filter(m=>m.submitted).length,started=members.filter(m=>!m.submitted&&m.draft_at).length,notStarted=members.length-submitted-started;
 const registered=members.filter(m=>m.push_registered===true).length;
 const host=document.createElement('div');host.className='card';host.id='bowlCommissionerDashboard';
 host.innerHTML='<h3 style="color:#e9c36a">🏈 Commissioner Dashboard</h3><p class="note">'+(published?'Published · accepting picks until '+safe(stamp(admin.deadline)):'Pre-launch · no invitations sent')+'</p><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;text-align:center;margin:12px 0">'+[[submitted,'Submitted','#86d9a2'],[started,'In progress','#e9c36a'],[notStarted,'Not started','#ef9a9a']].map(([n,label,color])=>'<div><b style="font-size:24px;color:'+color+'">'+n+'</b><div class="note">'+label+'</div></div>').join('')+'</div><div style="display:flex;height:8px;border-radius:20px;overflow:hidden;background:#365447">'+[[submitted,'#86d9a2'],[started,'#e9c36a'],[notStarted,'#ef9a9a']].map(([n,c])=>'<span style="width:'+(members.length?100*n/members.length:0)+'%;background:'+c+'"></span>').join('')+'</div><div style="margin-top:12px">'+members.map(m=>{const count=m.submitted?total:Number(m.draft_count)||0;const label=m.submitted?'Submitted':m.draft_at?'In progress':'Not started';return '<details class="item"><summary style="cursor:pointer"><b>'+safe(m.name)+'</b><span style="float:right;color:'+(m.submitted?'#86d9a2':m.draft_at?'#e9c36a':'#ef9a9a')+'">'+safe(label)+'</span><div class="note">'+count+'/'+total+' picks'+(published?' · '+(m.push_registered?'Push enabled':'Push not registered'):'')+'</div></summary>'+(m.submitted?'<p class="note">Submitted '+safe(stamp(m.submitted_at))+'</p>'+admin.games.map(g=>'<div class="mini">'+safe(g.bowl)+': '+safe(m.picks?.[g.id]||'No pick')+'</div>').join(''):'<p class="note">'+(m.draft_at?'Last draft '+safe(stamp(m.draft_at)):'No draft yet')+'</p>')+'</details>'}).join('')+'</div><p class="note">'+(published?registered+'/'+members.length+' registered for push notifications · ':'')+'Daily reminders: 9 AM Central, unsubmitted managers only.</p><button class="secondary full" id="bowlDashboardRefresh">Refresh dashboard</button>'+(published?'<button class="full" id="bowlDashboardPreview">Preview Manager Pick Sheet</button>':'');
 box.prepend(host);host.querySelector('#bowlDashboardRefresh').onclick=bowlDetail;
 if(published)host.querySelector('#bowlDashboardPreview').onclick=()=>openManagerPreview(admin.games,admin.deadline);
}
function adminDraft(box,admin){
 draft=(admin?.games||[]).map(x=>({...x}));
 box.innerHTML='<h3>Commissioner setup — Bowl Pick’em</h3><p class="note">After Selection Sunday, import the full ESPN postseason slate. Check the matchups, choose the games to include, and set one deadline before the first bowl. You can edit the schedule until private links are created.</p><button class="full" id="bowlPreview">Preview Manager Pick Sheet</button><p class="note">Try all picks and the championship tiebreaker without saving real submissions.</p><button class="secondary full" id="bowlImport">Load postseason games from ESPN</button><p id="bowlImportInfo" class="note"></p><div id="bowlDraft"></div>'+
 '<details><summary class="sectionhead">Add a bowl game manually</summary><label>Bowl name</label><input id="bowlName" placeholder="Bowl name"><label>Away team</label><input id="bowlAway"><label>Home team</label><input id="bowlHome"><label>Kickoff (local)</label><input id="bowlKickoff" type="datetime-local"><button class="secondary full" id="bowlManual">Add matchup</button></details>'+
 '<label>Deadline for EVERYONE (local time)</label><input type="datetime-local" id="bowlDeadline" value="'+(admin?.deadline?dateInput(new Date(admin.deadline)):'')+'"><button class="full" id="bowlSave">Save draft bowl schedule</button><button class="secondary full" id="bowlPublish">Publish &amp; Send Push Invitations</button><p class="note">Publish only after verifying the complete matchups and deadline. All submissions will use the same locked schedule.</p><p id="bowlAdminMessage" class="note"></p>';
 const draftBox=box.querySelector('#bowlDraft');draftList(draftBox);
 commissionerDashboard(box,admin);
 box.querySelector('#bowlPreview').onclick=()=>openManagerPreview(draft,box.querySelector('#bowlDeadline').value);
 box.querySelector('#bowlImport').onclick=async()=>{
  const btn=box.querySelector('#bowlImport'),info=box.querySelector('#bowlImportInfo');btn.disabled=true;info.textContent='Checking ESPN postseason dates…';
  try{const incoming=await espnGames();if(!incoming.games.length)throw Error('No fully announced bowl matchups yet. Retry after Selection Sunday, or enter games manually.');
   if(draft.length&&!confirm('Replace your unsent draft with ESPN’s current postseason matchups?'))return;
   draft=[...incoming.games.filter(g=>!officialCFP.some(c=>Math.abs(Date.parse(c.kickoff)-Date.parse(g.kickoff))<60000&&(/playoff|cfp|national championship/i.test(g.bowl)||([c.away,c.home].includes(g.away)&&[c.away,c.home].includes(g.home))))),...officialCFP].sort(gameSort);draftList(draftBox);info.textContent='Found '+draft.length+' matchups'+(incoming.partial?' (ESPN returned a partial schedule; review carefully).':'. Review all games before publishing.');
  }catch(e){info.textContent=e.message}finally{btn.disabled=false}
 };
 box.querySelector('#bowlManual').onclick=()=>{
  const n=box.querySelector('#bowlName').value.trim(),a=box.querySelector('#bowlAway').value.trim(),h=box.querySelector('#bowlHome').value.trim(),v=box.querySelector('#bowlKickoff').value;
  if(!n||!a||!h||a.toLowerCase()===h.toLowerCase()||!v||new Date(v)<=new Date())return alert('Enter a valid bowl name, two teams and future kickoff.');
  draft.push({id:'manual-'+Date.now(),bowl:n,away:a,home:h,kickoff:new Date(v).toISOString()});draft.sort(gameSort);draftList(draftBox);box.querySelector('#bowlName').value='';box.querySelector('#bowlAway').value='';box.querySelector('#bowlHome').value='';
 };
 async function saveDraft(){const deadline=box.querySelector('#bowlDeadline').value,msg=box.querySelector('#bowlAdminMessage');if(!draft.length||!deadline||new Date(deadline)<=new Date())throw Error('Choose games and a future deadline.');if(draft.some(g=>new Date(g.kickoff)<=new Date(deadline)))throw Error('Deadline must be before the earliest kickoff.');await rpc('bpk_save_schedule',{p_season:season,p_games:draft.map(({id,bowl,away,home,kickoff})=>({id,bowl,away,home,kickoff})),p_deadline:new Date(deadline).toISOString()},true);msg.textContent='✓ Draft saved. No invitations have been sent.'}
 box.querySelector('#bowlSave').onclick=async()=>{try{await saveDraft()}catch(e){box.querySelector('#bowlAdminMessage').textContent=e.message}};
 box.querySelector('#bowlPublish').onclick=async()=>{
  const msg=box.querySelector('#bowlAdminMessage'),btn=box.querySelector('#bowlPublish');btn.disabled=true;
  try{
   await saveDraft();
   if(!confirm('Publish '+draft.length+' bowls for '+data.members.length+' managers? After publishing, teams, games and deadline cannot be changed without an administrative migration. Send private push invitations now?'))return;
   const created=await rpc('bpk_create_links',{p_season:season,p_members:data.members.map(m=>({id:m.id,name:m.name}))},true);
   links=created.map(x=>({id:x.id,name:x.name,url:link(x.token)}));sessionStorage.setItem('kingcup_bowl_links',JSON.stringify(links));
   await bowlDetail();toast('Bowl Pick’em published — push invitations queued');
  }catch(e){msg.textContent=e.message}finally{btn.disabled=false}
 };
}
function adminPublished(box,admin){
 const div=document.createElement('div');div.className='card';div.innerHTML='<h3>Commissioner — Bowl Pick’em</h3><p class="note">You can view submitted picks immediately; other managers see them only after the deadline. Scores count one point per correctly recorded winner.</p><div id="bowlStatus"></div><div id="bowlLinks"></div><button class="full" id="bowlSync">🔄 Sync Games &amp; Winners</button><p id="bowlResultMsg" class="note">Automatically save completed ESPN games and recalculate standings.</p><details><summary class="sectionhead">Manual result corrections</summary><div id="bowlResults"></div><button class="full" id="bowlSaveResults">Save selected winners</button></details><button class="secondary full" id="bowlFinalize">Finalize Bowl Pick’em places for KingCup</button><p class="note">Only use after every bowl is final. This automatically awards overall KingCup placing points through the existing scoring table.</p>';
 box.appendChild(div);
 const previewBtn=document.createElement('button');previewBtn.className='secondary full';previewBtn.textContent='Preview Manager Pick Sheet';previewBtn.onclick=()=>openManagerPreview(admin.games,admin.deadline);div.prepend(previewBtn);
 div.querySelector('#bowlStatus').remove();
 const linked=div.querySelector('#bowlLinks');
 linked.innerHTML='<h3>Push invitations</h3><p class="note">Private invitations are delivered automatically. No text links needed. Daily reminders stop when a manager submits.</p><details><summary class="sectionhead">Resend individual push invitation</summary>'+admin.members.map(m=>'<div class="item row between"><b>'+safe(m.name)+'</b><button class="secondary" data-bowl-resend="'+safe(m.id)+'">Resend push</button></div>').join('')+'</details>';
 linked.querySelectorAll('[data-bowl-resend]').forEach(b=>b.onclick=async()=>{if(!confirm('Reissue this manager’s private invitation and queue a push notification? Their saved picks will remain.'))return;try{await rpc('bpk_resend',{p_member_id:b.dataset.bowlResend,p_season:season},true);toast('Push invitation queued')}catch(e){alert(e.message)}});
 const results=div.querySelector('#bowlResults'),current={};
 function resultFields(){
  results.innerHTML=admin.games.map(g=>'<div class="item"><b>'+safe(g.bowl)+'</b><div class="note">'+safe(g.away)+' vs '+safe(g.home)+'</div><select data-bowl-result="'+safe(g.id)+'"><option value="">Not final</option>'+[g.away,g.home].map(t=>'<option value="'+safe(t)+'" '+((current[g.id]??g.winner)===t?'selected':'')+'>'+safe(t)+'</option>').join('')+'</select></div>').join('');
  results.querySelectorAll('select').forEach(el=>el.onchange=()=>{current[el.dataset.bowlResult]=el.value});
 }resultFields();
 div.querySelector('#bowlSync').onclick=async()=>{
 const btn=div.querySelector('#bowlSync'),msg=div.querySelector('#bowlResultMsg');btn.disabled=true;msg.textContent='Requesting ESPN results…';
 try{const j=await rpc('bpk_sync_now',{},true);msg.textContent='Requested '+j.queued+' ESPN dates; '+j.updated+' results processed. Results refresh automatically.';
 if(j.queued){await new Promise(r=>setTimeout(r,4000));const next=await rpc('bpk_sync_now',{},true);await bowlDetail();toast('ESPN sync: '+(j.updated+next.updated)+' results processed; pending responses continue automatically.');}else{await bowlDetail();toast('ESPN sync: '+j.updated+' results processed.');}
 }catch(e){msg.textContent=e.message}finally{btn.disabled=false}
 };
 div.querySelector('#bowlSaveResults').onclick=async()=>{
  const btn=div.querySelector('#bowlSaveResults'),msg=div.querySelector('#bowlResultMsg'),vals=[...results.querySelectorAll('select')].map(el=>({id:el.dataset.bowlResult,winner:el.value})).filter(x=>x.winner);
  btn.disabled=true;
  try{const j=await rpc('bpk_record_results',{p_season:season,p_results:vals},true);msg.textContent='Saved '+j.updated+' final winners.';await bowlDetail();toast('Bowl standings recalculated')}
  catch(e){msg.textContent=e.message}finally{btn.disabled=false}
 };
 const finalBtn=div.querySelector('#bowlFinalize');
 const event=data.events.find(x=>x.id==='e1');
 if(event?.status==='Final'){
 finalBtn.textContent='Reverse Finalization';
 finalBtn.onclick=async()=>{if(!confirm('Reopen Bowl Pick’em standings and remove its KingCup placing points? Saved picks and game results remain unchanged.'))return;event.results={};event.status='Live';await save();await bowlDetail()};
 const resend=document.createElement('button');resend.className='secondary full';resend.textContent='Send / Retry Final Rankings Push';resend.onclick=async()=>{try{await kcSendFinal(data,event);toast('Final rankings delivery checked');}catch(e){alert(e.message)}};finalBtn.after(resend);
 }else{
 finalBtn.textContent='End Season / Finalize Results';
 finalBtn.onclick=async()=>{
  try{
   const fresh=await rpc('bpk_admin_status',{p_season:season},true);
   if(Date.now()<Date.parse(fresh.deadline))throw Error('The picks deadline has not passed.');
   if(fresh.games.some(g=>g.id==='cfp-final')&&championshipTotal(fresh.games)==null)throw Error('Championship final score has not synced yet.');
   if(fresh.games.some(g=>!g.winner))throw Error('Some bowl games are not final yet.');
   const ranking=fresh.members.map(m=>({id:m.id,name:m.name,score:fresh.games.filter(g=>m.picks?.[g.id]===g.winner).length,gap:gap(m,fresh.games)})).sort(compare);
   if(!ranking.length||!event)throw Error('Missing managers or Bowl event.');
   const positions={};ranking.forEach(m=>{positions[m.id]={place:ranking.findIndex(x=>x.score===m.score&&x.gap===m.gap)+1}});
   const prospective={...event,results:positions,status:'Final'};const rows=kcFinalRows(data,prospective);
   if(!rows)throw Error('Invalid final rankings.');
   if(!confirm('Finalize Bowl Pick’em and send final rankings by push?\n\n'+rows.map(r=>(r.tied?'T-':'')+kcOrdinal(r.place)+' '+r.name+' — '+fmt(r.points)+' pts').join('\n')))return;
   event.results=positions;event.status='Final';await save();await bowlDetail();
  }catch(e){alert(e.message)}
 };
 }

}
let bowlLeaderboardRefreshing=false;
function updateBowlHTML(el,html){
 if(!el||el.dataset.refreshHTML===html)return;
 const descendants=[...el.querySelectorAll('*')];const scrolls=descendants.flatMap((x,i)=>x.scrollLeft?[{i,left:x.scrollLeft}]:[]);
 el.innerHTML=html;el.dataset.refreshHTML=html;
 const nodes=el.querySelectorAll('*');scrolls.forEach(x=>{if(nodes[x.i])nodes[x.i].scrollLeft=x.left});
}
setInterval(async()=>{
 const el=document.getElementById('bowlLiveLeaderboard');
 if(bowlLeaderboardRefreshing||chosen!=='e1'||tab!=='events'||!el||document.hidden)return;
 bowlLeaderboardRefreshing=true;
 try{
  const state=await rpc('bpk_public',{p_season:season});
  if(!state||!el.isConnected||chosen!=='e1'||tab!=='events')return;
  updateBowlHTML(document.getElementById('bowlTodayGames'),todayBowlGames(state));
  const html=leaderRows(state.members,state.games,state.locked);
  // Defer rebuilding expanded rows until the viewer collapses them.
  if(!el.querySelector('details[open]'))updateBowlHTML(el,html);
  const results=document.getElementById('bowlLiveResults');
  if(results&&!results.closest('details')?.open)updateBowlHTML(results,state.games.filter(g=>!isCFP(g)).map(g=>'<div class="item"><b>'+safe(g.bowl)+'</b><div class="note">'+safe(g.away)+' vs '+safe(g.home)+' · '+safe(stamp(g.kickoff))+'</div><div>'+safe(g.winner?'Winner: '+g.winner:'Awaiting final result')+'</div></div>').join(''));
  const bracket=document.getElementById('bowlLiveBracket');if(bracket&&!bracket.closest('details')?.open)updateBowlHTML(bracket,bracketView(state.games.filter(isCFP)));
  const count=document.getElementById('bowlSubmissionCount');if(count){const value=state.members.filter(m=>m.submitted).length+' of '+state.members.length+' submitted';if(count.textContent!==value)count.querySelector('b').textContent=value;}
  const status=document.getElementById('bowlLockStatus');if(status){const value=state.locked?'Picks are locked.':'Managers can still submit or update their picks.';if(status.textContent!==value)status.textContent=value;}
  const entry=document.getElementById('bowlMyPicksEntry');const anchor=state.locked?el:document.getElementById('bowlTodayGames');if(entry&&anchor&&anchor.nextElementSibling!==entry)anchor.after(entry);
  const btn=document.getElementById('bowlMyPicks');if(btn){const value='🏈 '+(state.locked?'View My Bowl Picks':'Make / Edit My Bowl Picks');if(btn.textContent!==value)btn.textContent=value;}
 }catch(err){console.warn('Bowl leaderboard refresh failed',err)}
 finally{bowlLeaderboardRefreshing=false}
},60000);
const bowlStyle=document.createElement('style');bowlStyle.textContent='.kc-bowl-manager-summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 0}.kc-bowl-manager-summary::-webkit-details-marker{display:none}.kc-bowl-manager-name{min-width:0;display:flex;flex-direction:column;gap:4px}.kc-bowl-manager-name small{font-size:12px;color:#aebfb4}.kc-bowl-manager-points{white-space:nowrap;display:flex;align-items:center;gap:11px;color:#e2ba63}.kc-bowl-manager-points span{font-size:20px;transition:transform .2s}.kc-bowl-manager[open] .kc-bowl-manager-points span{transform:rotate(180deg)}.kc-bowl-manager-picks{margin-top:8px;border-top:1px solid #365447;padding-top:8px}.kc-bowl-pick-detail{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:9px 0;border-bottom:1px solid #304b40}.kc-bowl-pick-detail span{flex:1;min-width:0}.kc-bowl-game-date{display:block;margin-top:3px;font-size:.85em;color:#aebfb4}.kc-bowl-pick-detail b{text-align:right;flex:1;min-width:0;overflow-wrap:anywhere}.kc-bowl-today-game{padding:12px 0;border-top:1px solid #365447}.kc-bowl-today-heading{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:9px}.kc-bowl-today-heading .note{white-space:nowrap;flex-shrink:0}.kc-bowl-today-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.kc-bowl-today-team{min-width:0;padding:10px 9px;background:#10231f;border:1px solid #365447;border-radius:10px;overflow-wrap:anywhere}.kc-bowl-today-team>b{display:block;color:#f0cd77}.kc-bowl-today-winner{border-color:#86d9a2}.kc-bowl-today-winner>b{color:#86d9a2}.kc-bowl-today-count{display:block;margin:4px 0 6px}.kc-bowl-today-managers{list-style:none;padding:0;margin:0;font-size:inherit}.kc-bowl-today-managers li{padding:3px 0;overflow-wrap:anywhere}.kc-bowl-today-empty{padding:3px 0}.kc-bowl-today-other{padding:8px 0 0}.kc-bowl-today-othergroup{margin-top:6px}.kc-bowl-today-othergroup>b{color:#aebfb4}.kc-bowl-live-score{display:table;color:#e2ba63;font-size:.85em;font-weight:600;margin:-3px 0 10px;padding:4px 0;text-decoration:underline;text-underline-offset:2px}';document.head.appendChild(bowlStyle);
const previous=detail;
detail=function(){if(chosen==='e1'&&tab==='events'){bowlDetail();return}return previous()};
})();