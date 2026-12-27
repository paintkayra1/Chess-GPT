const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
initializeApp();
const db=getFirestore();
exports.grantMembership=onCall({region:'europe-west1'},async(request)=>{
 if(!request.auth) throw new HttpsError('unauthenticated','Önce giriş yapmalısın.');
 const caller=await getAuth().getUser(request.auth.uid);
 if(caller.customClaims?.admin!==true || caller.displayName!=='paintkayra') throw new HttpsError('permission-denied','Üyelik verme yetkisi yalnızca paintkayra hesabındadır.');
 const email=String(request.data?.email||'').trim().toLowerCase();
 if(!email) throw new HttpsError('invalid-argument','Üye olacak hesabın e-posta adresini gir.');
 let target; try {target=await getAuth().getUserByEmail(email);} catch {throw new HttpsError('not-found','Bu e-posta ile kayıtlı hesap bulunamadı.');}
 await db.doc('memberships/'+target.uid).set({active:true,grantedBy:'paintkayra',grantedAt:FieldValue.serverTimestamp(),type:'lifetime'});
 return {ok:true,message:email+' hesabına süresiz üyelik verildi.'};
});