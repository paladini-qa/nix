package com.nix.finance

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class SupabaseTest {
    private val session = """{"user":{"id":"owner"},"access_token":"valid","refresh_token":"refresh","expires_in":3600}"""
    private val entry = Entry("row", "Café", 305, false, "Food", "Pix", LocalDate.parse("2026-03-01"))

    @Test fun refreshesSessionAndPaginatesWithinTheSignedInAccount() {
        var pages = 0
        val api = Supabase { path, verb, body, token ->
            when {
                path.endsWith("grant_type=password") -> {
                    assertEquals("POST", verb)
                    assertEquals("", token)
                    assertEquals("test@example.com", body!!.getString("email"))
                    session.replace("3600", "10")
                }
                path.endsWith("grant_type=refresh_token") -> {
                    assertEquals("", token)
                    assertEquals("refresh", body!!.getString("refresh_token"))
                    session.replace("valid", "renewed")
                }
                path.startsWith("/auth/v1/logout") -> {
                    assertEquals("renewed", token)
                    assertTrue(path.endsWith("scope=local"))
                    ""
                }
                else -> {
                    assertEquals("renewed", token)
                    assertTrue("user_id=eq.owner" in path)
                    when {
                        path.contains("user_settings") -> """[{"categories_expense":["Food"]}]"""
                        pages++ == 0 -> """[${entry.payload().put("id", "row")}]"""
                        else -> {
                            assertTrue("and(date.eq.2026-03-01,id.lt.row)" in path)
                            "[]"
                        }
                    }
                }
            }
        }
        api.login("test@example.com", "example")
        val data = api.load()
        assertEquals(listOf(entry), data.entries)
        assertEquals(listOf("Food"), data.expense)
        assertEquals(2, pages)
        api.logout()
        assertEquals(401, assertThrows(RequestError::class.java) { api.load() }.status)
    }

    @Test fun scopesWritesAndRejectsMissingRows() {
        val api = Supabase { path, verb, body, token ->
            when {
                path.startsWith("/auth/") -> session
                verb == "POST" -> {
                    assertEquals("owner", body!!.getString("user_id"))
                    assertEquals(entry.id, body.getString("id"))
                    assertFalse(body.getBoolean("is_paid"))
                    "[$body]"
                }
                else -> {
                    assertEquals("valid", token)
                    assertTrue("id=eq.row&user_id=eq.owner&status=eq.a_vista" in path)
                    if (verb == "DELETE") "[]" else {
                        assertEquals("PATCH", verb)
                        """[${body!!.put("id", "row")}]"""
                    }
                }
            }
        }
        api.login("test@example.com", "example")
        assertEquals(entry, api.write(entry, create = true, delete = false))
        assertTrue(api.write(entry.copy(paid = true), create = false, delete = false).paid)
        assertEquals(409, assertThrows(RequestError::class.java) {
            api.write(entry, create = false, delete = true)
        }.status)
        assertThrows(IllegalArgumentException::class.java) {
            api.write(entry.copy(shared = true), create = false, delete = true)
        }
    }
}
