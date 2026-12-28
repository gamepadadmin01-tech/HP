import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import com.android.apksig.KeyConfig;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import java.util.Collections;
import java.util.Properties;

/** Local release helper. Only the compiled APK goes into the upload kit. */
public final class SignLoopi {
    // Verified against the direct GamepadOS 2.2.0 and CamOS 1.1.5 releases.
    private static final String SIGNER =
        "5b5537c6375e2373029be69ecdc27cd85b41c48482c74941312886f10367b7cc";

    private static void checkCertificate(X509Certificate certificate) throws Exception {
        byte[] bytes = MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded());
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format("%02x", b & 255));
        if (!SIGNER.contentEquals(hex)) throw new IllegalStateException("Unexpected release certificate");
    }

    private static String required(Properties config, String key) {
        String value = config.getProperty(key);
        if (value == null || value.isEmpty()) throw new IllegalStateException("Missing setting " + key);
        return value;
    }

    public static void main(String[] args) throws Exception {
        Path project = Path.of(args[0]);
        File input = new File(args[1]);
        File output = new File(args[2]);
        Properties config = new Properties();
        try (var stream = Files.newInputStream(project.resolve("local.properties"))) {
            config.load(stream);
        }
        String alias = required(config, "key.alias");
        char[] storePassword = required(config, "keystore.password").toCharArray();
        char[] keyPassword = required(config, "key.password").toCharArray();
        config.clear();
        try {
            KeyStore store = KeyStore.getInstance(project.resolve("app/release.keystore").toFile(), storePassword);
            X509Certificate cert = (X509Certificate)store.getCertificate(alias);
            if (cert == null) throw new IllegalStateException("Missing release certificate");
            checkCertificate(cert);
            cert.checkValidity();
            PrivateKey key = (PrivateKey)store.getKey(alias, keyPassword);
            var signer = new ApkSigner.SignerConfig.Builder("LOOPI", new KeyConfig.Jca(key),
                Collections.singletonList(cert)).build();
            new ApkSigner.Builder(Collections.singletonList(signer))
                .setInputApk(input).setOutputApk(output).setV4SigningEnabled(false)
                .build().sign();
        } finally {
            Arrays.fill(storePassword, (char)0);
            Arrays.fill(keyPassword, (char)0);
        }
        var result = new ApkVerifier.Builder(output).build().verify();
        if (!result.isVerified() || result.getSignerCertificates().size() != 1)
            throw new IllegalStateException("APK signature verification failed");
        checkCertificate(result.getSignerCertificates().get(0));
        System.out.println("Verified shared release signer SHA-256 " + SIGNER);
    }
}
