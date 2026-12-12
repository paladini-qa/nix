package com.nix.finance

import java.math.BigDecimal
import java.text.NumberFormat
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import java.util.UUID

val brazil = Locale.forLanguageTag("pt-BR")
fun money(cents: Long): String = NumberFormat.getCurrencyInstance(brazil).format(BigDecimal.valueOf(cents, 2))

fun parseCents(input: String): Long? {
    val text = input.trim().removePrefix("R$").trim()
    val decimal = when {
        Regex("""(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})""").matches(text) -> text.replace(',', '.')
        Regex("""\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?""").matches(text) -> text.replace(".", "").replace(',', '.')
        Regex("""\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?""").matches(text) -> text.replace(",", "")
        else -> return null
    }
    return decimal.toBigDecimalOrNull()?.movePointRight(2)
        ?.takeIf { it.signum() > 0 && it.precision() <= 12 }?.toLong()
}

data class Method(val name: String, val closing: Int = 0, val payment: Int = 0) {
    fun invoice(date: LocalDate): LocalDate? {
        if (closing !in 1..31 || payment !in 1..31) return null
        var month = YearMonth.from(date)
        if (date.dayOfMonth > closing) month = month.plusMonths(1)
        if (payment <= closing) month = month.plusMonths(1)
        return month.atDay(minOf(payment, month.lengthOfMonth()))
    }
}

data class Change(val cents: Long?, val paid: Boolean?)
data class Entry(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val cents: Long,
    val income: Boolean,
    val category: String,
    val method: String,
    val date: LocalDate,
    val invoice: LocalDate? = null,
    val paid: Boolean = false,
    val frequency: String? = null,
    val parent: String? = null,
    val installment: Boolean = false,
    val shared: Boolean = false,
    val excluded: Set<LocalDate> = emptySet(),
    val changes: Map<LocalDate, Change> = emptyMap(),
) {
    val editable get() = frequency == null && parent == null && !installment && !shared
    val reportDate get() = invoice ?: date
}

data class Ledger(
    val entries: List<Entry> = emptyList(),
    val income: List<String> = listOf("Salary", "Investments", "Freelance", "Gifts", "Other"),
    val expense: List<String> = listOf("Food", "Housing", "Transportation", "Healthcare", "Entertainment",
        "Education", "Shopping", "Subscriptions", "Other"),
    val methods: List<Method> = listOf("Credit Card", "Debit Card", "Pix", "Cash", "Bank Transfer", "Boleto").map { Method(it) },
) {
    // As in web/src/domain/usecases/recurringUtils.ts, a statement may span three purchase months.
    fun month(period: YearMonth): List<Entry> = buildList {
        val byMonth = entries.groupBy { YearMonth.from(it.date) }
        for (entry in entries) {
            val method = methods.find { it.name == entry.method }
            val record = entry.copy(invoice = entry.invoice ?: method?.invoice(entry.date))
            val recurring = entry.frequency != null && !entry.installment
            if (YearMonth.from(record.reportDate) == period && (!recurring || entry.date !in entry.excluded)) {
                add(if (recurring) record.withChange() else record)
            }
            if (!recurring) continue
            for (offset in 0L..2L) {
                val source = period.minusMonths(offset)
                if (entry.frequency == "yearly" && source.month != entry.date.month) continue
                val date = source.atDay(minOf(entry.date.dayOfMonth, source.lengthOfMonth()))
                if (date <= entry.date || date in entry.excluded) continue
                val invoice = method?.invoice(date)
                    ?: entry.invoice?.let { source.atDay(minOf(it.dayOfMonth, source.lengthOfMonth())) }
                if (YearMonth.from(invoice ?: date) != period) continue
                if (byMonth[source].orEmpty().any {
                    it.parent == entry.id || (it.parent == null && it.title == entry.title &&
                        it.category == entry.category && it.cents == entry.cents && it.income == entry.income)
                }) continue
                add(entry.copy(date = date, invoice = invoice, paid = false).withChange())
            }
        }
    }.sortedByDescending { it.date }

    private fun Entry.withChange(): Entry {
        val change = changes[date] ?: return this
        return copy(cents = change.cents ?: cents, paid = change.paid ?: paid)
    }

    fun update(item: Entry, delete: Boolean): Ledger {
        val rest = entries.filterNot { it.id == item.id }
        return copy(entries = if (delete) rest else listOf(item) + rest)
    }
}

fun demoLedger(period: YearMonth): Ledger {
    val entries = listOf(
        Entry(title = "Salário", cents = 580000, income = true, category = "Salário", method = "Pix", date = period.atDay(5), paid = true),
        Entry(title = "Aluguel", cents = 160000, income = false, category = "Moradia", method = "Pix", date = period.atDay(8), paid = true),
        Entry(title = "Mercado", cents = 38420, income = false, category = "Alimentação", method = "Débito", date = period.atDay(10), paid = true),
        Entry(title = "Internet", cents = 9990, income = false, category = "Moradia", method = "Pix", date = period.atDay(15)),
        Entry(title = "Academia", cents = 12900, income = false, category = "Saúde", method = "Débito", date = period.atDay(20)),
    )
    return Ledger(entries, listOf("Salário", "Investimentos", "Outros"),
        listOf("Alimentação", "Moradia", "Transporte", "Saúde", "Lazer", "Outros"),
        listOf(Method("Pix"), Method("Débito"), Method("Dinheiro"), Method("Crédito", 25, 5)))
}
