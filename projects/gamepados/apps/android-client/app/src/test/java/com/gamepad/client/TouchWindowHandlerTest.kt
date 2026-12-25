package com.gamepad.client

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Test

/**
 * Every View has a `handler` of its own, and it is null once the view is off the screen. Inside TouchWindow's views the
 * plain name `handler` meant that one, so the app crashed about every eighth time it was left with a controller open
 * (codes 85 and 86, found on the owner's phone on 2026-12-24). The compiler does not warn about it, so this looks into the
 * compiled classes: none of them may ask a view for its handler.
 */
class TouchWindowHandlerTest {
    @Test
    fun theTouchWindowNeverUsesAViewsOwnHandler() {
        for (name in listOf("TouchWindow", "TouchWindow\$Root", "TouchWindow\$PadLayer", "TouchWindow\$PageLayer")) {
            val file = javaClass.classLoader!!.getResourceAsStream("com/gamepad/client/$name.class")
            assertNotNull("class $name was not found; renamed? Then change this test too", file)
            val code = String(file!!.use { it.readBytes() }, Charsets.ISO_8859_1)
            assertFalse("$name uses the view's own handler (null off the screen)", code.contains("getHandler"))
        }
    }
}
