package com.nix.finance

import android.app.DatePickerDialog
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.time.LocalDate

@Composable
fun Editor(model: FinanceModel, ledger: Ledger, item: Entry) {
    val context = LocalContext.current
    val create = item.cents == 0L && ledger.entries.none { it.id == item.id }
    val active = item.editable && !model.busy
    var title by rememberSaveable { mutableStateOf(item.title) }
    var value by rememberSaveable { mutableStateOf(if (create) "" else BigDecimal.valueOf(item.cents, 2).toPlainString().replace('.', ',')) }
    var income by rememberSaveable { mutableStateOf(item.income) }
    var paid by rememberSaveable { mutableStateOf(item.paid) }
    var date by rememberSaveable { mutableStateOf(item.date) }
    var category by rememberSaveable { mutableStateOf(item.category) }
    var method by rememberSaveable { mutableStateOf(item.method) }
    var confirm by remember { mutableStateOf(false) }
    val cents = parseCents(value)
    val invoice = if (date == item.date && method == item.method) item.invoice
        else ledger.methods.find { it.name == method }?.invoice(date)
    val valid = title.isNotBlank() && cents != null && category.isNotBlank() && method.isNotBlank() && date.year >= 2026
    val back = { model.edit(null) }
    BackHandler(onBack = back)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(back, enabled = !model.busy) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") }
            Text(when {
                create -> "Novo lançamento"
                item.editable -> "Editar lançamento"
                else -> "Detalhes do lançamento"
            }, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        }
        if (!item.editable) {
            Text("Abra o Nix na web para alterar lançamentos recorrentes, parcelados ou compartilhados.",
                color = MaterialTheme.colorScheme.primary)
            Text(item.title, style = MaterialTheme.typography.headlineSmall)
            Text((if (income) "Receita · " else "Despesa · ") + money(item.cents))
            Text("$category · $method")
            Text("Data da transação · ${date.format(shortDate)}")
            invoice?.let { Text("Vencimento · ${it.format(shortDate)}") }
            Text(if (!paid) "Pendente" else if (income) "Recebido" else "Pago")
            return@Column
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            listOf(false, true).forEach { option ->
                FilterChip(income == option, { if (option != income) { income = option; category = "" } },
                    { Text(if (option) "Receita" else "Despesa") }, enabled = active,
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp), shape = corners)
            }
        }
        OutlinedTextField(value, { value = it }, Modifier.fillMaxWidth(), enabled = active, singleLine = true,
            label = { Text("Valor (R$)") }, shape = corners, isError = value.isNotBlank() && cents == null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal))
        OutlinedTextField(title, { title = it }, Modifier.fillMaxWidth(), enabled = active, singleLine = true,
            label = { Text("Descrição") }, shape = corners)
        Choice("Categoria", category, if (income) ledger.income else ledger.expense, active) { category = it }
        Choice("Forma de pagamento", method, ledger.methods.map { it.name }, active) { method = it }
        OutlinedButton({
            DatePickerDialog(context, { _, y, m, d -> date = LocalDate.of(y, m + 1, d) },
                date.year, date.monthValue - 1, date.dayOfMonth).show()
        }, Modifier.fillMaxWidth().heightIn(min = 50.dp), enabled = active, shape = corners) {
            Text("Data da transação", Modifier.weight(1f))
            Text(date.format(shortDate))
        }
        if (date.year < 2026) Text("Escolha uma data a partir de janeiro de 2026.", color = MaterialTheme.colorScheme.error)
        invoice?.let { Text("Vencimento da fatura em ${it.format(shortDate)}", color = MaterialTheme.colorScheme.primary) }
        Row(Modifier.fillMaxWidth().clickable(enabled = active) { paid = !paid }.padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Text(if (income) "Já recebi" else "Já paguei", Modifier.weight(1f))
            Switch(paid, { paid = it }, enabled = active)
        }
        Button({
            model.save(item.copy(title = title.trim(), cents = requireNotNull(cents), income = income,
                paid = paid, date = date, category = category, method = method, invoice = invoice))
        }, Modifier.fillMaxWidth().heightIn(min = 52.dp), enabled = active && valid) {
            Text(if (model.busy) "Salvando…" else "Salvar lançamento")
        }
        if (!create) TextButton({ confirm = true }, Modifier.fillMaxWidth(), enabled = active) {
            Text("Excluir lançamento", color = MaterialTheme.colorScheme.error)
        }
    }
    if (confirm) AlertDialog(
        onDismissRequest = { confirm = false },
        title = { Text("Excluir lançamento?") },
        text = { Text("${item.title} · ${money(item.cents)}\nEsta ação não pode ser desfeita.") },
        dismissButton = { TextButton({ confirm = false }) { Text("Cancelar") } },
        confirmButton = { TextButton({ confirm = false; model.save(item, delete = true) }) {
            Text("Excluir", color = MaterialTheme.colorScheme.error)
        } },
    )
}

@Composable
private fun Choice(label: String, selected: String, values: List<String>, active: Boolean, choose: (String) -> Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton({ expanded = true }, Modifier.fillMaxWidth().heightIn(min = 52.dp), enabled = active,
            shape = corners) {
            Column(Modifier.weight(1f)) {
                Text(label, style = MaterialTheme.typography.labelMedium)
                Text(selected.ifEmpty { "Selecionar" }, color = MaterialTheme.colorScheme.onSurface)
            }
            Icon(Icons.Default.KeyboardArrowDown, null)
        }
        DropdownMenu(expanded, { expanded = false }) {
            values.forEach { value ->
                DropdownMenuItem(text = { Text(value) }, onClick = { choose(value); expanded = false })
            }
        }
    }
}
