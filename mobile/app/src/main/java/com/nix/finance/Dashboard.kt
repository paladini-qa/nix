package com.nix.finance

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.time.format.DateTimeFormatter

val shortDate: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy", brazil)

@Composable
fun Dashboard(
    entries: List<Entry>,
    hidden: Boolean,
    scroll: LazyListState,
    onOpenTransactions: () -> Unit,
    onOpen: (Entry) -> Unit,
    onCreate: () -> Unit,
    enabled: Boolean,
) {
    LazyColumn(Modifier.fillMaxSize(), state = scroll, contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item { MonthlyFlow(entries, hidden) }
        item {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text("Recentes", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                TextButton(onOpenTransactions, Modifier.heightIn(min = 48.dp)) { Text("Ver todas") }
            }
        }
        item {
            if (entries.isEmpty()) {
                EmptyTransactions(filtered = false, action = onCreate, enabled = enabled)
            } else {
                OrbitCard {
                    entries.take(3).forEachIndexed { index, entry ->
                        if (index > 0) HorizontalDivider()
                        TransactionRow(entry, hidden, showIcon = true) { onOpen(entry) }
                    }
                }
            }
        }
    }
}

@Composable
private fun MonthlyFlow(entries: List<Entry>, hidden: Boolean) {
    val income = entries.filter { it.income }.sumOf { it.cents }
    val expense = entries.filterNot { it.income }.sumOf { it.cents }
    val balance = income - expense
    val colors = MaterialTheme.colorScheme
    OrbitCard {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Fluxo do mês", Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium,
                color = colors.onSurfaceVariant)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Saldo do mês", color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                FinancialAmount(balance, hidden, MaterialTheme.typography.displaySmall, showPositiveSign = false,
                    color = if (balance < 0) expenseColor() else colors.onSurface)
            }
            HorizontalDivider()
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                FlowMetric("Entradas", income, hidden, incomeColor(), Modifier.weight(1f))
                VerticalDivider(Modifier.height(44.dp))
                FlowMetric("Saídas", -expense, hidden, expenseColor(), Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun FlowMetric(label: String, cents: Long, hidden: Boolean, color: Color, modifier: Modifier) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        FinancialAmount(cents, hidden, MaterialTheme.typography.titleMedium, color = color)
    }
}

@Composable
fun OrbitCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = corners, color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        Column(content = content)
    }
}

@Composable
fun incomeColor() = if (isSystemInDarkTheme()) Color(0xFF4ADE80) else Color(0xFF087052)

@Composable
fun expenseColor() = if (isSystemInDarkTheme()) Color(0xFFFCA5A5) else Color(0xFFAE334A)

@Composable
fun FinancialAmount(
    cents: Long,
    hidden: Boolean,
    style: TextStyle,
    modifier: Modifier = Modifier,
    showPositiveSign: Boolean = true,
    color: Color = if (cents < 0) expenseColor() else incomeColor(),
) {
    val amount = when {
        hidden -> "••••"
        cents < 0 -> money(cents).replaceFirst('-', '−')
        cents > 0 && showPositiveSign -> "+${money(cents)}"
        else -> money(cents)
    }
    val visible = if (hidden) modifier.clearAndSetSemantics { contentDescription = "Valor oculto" } else modifier
    Text(amount, visible, style = style.copy(fontFeatureSettings = "tnum"), fontWeight = FontWeight.Bold, color = if (hidden) MaterialTheme.colorScheme.onSurfaceVariant else color)
}
