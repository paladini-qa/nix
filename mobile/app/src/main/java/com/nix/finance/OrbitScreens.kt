package com.nix.finance

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import java.time.YearMonth
import java.time.format.DateTimeFormatter

private enum class LedgerTab(val label: String, val icon: ImageVector) {
    Panel("Painel", Icons.Default.Home),
    Transactions("Transações", Icons.AutoMirrored.Filled.List),
}

private val monthLabel = DateTimeFormatter.ofPattern("MMMM yyyy", brazil)
private val firstMonth = YearMonth.of(2026, 1)

@Composable
fun LedgerScreens(model: FinanceModel, ledger: Ledger, snackbar: SnackbarHostState) {
    var tab by rememberSaveable { mutableStateOf(LedgerTab.Panel) }
    var hidden by rememberSaveable { mutableStateOf(false) }
    var filter by rememberSaveable { mutableStateOf(EntryFilter.All) }
    var query by rememberSaveable { mutableStateOf("") }
    var detailKey by rememberSaveable { mutableStateOf<String?>(null) }
    val panelScroll = rememberLazyListState()
    val transactionScroll = rememberLazyListState()
    val month = model.month
    val entries = remember(month, ledger) { ledger.month(month) }
    val detail = detailKey?.let { key -> entries.firstOrNull { it.rowKey() == key } }
    val editor = model.editing
    val isRoot = editor == null && detail == null

    LaunchedEffect(detailKey, detail, editor, model.busy) {
        if (detail == null && editor == null && !model.busy) detailKey = null
    }
    BackHandler(enabled = editor == null && (detail != null || tab == LedgerTab.Transactions)) {
        if (detail != null) detailKey = null else tab = LedgerTab.Panel
    }

    Scaffold(
        modifier = Modifier.imePadding(),
        contentWindowInsets = WindowInsets.safeDrawing,
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            if (isRoot) {
                Box(
                    Modifier.fillMaxWidth()
                        .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal + WindowInsetsSides.Bottom)),
                    contentAlignment = Alignment.Center,
                ) {
                    LedgerDock(tab, { tab = it }, model::begin, !model.busy)
                }
            }
        },
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding), contentAlignment = Alignment.TopCenter) {
            Box(Modifier.widthIn(max = 640.dp).fillMaxSize()) {
                when {
                    editor != null -> Editor(model, ledger, editor, hideAmounts = hidden)
                    detail != null -> TransactionDetail(detail, hidden, { detailKey = null }, { model.edit(detail) }, !model.busy)
                    else -> Column(Modifier.fillMaxSize()) {
                        LedgerHeader(tab, model, month, hidden, { hidden = !hidden }) { selected ->
                            if (selected != month) {
                                model.select(selected)
                                panelScroll.requestScrollToItem(0)
                                transactionScroll.requestScrollToItem(0)
                            }
                        }
                        when (tab) {
                            LedgerTab.Panel -> Dashboard(entries, hidden, panelScroll,
                                onOpenTransactions = { tab = LedgerTab.Transactions },
                                onOpen = { detailKey = it.rowKey() }, onCreate = model::begin, enabled = !model.busy)
                            LedgerTab.Transactions -> Transactions(
                                entries, hidden, query, filter, transactionScroll,
                                onQueryChange = {
                                    query = it
                                    transactionScroll.requestScrollToItem(0)
                                },
                                onFilterChange = {
                                    filter = it
                                    transactionScroll.requestScrollToItem(0)
                                },
                                onClear = {
                                    query = ""
                                    filter = EntryFilter.All
                                    transactionScroll.requestScrollToItem(0)
                                },
                                onOpen = { detailKey = it.rowKey() }, onCreate = model::begin, enabled = !model.busy,
                            )
                        }
                    }
                }
            }
            if (model.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun LedgerHeader(
    tab: LedgerTab,
    model: FinanceModel,
    month: YearMonth,
    hidden: Boolean,
    onPrivacy: () -> Unit,
    onMonth: (YearMonth) -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    var pickMonth by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(top = 4.dp, bottom = 12.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Brand(26.dp)
            Spacer(Modifier.weight(1f))
            IconButton(onPrivacy, modifier = Modifier.size(48.dp)) { PrivacyIcon(hidden) }
            Box {
                IconButton({ menu = true }, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.Default.MoreVert, "Opções da conta")
                }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    if (!model.demo) {
                        DropdownMenuItem(text = { Text("Recarregar dados") }, enabled = !model.busy,
                            onClick = { menu = false; model.reload() })
                    }
                    DropdownMenuItem(text = { Text("Sair") }, enabled = !model.busy,
                        onClick = { menu = false; model.signOut() })
                }
            }
        }
        if (model.demo) Text("Demonstração · Alterações temporárias", color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
        FlowRow(
            modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(tab.label, Modifier.weight(1f).align(Alignment.CenterVertically).semantics { heading() },
                style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = { pickMonth = true }, enabled = !model.busy,
                modifier = Modifier.heightIn(min = 48.dp).align(Alignment.CenterVertically),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline), shape = controlShape,
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)) {
                Text(month.localized())
                Spacer(Modifier.width(4.dp))
                Icon(Icons.Default.KeyboardArrowDown, null, Modifier.size(18.dp))
            }
        }
    }
    if (pickMonth) MonthPicker(month, { pickMonth = false }) {
        pickMonth = false
        onMonth(it)
    }
}

@Composable
private fun PrivacyIcon(hidden: Boolean) {
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    Box(Modifier.size(24.dp).semantics {
        contentDescription = if (hidden) "Mostrar valores" else "Ocultar valores"
    }) {
        Canvas(Modifier.fillMaxSize()) {
            val line = Stroke(1.8.dp.toPx(), cap = StrokeCap.Round)
            drawOval(color, Offset(2.dp.toPx(), 5.5.dp.toPx()), Size(20.dp.toPx(), 13.dp.toPx()), style = line)
            drawCircle(color, 3.dp.toPx(), style = line)
            if (hidden) drawLine(color, Offset(3.dp.toPx(), 21.dp.toPx()), Offset(21.dp.toPx(), 3.dp.toPx()),
                strokeWidth = line.width, cap = StrokeCap.Round)
        }
    }
}

@Composable
private fun MonthPicker(month: YearMonth, close: () -> Unit, apply: (YearMonth) -> Unit) {
    var selected by rememberSaveable(month) { mutableStateOf(month) }
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Selecionar mês") },
        text = {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                IconButton({ selected = selected.minusMonths(1) }, enabled = selected > firstMonth,
                    modifier = Modifier.size(48.dp)) {
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Mês anterior")
                }
                Text(selected.localized(), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                IconButton({ selected = selected.plusMonths(1) }, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Próximo mês")
                }
            }
        },
        dismissButton = { TextButton(close, Modifier.heightIn(min = 48.dp)) { Text("Cancelar") } },
        confirmButton = { TextButton({ apply(selected) }, Modifier.heightIn(min = 48.dp)) { Text("Aplicar mês") } },
    )
}

private fun YearMonth.localized() = format(monthLabel).replaceFirstChar { it.uppercase() }

@Composable
private fun LedgerDock(current: LedgerTab, navigate: (LedgerTab) -> Unit, create: () -> Unit, enabled: Boolean) {
    val color = MaterialTheme.colorScheme
    BoxWithConstraints(Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp)) {
        val extended = maxWidth >= 350.dp && LocalDensity.current.fontScale <= 1.2f
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(Modifier.weight(1f), shape = CircleShape, border = BorderStroke(1.dp, color.outlineVariant),
                shadowElevation = 4.dp, color = color.surface) {
                Row(Modifier.selectableGroup().padding(4.dp)) {
                    LedgerTab.entries.forEach { tab ->
                        Surface(selected = tab == current, onClick = { navigate(tab) }, shape = CircleShape,
                            modifier = Modifier.weight(1f).semantics { role = Role.Tab },
                            color = if (tab == current) violet else color.surface,
                            contentColor = if (tab == current) Color.White else color.onSurfaceVariant) {
                            Column(Modifier.heightIn(min = 52.dp).padding(horizontal = 4.dp, vertical = 5.dp),
                                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                                Icon(tab.icon, null, Modifier.size(20.dp))
                                Spacer(Modifier.height(2.dp))
                                Text(tab.label, style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }
            Button(onClick = create, enabled = enabled, shape = controlShape,
                colors = ButtonDefaults.buttonColors(containerColor = violet, contentColor = Color.White),
                modifier = if (extended) Modifier.heightIn(min = 52.dp) else Modifier.size(52.dp),
                contentPadding = if (extended) PaddingValues(horizontal = 12.dp) else PaddingValues(0.dp)) {
                Icon(Icons.Default.Add, if (extended) null else "Novo lançamento")
                if (extended) {
                    Spacer(Modifier.width(6.dp))
                    Text("Novo lançamento", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}
