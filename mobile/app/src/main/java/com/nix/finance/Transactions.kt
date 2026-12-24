package com.nix.finance

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.format.DateTimeFormatter

private val dayLabel = DateTimeFormatter.ofPattern("d 'de' MMMM", brazil)
private val dateLabel = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", brazil)

internal enum class EntryFilter(val label: String) {
    All("Todos"), Income("Receitas"), Expense("Despesas"), Pending("Pendentes");

    fun includes(entry: Entry) = when (this) {
        All -> true
        Income -> entry.income
        Expense -> !entry.income
        Pending -> !entry.paid
    }
}

fun Entry.rowKey() = "$id/$date"

@Composable
internal fun Transactions(
    entries: List<Entry>,
    hidden: Boolean,
    query: String,
    filter: EntryFilter,
    scroll: LazyListState,
    onQueryChange: (String) -> Unit,
    onFilterChange: (EntryFilter) -> Unit,
    onClear: () -> Unit,
    onOpen: (Entry) -> Unit,
    onCreate: () -> Unit,
    enabled: Boolean,
) {
    var showFilters by remember { mutableStateOf(false) }
    val focus = LocalFocusManager.current
    val keyboard = LocalSoftwareKeyboardController.current
    val groups = remember(entries, query, filter) {
        val term = query.trim()
        entries.filter { entry ->
            filter.includes(entry) && listOf(entry.title, entry.category, entry.method).any { it.contains(term, ignoreCase = true) }
        }.groupBy { it.date }
    }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = query, onValueChange = onQueryChange, modifier = Modifier.weight(1f),
                label = { Text("Buscar transações") }, shape = controlShape, singleLine = true,
                leadingIcon = { Icon(Icons.Default.Search, null) },
                trailingIcon = if (query.isNotEmpty()) ({
                    IconButton({ onQueryChange("") }, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Default.Clear, "Limpar busca")
                    }
                }) else null,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { keyboard?.hide(); focus.clearFocus() }),
            )
            OutlinedButton({
                keyboard?.hide()
                focus.clearFocus()
                showFilters = true
            }, Modifier.heightIn(min = 48.dp), shape = controlShape,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                colors = ButtonDefaults.outlinedButtonColors(containerColor = if (filter == EntryFilter.All)
                    MaterialTheme.colorScheme.surface else MaterialTheme.colorScheme.primaryContainer)) {
                Text("Filtros")
            }
        }
        if (filter != EntryFilter.All) {
            Text("Filtro: ${filter.label}", Modifier.padding(horizontal = 16.dp).padding(bottom = 4.dp),
                color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
        LazyColumn(Modifier.fillMaxSize(), state = scroll, contentPadding = PaddingValues(16.dp, 0.dp, 16.dp, 12.dp)) {
            if (groups.isEmpty()) item {
                val filtered = entries.isNotEmpty() || query.isNotBlank() || filter != EntryFilter.All
                EmptyTransactions(filtered, if (filtered) onClear else onCreate, enabled = filtered || enabled,
                    showAction = !filtered || query.isNotBlank() || filter != EntryFilter.All)
            }
            groups.forEach { (date, group) ->
                item(key = "day/$date") {
                    Text(date.format(dayLabel), Modifier.padding(top = 12.dp, bottom = 8.dp).semantics { heading() },
                        color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelLarge)
                }
                itemsIndexed(group, key = { _, entry -> entry.rowKey() }) { index, entry ->
                    TransactionDayRow(entry, hidden, first = index == 0, last = index == group.lastIndex) {
                        keyboard?.hide()
                        focus.clearFocus()
                        onOpen(entry)
                    }
                }
            }
        }
    }
    if (showFilters) {
        AlertDialog(
            onDismissRequest = { showFilters = false },
            title = { Text("Filtrar transações") },
            text = {
                Column(Modifier.selectableGroup().verticalScroll(rememberScrollState())) {
                    EntryFilter.entries.forEach { option ->
                        Surface(selected = option == filter,
                            onClick = { onFilterChange(option); showFilters = false },
                            modifier = Modifier.fillMaxWidth(), shape = controlShape) {
                            Row(Modifier.heightIn(min = 48.dp).padding(horizontal = 8.dp),
                                verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(selected = option == filter, onClick = null)
                                Spacer(Modifier.width(12.dp))
                                Text(option.label)
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton({ showFilters = false }, Modifier.heightIn(min = 48.dp)) { Text("Fechar") }
            },
        )
    }
}

@Composable
private fun TransactionDayRow(entry: Entry, hidden: Boolean, first: Boolean, last: Boolean, open: () -> Unit) {
    val top = if (first) 20.dp else 0.dp
    val bottom = if (last) 20.dp else 0.dp
    val shape = androidx.compose.foundation.shape.RoundedCornerShape(top, top, bottom, bottom)
    Surface(shape = shape, color = MaterialTheme.colorScheme.surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)) {
        TransactionRow(entry, hidden, showIcon = false, open = open)
    }
}

@Composable
fun TransactionRow(entry: Entry, hidden: Boolean, showIcon: Boolean, open: () -> Unit) {
    Surface(onClick = open, color = MaterialTheme.colorScheme.surface) {
        Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(horizontal = 14.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            if (showIcon) DirectionIcon(entry.income, hidden)
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(entry.title, style = MaterialTheme.typography.titleMedium)
                Text(entry.method, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            FinancialAmount(entry.signedCents(), hidden, MaterialTheme.typography.titleMedium,
                modifier = Modifier.widthIn(max = 148.dp))
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, Modifier.size(18.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun DirectionIcon(income: Boolean, hidden: Boolean) {
    val colors = MaterialTheme.colorScheme
    Box(Modifier.size(36.dp).background(colors.surfaceVariant, controlShape), contentAlignment = Alignment.Center) {
        Icon(if (hidden) Icons.AutoMirrored.Filled.List else if (income) Icons.Default.KeyboardArrowDown else Icons.Default.KeyboardArrowUp,
            null, tint = colors.onSurfaceVariant)
    }
}

@Composable
fun EmptyTransactions(filtered: Boolean, action: () -> Unit, enabled: Boolean, showAction: Boolean = true) {
    OrbitCard {
        Column(Modifier.fillMaxWidth().padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Icon(if (filtered) Icons.Default.Search else Icons.AutoMirrored.Filled.List, null,
                tint = MaterialTheme.colorScheme.primary)
            Text(if (filtered) "Nenhuma transação encontrada" else "Nenhuma transação neste mês",
                textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
            if (showAction) {
                TextButton(action, Modifier.heightIn(min = 48.dp), enabled = enabled) {
                    Text(if (filtered) "Limpar filtros" else "Criar transação")
                }
            }
        }
    }
}

@Composable
fun TransactionDetail(entry: Entry, hidden: Boolean, back: () -> Unit, edit: () -> Unit, enabled: Boolean) {
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(back, Modifier.size(48.dp)) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Voltar") }
            Text("Detalhe de transação", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        }
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)) {
            OrbitCard {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Text(if (entry.income) "Receita" else "Despesa", Modifier.weight(1f),
                            color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
                        DirectionIcon(entry.income, hidden)
                    }
                    Text(entry.title, style = MaterialTheme.typography.titleLarge)
                    FinancialAmount(entry.signedCents(), hidden, MaterialTheme.typography.displaySmall)
                }
            }
            OrbitCard {
                DetailField("Data", entry.date.format(dateLabel))
                entry.invoice?.let { DetailField("Vencimento", it.format(dateLabel)) }
                DetailField("Método", entry.method)
                DetailField("Categoria", entry.category)
                DetailField("Status", if (!entry.paid) "Pendente" else if (entry.income) "Recebido" else "Pago", divider = false)
            }
            if (entry.editable) {
                Button(edit, Modifier.fillMaxWidth().heightIn(min = 48.dp), enabled = enabled, shape = controlShape) {
                    Text("Editar lançamento")
                }
            } else {
                Text("Abra o Nix na web para alterar este lançamento.", color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun DetailField(label: String, value: String, divider: Boolean = true) {
    Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, Modifier.weight(1.6f), fontWeight = FontWeight.SemiBold, textAlign = TextAlign.End)
    }
    if (divider) HorizontalDivider()
}

private fun Entry.signedCents() = if (income) cents else -cents
