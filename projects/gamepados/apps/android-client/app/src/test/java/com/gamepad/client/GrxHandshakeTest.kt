package com.gamepad.client

import com.google.crypto.tink.subtle.X25519
import org.junit.Assert.*
import org.junit.Test

// The start of the encrypted connection. The phone takes the server's answer from any device on the network, and native
// code makes the call, so a broken answer must come back as "no" and never as an exception: that ended the app until
// 2026-12-25 (a 65-byte frame of zeros was enough).
class GrxHandshakeTest {
    private val psk = GrxCrypto.pskFromPairingKey("00112233445566778899aabbccddeeff")

    /** What the PC server answers to this hello. */
    private fun serverHello(hello: ByteArray, key: ByteArray): ByteArray {
        val clientPub = hello.copyOfRange(1, 33)
        val priv = X25519.generatePrivateKey(); val pub = X25519.publicFromPrivate(priv)
        val th = GrxCrypto.transcriptHash(clientPub, pub, GrxCrypto.GRX_LTID)
        val k = GrxCrypto.deriveKeys(X25519.computeSharedSecret(priv, clientPub), key, th)
        return byteArrayOf(GrxCrypto.T_SHELLO.toByte()) + pub + GrxCrypto.confirmTag(k.confirm, th, 'S'.code.toByte())
    }

    @Test fun aBrokenAnswerIsRefusedAndAGoodOneStillWorks() {
        val s = GrxCrypto.ClientSession(psk, GrxCrypto.GRX_LTID)
        val hello = s.hello()
        val zeros = ByteArray(65).also { it[0] = GrxCrypto.T_SHELLO.toByte() }
        assertNull(s.handleServerHello(zeros))
        assertFalse(s.established)
        assertNotNull(s.handleServerHello(serverHello(hello, psk)))
        assertTrue(s.established)
        assertEquals(GrxCrypto.WIRE_LEN, s.seal(ByteArray(GrxCrypto.PLAINTEXT_LEN)).size)
    }

    @Test fun noAnswerOfAnyKindThrows() {
        val s = GrxCrypto.ClientSession(psk, GrxCrypto.GRX_LTID); s.hello()
        val rnd = java.util.Random(7)
        val ones = ByteArray(65) { 0xFF.toByte() }.also { it[0] = GrxCrypto.T_SHELLO.toByte() }
        val one = ByteArray(65).also { it[0] = GrxCrypto.T_SHELLO.toByte(); it[1] = 1 }   // the point "1": also useless
        val frames = listOf(ByteArray(0), byteArrayOf(GrxCrypto.T_SHELLO.toByte()), ByteArray(64), ones, one) +
            (0 until 200).map { ByteArray(rnd.nextInt(120)).also { b -> rnd.nextBytes(b); if (b.isNotEmpty()) b[0] = GrxCrypto.T_SHELLO.toByte() } }
        for (f in frames) assertNull(s.handleServerHello(f))
        assertFalse(s.established)
    }

    @Test fun anotherPairingKeyIsRefused() {
        val s = GrxCrypto.ClientSession(psk, GrxCrypto.GRX_LTID)
        assertNull(s.handleServerHello(serverHello(s.hello(), GrxCrypto.pskFromPairingKey("ffeeddccbbaa99887766554433221100"))))
        assertFalse(s.established)
    }
}
