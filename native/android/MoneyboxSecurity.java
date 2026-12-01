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
import java.security.KeyStore;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "MoneyboxSecurity")
public class MoneyboxSecurity extends Plugin {
    private static final String PREFIX = "moneybox.quick.";
    private boolean prompting = false;
    private static final int FLAGS = BiometricManager.Authenticators.BIOMETRIC_STRONG
            | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    private boolean available() {
        if (Build.VERSION.SDK_INT < 30) return false;
        BiometricManager manager = getContext().getSystemService(BiometricManager.class);
        return manager != null && manager.canAuthenticate(FLAGS) == BiometricManager.BIOMETRIC_SUCCESS;
    }
    private KeyStore store() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        return ks;
    }
    private boolean validAlias(String alias) {
        return alias != null && alias.matches("moneybox\\.quick\\.[a-f0-9-]{36}");
    }
    private void remove(String alias) {
        if (!validAlias(alias)) return;
        try { store().deleteEntry(alias); } catch (Exception ignored) {}
    }
    private static String encode(byte[] bytes) { return Base64.encodeToString(bytes, Base64.NO_WRAP); }
    private static byte[] decode(String value) { return Base64.decode(value, Base64.NO_WRAP); }
    @PluginMethod public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", available());
        call.resolve(result);
    }
    @PluginMethod public void forget(PluginCall call) {
        remove(call.getString("alias"));
        call.resolve();
    }
    @PluginMethod public void enroll(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!available() || prompting) { call.reject("تأیید هویت امن دستگاه در دسترس نیست"); return; }
            String alias = PREFIX + UUID.randomUUID().toString();
            byte[] secret = new byte[32];
            try {
                new SecureRandom().nextBytes(secret);
                KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
                generator.init(new KeyGenParameterSpec.Builder(alias,
                        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                        .setKeySize(256)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .setUserAuthenticationRequired(true)
                        .setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG
                                | KeyProperties.AUTH_DEVICE_CREDENTIAL)
                        .setRandomizedEncryptionRequired(true)
                        .build());
                SecretKey key = generator.generateKey();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, key);
                authenticate(call, cipher, alias, secret, true);
            } catch (Exception e) {
                Arrays.fill(secret, (byte)0);
                remove(alias);
                prompting = false;
                call.reject("ساخت کلید امن دستگاه ممکن نشد؛ از رمز اصلی استفاده کنید");
            }
        });
    }
    @PluginMethod public void recover(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String alias = call.getString("alias");
            if (!available() || prompting || !validAlias(alias)) {
                call.reject("کلید امن دستگاه در دسترس نیست؛ از رمز اصلی استفاده کنید"); return;
            }
            try {
                byte[] iv = decode(call.getString("iv", ""));
                byte[] ct = decode(call.getString("ciphertext", ""));
                if (iv.length != 12 || ct.length != 48) throw new IllegalArgumentException();
                SecretKey key = (SecretKey) store().getKey(alias, null);
                if (key == null) throw new IllegalArgumentException();
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
                authenticate(call, cipher, alias, ct, false);
            } catch (Exception e) {
                prompting = false;
                call.reject("کلید امن دستگاه معتبر نیست؛ از رمز اصلی استفاده کنید");
            }
        });
    }
    private void authenticate(PluginCall call, Cipher cipher, String alias, byte[] input, boolean enrolling) {
        prompting = true;
        BiometricPrompt prompt = new BiometricPrompt.Builder(getActivity())
                .setTitle("MONEYBOX")
                .setSubtitle("برای باز کردن امن دفتر هویت خود را تأیید کنید")
                .setAllowedAuthenticators(FLAGS)
                .setConfirmationRequired(true)
                .build();
        prompt.authenticate(new BiometricPrompt.CryptoObject(cipher), new CancellationSignal(),
                getActivity().getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationError(int code, CharSequence error) {
                prompting = false;
                Arrays.fill(input, (byte)0);
                if (enrolling) remove(alias);
                call.reject("تأیید هویت انجام نشد؛ از رمز اصلی استفاده کنید");
            }
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult auth) {
                byte[] output = null;
                try {
                    Cipher verified = auth.getCryptoObject() == null ? null : auth.getCryptoObject().getCipher();
                    if (verified == null) throw new IllegalStateException();
                    output = verified.doFinal(input);
                    JSObject response = new JSObject();
                    if (enrolling) {
                        response.put("alias", alias);
                        response.put("iv", encode(verified.getIV()));
                        response.put("ciphertext", encode(output));
                        response.put("secret", encode(input));
                    } else {
                        if (output.length != 32) throw new IllegalStateException();
                        response.put("secret", encode(output));
                    }
                    call.resolve(response);
                } catch (Exception e) {
                    if (enrolling) remove(alias);
                    call.reject("باز کردن کلید امن ممکن نشد؛ از رمز اصلی استفاده کنید");
                } finally {
                    prompting = false;
                    Arrays.fill(input, (byte)0);
                    if (output != null) Arrays.fill(output, (byte)0);
                }
            }
        });
    }
}
