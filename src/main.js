import { Chess } from "chess.js";
import { initializeApp } from "firebase/app";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, updateProfile } from "firebase/auth";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import "./style.css";

const $ = s => document.querySelector(s);
const cfg={apiKey:import.meta.env.VITE_FIREBASE_API_KEY||"",authDomain:import.meta.env.VITE_FIREBASE_AUTH_DOMAIN||"",projectId:import.meta.env.VITE_FIREBASE_PROJECT_ID||"",appId:import.meta.env.VITE_FIREBASE_APP_ID||""};
const configured=Object.values(cfg).every(Boolean);
let auth,db,functions,user=null,isMember=false,isAdmin=false;
if(configured){const app=initializeApp(cfg);auth=getAuth(app);db=getFirestore(app);functions=getFunctions(app,"europe-west1");}
let chess=new Chess(),selected=null,botEnabled=true,botLevel="easy",botBusy=false,rushTimer=null,rushLeft=180,rushScore=0,rushStreak=0,puzzleNo=0,rushMode=false;
const puzzles=[
 {fen:"r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5",move:"c4f7",title:"F7 karesindeki taktik fırsatı bul."},
 {fen:"r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7",move:"c4f7",title:"Beyaz için güçlü şah çekişi bul."},
 {fen:"r2q1rk1/ppp2ppp/2npbn2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8",move:"c4f7",title:"F7 noktasını hedefle."},
 {fen:"r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5",move:"c4f7",title:"Gelişim üstünlüğünü taktik hamleye çevir."},
 {fen:"r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 5",move:"c4f7",title:"Şah kanadındaki zayıflığı bul."},
 {fen:"r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7",move:"c4f7",title:"Rakibin şahını hedef al."},
 {fen:"r2q1rk1/ppp2ppp/2npbn2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 8",move:"c4f7",title:"Merkezdeki taktik fırsatı yakala."}
];
function glyph(p){const g={wk:"♔",wq:"♕",wr:"♖",wb:"♗",wn:"♘",wp:"♙",bk:"♚",bq:"♛",br:"♜",bb:"♝",bn:"♞",bp:"♟︎"};return g[p.color+p.type]||"";}
function render(){
 const legal=chess.moves({verbose:true}),files="abcdefgh",html=[];
 for(let r=7;r>=0;r--)for(let c=0;c<8;c++){const sq=files[c]+(r+1),p=chess.get(sq),target=selected&&legal.some(m=>m.from===selected&&m.to===sq);html.push('<button class="square '+(((r+c)%2)?"light":"dark")+(selected===sq?" selected":"")+(target?" target":"")+'" data-square="'+sq+'">'+(p?glyph(p):"")+'</button>');}
 $("#board").innerHTML=html.join("");
 $("#turn").textContent=chess.isCheckmate()?"Şah mat!":chess.isDraw()?"Berabere":(chess.turn()==="w"?"Beyazın sırası":"Siyahın sırası")+(chess.isCheck()?" · Şah":"");
 const hist=chess.history();$("#moves").textContent=hist.length?hist.map((m,i)=>i%2===0?(Math.floor(i/2)+1)+". "+m:" "+m).join(""):"Henüz hamle yok.";
 $("#undo").disabled=!hist.length;
}
function botMove(){
 if(botBusy||chess.isGameOver()||chess.turn()!=="b"||rushMode)return;botBusy=true;
 const ms=chess.moves({verbose:true});if(ms.length){let pick;
 if(botLevel==="easy")pick=ms[Math.floor(Math.random()*ms.length)];
 else{const val={p:1,n:3,b:3,r:5,q:9,k:100};ms.sort((a,b)=>((b.captured?val[b.captured]:0)+(b.san.includes("#")?100:0)+(b.san.includes("+")?1:0)+Math.random()*(botLevel==="medium"?1.5:.4))-((a.captured?val[a.captured]:0)+(a.san.includes("#")?100:0)+(a.san.includes("+")?1:0)));pick=ms[0];}
 chess.move(pick);render();}
 botBusy=false;
}
function playMove(from,to,promotion="q"){
 try{const m=chess.move({from,to,promotion});selected=null;render();if(!rushMode&&botEnabled&&chess.turn()==="b"&&!chess.isGameOver())setTimeout(botMove,350);return m;}catch{return null;}
}
function loadPuzzle(){const p=puzzles[puzzleNo++%puzzles.length];chess.load(p.fen);selected=null;$("#puzzle-title").textContent=p.title;$("#puzzle-feedback").textContent="Tahtada doğru hamleyi yap.";render();}
function finishRush(){clearInterval(rushTimer);rushTimer=null;rushMode=false;$("#puzzle-title").textContent="Yarış bitti! Puanın: "+rushScore;$("#puzzle-feedback").textContent="Doğru cevap serin: "+rushStreak;chess.reset();selected=null;render();}
$("#app").innerHTML=`
<header><div class="brand">♟ Chess <span>GPT</span></div><button id="account-open" class="ghost">Hesap / Üyelik</button></header>
<main><section class="game-panel"><div class="panel-heading"><div><h1>Satranç</h1><p id="turn">Beyazın sırası</p></div><span class="tag">Çevrim dışı oyun</span></div>
<div class="board-wrap"><div id="board" class="board" aria-label="Satranç tahtası"></div></div>
<div class="controls"><button id="new-game">Yeni oyun</button><button id="undo" class="secondary">Geri al</button><label class="bot-toggle"><input id="bot-toggle" type="checkbox" checked> Botla oyna</label><select id="bot-level"><option value="easy">Kolay</option><option value="medium">Orta</option><option value="hard">Zor</option></select></div></section>
<aside class="side-panel"><nav><button class="nav active" data-page="play">Oyun</button><button class="nav" data-page="puzzles">Bulmaca Yarışı</button><button class="nav" data-page="account">Üyelik</button></nav>
<section id="page-play" class="page"><h2>Hamleler</h2><div id="moves" class="moves">Henüz hamle yok.</div><p class="muted">Taşını seç, hedef kareye dokun. Rok, şah, mat, geçerken alma ve terfi kuralları desteklenir.</p></section>
<section id="page-puzzles" class="page hidden"><h2>⚡ Bulmaca Yarışı</h2><p class="muted">Çatal, açmaz, şiş, çifte saldırı ve mat taktiklerini çöz. Doğru hamle puan ve seri kazandırır.</p><label class="muted">Yarış süresi <select id="rush-duration"><option value="180">3 dakika</option><option value="300">5 dakika</option><option value="600">10 dakika</option></select></label><div class="stats"><div><small>Süre</small><b id="rush-clock">03:00</b></div><div><small>Puan</small><b id="rush-score">0</b></div><div><small>Seri</small><b id="rush-streak">0</b></div></div><p id="puzzle-title" class="puzzle-title">Yarışmayı başlat.</p><button id="rush-start">Yarışı başlat</button><div id="puzzle-feedback" class="muted"></div></section>
<section id="page-account" class="page hidden"><h2>Hesap ve üyelik</h2><div id="auth-status" class="muted">Giriş yapılmadı.</div><div id="auth-form"><label>E-posta<input id="email" type="email" autocomplete="email" placeholder="ornek@mail.com"></label><label>Şifre<input id="password" type="password" autocomplete="new-password" minlength="8" placeholder="En az 8 karakter"></label><label>Kullanıcı adı<input id="username" maxlength="20" placeholder="Kullanıcı adı"></label><div class="controls"><button id="register">Kayıt ol</button><button id="login" class="secondary">Giriş yap</button></div></div><button id="logout" class="secondary hidden">Çıkış yap</button><div id="member-box" class="member-box">Üyelik durumu: Ücretsiz</div><div id="grant-box" class="hidden"><h3>Üyelik ver</h3><label>Oyuncunun e-posta adresi<input id="grant-email" type="email" placeholder="oyuncu@mail.com"></label><button id="grant-membership">Süresiz üyelik ver</button><p class="muted">Bu işlem yalnızca yetkili paintkayra hesabında çalışır.</p></div><p id="auth-note" class="muted"></p></section></aside></main>`;
render();
$("#board").addEventListener("click",e=>{
 const btn=e.target.closest("[data-square]");if(!btn||botBusy||chess.isGameOver())return;const sq=btn.dataset.square,p=chess.get(sq);
 if(selected){const candidates=chess.moves({square:selected,verbose:true}).filter(m=>m.to===sq);
  if(candidates.length){if(candidates.some(m=>m.promotion)){const choice=prompt("Terfi: q=Vezir, r=Kale, b=Fil, n=At","q");const promo=["q","r","b","n"].includes(choice)?choice:"q";const m=playMove(selected,sq,promo);if(rushMode)checkPuzzle(m);}else{const m=playMove(selected,sq);if(rushMode)checkPuzzle(m);}return;}
 }
 selected=p&&p.color===chess.turn()?sq:null;render();
});
function checkPuzzle(m){if(!m||!rushMode)return;const p=puzzles[(puzzleNo-1)%puzzles.length],uci=m.from+m.to+(m.promotion||"");if(uci===p.move){rushScore+=10+2*rushStreak;rushStreak++;$("#puzzle-feedback").textContent="Doğru! +" +(10+2*(rushStreak-1));$("#rush-score").textContent=rushScore;$("#rush-streak").textContent=rushStreak;loadPuzzle();}else{rushStreak=0;$("#rush-streak").textContent="0";$("#puzzle-feedback").textContent="Yanlış hamle. Tekrar dene.";chess.load(p.fen);selected=null;render();}}
$("#new-game").onclick=()=>{rushMode=false;clearInterval(rushTimer);chess.reset();selected=null;render();};
$("#undo").onclick=()=>{if(chess.history().length){chess.undo();if(botEnabled&&chess.turn()==="b"&&chess.history().length)chess.undo();selected=null;render();}};
$("#bot-toggle").onchange=e=>botEnabled=e.target.checked;
$("#bot-level").onchange=e=>botLevel=e.target.value;
document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>{document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".page").forEach(x=>x.classList.toggle("hidden",x.id!=="page-"+b.dataset.page));});
$("#account-open").onclick=()=>document.querySelector('[data-page="account"]').click();
$("#rush-start").onclick=()=>{clearInterval(rushTimer);rushMode=true;rushLeft=Number($("#rush-duration").value)||180;rushScore=0;rushStreak=0;$("#rush-clock").textContent="03:00";$("#rush-score").textContent="0";$("#rush-streak").textContent="0";loadPuzzle();rushTimer=setInterval(()=>{rushLeft--;$("#rush-clock").textContent=String(Math.floor(rushLeft/60)).padStart(2,"0")+":"+String(rushLeft%60).padStart(2,"0");if(rushLeft<=0)finishRush();},1000);};
async function refreshUser(u){user=u;if(!u){isMember=false;isAdmin=false;$("#auth-status").textContent="Giriş yapılmadı.";$("#auth-form").classList.remove("hidden");$("#logout").classList.add("hidden");$("#grant-box").classList.add("hidden");$("#member-box").textContent="Üyelik durumu: Ücretsiz";return;}
 $("#auth-status").textContent="Giriş yapıldı: "+u.email;$("#auth-form").classList.add("hidden");$("#logout").classList.remove("hidden");
 try{const token=await u.getIdTokenResult(true);isAdmin=token.claims.admin===true;if(isAdmin){await httpsCallable(functions,"ensureAdminMembership")();}const snap=await getDoc(doc(db,"memberships",u.uid));isMember=snap.exists()&&snap.data().active===true;}catch(e){$("#auth-note").textContent="Üyelik bilgisi alınamadı: "+e.message;}
 $("#member-box").textContent="Üyelik durumu: "+(isMember?"Süresiz üye":"Ücretsiz")+(isAdmin?" · paintkayra yetkisi":"");$("#grant-box").classList.toggle("hidden",!isAdmin);
}
if(configured){
 onAuthStateChanged(auth,refreshUser);
 $("#register").onclick=async()=>{try{const name=$("#username").value.trim();if(name.length<3)throw Error("Kullanıcı adı en az 3 karakter olmalı.");const cred=await createUserWithEmailAndPassword(auth,$("#email").value,$("#password").value);await updateProfile(cred.user,{displayName:name});$("#auth-note").textContent="Hesap oluşturuldu. paintkayra yetkisi otomatik verilmez.";await refreshUser(cred.user);}catch(e){$("#auth-note").textContent=e.message;}};
 $("#login").onclick=async()=>{try{const c=await signInWithEmailAndPassword(auth,$("#email").value,$("#password").value);$("#auth-note").textContent="Giriş başarılı.";await refreshUser(c.user);}catch(e){$("#auth-note").textContent=e.message;}};
 $("#logout").onclick=()=>signOut(auth);
 $("#grant-membership").onclick=async()=>{try{const call=httpsCallable(functions,"grantMembership"),res=await call({email:$("#grant-email").value.trim()});$("#auth-note").textContent=res.data.message||"Süresiz üyelik verildi.";}catch(e){$("#auth-note").textContent=e.message;}};
}else{$("#auth-note").textContent="Gerçek hesap ve üyelik için Firebase yapılandırması gereklidir. Oyun ve bulmaca çevrim dışı çalışır.";}
