package com.nix.finance

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.YearMonth
import java.time.format.DateTimeFormatter

private val monthName = DateTimeFormatter.ofPattern("MMMM yyyy", brazil)
val shortDate: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy", brazil)
private val dayMonth = DateTimeFormatter.ofPattern("dd/MM", brazil)

@Composable
fun Dashboard(model: FinanceModel, ledger: Ledger) {
    val month = model.month
    val entries = remember(month, ledger) { ledger.month(month) }
    var filter by rememberSaveable { mutableStateOf("Todos") }
    var query by rememberSaveable { mutableStateOf("") }
    var hidden by rememberSaveable { mutableStateOf(false) }
    var search by rememberSaveable { mutableStateOf(false) }
    val rows = entries.filter {
        val matches = when (filter) {
            "Receitas" -> it.income
            "Despesas" -> !it.income
            "Pendentes" -> !it.paid
            else -> true
        }
        matches && listOf(it.title, it.category, it.method).any { field -> field.contains(query.trim(), true) }
    }
    Column(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Brand()
                    Spacer(Modifier.weight(1f))
                    if (!model.demo) {
                        IconButton(model::reload, enabled = !model.busy) { Icon(Icons.Default.Refresh, "Recarregar dados") }
                    }
                    TextButton(model::signOut, enabled = !model.busy) { Text("Sair") }
                }
                if (model.demo) Text("Demonstração · Alterações temporárias", style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary)
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween) {
                    IconButton({ model.select(month.minusMonths(1)) }, enabled = !model.busy && month > YearMonth.of(2026, 1)) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Mês anterior")
                    }
                    Text(month.format(monthName).replaceFirstChar { it.uppercase() }, fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.titleMedium)
                    IconButton({ model.select(month.plusMonths(1)) }, enabled = !model.busy) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Próximo mês")
                    }
                }
                Balance(entries, hidden) { hidden = !hidden }
                Spacer(Modifier.height(12.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text("Lançamentos", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.weight(1f))
                    IconButton({ search = !search; query = "" }) {
                        if (search) Icon(Icons.Default.Close, "Fechar busca") else Icon(Icons.Default.Search, "Buscar")
                    }
                }
                if (search) OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), singleLine = true,
                    shape = corners, placeholder = { Text("Descrição, categoria ou forma de pagamento") })
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    for (option in listOf("Todos", "Receitas", "Despesas", "Pendentes")) {
                        val colors = MaterialTheme.colorScheme
                        val selected = filter == option
                        Surface(
                            selected = selected, onClick = { filter = option }, shape = CircleShape,
                            color = if (selected) colors.primary else colors.surface,
                            border = if (selected) null else BorderStroke(1.dp, colors.outlineVariant),
                        ) {
                            Text(option, Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
            if (rows.isEmpty()) item {
                Surface(shape = corners, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(if (entries.isEmpty()) "Nenhum lançamento neste mês" else "Nenhum resultado", fontWeight = FontWeight.SemiBold)
                        if (entries.isNotEmpty()) TextButton({ filter = "Todos"; query = "" }) { Text("Limpar filtros") }
                    }
                }
            }
            items(rows, key = { "${it.id}:${it.date}" }) { item ->
                TransactionRow(item, hidden) { model.edit(item) }
            }
        }
        Button(
            onClick = { filter = "Todos"; query = ""; model.begin() },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp).heightIn(min = 52.dp),
            shape = corners, enabled = !model.busy,
        ) {
            Icon(Icons.Default.Add, null)
            Spacer(Modifier.width(8.dp))
            Text("Novo lançamento")
        }
    }
}

@Composable
private fun Balance(entries: List<Entry>, hidden: Boolean, toggle: () -> Unit) {
    val income = entries.filter { it.income }.sumOf { it.cents }
    val expense = entries.filterNot { it.income }.sumOf { it.cents }
    fun display(value: Long) = if (hidden) "••••" else money(value)
    Surface(shape = corners, shadowElevation = 4.dp, contentColor = Color.White) {
        Box(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(Color(0xFF4621B4), violet)))) {
            Canvas(Modifier.matchParentSize()) {
                repeat(3) {
                    drawCircle(Color.White.copy(alpha = .09f), size.width * (.22f + it * .105f),
                        center = center.copy(x = size.width * 1.03f, y = size.height * .19f), style = Stroke(2.dp.toPx()))
                }
            }
            Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Saldo do mês", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                    TextButton(toggle) { Text(if (hidden) "Mostrar" else "Ocultar", color = Color.White) }
                }
                Text(display(income - expense), fontSize = 30.sp, lineHeight = 36.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(20.dp))
                HorizontalDivider(color = Color.White.copy(alpha = .22f))
                Spacer(Modifier.height(16.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    listOf("Receitas" to income, "Despesas" to expense).forEach { (label, total) ->
                        Column(Modifier.weight(1f)) {
                            Text(label, style = MaterialTheme.typography.labelLarge, color = Color.White.copy(alpha = .85f))
                            Text(display(total), fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
            }
        }
    }
}

@Composable
private fun TransactionRow(item: Entry, hidden: Boolean, onClick: () -> Unit) {
    val accent = if (item.income) {
        if (isSystemInDarkTheme()) Color(0xFF65D6AB) else Color(0xFF107456)
    } else MaterialTheme.colorScheme.error
    Surface(shape = corners, modifier = Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.size(40.dp).background(accent.copy(alpha = .11f), CircleShape), Alignment.Center) {
                Text(if (item.income) "↙" else "↗", color = accent, fontWeight = FontWeight.Bold, fontSize = 21.sp)
            }
            Column(Modifier.weight(1f)) {
                Text(item.title, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text("${item.date.format(dayMonth)} · ${item.category} · ${item.method}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Column(Modifier.widthIn(max = 150.dp), horizontalAlignment = Alignment.End) {
                Text(if (hidden) "••••" else (if (item.income) "+ " else "− ") + money(item.cents),
                    color = accent, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
                Text(if (!item.paid) "Pendente" else if (item.income) "Recebido" else "Pago",
                    style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}
