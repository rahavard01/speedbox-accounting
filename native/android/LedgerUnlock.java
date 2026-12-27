package ir.speedbox.accounting;

import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name="LedgerUnlock")
public final class LedgerUnlock extends Plugin {
 private boolean supported(){
  return Build.VERSION.SDK_INT>=30 && getContext().getSystemService(BiometricManager.class)
    .canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)==BiometricManager.BIOMETRIC_SUCCESS;
 }
 private String alias(PluginCall c){
  String name=c.getString("name","");
  if(!name.matches("[a-z0-9._-]{3,64}"))throw new IllegalArgumentException();
  return "moneybox.lock."+name;
 }
 @PluginMethod public void available(PluginCall call){
  JSObject r=new JSObject();r.put("ready",supported());call.resolve(r);
 }
 @PluginMethod public void remove(PluginCall call){
  try{KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry(alias(call));call.resolve();}
  catch(Exception e){call.reject("حذف کلید دستگاه انجام نشد");}
 }
 @PluginMethod public void protect(PluginCall call){run(call,true);}
 @PluginMethod public void open(PluginCall call){run(call,false);}
 private void run(PluginCall call,boolean create){
  if(!supported()){call.reject("ورود بیومتریک در دسترس نیست");return;}
  getActivity().runOnUiThread(()->{
   try{
    String alias=alias(call);
    Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
    if(create){
     KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
     kg.init(new KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setUserAuthenticationRequired(true).setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG)
      .setInvalidatedByBiometricEnrollment(true).build());
     cipher.init(Cipher.ENCRYPT_MODE,kg.generateKey());
    }else{
     KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
     cipher.init(Cipher.DECRYPT_MODE,ks.getKey(alias,null),new GCMParameterSpec(128,Base64.decode(call.getString("iv"),Base64.NO_WRAP)));
    }
    BiometricPrompt prompt=new BiometricPrompt.Builder(getActivity()).setTitle("MONEYBOX")
     .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
     .setNegativeButton("انصراف",getContext().getMainExecutor(),(d,w)->call.reject("لغو شد")).build();
    prompt.authenticate(new BiometricPrompt.CryptoObject(cipher),new CancellationSignal(),getContext().getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
     @Override public void onAuthenticationError(int code,CharSequence msg){call.reject("احراز هویت انجام نشد");}
     @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){
      try{
       Cipher c=result.getCryptoObject().getCipher();JSObject out=new JSObject();
       if(create){
        out.put("iv",Base64.encodeToString(c.getIV(),Base64.NO_WRAP));
        out.put("cipher",Base64.encodeToString(c.doFinal(call.getString("password").getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP));
       }else out.put("password",new String(c.doFinal(Base64.decode(call.getString("cipher"),Base64.NO_WRAP)),StandardCharsets.UTF_8));
       call.resolve(out);
      }catch(Exception e){call.reject("با رمز عبور وارد شوید");}
     }
    });
   }catch(Exception e){call.reject("ورود با رمز عبور لازم است");}
  });
 }
}
