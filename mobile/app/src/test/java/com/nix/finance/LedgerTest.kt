package com.nix.finance

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class LedgerTest {
    private val jan = YearMonth.of(2026, 1)
    private val card = Method("Visa", 25, 5)
    private val entry = Entry("one", "Internet", 9990, false, "Moradia", "Visa", jan.atDay(31))

    @Test fun moneyIsExact() {
        for (value in listOf("R$ 1.234,56", "1,234.56", "1234,56", "1234.56")) {
            assertEquals(123456L, parseCents(value))
        }
        assertEquals(9L, parseCents(",09"))
        for (value in listOf("0", "-1", "99999999999", "1,2,3", "12.3456", "NaN", "1e3")) {
            assertNull(parseCents(value))
        }
    }

    @Test fun cardClosingDayIsInclusive() {
        assertEquals("2026-02-05", card.invoice(jan.atDay(25)).toString())
        assertEquals("2026-03-05", card.invoice(jan.atDay(26)).toString())
        assertEquals("2026-02-28", Method("X", 10, 31).invoice(entry.date).toString())
        assertEquals("2027-02-05", card.invoice(LocalDate.parse("2026-12-26")).toString())
    }

    @Test fun storedInvoiceOverridesCurrentConfig() {
        val ledger = Ledger(listOf(entry.copy(invoice = jan.atDay(31))), methods = listOf(card))
        assertEquals(1, ledger.month(jan).size)
        assertTrue(ledger.month(jan.plusMonths(2)).isEmpty())
    }

    @Test fun projectionsRespectOverridesAndExclusions() {
        val feb = jan.plusMonths(1)
        val change = Change(1500, true)
        val series = entry.copy(frequency = "monthly", excluded = setOf(jan.atDay(31)),
            changes = mapOf(feb.atEndOfMonth() to change))
        val ledger = Ledger(listOf(series))
        assertTrue(ledger.month(jan).isEmpty())
        val row = ledger.month(feb).single()
        assertEquals(1500L, row.cents)
        assertTrue(row.paid)
        assertFalse(row.editable)
        assertFalse(ledger.month(feb.plusMonths(1)).single().paid)
    }

    @Test fun statementCanContainTwoMonthlyOccurrences() {
        val ledger = Ledger(listOf(entry.copy(frequency = "monthly")), methods = listOf(Method("Visa", 28, 5)))
        val march = ledger.month(jan.plusMonths(2))
        assertEquals(listOf("2026-02-28", "2026-01-31"), march.map { it.date.toString() })
        assertTrue(march.all { it.invoice.toString() == "2026-03-05" })
    }

    @Test fun linkedRecordReplacesVirtualRow() {
        val recorded = entry.copy(id = "two", parent = entry.id, date = jan.plusMonths(1).atDay(5), cents = 10)
        val ledger = Ledger(listOf(entry.copy(frequency = "monthly"), recorded))
        assertEquals(recorded, ledger.month(jan.plusMonths(1)).single())
        assertFalse(recorded.editable)
    }

    @Test fun yearlyLeapDayClamps() {
        val ledger = Ledger(listOf(entry.copy(frequency = "yearly", date = LocalDate.parse("2028-02-29"))))
        assertTrue(ledger.month(YearMonth.of(2028, 3)).isEmpty())
        assertEquals("2029-02-28", ledger.month(YearMonth.of(2029, 2)).single().date.toString())
    }

    @Test fun writeOnlyChangesEditableFields() {
        val json = entry.payload()
        assertFalse(json.getBoolean("is_paid"))
        assertEquals(99.90, json.getDouble("amount"), 0.0)
        assertTrue(json.isNull("invoice_due_date"))
        assertFalse(json.has("notes"))
        assertFalse(json.has("user_id"))
        assertFalse(entry.copy(installment = true).editable)
        assertFalse(entry.copy(shared = true).editable)
    }

    @Test fun supabaseRowsUseOverridesBeforeMaterializedAmounts() {
        val json = entry.payload().put("id", "one").put("is_recurring", true)
            .put("recurring_transactions", JSONObject("""{"frequency":"monthly"}"""))
            .put("splited_transactions", org.json.JSONArray("""[{"due_date":"2026-02-28","amount":12.34,"is_paid":false}]"""))
            .put("recurring_overrides", org.json.JSONArray("""[{"override_date":"2026-02-28","amount":null,"is_paid":true}]"""))
        val row = Ledger(listOf(readEntry(json))).month(jan.plusMonths(1)).single()
        assertTrue(row.paid)
        assertEquals(1234L, row.cents)
    }

    @Test fun userSettingsDriveCardInvoice() {
        val prefs = settings(JSONObject("""{"payment_method_configs":[{"name":"Visa","type":"card","closingDay":25,"paymentDay":5}]}"""))
        assertEquals(card, prefs.methods.single())
    }
}
