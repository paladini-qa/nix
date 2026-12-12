package com.nix.finance

import org.json.JSONArray
import org.json.JSONObject
import java.math.BigDecimal
import java.time.LocalDate

private fun JSONArray?.items() = (0 until (this?.length() ?: 0)).map { this!!.getJSONObject(it) }
private fun JSONObject.stringOrNull(name: String) = if (isNull(name)) null else getString(name)
private fun JSONObject.cents() = get("amount").toString().toBigDecimal().movePointRight(2).longValueExact()
private fun JSONObject.names(name: String): List<String> {
    val array = optJSONArray(name) ?: return emptyList()
    return (0 until array.length()).map { array.getString(it) }.filter { it.isNotBlank() }.distinct()
}

internal fun settings(data: JSONObject?): Ledger {
    val defaults = Ledger()
    if (data == null) return defaults
    val configs = data.optJSONArray("payment_method_configs").items().map {
        val name = it.getString("name")
        if (it.optString("type") == "card") Method(name, it.optInt("closingDay"), it.optInt("paymentDay"))
        else Method(name)
    }
    return Ledger(
        income = data.names("categories_income").ifEmpty { defaults.income },
        expense = data.names("categories_expense").ifEmpty { defaults.expense },
        methods = configs.ifEmpty { data.names("payment_methods").map { Method(it) } }.ifEmpty { defaults.methods },
    )
}

internal fun readEntry(row: JSONObject): Entry {
    val changes = mutableMapOf<LocalDate, Change>()
    fun merge(array: String, dateColumn: String) {
        for (item in row.optJSONArray(array).items()) {
            val date = LocalDate.parse(item.getString(dateColumn))
            val old = changes[date]
            changes[date] = Change(
                if (item.isNull("amount")) old?.cents else item.cents(),
                if (item.isNull("is_paid")) old?.paid else item.getBoolean("is_paid"),
            )
        }
    }
    val recurring = row.optBoolean("is_recurring")
    if (recurring) {
        merge("splited_transactions", "due_date")
        merge("recurring_overrides", "override_date")
    }
    return Entry(
        id = row.getString("id"),
        title = row.getString("description"),
        cents = row.cents(),
        income = row.getString("type") == "income",
        category = row.getString("category"),
        method = row.getString("payment_method"),
        date = LocalDate.parse(row.getString("date")),
        invoice = row.stringOrNull("invoice_due_date")?.let(LocalDate::parse),
        paid = row.optBoolean("is_paid"),
        frequency = if (recurring) row.optJSONObject("recurring_transactions")?.stringOrNull("frequency")
            ?: row.stringOrNull("frequency") ?: "monthly" else null,
        parent = row.stringOrNull("recurring_group_id"),
        installment = row.optInt("installments") > 1 || !row.isNull("installment_group_id"),
        shared = row.optBoolean("is_shared") || !row.isNull("related_transaction_id"),
        excluded = row.names("excluded_dates").map(LocalDate::parse).toSet(),
        changes = changes,
    )
}

internal fun Entry.payload() = JSONObject().apply {
    require(editable && title.isNotBlank() && cents > 0)
    put("description", title)
    put("amount", BigDecimal.valueOf(cents, 2))
    put("type", if (income) "income" else "expense")
    put("category", category)
    put("payment_method", method)
    put("date", date.toString())
    put("invoice_due_date", invoice?.toString() ?: JSONObject.NULL)
    put("is_paid", paid)
}
