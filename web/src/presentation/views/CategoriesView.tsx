import { useMemo, useState } from "react";
import {
  Box, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Stack,
  Tab, TableCell, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography, alpha,
} from "@mui/material";
import { ArrowBack, Category, MoreVert } from "@mui/icons-material";
import type { PaymentMethodConfig, Transaction, TransactionType } from "@/domain/entities";
import { generateRecurringTransactions } from "@/domain/usecases/recurringUtils";
import { getEffectiveReportDate } from "@/domain/usecases/transactionUtils";
import { useSettings } from "@/presentation/contexts";
import NixButton from "@/presentation/components/radix/Button";
import AutoCategorizationRules from "@/presentation/components/ui/AutoCategorizationRules";
import PaymentMethodIcon from "@/presentation/components/ui/PaymentMethodIcon";
import PaymentMethodImagePicker from "@/presentation/components/ui/PaymentMethodImagePicker";
import TransactionGrid, { sortTransactions, useTransactionGridSort } from "@/presentation/components/ui/TransactionGrid";
import { OverviewBreakdown, OverviewHeader, overviewPageStyles } from "@/presentation/widgets/FinancialOverview";
import { OverviewTable, OverviewRowTitle, overviewDesktopCell, overviewMoneyCell } from "@/presentation/widgets/FinancialOverviewTable";
import { categoryLabel } from "@/shared/i18n/labels";
import { formatCurrency } from "@/shared/utils/formatters";
import { extractDominantColor, hashColor } from "@/shared/utils/imageColorUtils";

interface CategoriesViewProps {
  transactions: Transaction[];
  categories: Record<TransactionType, string[]>;
  paymentMethodConfigs: PaymentMethodConfig[];
  selectedMonth: number;
  selectedYear: number;
  onAddCategory: (type: TransactionType, category: string) => void;
  onRemoveCategory: (type: TransactionType, category: string) => void;
  onTogglePaid: (id: string, isPaid: boolean) => Promise<void>;
  onEditTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (transaction: Transaction) => void;
}

interface CategorySelection {
  name: string;
  type: TransactionType;
}

interface CategoryRow {
  name: string;
  amount: number;
  count: number;
}

const money = (cents: number) => formatCurrency(cents / 100);

export default function CategoriesView({
  transactions, categories, paymentMethodConfigs, selectedMonth, selectedYear,
  onAddCategory, onRemoveCategory, onTogglePaid, onEditTransaction, onDeleteTransaction,
}: CategoriesViewProps) {
  const { getCategoryColor, getCategoryImage, updateCategoryImage, updateCategoryColor } = useSettings();
  const [categoryType, setCategoryType] = useState<TransactionType>("expense");
  const [selected, setSelected] = useState<CategorySelection | null>(null);
  const [actions, setActions] = useState<{ anchor: HTMLElement; category: CategorySelection } | null>(null);
  const [imageTarget, setImageTarget] = useState<CategorySelection | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [addType, setAddType] = useState<TransactionType>("expense");
  const [name, setName] = useState("");
  const { sortConfig, handleSort } = useTransactionGridSort();

  const month = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
  const monthLabel = new Date(selectedYear, selectedMonth, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const periodTransactions = useMemo(() => {
    const projected = generateRecurringTransactions(transactions, { month: selectedMonth, year: selectedYear }, paymentMethodConfigs);
    return [...transactions, ...projected].filter((tx) =>
      getEffectiveReportDate(tx, paymentMethodConfigs).slice(0, 7) === month &&
      !(tx.isRecurring && !tx.isVirtual && tx.excludedDates?.includes(tx.date))
    );
  }, [transactions, selectedMonth, selectedYear, paymentMethodConfigs, month]);

  const rows = useMemo(() => {
    const byName = new Map<string, CategoryRow>(
      categories[categoryType].map((name) => [name, { name, amount: 0, count: 0 }]),
    );
    for (const tx of periodTransactions) {
      if (tx.type !== categoryType) continue;
      const row = byName.get(tx.category) ?? { name: tx.category, amount: 0, count: 0 };
      row.amount += Math.round(tx.amount * 100);
      row.count += 1;
      byName.set(row.name, row);
    }
    return [...byName.values()].sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, "pt-BR"));
  }, [categories, categoryType, periodTransactions]);
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  const isExpense = categoryType === "expense";
  const typeLabel = isExpense ? "Despesas" : "Receitas";
  const detail = useMemo(() => selected
    ? sortTransactions(periodTransactions.filter((tx) => tx.type === selected.type && tx.category === selected.name), sortConfig)
    : [], [selected, periodTransactions, sortConfig]);

  const openCategory = (name: string) => setSelected({ name, type: categoryType });
  const closeAdd = () => {
    setIsAdding(false);
    setName("");
  };
  const addCategory = () => {
    if (!name.trim()) return;
    onAddCategory(addType, name.trim());
    setCategoryType(addType);
    closeAdd();
  };

  if (selected) {
    const balance = detail.reduce((sum, tx) => sum + Math.round(tx.amount * 100), 0) / 100;
    return (
      <Box sx={overviewPageStyles}>
        <Stack direction="row" gap={1} alignItems="center">
          <IconButton aria-label="Voltar às categorias" onClick={() => setSelected(null)}><ArrowBack /></IconButton>
          <Box>
            <Typography component="h1" variant="h5" fontWeight={700}>{categoryLabel(selected.name)}</Typography>
            <Typography variant="body2" color="text.secondary">Transações de {monthLabel}</Typography>
          </Box>
        </Stack>
        <TransactionGrid
          rows={detail} periodTransactions={detail} paymentMethodConfigs={paymentMethodConfigs}
          balance={selected.type === "expense" ? -balance : balance} sortConfig={sortConfig} onSort={handleSort}
          onEdit={onEditTransaction} onDelete={onDeleteTransaction} onTogglePaid={onTogglePaid}
        />
      </Box>
    );
  }

  return (
    <Box sx={overviewPageStyles}>
      <OverviewHeader title="Categorias" description="Receitas e despesas por categoria"
        actionLabel="Nova categoria" onAdd={() => { setAddType(categoryType); setIsAdding(true); }} />
      <Tabs
        value={categoryType} onChange={(_, type: TransactionType) => setCategoryType(type)} aria-label="Tipo de categoria"
        sx={({ palette }) => ({
          minHeight: 0, pb: 1, borderBottom: 1, borderColor: "divider",
          "& .MuiTabs-indicator": { display: "none" },
          "& .MuiTabs-list": { gap: 0.75 },
          "& .MuiTab-root": {
            minHeight: 44, minWidth: 0, px: 2, py: 0.75,
            textTransform: "none", fontWeight: 600, borderRadius: "var(--radius-input)",
            border: "1px solid transparent",
            "&.Mui-selected": {
              borderColor: alpha(palette.primary.main, 0.42),
              bgcolor: alpha(palette.primary.main, palette.mode === "dark" ? 0.23 : 0.09),
              color: palette.mode === "dark" ? palette.primary.light : palette.primary.dark,
            },
          },
        })}
      >
        <Tab value="expense" label="Despesas" />
        <Tab value="income" label="Receitas" />
      </Tabs>
      <OverviewBreakdown
        data={rows.map((row) => ({
          id: row.name, label: categoryLabel(row.name), value: row.amount / 100,
          color: getCategoryColor(categoryType, row.name).primary,
        }))}
        total={total / 100} title={`Distribuição de ${typeLabel.toLowerCase()}`}
        description={monthLabel} comparisonTitle={`${typeLabel} por categoria`}
        comparisonDescription={`Total por categoria em ${monthLabel}`}
        emptyMessage={`Sem ${typeLabel.toLowerCase()} no período.`} valueLabel="Total no mês"
        renderInsight={(label, share) => <><strong>{label}</strong> representa {share} do total do mês.</>}
      />
      <OverviewTable
        title={`Categorias de ${isExpense ? "despesa" : "receita"}`} description={monthLabel}
        icon={<Category fontSize="small" />} filters={null} filterKey={`${month}-${categoryType}`}
        rows={rows} emptyMessage="Nenhuma categoria cadastrada."
        columns={[
          { title: "Categoria", sortBy: (row) => categoryLabel(row.name) },
          { title: "Total", sortBy: (row) => row.amount },
          { title: "Transações", desktopOnly: true, sortBy: (row) => row.count },
          { title: "Ações" },
        ]}
        renderRow={(row, index) => (
          <TableRow key={row.name} className="overview-row" data-striped={index % 2 === 1}>
            <TableCell className="overview-cell">
              <OverviewRowTitle
                icon={<PaymentMethodIcon size={28} borderRadius="8px" iconSize={14}
                  imageUrl={getCategoryImage(categoryType, row.name)} colors={getCategoryColor(categoryType, row.name)} />}
                title={categoryLabel(row.name)}
                subtitle=""
                mobileDetail={row.count === 1 ? "1 transação" : `${row.count} transações`}
                onClick={() => openCategory(row.name)}
              />
            </TableCell>
            <TableCell className="overview-cell" sx={overviewMoneyCell}>{money(row.amount)}</TableCell>
            <TableCell className="overview-cell" sx={overviewDesktopCell}>{row.count}</TableCell>
            <TableCell className="overview-cell" align="right">
              <IconButton size="small" aria-label={`Ações de ${categoryLabel(row.name)}`}
                onClick={(event) => setActions({ anchor: event.currentTarget, category: { name: row.name, type: categoryType } })}>
                <MoreVert fontSize="small" />
              </IconButton>
            </TableCell>
          </TableRow>
        )}
      />

      <Menu anchorEl={actions?.anchor} open={actions !== null} onClose={() => setActions(null)}>
        <MenuItem onClick={() => { setImageTarget(actions?.category ?? null); setActions(null); }}>Editar imagem</MenuItem>
        <MenuItem onClick={() => {
          if (actions) onRemoveCategory(actions.category.type, actions.category.name);
          setActions(null);
        }}>Excluir categoria</MenuItem>
      </Menu>

      <AutoCategorizationRules categories={categories} />

      <Dialog open={isAdding} onClose={closeAdd} maxWidth="xs" fullWidth aria-labelledby="new-category-title">
        <DialogTitle id="new-category-title">Nova categoria</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <ToggleButtonGroup value={addType} exclusive onChange={(_, value: TransactionType | null) => value && setAddType(value)} fullWidth size="small">
              <ToggleButton value="income">Receita</ToggleButton>
              <ToggleButton value="expense">Despesa</ToggleButton>
            </ToggleButtonGroup>
            <TextField autoFocus fullWidth size="small" label="Nome da categoria" value={name}
              onChange={(event) => setName(event.target.value)} onKeyDown={(event) => event.key === "Enter" && addCategory()} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <NixButton variant="soft" color="gray" onClick={closeAdd}>Cancelar</NixButton>
          <NixButton onClick={addCategory} disabled={!name.trim()}>Adicionar</NixButton>
        </DialogActions>
      </Dialog>

      {imageTarget && <PaymentMethodImagePicker
        open onClose={() => setImageTarget(null)} methodName={imageTarget.name}
        currentUrl={getCategoryImage(imageTarget.type, imageTarget.name)}
        onSelect={async (url) => {
          await updateCategoryImage(imageTarget.type, imageTarget.name, url);
          if (url) {
            const colors = await extractDominantColor(url);
            await updateCategoryColor(imageTarget.type, imageTarget.name, colors ?? hashColor(imageTarget.name));
          }
        }}
      />}
    </Box>
  );
}
