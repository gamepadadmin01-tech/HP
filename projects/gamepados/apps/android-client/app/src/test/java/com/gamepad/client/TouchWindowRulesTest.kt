package com.gamepad.client

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** 2.2.0 and 2.2.1 crashed on Samsung phones because of the fast-touch window (31 Dec 2026). */
class TouchWindowRulesTest {
    @Test fun samsungNeverGetsTheWindow() {
        for (name in listOf("samsung", "Samsung", "SAMSUNG", " samsung ")) {
            assertFalse(name, TouchWindowRules.allowed(name, name, false))
            assertFalse(name, TouchWindowRules.allowed(name, "other", false))
            assertFalse(name, TouchWindowRules.allowed("other", name, false))
        }
    }

    @Test fun otherPhonesKeepTheFastTouches() {
        for ((maker, brand) in listOf("Xiaomi" to "POCO", "vivo" to "iQOO", "OnePlus" to "OnePlus", "Google" to "google", "motorola" to "motorola"))
            assertTrue(maker, TouchWindowRules.allowed(maker, brand, false))
        assertTrue("a phone without a name", TouchWindowRules.allowed(null, null, false))
    }

    @Test fun aPhoneThatCrashedOnceNeverGetsItAgain() = assertFalse(TouchWindowRules.allowed("Xiaomi", "POCO", true))

    @Test fun onlyThisCrashCounts() {
        assertEquals(true, TouchWindowRules.isWindowCrash(listOf("android.view.ViewRootImpl\$CalledFromWrongThreadException")))
        assertEquals(true, TouchWindowRules.isWindowCrash(listOf("java.lang.RuntimeException", "android.view.ViewRootImpl\$CalledFromWrongThreadException")))
        assertEquals(false, TouchWindowRules.isWindowCrash(listOf("java.lang.NullPointerException", "java.lang.OutOfMemoryError")))
        assertEquals(false, TouchWindowRules.isWindowCrash(emptyList()))
    }
}
