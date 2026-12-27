const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
initializeApp();
const db=getFirestore();
function requirePaintkayra(request,user){
 if(!request.auth) throw new HttpsError('unauthenticated','Önce giriş yapmalısın.');
 if(user.customClaims?.admin!==true || user.displayName!=='paintkayra') throw new HttpsError('permission-denied','Üyelik verme yetkisi yalnızca paintkayra hesabındadır.');
}
exports.ensureAdminMembership=onCall({region:'europe-west1'},async(request)=>{
 if(!request.auth) throw new HttpsError('unauthenticated','Önce giriş yapmalısın.');
 const caller=await getAuth().getUser(request.auth.uid);
 requirePaintkayra(request,caller);
 await db.doc('memberships/'+caller.uid).set({active:true,grantedBy:'system',grantedAt:FieldValue.serverTimestamp(),type:'lifetime'});
 return {ok:true};
});
exports.grantMembership=onCall({region:'europe-west1'},async(request)=>{
 if(!request.auth) throw new HttpsError('unauthenticated','Önce giriş yapmalısın.');
 const caller=await getAuth().getUser(request.auth.uid);
 requirePaintkayra(request,caller);
 const email=String(request.data?.email||'').trim().toLowerCase();
 if(!email) throw new HttpsError('invalid-argument','Üye olacak hesabın e-posta adresini gir.');
 let target;
 try {target=await getAuth().getUserByEmail(email);}
 catch {throw new HttpsError('not-found','Bu e-posta ile kayıtlı hesap bulunamadı.');}
 await db.doc('memberships/'+target.uid).set({active:true,grantedBy:'paintkayra',grantedAt:FieldValue.serverTimestamp(),type:'lifetime'});
 return {ok:true,message:email+' hesabına süresiz üyelik verildi.'};
});