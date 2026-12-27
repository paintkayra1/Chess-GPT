const {initializeApp,applicationDefault}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
(async()=>{
 const uid=process.env.ADMIN_UID;
 if(!uid) throw new Error('ADMIN_UID environment variable is required.');
 initializeApp({credential:applicationDefault()});
 const auth=getAuth();
 const user=await auth.getUser(uid);
 if(user.displayName!=='paintkayra') throw new Error('The selected Firebase account displayName must be exactly paintkayra.');
 await auth.setCustomUserClaims(uid,{...(user.customClaims||{}),admin:true});
 console.log('Admin claim assigned only to paintkayra UID:',uid);
})().catch(e=>{console.error(e);process.exit(1);});
